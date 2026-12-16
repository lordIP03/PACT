import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { ActivityStatus, CommitmentStatus } from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';

const RUN_ID = Date.now();
const USER_EMAIL = `e2e-runner+${RUN_ID}@pact-test.dev`;
const ADMIN_EMAIL = `e2e-admin+${RUN_ID}@pact-test.dev`;
const PASSWORD = `Test!${randomUUID()}`;

describe('PACT MVP End-to-End Flow (prompt.md §16)', () => {
  let token: string;
  let adminToken: string;
  let adminUserId: string;

  beforeAll(async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: USER_EMAIL, password: PASSWORD, name: 'E2E Runner' })
      .expect(201);

    const adminReg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: ADMIN_EMAIL, password: PASSWORD, name: 'E2E Admin' })
      .expect(201);

    adminUserId = adminReg.body.data.user.id;
    await prisma.user.update({
      where: { id: adminUserId },
      data: { isAdmin: true },
    });

    const [uLogin, aLogin] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: USER_EMAIL, password: PASSWORD }).expect(200),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: ADMIN_EMAIL, password: PASSWORD }).expect(200),
    ]);

    token = uLogin.body.data.accessToken;
    adminToken = aLogin.body.data.accessToken;
  });

  afterAll(async () => {
    if (adminUserId) {
      await prisma.user.update({ where: { id: adminUserId }, data: { isAdmin: false } });
    }
    await prisma.$disconnect();
  });

  it('executes the complete commitment -> GPS -> settlement -> review -> ledger reconciliation loop', async () => {
    // 1. New user starts with zero balance (no default balance)
    const emptyWallet = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(emptyWallet.status).toBe(200);
    expect(emptyWallet.body.data.availableBalancePaise).toBe(0);

    // 2. Add ₹200 simulated funds (20,000 paise)
    const topup = await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${token}`)
      .send({ amountRupees: 200, idempotencyKey: `e2e-topup-${RUN_ID}` });
    expect(topup.status).toBe(201);
    expect(topup.body.data.newBalance.availableBalancePaise).toBe(20000);

    // 3. Create commitment #1 (5h out) and cancel before 2h cutoff -> stake returned
    const c1 = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 5000,
        rulesAccepted: true,
      });
    expect(c1.status).toBe(201);
    expect(c1.body.data.commitment.status).toBe(CommitmentStatus.pending);

    const cancelC1 = await request(app)
      .post(`/api/v1/commitments/${c1.body.data.commitment.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelC1.status).toBe(200);
    expect(cancelC1.body.data.wallet.availableBalancePaise).toBe(20000);

    // 4. Create commitment #2 (qualifying run -> 100% stake returned)
    const c2 = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 20,
        stakeAmountPaise: 4000, // ₹40
        rulesAccepted: true,
      });
    expect(c2.status).toBe(201);
    const c2Id = c2.body.data.commitment.id;
    const s2Id = c2.body.data.commitment.activitySession.id;

    // Both /start and the simulated 16-minute run must fall inside the grace window.
    const c2Start = new Date(Date.now() - 18 * 60 * 1000);
    await prisma.commitment.update({
      where: { id: c2Id },
      data: {
        scheduledStartAt: c2Start,
        cancellationDeadlineAt: new Date(c2Start.getTime() - 2 * 60 * 60 * 1000),
        latestStartAt: new Date(c2Start.getTime() + 20 * 60 * 1000),
      },
    });

    const start2 = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${token}`)
      .send({ commitmentId: c2Id });
    expect(start2.status).toBe(201);

    // Backdate startedAt 16m ago (>= 75% of 20m) and upload GPS batch (>= 1 km)
    await prisma.activitySession.update({
      where: { id: s2Id },
      data: { startedAt: new Date(Date.now() - 16 * 60 * 1000) },
    });

    const gpsBatch = await request(app)
      .post(`/api/v1/activities/${s2Id}/locations`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        points: [
          {
            sequenceNumber: 0,
            latitude: 12.9716,
            longitude: 77.5946,
            recordedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
            accuracyMeters: 6,
          },
          {
            sequenceNumber: 1,
            latitude: 12.9826, // ~1.22 km north
            longitude: 77.5946,
            recordedAt: new Date().toISOString(),
            accuracyMeters: 5,
          },
        ],
      });
    expect(gpsBatch.status).toBe(200);
    expect(gpsBatch.body.data.totalPointsStored).toBe(2);

    const finish2 = await request(app)
      .post(`/api/v1/activities/${s2Id}/finish`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(finish2.status).toBe(200);
    expect(finish2.body.data.evaluation.passedGraceWindow).toBe(true);
    expect(finish2.body.data.activitySession.status).toBe(ActivityStatus.successful);
    expect(finish2.body.data.settlement.wallet.availableBalancePaise).toBe(20000);
    expect(finish2.body.data.settlement.wallet.totalReturnedPaise).toBe(4000);

    // 5. Create commitment #3 (short distance -> 100% forfeited to charity)
    const c3 = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 20,
        stakeAmountPaise: 3000, // ₹30
        rulesAccepted: true,
      });
    expect(c3.status).toBe(201);
    const c3Id = c3.body.data.commitment.id;
    const s3Id = c3.body.data.commitment.activitySession.id;
    await prisma.commitment.update({
      where: { id: c3Id },
      data: {
        status: CommitmentStatus.locked,
        scheduledStartAt: new Date(Date.now() - 18 * 60 * 1000),
        latestStartAt: new Date(Date.now() + 2 * 60 * 1000),
      },
    });
    await prisma.activitySession.update({
      where: { id: s3Id },
      data: {
        status: ActivityStatus.in_progress,
        startedAt: new Date(Date.now() - 16 * 60 * 1000),
      },
    });

    const finish3 = await request(app)
      .post(`/api/v1/activities/${s3Id}/finish`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        finalPoints: [
          {
            sequenceNumber: 0,
            latitude: 12.9716,
            longitude: 77.5946,
            recordedAt: new Date(Date.now() - 60000).toISOString(),
            accuracyMeters: 5,
          },
          {
            sequenceNumber: 1,
            latitude: 12.9736, // ~222 m (< 1 km)
            longitude: 77.5946,
            recordedAt: new Date().toISOString(),
            accuracyMeters: 5,
          },
        ],
      });
    expect(finish3.status).toBe(200);
    expect(finish3.body.data.activitySession.status).toBe(ActivityStatus.failed);
    expect(finish3.body.data.settlement.wallet.availableBalancePaise).toBe(17000);
    expect(finish3.body.data.settlement.wallet.totalForfeitedPaise).toBe(3000);
    expect(finish3.body.data.settlement.wallet.totalCharityAllocatedPaise).toBe(3000);

    // 6. Create commitment #4 (missing GPS -> interrupted -> report -> admin approves)
    const c4 = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 20,
        stakeAmountPaise: 2500, // ₹25
        rulesAccepted: true,
      });
    expect(c4.status).toBe(201);
    const c4Id = c4.body.data.commitment.id;
    const s4Id = c4.body.data.commitment.activitySession.id;
    await prisma.commitment.update({
      where: { id: c4Id },
      data: {
        status: CommitmentStatus.locked,
        scheduledStartAt: new Date(Date.now() - 18 * 60 * 1000),
        latestStartAt: new Date(Date.now() + 2 * 60 * 1000),
      },
    });
    await prisma.activitySession.update({
      where: { id: s4Id },
      data: {
        status: ActivityStatus.in_progress,
        startedAt: new Date(Date.now() - 16 * 60 * 1000),
      },
    });

    const finish4 = await request(app)
      .post(`/api/v1/activities/${s4Id}/finish`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(finish4.status).toBe(200);
    expect(finish4.body.data.activitySession.status).toBe(ActivityStatus.interrupted);
    expect(finish4.body.data.settlement).toBeNull();

    const report4 = await request(app)
      .post(`/api/v1/activities/${s4Id}/report-issue`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'OS terminated location updates mid-run' });
    expect(report4.status).toBe(201);

    const approve4 = await request(app)
      .post(`/api/v1/admin/reviews/${report4.body.data.report.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'approved',
        decisionReason: 'Valid technical interruption verified by E2E reviewer.',
      });
    expect(approve4.status).toBe(200);

    // 7. Reconcile final wallet, charity summary, and ledger history
    const [finalWallet, charitySummary, ledger] = await Promise.all([
      request(app).get('/api/v1/wallet').set('Authorization', `Bearer ${token}`),
      request(app)
        .get('/api/v1/charity/summary')
        .set('Authorization', `Bearer ${token}`),
      request(app)
        .get('/api/v1/wallet/transactions?page=1&pageSize=50')
        .set('Authorization', `Bearer ${token}`),
    ]);

    expect(finalWallet.body.data).toEqual({
      availableBalancePaise: 17000, // ₹200 - ₹30 failed = ₹170
      lockedBalancePaise: 0,
      totalReturnedPaise: 6500, // ₹40 + ₹25 approved
      totalForfeitedPaise: 3000, // ₹30
      totalCharityAllocatedPaise: 3000,
    });
    expect(charitySummary.body.data.totalCharityAllocatedPaise).toBe(3000);
    expect(charitySummary.body.data.allocations).toHaveLength(1);
    // 1 topup + 4 locks + 1 cancel_release + 2 returns + 1 forfeiture = 9 ledger entries
    expect(ledger.body.data.total).toBe(9);
  });
});
