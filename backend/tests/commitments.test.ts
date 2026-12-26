import request from 'supertest';
import { CommitmentStatus } from '@prisma/client';
import {
  calculateCancellationDeadline,
  calculateLatestStartAt,
  calculateMinimumDurationSeconds,
  isValidIanaTimezone,
} from '@pact/shared';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { lockDueCommitments } from '../src/modules/commitments/commitments.service';

const RUN_ID = Date.now();
const USER_A_EMAIL = `commit-a+${RUN_ID}@pact-test.dev`;
const USER_B_EMAIL = `commit-b+${RUN_ID}@pact-test.dev`;
const TEST_PASSWORD = 'TestPass123!';

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

describe('Shared commitment rule helpers (unit)', () => {
  it('calculates cancellation deadline (-2h), latest start (+20m), and 75% duration', () => {
    const start = new Date('2026-12-10T05:30:00.000Z');
    expect(calculateCancellationDeadline(start).toISOString()).toBe(
      '2026-12-10T03:30:00.000Z',
    );
    expect(calculateLatestStartAt(start).toISOString()).toBe(
      '2026-12-10T05:50:00.000Z',
    );
    expect(calculateMinimumDurationSeconds(30 * 60)).toBe(1350); // 22.5 min
    expect(calculateMinimumDurationSeconds(45 * 60)).toBe(2025); // 33.75 min
    expect(calculateMinimumDurationSeconds(60 * 60)).toBe(2700); // 45 min
    expect(calculateMinimumDurationSeconds(90 * 60)).toBe(4050); // 67.5 min
  });

  it('validates IANA timezones', () => {
    expect(isValidIanaTimezone('Asia/Kolkata')).toBe(true);
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('Invalid/Zone')).toBe(false);
    expect(isValidIanaTimezone('')).toBe(false);
  });

  it.each([
    ['2026-03-08T01:50:00-05:00', '2026-03-07T23:50:00-05:00', '2026-03-08T03:10:00-04:00'],
    ['2026-11-01T01:50:00-04:00', '2026-10-31T23:50:00-04:00', '2026-11-01T01:10:00-05:00'],
    ['2026-12-10T00:05:00+05:30', '2026-12-09T22:05:00+05:30', '2026-12-10T00:25:00+05:30'],
  ])('keeps elapsed deadlines across clock or date changes at %s', (start, cutoff, latest) => {
    expect(calculateCancellationDeadline(new Date(start))).toEqual(new Date(cutoff));
    expect(calculateLatestStartAt(new Date(start))).toEqual(new Date(latest));
  });
});

