import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  ActivityStatus,
  CommitmentStatus,
  LedgerEntryType,
  ReviewDecision,
} from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import {
  settleCommitment,
  settleExpiredNoShowCommitments,
} from '../src/modules/settlement/settlement.service';

const RUN_ID = Date.now();
const RUNNER_EMAIL = `tech-runner+${RUN_ID}@pact-test.dev`;
const ADMIN_EMAIL = `tech-admin+${RUN_ID}@pact-test.dev`;
const PASSWORD = `Test!${randomUUID()}`;

describe('Technical Interruption & Admin Review (integration)', () => {
  let runnerToken: string;
  let runnerUserId: string;
  let adminToken: string;
  let adminUserId: string;

  async function createInProgressRun(stakePaise = 3000) {
    const cRes = await request(app)
      .post('/api/v1/commitments')
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({
        activityType: 'running',
        scheduledStartAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        timezone: 'Asia/Kolkata',
        plannedDurationMinutes: 20,
        stakeAmountPaise: stakePaise,
        rulesAccepted: true,
      });

    const commitmentId = cRes.body.data.commitment.id;
    const sessionId = cRes.body.data.commitment.activitySession.id;

    const scheduledAt = new Date(Date.now() - 18 * 60 * 1000);
    await prisma.commitment.update({
      where: { id: commitmentId },
      data: {
        status: CommitmentStatus.locked,
        scheduledStartAt: scheduledAt,
        latestStartAt: new Date(scheduledAt.getTime() + 20 * 60 * 1000),
      },
    });

    await prisma.activitySession.update({
      where: { id: sessionId },
      data: {
        status: ActivityStatus.in_progress,
        startedAt: new Date(Date.now() - 16 * 60 * 1000),
      },
    });

    return { commitmentId, sessionId };
  }

  beforeAll(async () => {
    const runnerReg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: RUNNER_EMAIL, password: PASSWORD, name: 'Tech Runner' });
    runnerUserId = runnerReg.body.data.user.id;

    const adminReg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: ADMIN_EMAIL, password: PASSWORD, name: 'Tech Admin' });
    adminUserId = adminReg.body.data.user.id;

    await prisma.user.update({
      where: { id: adminUserId },
      data: { isAdmin: true },
    });

    const [runnerLogin, adminLogin] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: RUNNER_EMAIL, password: PASSWORD }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: ADMIN_EMAIL, password: PASSWORD }),
    ]);

    runnerToken = runnerLogin.body.data.accessToken;
    adminToken = adminLogin.body.data.accessToken;

    await request(app)
      .post('/api/v1/wallet/demo-topups')
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({ amountRupees: 200 }); // 20,000 paise
  });

  afterAll(async () => {
    if (adminUserId) {
      await prisma.user.update({ where: { id: adminUserId }, data: { isAdmin: false } });
    }
    await prisma.$disconnect();
  });

  it('rejects ordinary users on all admin review endpoints with 403', async () => {
    const fakeReportId = '00000000-0000-0000-0000-000000000001';

    const [rList, rGet, rDec] = await Promise.all([
      request(app)
        .get('/api/v1/admin/reviews')
        .set('Authorization', `Bearer ${runnerToken}`),
      request(app)
        .get(`/api/v1/admin/reviews/${fakeReportId}`)
        .set('Authorization', `Bearer ${runnerToken}`),
      request(app)
        .post(`/api/v1/admin/reviews/${fakeReportId}/decision`)
        .set('Authorization', `Bearer ${runnerToken}`)
        .send({ decision: 'approved', decisionReason: 'Trying self approve' }),
    ]);

    expect(rList.status).toBe(403);
    expect(rGet.status).toBe(403);
    expect(rDec.status).toBe(403);
  });

  it('rejects technical issue reports submitted more than 24 hours after the incident', async () => {
    const { commitmentId, sessionId } = await createInProgressRun(1000);
    const twentyFiveHoursAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);

    await prisma.commitment.update({
      where: { id: commitmentId },
      data: {
        scheduledStartAt: twentyFiveHoursAgo,
        latestStartAt: twentyFiveHoursAgo,
      },
    });
    await prisma.activitySession.update({
      where: { id: sessionId },
      data: {
        status: ActivityStatus.interrupted,
        startedAt: twentyFiveHoursAgo,
        trackingStoppedAt: twentyFiveHoursAgo,
      },
    });

    const res = await request(app)
      .post(`/api/v1/activities/${sessionId}/report-issue`)
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({ reason: 'App crashed yesterday' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('24 hours');

    const retry = await request(app)
      .post(`/api/v1/activities/${sessionId}/report-issue`)
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({ reason: 'App crashed yesterday', trackingStoppedAt: new Date().toISOString() });
    expect(retry.status).toBe(400);
    expect(retry.body.error).toContain('24 hours');
  });

  it('moves session to under_review, holds stake, lets admin inspect evidence, and settles once on approval', async () => {
    const { commitmentId, sessionId } = await createInProgressRun(4000); // ₹40

    const reportRes = await request(app)
      .post(`/api/v1/activities/${sessionId}/report-issue`)
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({
        reason: 'Phone rebooted after 16 minutes while running outdoors.',
        appEvents: [
          {
            event: 'os_unexpected_termination',
            timestamp: new Date().toISOString(),
            detail: 'Recovered 2 unsynced points from SQLite',
          },
        ],
        trailingPoints: [
          {
            sequenceNumber: 0,
            latitude: 12.9716,
            longitude: 77.5946,
            recordedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
            accuracyMeters: 6,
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

    expect(reportRes.status).toBe(201);
    expect(reportRes.body.data.isDuplicate).toBe(false);
    expect(reportRes.body.data.activitySession.status).toBe(
      ActivityStatus.under_review,
    );
    const reportId = reportRes.body.data.report.id;

    // Duplicate report is idempotent
    const dupReportRes = await request(app)
      .post(`/api/v1/activities/${sessionId}/report-issue`)
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({ reason: 'Duplicate submit' });
    expect(dupReportRes.status).toBe(200);
    expect(dupReportRes.body.data.isDuplicate).toBe(true);

    // Pending review must NOT forfeit the stake automatically
    await expect(
      settleCommitment({ commitmentId, outcome: 'failed' }),
    ).rejects.toThrow(/under technical review/i);
    const afterGrace = new Date(Date.now() + 30 * 60 * 1000);
    expect(await settleExpiredNoShowCommitments(afterGrace, runnerUserId)).toBe(0);
    const pendingCommit = await prisma.commitment.findUnique({
      where: { id: commitmentId },
    });
    expect(pendingCommit?.settledAt).toBeNull();

    // Admin lists pending reviews and inspects full evidence
    const listRes = await request(app)
      .get('/api/v1/admin/reviews?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.some((r: any) => r.id === reportId)).toBe(true);

    const detailRes = await request(app)
      .get(`/api/v1/admin/reviews/${reportId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.gpsPointCount).toBe(2);
    expect(detailRes.body.data.lastGpsPoint.sequenceNumber).toBe(1);
    expect(detailRes.body.data.report.evidenceJson.appEvents).toHaveLength(1);

    // Admin decision requires a reason
    const missingReasonRes = await request(app)
      .post(`/api/v1/admin/reviews/${reportId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved', decisionReason: '' });
    expect(missingReasonRes.status).toBe(400);

    // Concurrent admin approval settles commitment exactly once and records audit trail
    const [dec1, dec2] = await Promise.all([
      request(app)
        .post(`/api/v1/admin/reviews/${reportId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          decision: ReviewDecision.approved,
          decisionReason: 'GPS trace confirms >1km and OS crash recovery.',
        }),
      request(app)
        .post(`/api/v1/admin/reviews/${reportId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          decision: ReviewDecision.approved,
          decisionReason: 'GPS trace confirms >1km and OS crash recovery.',
        }),
    ]);

    expect(dec1.status).toBe(200);
    expect(dec2.status).toBe(200);
    expect([dec1.body.data.isDuplicate, dec2.body.data.isDuplicate].sort()).toEqual([
      false,
      true,
    ]);

    // Attempting to flip decision afterward returns 409
    const flipRes = await request(app)
      .post(`/api/v1/admin/reviews/${reportId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: ReviewDecision.rejected,
        decisionReason: 'Attempting flip',
      });
    expect(flipRes.status).toBe(409);

    const [auditRow, returnEntries, walletRes] = await Promise.all([
      prisma.adminReview.findUnique({ where: { technicalIssueReportId: reportId } }),
      prisma.walletLedgerEntry.findMany({
        where: { commitmentId, entryType: LedgerEntryType.commitment_return },
      }),
      request(app)
        .get('/api/v1/wallet')
        .set('Authorization', `Bearer ${runnerToken}`),
    ]);

    expect(auditRow?.adminId).toBe(adminUserId);
    expect(auditRow?.decision).toBe(ReviewDecision.approved);
    expect(auditRow?.decisionReason).toContain('GPS trace confirms');
    expect(returnEntries).toHaveLength(1);
    expect(returnEntries[0].amountPaise).toBe(4000);
    // ₹200 topup - ₹10 (locked from expired test) = ₹190 available
    expect(walletRes.body.data.availableBalancePaise).toBe(19000);
  });

  it('forfeits 100% stake to charity once when admin rejects a review claim', async () => {
    const { commitmentId, sessionId } = await createInProgressRun(2500); // ₹25

    const reportRes = await request(app)
      .post(`/api/v1/activities/${sessionId}/report-issue`)
      .set('Authorization', `Bearer ${runnerToken}`)
      .send({ reason: 'Claiming GPS failure with zero evidence.' });
    const reportId = reportRes.body.data.report.id;

    const rejectRes = await request(app)
      .post(`/api/v1/admin/reviews/${reportId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: ReviewDecision.rejected,
        decisionReason: 'No GPS points or crash logs recorded after start.',
      });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.isDuplicate).toBe(false);
    expect(rejectRes.body.data.activitySession.status).toBe(
      ActivityStatus.rejected,
    );
    expect(rejectRes.body.data.settlement.outcome).toBe('failed');
    expect(rejectRes.body.data.settlement.charityAllocation.amountPaise).toBe(
      2500,
    );

    const [charity, updatedCommit] = await Promise.all([
      prisma.charityAllocation.findUnique({ where: { commitmentId } }),
      prisma.commitment.findUnique({ where: { id: commitmentId } }),
    ]);

    expect(charity?.amountPaise).toBe(2500);
    expect(updatedCommit?.status).toBe(CommitmentStatus.settled);
  });
});
