import { ActivityStatus, CommitmentStatus, Prisma } from '@prisma/client';
import { GpsSampleInput } from '@pact/shared';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middleware/errorHandler';
import { calculateRouteDistance } from '../../utils/gpsDistance';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function httpError(statusCode: number, message: string): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export interface AppLifecycleEvent {
  event: string;
  timestamp: string;
  detail?: string;
}

export interface ReportTechnicalIssueParams {
  userId: string;
  activitySessionId: string;
  reason: string;
  trackingStoppedAt?: Date;
  appEvents?: AppLifecycleEvent[];
  trailingPoints?: GpsSampleInput[];
  now?: Date;
}

/**
 * Accepts a user technical interruption report within 24 hours, ingests any
 * trailing GPS points, preserves diagnostic evidence, and moves the activity
 * to `under_review` without forfeiting the locked stake.
 */
export async function reportTechnicalIssue({
  userId,
  activitySessionId,
  reason,
  trackingStoppedAt,
  appEvents = [],
  trailingPoints = [],
  now = new Date(),
}: ReportTechnicalIssueParams) {
  return prisma.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT c.id
        FROM commitments c
        INNER JOIN activity_sessions a ON a.commitment_id = c.id
        WHERE a.id = ${activitySessionId} AND c.user_id = ${userId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw httpError(404, 'Activity session not found.');
      }

      const session = await tx.activitySession.findUnique({
        where: { id: activitySessionId },
        include: {
          commitment: true,
          technicalReport: true,
        },
      });

      if (!session) {
        throw httpError(404, 'Activity session not found.');
      }

      const commitment = session.commitment;

      // Idempotent if already reported
      if (session.technicalReport) {
        return {
          isDuplicate: true,
          report: session.technicalReport,
          activitySession: session,
          commitment,
        };
      }

      if (
        commitment.status === CommitmentStatus.cancelled ||
        commitment.settledAt !== null
      ) {
        throw httpError(
          409,
          'Cannot report a technical interruption on a cancelled or already settled commitment.',
        );
      }

      const reportableStatuses = new Set<ActivityStatus>([
        ActivityStatus.in_progress,
        ActivityStatus.interrupted,
        ActivityStatus.scheduled,
      ]);

      if (!reportableStatuses.has(session.status)) {
        throw httpError(
          409,
          `Technical interruption cannot be reported in activity status "${session.status}".`,
        );
      }

      if (
        session.status === ActivityStatus.scheduled &&
        now < commitment.scheduledStartAt
      ) {
        throw httpError(
          409,
          'Cannot report an activity interruption before the scheduled start time.',
        );
      }

      // A client timestamp cannot move an already recorded incident forward.
      const recordedStop = session.trackingStoppedAt ?? session.finishedAt;
      if (!recordedStop && trackingStoppedAt && trackingStoppedAt > now) {
        throw httpError(400, 'Tracking cannot stop in the future.');
      }
      const referenceTime =
        recordedStop ??
        trackingStoppedAt ??
        session.startedAt ??
        commitment.latestStartAt;

      if (now.getTime() - referenceTime.getTime() > TWENTY_FOUR_HOURS_MS) {
        throw httpError(
          400,
          'Technical interruption must be reported within 24 hours of the incident.',
        );
      }

      // Ingest any remaining locally buffered GPS points
      if (trailingPoints.length > 0) {
        const uniqueMap = new Map<number, GpsSampleInput>();
        for (const pt of trailingPoints) {
          if (!uniqueMap.has(pt.sequenceNumber)) {
            uniqueMap.set(pt.sequenceNumber, pt);
          }
        }
        await tx.gpsPoint.createMany({
          data: Array.from(uniqueMap.values()).map((pt) => ({
            activitySessionId,
            sequenceNumber: pt.sequenceNumber,
            latitude: pt.latitude,
            longitude: pt.longitude,
            recordedAt: new Date(pt.recordedAt),
            accuracyMeters: pt.accuracyMeters ?? null,
            speedMs: pt.speedMs ?? null,
          })),
          skipDuplicates: true,
        });
      }

      const gpsPoints = await tx.gpsPoint.findMany({
        where: { activitySessionId },
        orderBy: { sequenceNumber: 'asc' },
      });

      const lastPoint =
        gpsPoints.length > 0 ? gpsPoints[gpsPoints.length - 1] : null;
      const effectiveStoppedAt = recordedStop ?? trackingStoppedAt ?? now;

      const elapsedBeforeInterruption = session.startedAt
        ? Math.max(
            0,
            Math.floor(
              (effectiveStoppedAt.getTime() - session.startedAt.getTime()) /
                1000,
            ),
          )
        : (session.elapsedDurationSeconds ?? 0);

      const dist = calculateRouteDistance(gpsPoints);
      const distanceBeforeInterruption =
        gpsPoints.length > 0
          ? dist.distanceMeters
          : (session.distanceMeters ?? 0);

      const evidencePayload: Prisma.InputJsonValue = {
        startedAt: session.startedAt ? session.startedAt.toISOString() : null,
        trackingStoppedAt: effectiveStoppedAt.toISOString(),
        elapsedDurationSecondsBeforeInterruption: elapsedBeforeInterruption,
        distanceMetersBeforeInterruption: distanceBeforeInterruption,
        totalGpsPoints: gpsPoints.length,
        validGpsPoints: dist.validPointCount,
        rejectedGpsPoints: dist.rejectedPointCount,
        lastRecordedPoint: lastPoint
          ? {
              sequenceNumber: lastPoint.sequenceNumber,
              latitude: lastPoint.latitude,
              longitude: lastPoint.longitude,
              recordedAt: lastPoint.recordedAt.toISOString(),
              accuracyMeters: lastPoint.accuracyMeters,
            }
          : null,
        appEvents: appEvents.map((ev) => ({
          event: ev.event,
          timestamp: ev.timestamp,
          ...(ev.detail ? { detail: ev.detail } : {}),
        })),
      };

      const updatedSession = await tx.activitySession.update({
        where: { id: activitySessionId },
        data: {
          status: ActivityStatus.under_review,
          trackingStoppedAt: effectiveStoppedAt,
          elapsedDurationSeconds: elapsedBeforeInterruption,
          distanceMeters: distanceBeforeInterruption,
        },
      });

      const report = await tx.technicalIssueReport.create({
        data: {
          activitySessionId,
          userId,
          reportedAt: now,
          reason,
          evidenceJson: evidencePayload,
          reviewStatus: 'pending',
        },
      });

      return {
        isDuplicate: false,
        report,
        activitySession: updatedSession,
        commitment,
      };
    },
    { maxWait: 10000, timeout: 15000 },
  );
}
