import request from 'supertest';
import { ActivityStatus, CommitmentStatus } from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { evaluateActivityOutcome } from '../src/modules/activities/activities.service';

const RUN_ID = Date.now();
const USER_A_EMAIL = `act-a+${RUN_ID}@pact-test.dev`;
const USER_B_EMAIL = `act-b+${RUN_ID}@pact-test.dev`;
const TEST_PASSWORD = 'TestPass123!';

function minutesFromNowIso(minutes: number): string {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

describe('Activities & GPS Sync API (integration)', () => {
  let tokenA: string;
  let tokenB: string;
  let activeCommitmentId: string;
  let activitySessionId: string;

  beforeAll(async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: USER_A_EMAIL, password: TEST_PASSWORD, name: 'GPS Runner A' });
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: USER_B_EMAIL, password: TEST_PASSWORD, name: 'GPS Runner B' });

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

    await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amountRupees: 200 });

    // Create a commitment starting 1 minute from now, then backdate scheduledStartAt
    // slightly into the past (within 20m grace window) to simulate active start window.
    const createRes = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: minutesFromNowIso(5),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 2000,
        rulesAccepted: true,
      });

    activeCommitmentId = createRes.body.data.commitment.id;
    activitySessionId = createRes.body.data.commitment.activitySession.id;

    // Move scheduledStartAt to 5 minutes ago (so now is inside 20-minute grace window)
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    await prisma.commitment.update({
      where: { id: activeCommitmentId },
      data: {
        scheduledStartAt: fiveMinAgo,
        latestStartAt: new Date(fiveMinAgo.getTime() + 20 * 60 * 1000),
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('requires authentication on all activity endpoints', async () => {
    const r1 = await request(app)
      .post('/api/v1/activities/start')
      .send({ commitmentId: activeCommitmentId });
    const r2 = await request(app)
      .post(`/api/v1/activities/${activitySessionId}/locations`)
      .send({ points: [] });
    const r3 = await request(app).get(`/api/v1/activities/${activitySessionId}`);

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('rejects starting a commitment before its scheduledStartAt', async () => {
    const futureCommit = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: minutesFromNowIso(30),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 1000,
        rulesAccepted: true,
      });

    const res = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ commitmentId: futureCommit.body.data.commitment.id });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('before its scheduled start');
  });

  it('rejects starting a commitment after the 20-minute grace window expires', async () => {
    const lateCommit = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        activityType: 'running',
        scheduledStartAt: minutesFromNowIso(10),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 30,
        stakeAmountPaise: 1000,
        rulesAccepted: true,
      });

    const lateId = lateCommit.body.data.commitment.id;
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
    await prisma.commitment.update({
      where: { id: lateId },
      data: {
        scheduledStartAt: thirtyMinAgo,
        latestStartAt: new Date(thirtyMinAgo.getTime() + 20 * 60 * 1000), // 10 min ago
      },
    });

    const res = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ commitmentId: lateId });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('grace window');
  });

  it('rejects starting or accessing another user commitment/activity', async () => {
    const startOther = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ commitmentId: activeCommitmentId });
    expect(startOther.status).toBe(404);

    const getOther = await request(app)
      .get(`/api/v1/activities/${activitySessionId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getOther.status).toBe(404);
  });

  it('starts a session within the grace window and handles idempotent retry', async () => {
    const first = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ commitmentId: activeCommitmentId });

    expect(first.status).toBe(201);
    expect(first.body.data.isDuplicate).toBe(false);
    expect(first.body.data.activitySession.id).toBe(activitySessionId);
    expect(first.body.data.activitySession.status).toBe(ActivityStatus.in_progress);
    expect(first.body.data.commitment.status).toBe(CommitmentStatus.locked);
    expect(first.body.data.nextSequenceNumber).toBe(0);

    const retry = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ commitmentId: activeCommitmentId });

    expect(retry.status).toBe(200);
    expect(retry.body.data.isDuplicate).toBe(true);
    expect(retry.body.data.nextSequenceNumber).toBe(0);
  });

  it('uploads GPS batches idempotently without duplicating points on retries or concurrency', async () => {
    const batch1 = [
      {
        sequenceNumber: 0,
        latitude: 12.9716,
        longitude: 77.5946,
        recordedAt: new Date(Date.now() - 20000).toISOString(),
        accuracyMeters: 5.2,
        speedMs: 2.7,
      },
      {
        sequenceNumber: 1,
        latitude: 12.9721,
        longitude: 77.5951,
        recordedAt: new Date(Date.now() - 10000).toISOString(),
        accuracyMeters: 4.8,
        speedMs: 2.9,
      },
    ];

    const upload1 = await request(app)
      .post(`/api/v1/activities/${activitySessionId}/locations`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ points: batch1 });

    expect(upload1.status).toBe(200);
    expect(upload1.body.data.acceptedSequenceNumbers).toEqual([0, 1]);
    expect(upload1.body.data.duplicateSequenceNumbers).toEqual([]);
    expect(upload1.body.data.totalPointsStored).toBe(2);

    // Retry overlapping batch (seq 1 duplicate + seq 2 new)
    const overlapping = [
      batch1[1],
      {
        sequenceNumber: 2,
        latitude: 12.9729,
        longitude: 77.5958,
        recordedAt: new Date().toISOString(),
        accuracyMeters: 6.0,
        speedMs: 3.1,
      },
    ];

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/activities/${activitySessionId}/locations`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ points: overlapping }),
      request(app)
        .post(`/api/v1/activities/${activitySessionId}/locations`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ points: overlapping }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.data.totalPointsStored).toBe(3);
    expect(r2.body.data.totalPointsStored).toBe(3);

    // Verify start retry now knows nextSequenceNumber is 3
    const startRetry = await request(app)
      .post('/api/v1/activities/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ commitmentId: activeCommitmentId });
    expect(startRetry.body.data.nextSequenceNumber).toBe(3);
  });

  it('rejects invalid GPS coordinates and enforces ownership on GPS upload', async () => {
    const badCoords = await request(app)
      .post(`/api/v1/activities/${activitySessionId}/locations`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        points: [
          {
            sequenceNumber: 99,
            latitude: 120, // invalid (> 90)
            longitude: 77.5,
            recordedAt: new Date().toISOString(),
          },
        ],
      });
    expect(badCoords.status).toBe(400);

    const otherUpload = await request(app)
      .post(`/api/v1/activities/${activitySessionId}/locations`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        points: [
          {
            sequenceNumber: 99,
            latitude: 12.97,
            longitude: 77.59,
            recordedAt: new Date().toISOString(),
          },
        ],
      });
    expect(otherUpload.status).toBe(404);
  });

  it('retrieves activity session with ordered GPS route and lastPoint', async () => {
    const res = await request(app)
      .get(`/api/v1/activities/${activitySessionId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pointCount).toBe(3);
    expect(res.body.data.gpsPoints.map((p: any) => p.sequenceNumber)).toEqual([
      0, 1, 2,
    ]);
    expect(res.body.data.lastPoint.sequenceNumber).toBe(2);
  });
});

describe('evaluateActivityOutcome (unit)', () => {
  const scheduledStartAt = new Date('2026-12-10T05:30:00.000Z');
  const latestStartAt = new Date('2026-12-10T05:50:00.000Z');

  it.each([
    [2499.99, 10, 'failed'],
    [2500, 10, 'successful'],
    [0, 1, 'interrupted'],
  ] as const)('evaluates a 2.5 km goal at %s metres with %s usable samples', (distanceMeters, validPointCount, outcome) => {
    const result = evaluateActivityOutcome({
      scheduledStartAt, latestStartAt, startedAt: scheduledStartAt,
      plannedDurationSeconds: null, plannedDistanceMeters: 2500,
      elapsedDurationSeconds: 600, distanceMeters, validPointCount,
      rejectedPointCount: 0, averageSpeedMs: distanceMeters / 600,
    });
    expect(result).toMatchObject({ outcome, minimumDistanceMeters: 2500, minimumDurationSeconds: 0 });
  });

  it('passes when started in grace window, >= 75% duration (walking/breaks allowed), and >= 1 km', () => {
    const res = evaluateActivityOutcome({
      startedAt: new Date('2026-12-10T05:45:00.000Z'),
      scheduledStartAt,
      latestStartAt,
      plannedDurationSeconds: 1800, // 30 min -> 1350s min
      elapsedDurationSeconds: 1350, // exact 75%, even at walking speed
      distanceMeters: 1000,
      validPointCount: 10,
      rejectedPointCount: 0,
      averageSpeedMs: 0.74,
    });

    expect(res.outcome).toBe('successful');
    expect(res.passedGraceWindow).toBe(true);
    expect(res.passedDuration).toBe(true);
    expect(res.passedDistance).toBe(true);
  });

  it('fails when elapsed duration is below 75%', () => {
    const res = evaluateActivityOutcome({
      startedAt: new Date('2026-12-10T05:35:00.000Z'),
      scheduledStartAt,
      latestStartAt,
      plannedDurationSeconds: 1800,
      elapsedDurationSeconds: 1349,
      distanceMeters: 1500,
      validPointCount: 10,
      rejectedPointCount: 0,
      averageSpeedMs: 1.11,
    });

    expect(res.outcome).toBe('failed');
    expect(res.passedDuration).toBe(false);
  });

  it('fails when valid GPS points exist but total distance is below 1 km', () => {
    const res = evaluateActivityOutcome({
      startedAt: new Date('2026-12-10T05:35:00.000Z'),
      scheduledStartAt,
      latestStartAt,
      plannedDurationSeconds: 1800,
      elapsedDurationSeconds: 1500,
      distanceMeters: 850,
      validPointCount: 8,
      rejectedPointCount: 0,
      averageSpeedMs: 0.57,
    });

    expect(res.outcome).toBe('failed');
    expect(res.passedDistance).toBe(false);
  });

  it('routes to interrupted (not failed) when duration >= 75% but usable GPS is missing', () => {
    const res = evaluateActivityOutcome({
      startedAt: new Date('2026-12-10T05:35:00.000Z'),
      scheduledStartAt,
      latestStartAt,
      plannedDurationSeconds: 1800,
      elapsedDurationSeconds: 1500,
      distanceMeters: 0,
      validPointCount: 1,
      rejectedPointCount: 5,
      averageSpeedMs: 0,
    });

    expect(res.outcome).toBe('interrupted');
    expect(res.insufficientGpsEvidence).toBe(true);
  });
});

describe('POST /api/v1/activities/:id/finish (integration)', () => {
  const FINISH_EMAIL = `act-finish+${RUN_ID}@pact-test.dev`;
  const OTHER_EMAIL = `act-finish-other+${RUN_ID}@pact-test.dev`;
  let token: string;
  let otherToken: string;

  async function createStartedSession(minutesAgoStarted: number, plannedMinutes = 20) {
    const createRes = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        activityType: 'running',
        scheduledStartAt: minutesFromNowIso(5),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: plannedMinutes,
        stakeAmountPaise: 2000,
        rulesAccepted: true,
      });

    const cId = createRes.body.data.commitment.id;
    const sId = createRes.body.data.commitment.activitySession.id;

    const scheduledAt = new Date(Date.now() - (minutesAgoStarted + 2) * 60 * 1000);
    await prisma.commitment.update({
      where: { id: cId },
      data: {
        status: CommitmentStatus.locked,
        scheduledStartAt: scheduledAt,
        latestStartAt: new Date(scheduledAt.getTime() + 20 * 60 * 1000),
      },
    });

    await prisma.activitySession.update({
      where: { id: sId },
      data: {
        status: ActivityStatus.in_progress,
        startedAt: new Date(Date.now() - minutesAgoStarted * 60 * 1000),
      },
    });

    return { commitmentId: cId, sessionId: sId };
  }

  beforeAll(async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: FINISH_EMAIL, password: TEST_PASSWORD, name: 'Finisher' });
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: OTHER_EMAIL, password: TEST_PASSWORD, name: 'Other' });

    const [l1, l2] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: FINISH_EMAIL, password: TEST_PASSWORD }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: OTHER_EMAIL, password: TEST_PASSWORD }),
    ]);

    token = l1.body.data.accessToken;
    otherToken = l2.body.data.accessToken;

    await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${token}`)
      .send({ amountRupees: 200 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('persists a distance goal through start, finish, retry and settlement', async () => {
    const auth = `Bearer ${token}`;
    const created = await request(app).post('/api/v1/commitments').set('Authorization', auth)
      .send({
        activityType: 'running', scheduledStartAt: minutesFromNowIso(5), timezone: 'Asia/Kolkata',
        plannedDistanceMeters: 2500, stakeAmountPaise: 1000, rulesAccepted: true,
      }).expect(201);
    const goal = {
      plannedDistanceMeters: 2500, plannedDurationSeconds: null,
      minimumDistanceMeters: 2500, minimumDurationSeconds: 0,
    };
    const { commitment } = created.body.data;
    expect(commitment).toMatchObject(goal);
    await prisma.commitment.update({
      where: { id: commitment.id }, data: { scheduledStartAt: new Date(Date.now() - 60000) },
    });
    const started = await request(app).post('/api/v1/activities/start').set('Authorization', auth)
      .send({ commitmentId: commitment.id }).expect(201);
    expect(started.body.data.commitment).toMatchObject(goal);
    const path = `/api/v1/activities/${started.body.data.activitySession.id}`;
    const finalPoints = [12.97, 12.99].map((latitude, sequenceNumber) => ({
      latitude, longitude: 77.59, sequenceNumber, recordedAt: new Date().toISOString(),
    }));
    // 2.22 km clears the original 1 km floor but falls short of this pact.
    for (const isDuplicate of [false, true]) {
      const finished = await request(app).post(path + '/finish').set('Authorization', auth)
        .send({ finalPoints }).expect(200);
      expect(finished.body.data).toMatchObject({
        isDuplicate, evaluation: { outcome: 'failed', minimumDistanceMeters: 2500 },
        settlement: { outcome: 'failed' },
      });
    }
    const details = await request(app).get(path).set('Authorization', auth).expect(200);
    expect(details.body.data.commitment).toMatchObject(goal);
  });

  it('requires auth and enforces ownership on finish', async () => {
    const { sessionId } = await createStartedSession(16, 20);

    const noAuth = await request(app).post(`/api/v1/activities/${sessionId}/finish`);
    expect(noAuth.status).toBe(401);

    const wrongUser = await request(app)
      .post(`/api/v1/activities/${sessionId}/finish`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(wrongUser.status).toBe(404);
  });

  it('finalizes a qualifying session with trailing finalPoints and is idempotent under concurrent calls', async () => {
    const { commitmentId, sessionId } = await createStartedSession(16, 20); // 16m >= 15m (75% of 20m)

    // Upload initial point
    await request(app)
      .post(`/api/v1/activities/${sessionId}/locations`)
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
        ],
      });

    // Send trailing ~1.11 km point with /finish concurrently
    const finishPayload = {
      finalPoints: [
        {
          sequenceNumber: 1,
          latitude: 12.9816, // ~1111 m north
          longitude: 77.5946,
          recordedAt: new Date().toISOString(),
          accuracyMeters: 5,
        },
      ],
    };

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/activities/${sessionId}/finish`)
        .set('Authorization', `Bearer ${token}`)
        .send(finishPayload),
      request(app)
        .post(`/api/v1/activities/${sessionId}/finish`)
        .set('Authorization', `Bearer ${token}`)
        .send(finishPayload),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const dupFlags = [r1.body.data.isDuplicate, r2.body.data.isDuplicate].sort();
    expect(dupFlags).toEqual([false, true]);

    expect(r1.body.data.activitySession.status).toBe(ActivityStatus.successful);
    expect(r1.body.data.commitment.status).toBe(CommitmentStatus.settled);
    expect(r1.body.data.evaluation.outcome).toBe('successful');
    expect(r1.body.data.settlement.outcome).toBe('successful');
    expect(r1.body.data.evaluation.distanceMeters).toBeGreaterThanOrEqual(1000);
    expect(r1.body.data.evaluation.elapsedDurationSeconds).toBeGreaterThanOrEqual(900);
    expect(r1.body.data.activitySession.finishedAt).toBe(
      r2.body.data.activitySession.finishedAt,
    );

    const dbCommit = await prisma.commitment.findUnique({ where: { id: commitmentId } });
    expect(dbCommit?.status).toBe(CommitmentStatus.settled);
    expect(dbCommit?.settledAt).not.toBeNull();
  });

  it('marks session failed when below 75% duration or below 1 km', async () => {
    const shortRun = await createStartedSession(5, 20); // 5m < 15m
    const resShort = await request(app)
      .post(`/api/v1/activities/${shortRun.sessionId}/finish`)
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
            latitude: 12.9816,
            longitude: 77.5946,
            recordedAt: new Date().toISOString(),
            accuracyMeters: 5,
          },
        ],
      });

    expect(resShort.status).toBe(200);
    expect(resShort.body.data.activitySession.status).toBe(ActivityStatus.failed);
    expect(resShort.body.data.commitment.status).toBe(CommitmentStatus.settled);
    expect(resShort.body.data.settlement.outcome).toBe('failed');
    expect(resShort.body.data.settlement.charityAllocation.amountPaise).toBe(2000);

    const shortDistanceRun = await createStartedSession(16, 20); // duration ok, < 1 km
    const resDist = await request(app)
      .post(`/api/v1/activities/${shortDistanceRun.sessionId}/finish`)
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
            latitude: 12.9736, // ~222 m
            longitude: 77.5946,
            recordedAt: new Date().toISOString(),
            accuracyMeters: 5,
          },
        ],
      });

    expect(resDist.status).toBe(200);
    expect(resDist.body.data.activitySession.status).toBe(ActivityStatus.failed);
    expect(resDist.body.data.evaluation.passedDuration).toBe(true);
    expect(resDist.body.data.evaluation.passedDistance).toBe(false);
  });

  it('routes to interrupted (not failed) when duration >= 75% but GPS evidence is missing', async () => {
    const { commitmentId, sessionId } = await createStartedSession(16, 20);

    const res = await request(app)
      .post(`/api/v1/activities/${sessionId}/finish`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.activitySession.status).toBe(ActivityStatus.interrupted);
    expect(res.body.data.evaluation.outcome).toBe('interrupted');
    expect(res.body.data.commitment.status).toBe(CommitmentStatus.locked);

    const dbCommit = await prisma.commitment.findUnique({ where: { id: commitmentId } });
    expect(dbCommit?.status).toBe(CommitmentStatus.locked);
  });
});