describe('Commitments API (integration)', () => {
  let tokenA: string;
  let tokenB: string;
  let createdCommitmentId: string;

  beforeAll(async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: USER_A_EMAIL, password: TEST_PASSWORD, name: 'Runner A' });
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: USER_B_EMAIL, password: TEST_PASSWORD, name: 'Runner B' });

    const [loginA, loginB] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: USER_A_EMAIL, password: TEST_PASSWORD }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: USER_B_EMAIL, password: TEST_PASSWORD }),
    ]);

    tokenA = loginA.body.data.accessToken;
    tokenB = loginB.body.data.accessToken;

    // Top up Runner A with ₹100 (10,000 paise); leave Runner B at ₹0
    await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amountRupees: 100 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('requires authentication on all endpoints', async () => {
    const r1 = await request(app).post('/api/v1/commitments').send({});
    const r2 = await request(app).get('/api/v1/commitments');
    const r3 = await request(app)
      .post('/api/v1/commitments/00000000-0000-0000-0000-000000000001/cancel');

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('rejects commitment creation without sufficient simulated funds', async () => {
    const res = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        activityType: 'running',
        scheduledStartAt: hoursFromNowIso(4),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 1000,
        rulesAccepted: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Insufficient');
  });

  it('rejects invalid inputs (non-running, < ₹10 stake, unaccepted rules, past start, bad timezone)', async () => {
    const basePayload = {
      activityType: 'running',
      scheduledStartAt: hoursFromNowIso(4),
      timezone: 'Asia/Kolkata',
      plannedDurationMinutes: 30,
      stakeAmountPaise: 1000,
      rulesAccepted: true,
    };

    const invalidCases = [
      { ...basePayload, plannedDurationMinutes: undefined },
      { ...basePayload, plannedDistanceMeters: 5000 },
      { ...basePayload, plannedDurationMinutes: undefined, plannedDistanceMeters: 999 },
      { ...basePayload, plannedDurationMinutes: undefined, plannedDistanceMeters: 1000.5 },
      { ...basePayload, activityType: 'cycling' },
      { ...basePayload, stakeAmountPaise: 900 },
      { ...basePayload, rulesAccepted: false },
      { ...basePayload, timezone: 'Mars/Olympus' },
      { ...basePayload, scheduledStartAt: hoursFromNowIso(-1) },
    ];

    for (const payload of invalidCases) {
      const res = await request(app)
        .post('/api/v1/commitments')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(payload);
      expect(res.status).toBe(400);
    }
  });

  it('creates a running commitment, computes deadlines, and locks stake atomically', async () => {
    const startIso = hoursFromNowIso(5);
    const res = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: startIso,
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 40,
        stakeAmountPaise: 4000, // ₹40
        rulesAccepted: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isDuplicate).toBe(false);

    const { commitment, wallet } = res.body.data;
    createdCommitmentId = commitment.id;

    expect(commitment.status).toBe('pending');
    expect(commitment.activityType).toBe('running');
    expect(commitment.timezone).toBe('Asia/Kolkata');
    expect(commitment.plannedDurationSeconds).toBe(2400);
    expect(commitment.minimumDurationSeconds).toBe(1800); // 75% of 40 min
    expect(commitment.minimumDistanceMeters).toBe(1000);
    expect(commitment.stakeAmountPaise).toBe(4000);
    expect(commitment.rulesAcceptedAt).toBeTruthy();
    expect(commitment.activitySession.status).toBe('scheduled');

    const startMs = new Date(commitment.scheduledStartAt).getTime();
    const cancelMs = new Date(commitment.cancellationDeadlineAt).getTime();
    const latestMs = new Date(commitment.latestStartAt).getTime();
    expect(startMs - cancelMs).toBe(2 * 60 * 60 * 1000);
    expect(latestMs - startMs).toBe(20 * 60 * 1000);

    // ₹100 - ₹40 = ₹60 available, ₹40 locked
    expect(wallet.availableBalancePaise).toBe(6000);
    expect(wallet.lockedBalancePaise).toBe(4000);
  });

  it('is idempotent when creating a commitment with the same idempotencyKey', async () => {
    const key = `commit-idem-${RUN_ID}`;
    const payload = {
      activityType: 'running',
      scheduledStartAt: hoursFromNowIso(6),
      timezone: 'Asia/Kolkata',
      plannedDurationMinutes: 30,
      stakeAmountPaise: 1000,
      rulesAccepted: true,
      idempotencyKey: key,
    };

    const first = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    const second = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.isDuplicate).toBe(true);
    expect(second.body.data.commitment.id).toBe(first.body.data.commitment.id);
    // Balance only deducted once: ₹60 - ₹10 = ₹50 available, ₹50 locked
    expect(second.body.data.wallet.availableBalancePaise).toBe(5000);
    expect(second.body.data.wallet.lockedBalancePaise).toBe(5000);
  });

  it('prevents double-spend on concurrent commitment creation requests', async () => {
    // Runner A currently has ₹50 (5000 paise) available.
    // Two concurrent ₹40 commitments must not both succeed.
    const makePayload = () => ({
      activityType: 'running',
      scheduledStartAt: hoursFromNowIso(8),
      timezone: 'Asia/Kolkata',
      plannedDurationMinutes: 30,
      stakeAmountPaise: 4000,
      rulesAccepted: true,
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/commitments')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(makePayload()),
      request(app)
        .post('/api/v1/commitments')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(makePayload()),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 400]);

    const walletRes = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(walletRes.body.data.availableBalancePaise).toBe(1000); // ₹10 left
    expect(walletRes.body.data.lockedBalancePaise).toBe(9000);
  });

  it('lists and gets only the authenticated user commitments', async () => {
    const listA = await request(app)
      .get('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items.length).toBeGreaterThanOrEqual(3);

    const getOwn = await request(app)
      .get(`/api/v1/commitments/${createdCommitmentId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(getOwn.status).toBe(200);
    expect(getOwn.body.data.commitment.id).toBe(createdCommitmentId);

    // Runner B cannot access Runner A's commitment
    const getOther = await request(app)
      .get(`/api/v1/commitments/${createdCommitmentId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getOther.status).toBe(404);

    const cancelOther = await request(app)
      .post(`/api/v1/commitments/${createdCommitmentId}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cancelOther.status).toBe(404);
  });

  it('cancels before the 2-hour cutoff and is idempotent (cannot release funds twice)', async () => {
    const first = await request(app)
      .post(`/api/v1/commitments/${createdCommitmentId}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(first.status).toBe(200);
    expect(first.body.data.isDuplicate).toBe(false);
    expect(first.body.data.commitment.status).toBe('cancelled');
    expect(first.body.data.commitment.activitySession.status).toBe('cancelled');
    // ₹10 + ₹40 released = ₹50 available, ₹50 locked
    expect(first.body.data.wallet.availableBalancePaise).toBe(5000);
    expect(first.body.data.wallet.lockedBalancePaise).toBe(5000);

    // Duplicate concurrent/sequential cancellations must not release funds twice
    const [dup1, dup2] = await Promise.all([
      request(app)
        .post(`/api/v1/commitments/${createdCommitmentId}/cancel`)
        .set('Authorization', `Bearer ${tokenA}`),
      request(app)
        .post(`/api/v1/commitments/${createdCommitmentId}/cancel`)
        .set('Authorization', `Bearer ${tokenA}`),
    ]);

    expect(dup1.status).toBe(200);
    expect(dup1.body.data.isDuplicate).toBe(true);
    expect(dup2.status).toBe(200);
    expect(dup2.body.data.isDuplicate).toBe(true);
    expect(dup2.body.data.wallet.availableBalancePaise).toBe(5000);
    expect(dup2.body.data.wallet.lockedBalancePaise).toBe(5000);
  });

  it('creates commitment as locked if within 2 hours of start and blocks cancellation', async () => {
    const res = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: hoursFromNowIso(0.5), // 30 minutes from now (< 2h cutoff)
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 1000,
        rulesAccepted: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.commitment.status).toBe('locked');

    const cancelRes = await request(app)
      .post(`/api/v1/commitments/${res.body.data.commitment.id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(cancelRes.status).toBe(409);
  });

  it('locks due pending commitments at cutoff and rejects late cancellation', async () => {
    // Create a pending commitment 4 hours from now
    const createRes = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: hoursFromNowIso(4),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 1000,
        rulesAccepted: true,
      });

    expect(createRes.status).toBe(201);
    const commitmentId = createRes.body.data.commitment.id;
    expect(createRes.body.data.commitment.status).toBe('pending');

    // Simulate cutoff having passed in DB + run lockDueCommitments
    const due = await prisma.commitment.update({
      where: { id: commitmentId },
      data: { cancellationDeadlineAt: new Date(Date.now() - 1000) },
    });

    const lockedCount = await lockDueCommitments(new Date(), due.userId);
    expect(lockedCount).toBe(1);

    const fetched = await prisma.commitment.findUnique({
      where: { id: commitmentId },
    });
    expect(fetched?.status).toBe(CommitmentStatus.locked);

    const cancelRes = await request(app)
      .post(`/api/v1/commitments/${commitmentId}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelRes.status).toBe(409);
  });
});
