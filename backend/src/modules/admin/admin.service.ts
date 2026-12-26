import { ActivityStatus, Prisma, ReviewDecision } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middleware/errorHandler';
import { settleCommitmentInTx } from '../settlement/settlement.service';

function httpError(statusCode: number, message: string): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export type ReviewStatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

/**
 * Lists technical interruption reports for internal admin reviewers.
 */
export async function listAdminReviews(options: {
  status: ReviewStatusFilter;
  page: number;
  pageSize: number;
}) {
  const where: Prisma.TechnicalIssueReportWhereInput =
    options.status === 'all' ? {} : { reviewStatus: options.status };

  const [items, total] = await Promise.all([
    prisma.technicalIssueReport.findMany({
      where,
      orderBy: { reportedAt: 'desc' },
      skip: (options.page - 1) * options.pageSize,
      take: options.pageSize,
      include: {
        user: {
          select: { id: true, email: true, name: true },
        },
        activitySession: {
          include: {
            commitment: {
              select: {
                id: true,
                activityType: true,
                scheduledStartAt: true,
                timezone: true,
                plannedDurationSeconds: true,
                plannedDistanceMeters: true,
                stakeAmountPaise: true,
                status: true,
                settledAt: true,
              },
            },
          },
        },
        adminReview: {
          include: {
            admin: { select: { id: true, email: true, name: true } },
          },
        },
      },
    }),
    prisma.technicalIssueReport.count({ where }),
  ]);

  return {
    items,
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

/**
 * Loads full review evidence for a single technical interruption report,
 * including GPS route samples, metrics, timestamps, logs, and audit review.
 */
export async function getAdminReviewEvidence(reportId: string) {
  const report = await prisma.technicalIssueReport.findUnique({
    where: { id: reportId },
    include: {
      user: {
        select: { id: true, email: true, name: true, createdAt: true },
      },
      activitySession: {
        include: {
          commitment: true,
          gpsPoints: {
            orderBy: { sequenceNumber: 'asc' },
          },
        },
      },
      adminReview: {
        include: {
          admin: { select: { id: true, email: true, name: true } },
        },
      },
    },
  });

  if (!report) {
    throw httpError(404, 'Technical review report not found.');
  }

  const gpsPoints = report.activitySession.gpsPoints;
  const lastGpsPoint =
    gpsPoints.length > 0 ? gpsPoints[gpsPoints.length - 1] : null;

  return {
    report,
    gpsPointCount: gpsPoints.length,
    lastGpsPoint,
  };
}

export interface SubmitAdminDecisionParams {
  reportId: string;
  adminId: string;
  decision: ReviewDecision;
  decisionReason: string;
  now?: Date;
}

/**
 * Records an auditable admin decision (approved / rejected with mandatory reason)
 * and settles the commitment exactly once.
 */
export async function submitAdminDecision({
  reportId,
  adminId,
  decision,
  decisionReason,
  now = new Date(),
}: SubmitAdminDecisionParams) {
  return prisma.$transaction(
    async (tx) => {
      // Lock commitment first to keep global lock order (commitments -> wallets)
      const locked = await tx.$queryRaw<{ commitment_id: string }[]>`
        SELECT c.id AS commitment_id
        FROM technical_issue_reports r
        INNER JOIN activity_sessions a ON a.id = r.activity_session_id
        INNER JOIN commitments c ON c.id = a.commitment_id
        WHERE r.id = ${reportId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw httpError(404, 'Technical review report not found.');
      }

      const report = await tx.technicalIssueReport.findUnique({
        where: { id: reportId },
        include: {
          activitySession: { include: { commitment: true } },
          adminReview: true,
        },
      });

      if (!report) {
        throw httpError(404, 'Technical review report not found.');
      }

      // Idempotency / duplicate-decision guard
      if (report.adminReview) {
        if (report.adminReview.decision !== decision) {
          throw httpError(
            409,
            `Report was already ${report.adminReview.decision} and cannot be changed.`,
          );
        }

        const settlement = await settleCommitmentInTx(tx, {
          commitmentId: report.activitySession.commitmentId,
          outcome:
            report.adminReview.decision === ReviewDecision.approved
              ? 'successful'
              : 'failed',
          fromAdminReview: true,
          now,
        });

        return {
          isDuplicate: true,
          report,
          adminReview: report.adminReview,
          activitySession: report.activitySession,
          settlement,
        };
      }

      const adminReview = await tx.adminReview.create({
        data: {
          technicalIssueReportId: report.id,
          adminId,
          decision,
          decisionReason,
          reviewedAt: now,
        },
        include: {
          admin: { select: { id: true, email: true, name: true } },
        },
      });

      const updatedReport = await tx.technicalIssueReport.update({
        where: { id: report.id },
        data: { reviewStatus: decision },
      });

      const updatedSession = await tx.activitySession.update({
        where: { id: report.activitySessionId },
        data: {
          status:
            decision === ReviewDecision.approved
              ? ActivityStatus.approved
              : ActivityStatus.rejected,
        },
      });

      const settlement = await settleCommitmentInTx(tx, {
        commitmentId: report.activitySession.commitmentId,
        outcome: decision === ReviewDecision.approved ? 'successful' : 'failed',
        fromAdminReview: true,
        now,
      });

      return {
        isDuplicate: false,
        report: updatedReport,
        adminReview,
        activitySession: updatedSession,
        settlement,
      };
    },
    { maxWait: 10000, timeout: 15000 },
  );
}
