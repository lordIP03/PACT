import request from 'supertest';
import {
  ActivityStatus,
  CommitmentStatus,
  LedgerEntryType,
} from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import {
  settleCommitment,
  settleCommitmentInTx,
  settleExpiredNoShowCommitments,
} from '../src/modules/settlement/settlement.service';

const RUN_ID = Date.now();
const EMAIL = `settle+${RUN_ID}@pact-test.dev`;
const PASSWORD = 'TestPass123!';

describe('Settlement Engine & Charity Allocation (integration)', () => {
  let token: string;
  let userId: string;

  async function createCommitmentWithStake(stakePaise: number, minutesAgoStart = 5) {
    const createRes = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 20,
        stakeAmountPaise: stakePaise,
        rulesAccepted: true,
      });

    const commitment = createRes.body.data.commitment;
    const started = new Date(Date.now() - minutesAgoStart * 60 * 1000);
    await prisma.commitment.update({
      where: { id: commitment.id },
      data: {
        status: CommitmentStatus.locked,
        scheduledStartAt: started,
        latestStartAt: new Date(started.getTime() + 20 * 60 * 1000),
      },
    });
    return commitment;
  }

  beforeAll(async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: EMAIL, password: PASSWORD, name: 'Settlement Tester' });
    userId = reg.body.data.user.id;

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    token = login.body.data.accessToken;

    await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${token}`)
      .send({ amountRupees: 200 }); // 20,000 paise
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('settles a successful commitment by returning 100% stake exactly once (no charity, no fee)', async () => {
    const commitment = await createCommitmentWithStake(3000); // ₹30

    const [s1, s2] = await Promise.all([
      settleCommitment({ commitmentId: commitment.id, outcome: 'successful' }),
      settleCommitment({ commitmentId: commitment.id, outcome: 'successful' }),
    ]);

    const dupFlags = [s1.isDuplicate, s2.isDuplicate].sort();
    expect(dupFlags).toEqual([false, true]);

    const ledgerEntries = await prisma.walletLedgerEntry.findMany({
      where: {
        commitmentId: commitment.id,
        entryType: LedgerEntryType.commitment_return,
      },
    });
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].amountPaise).toBe(3000);

    const charity = await prisma.charityAllocation.findUnique({
      where: { commitmentId: commitment.id },
    });
    expect(charity).toBeNull();

    const walletRes = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(walletRes.body.data.availableBalancePaise).toBe(20000);
    expect(walletRes.body.data.lockedBalancePaise).toBe(0);
    expect(walletRes.body.data.totalReturnedPaise).toBe(3000);
    expect(walletRes.body.data.totalForfeitedPaise).toBe(0);
  });

  it('settles a failed commitment by forfeiting 100% stake to charity exactly once', async () => {
    const commitment = await createCommitmentWithStake(4000); // ₹40

    // Concurrent calls with opposite outcomes cannot settle twice or flip outcome
    const [r1, r2] = await Promise.all([
      settleCommitment({ commitmentId: commitment.id, outcome: 'failed' }),
      settleCommitment({ commitmentId: commitment.id, outcome: 'failed' }),
    ]);

    expect([r1.isDuplicate, r2.isDuplicate].sort()).toEqual([false, true]);

    // Subsequent attempt to settle as successful must return the original failed settlement
    const flipAttempt = await settleCommitment({
      commitmentId: commitment.id,
      outcome: 'successful',
    });
    expect(flipAttempt.isDuplicate).toBe(true);
    expect(flipAttempt.outcome).toBe('failed');

    const charity = await prisma.charityAllocation.findUnique({
      where: { commitmentId: commitment.id },
    });
    expect(charity).not.toBeNull();
    expect(charity?.amountPaise).toBe(4000); // 100% of forfeited amount

    const charityRes = await request(app)
      .get('/api/v1/charity/summary')
      .set('Authorization', `Bearer ${token}`);
    expect(charityRes.status).toBe(200);
    expect(charityRes.body.data.totalCharityAllocatedPaise).toBe(4000);
    expect(charityRes.body.data.allocations).toHaveLength(1);
  });

  it('blocks automatic settlement while activity session is interrupted or under_review', async () => {
    const commitment = await createCommitmentWithStake(2000);
    await prisma.activitySession.update({
      where: { commitmentId: commitment.id },
      data: { status: ActivityStatus.interrupted },
    });

    await expect(
      settleCommitment({ commitmentId: commitment.id, outcome: 'failed' }),
    ).rejects.toThrow(/interrupted or under technical review/i);

    const dbCommit = await prisma.commitment.findUnique({
      where: { id: commitment.id },
    });
    expect(dbCommit?.settledAt).toBeNull();
    expect(dbCommit?.status).toBe(CommitmentStatus.locked);
  });

  it('rolls back all partial financial state if the database transaction fails', async () => {
    const commitment = await createCommitmentWithStake(2500);

    await expect(
      prisma.$transaction(async (tx) => {
        await settleCommitmentInTx(tx, {
          commitmentId: commitment.id,
          outcome: 'failed',
        });
        throw new Error('Simulated mid-transaction failure');
      }),
    ).rejects.toThrow('Simulated mid-transaction failure');

    // Verify neither ledger entry, charity allocation, nor settled status persisted
    const [settlementEntries, charity, dbCommit] = await Promise.all([
      prisma.walletLedgerEntry.findMany({
        where: {
          commitmentId: commitment.id,
          entryType: LedgerEntryType.commitment_forfeiture,
        },
      }),
      prisma.charityAllocation.findUnique({
        where: { commitmentId: commitment.id },
      }),
      prisma.commitment.findUnique({
        where: { id: commitment.id },
      }),
    ]);

    expect(settlementEntries).toHaveLength(0);
    expect(charity).toBeNull();
    expect(dbCommit?.settledAt).toBeNull();
    expect(dbCommit?.status).toBe(CommitmentStatus.locked);
  });

  it('settles expired no-show commitments past the 20-minute grace window', async () => {
    const commitment = await createCommitmentWithStake(1500, 30); // started 30m ago, latestStartAt 10m ago

    const now = new Date();
    expect(await settleExpiredNoShowCommitments(now, '')).toBe(0);
    const counts = await Promise.all([
      settleExpiredNoShowCommitments(now, userId),
      settleExpiredNoShowCommitments(now, userId),
    ]);
    expect(counts.sort()).toEqual([0, 1]);

    const [updatedCommit, updatedSession, charity] = await Promise.all([
      prisma.commitment.findUnique({ where: { id: commitment.id } }),
      prisma.activitySession.findUnique({
        where: { commitmentId: commitment.id },
      }),
      prisma.charityAllocation.findUnique({
        where: { commitmentId: commitment.id },
      }),
    ]);

    expect(updatedCommit?.status).toBe(CommitmentStatus.settled);
    expect(updatedSession?.status).toBe(ActivityStatus.failed);
    expect(charity?.amountPaise).toBe(1500);

    // Ensure user balance reflects ₹200 topup - ₹40 failed - ₹20 interrupted(locked) - ₹25 locked - ₹15 no-show = ₹100 available
    const walletRes = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(walletRes.body.data.availableBalancePaise).toBe(10000);
    expect(walletRes.body.data.lockedBalancePaise).toBe(4500);
    expect(walletRes.body.data.totalForfeitedPaise).toBe(5500);
    expect(walletRes.body.data.totalCharityAllocatedPaise).toBe(5500);

    // Verify userId matches expectations cleanly
    expect(userId).toBeTruthy();
  });
});
