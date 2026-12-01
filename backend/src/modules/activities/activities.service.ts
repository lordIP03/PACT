import { ActivityStatus, CommitmentStatus } from '@prisma/client';
import {
  COMMITMENT_RULES,
  GpsBatchUploadResult,
  GpsSampleInput,
  calculateMinimumDurationSeconds,
} from '@pact/shared';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middleware/errorHandler';
import { calculateRouteDistance } from '../../utils/gpsDistance';
import {
  settleCommitmentInTx,
  SettlementResult,
} from '../settlement/settlement.service';

function httpError(statusCode: number, message: string): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Starts a running activity session linked to a commitment.
 * Enforces ownership, scheduled start boundary, 20-minute grace window,
 * and idempotent retries if already in_progress.
 */
export async function startActivitySession(
  userId: string,
  commitmentId: string,
  now: Date = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM commitments
      WHERE id = ${commitmentId} AND user_id = ${userId}
      FOR UPDATE
    `;

    if (locked.length === 0) {
      throw httpError(404, 'Commitment not found.');
    }

    const commitment = await tx.commitment.findUnique({
      where: { id: commitmentId },
      include: { activitySession: true },
    });

    if (!commitment || !commitment.activitySession) {
      throw httpError(404, 'Commitment or activity session not found.');
    }

    const session = commitment.activitySession;

    if (session.status === ActivityStatus.in_progress) {
      const maxSeq = await tx.gpsPoint.aggregate({
        where: { activitySessionId: session.id },
        _max: { sequenceNumber: true },
      });
      return {
        isDuplicate: true,
        activitySession: session,
        commitment: {
          ...commitment,
          minimumDurationSeconds: calculateMinimumDurationSeconds(
            commitment.plannedDurationSeconds,
          ),
          minimumDistanceMeters: COMMITMENT_RULES.MINIMUM_DISTANCE_METERS,
        },
        nextSequenceNumber: (maxSeq._max.sequenceNumber ?? -1) + 1,
      };
    }

    if (
      commitment.status !== CommitmentStatus.pending &&
      commitment.status !== CommitmentStatus.locked
    ) {
      throw httpError(
        409,
        `Cannot start activity for commitment in status "${commitment.status}".`,
      );
    }

    if (session.status !== ActivityStatus.scheduled) {
      throw httpError(
        409,
        `Activity session is already "${session.status}" and cannot be started.`,
      );
    }

    if (now < commitment.scheduledStartAt) {
      throw httpError(
        409,
        'Activity cannot be started before its scheduled start time.',
      );
    }

    if (now > commitment.latestStartAt) {
      throw httpError(
        409,
        'Start grace window (20 minutes after scheduled start) has expired.',
      );
    }

    const updatedCommitment =
      commitment.status === CommitmentStatus.pending &&
      now >= commitment.cancellationDeadlineAt
        ? await tx.commitment.update({
            where: { id: commitment.id },
            data: { status: CommitmentStatus.locked },
          })
        : commitment;

    const updatedSession = await tx.activitySession.update({
      where: { id: session.id },
      data: {
        status: ActivityStatus.in_progress,
        startedAt: now,
      },
    });

    return {
      isDuplicate: false,
      activitySession: updatedSession,
      commitment: {
        ...updatedCommitment,
        minimumDurationSeconds: calculateMinimumDurationSeconds(
          updatedCommitment.plannedDurationSeconds,
        ),
        minimumDistanceMeters: COMMITMENT_RULES.MINIMUM_DISTANCE_METERS,
      },
      nextSequenceNumber: 0,
    };
  });
}

/**
 * Ingests a batch of GPS samples idempotently.
 * Deduplicates both within the payload and against existing database rows
 * using the unique (activitySessionId, sequenceNumber) constraint.
 */
export async function ingestGpsBatch(
  userId: string,
  activitySessionId: string,
  points: GpsSampleInput[],
): Promise<GpsBatchUploadResult> {
  const session = await prisma.activitySession.findFirst({
    where: {
      id: activitySessionId,
      commitment: { userId },
    },
    select: { id: true, status: true },
  });

  if (!session) {
    throw httpError(404, 'Activity session not found.');
  }

  if (
    session.status !== ActivityStatus.in_progress &&
    session.status !== ActivityStatus.interrupted
  ) {
    throw httpError(
      409,
      `Cannot upload GPS points for activity in status "${session.status}".`,
    );
  }

  // Deduplicate within the batch itself, keeping first occurrence per sequenceNumber
  const uniqueMap = new Map<number, GpsSampleInput>();
  const duplicateSequenceNumbers: number[] = [];

  for (const point of points) {
    if (uniqueMap.has(point.sequenceNumber)) {
      duplicateSequenceNumbers.push(point.sequenceNumber);
    } else {
      uniqueMap.set(point.sequenceNumber, point);
    }
  }

  const incomingSeqs = Array.from(uniqueMap.keys());

  return prisma.$transaction(async (tx) => {
    const existingRows = await tx.gpsPoint.findMany({
      where: {
        activitySessionId,
        sequenceNumber: { in: incomingSeqs },
      },
      select: { sequenceNumber: true },
    });

    const existingSeqSet = new Set(existingRows.map((r) => r.sequenceNumber));
    const toInsert: GpsSampleInput[] = [];

    for (const seq of incomingSeqs) {
      if (existingSeqSet.has(seq)) {
        duplicateSequenceNumbers.push(seq);
      } else {
        const pt = uniqueMap.get(seq)!;
        toInsert.push(pt);
      }
    }

    if (toInsert.length > 0) {
      await tx.gpsPoint.createMany({
        data: toInsert.map((pt) => ({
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

    const totalPointsStored = await tx.gpsPoint.count({
      where: { activitySessionId },
    });

    return {
      activitySessionId,
      acceptedSequenceNumbers: toInsert.map((pt) => pt.sequenceNumber),
      duplicateSequenceNumbers: Array.from(new Set(duplicateSequenceNumbers)),
      totalPointsStored,
    };
  });
}

/**
 * Retrieves an activity session and its ordered GPS route for the owner.
 */
export async function getActivitySession(
  userId: string,
  activitySessionId: string,
) {
  const session = await prisma.activitySession.findFirst({
    where: {
      id: activitySessionId,
      commitment: { userId },
    },
    include: {
      commitment: true,
      technicalReport: true,
      gpsPoints: {
        orderBy: { sequenceNumber: 'asc' },
      },
    },
  });

  if (!session) {
    throw httpError(404, 'Activity session not found.');
  }

  const { gpsPoints, commitment, ...sessionFields } = session;

  return {
    activitySession: sessionFields,
    commitment: {
      ...commitment,
      minimumDurationSeconds: calculateMinimumDurationSeconds(
        commitment.plannedDurationSeconds,
      ),
      minimumDistanceMeters: COMMITMENT_RULES.MINIMUM_DISTANCE_METERS,
    },
    pointCount: gpsPoints.length,
    lastPoint: gpsPoints.length > 0 ? gpsPoints[gpsPoints.length - 1] : null,
    gpsPoints,
  };
}

export interface ActivityEvaluation {
  outcome: 'successful' | 'failed' | 'interrupted';
  passedGraceWindow: boolean;
  passedDuration: boolean;
  passedDistance: boolean;
  insufficientGpsEvidence: boolean;
  elapsedDurationSeconds: number;
  minimumDurationSeconds: number;
  distanceMeters: number;
  minimumDistanceMeters: number;
  averageSpeedMs: number;
  validPointCount: number;
  rejectedPointCount: number;
}

/**
 * Pure rule evaluation for finishing a running session.
 * Routes sessions that met duration (>=75%) but lack usable GPS (<2 valid points)
 * to `interrupted` rather than auto-forfeiting.
 */
export function evaluateActivityOutcome(params: {
  startedAt: Date;
  scheduledStartAt: Date;
  latestStartAt: Date;
  plannedDurationSeconds: number;
  elapsedDurationSeconds: number;
  distanceMeters: number;
  validPointCount: number;
  rejectedPointCount: number;
  averageSpeedMs: number;
}): ActivityEvaluation {
  const minimumDurationSeconds = calculateMinimumDurationSeconds(
    params.plannedDurationSeconds,
  );
  const minimumDistanceMeters = COMMITMENT_RULES.MINIMUM_DISTANCE_METERS;

  const passedGraceWindow =
    params.startedAt >= params.scheduledStartAt &&
    params.startedAt <= params.latestStartAt;
  const passedDuration =
    params.elapsedDurationSeconds >= minimumDurationSeconds;
  const insufficientGpsEvidence = params.validPointCount < 2;
  const passedDistance =
    !insufficientGpsEvidence && params.distanceMeters >= minimumDistanceMeters;

  let outcome: ActivityEvaluation['outcome'];
  if (!passedGraceWindow || !passedDuration) {
    outcome = 'failed';
  } else if (insufficientGpsEvidence) {
    outcome = 'interrupted';
  } else if (passedDistance) {
    outcome = 'successful';
  } else {
    outcome = 'failed';
  }

  return {
    outcome,
    passedGraceWindow,
    passedDuration,
    passedDistance,
    insufficientGpsEvidence,
    elapsedDurationSeconds: params.elapsedDurationSeconds,
    minimumDurationSeconds,
    distanceMeters: params.distanceMeters,
    minimumDistanceMeters,
    averageSpeedMs: params.averageSpeedMs,
    validPointCount: params.validPointCount,
    rejectedPointCount: params.rejectedPointCount,
  };
}

const FINALIZED_ACTIVITY_STATUSES = new Set<ActivityStatus>([
  ActivityStatus.completed,
  ActivityStatus.successful,
  ActivityStatus.failed,
  ActivityStatus.interrupted,
  ActivityStatus.under_review,
  ActivityStatus.approved,
  ActivityStatus.rejected,
]);

/**
 * Finalizes an active running session, optionally ingests any trailing unsynced
 * GPS samples, computes server-authoritative elapsed duration, distance, and
 * average speed, and records the activity/commitment outcome.
 * Idempotent: repeated calls return the existing finalized state without mutation.
 */
export async function finishActivitySession(
  userId: string,
  activitySessionId: string,
  finalPoints: GpsSampleInput[] = [],
  now: Date = new Date(),
) {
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
      include: { commitment: true },
    });

    if (!session) {
      throw httpError(404, 'Activity session not found.');
    }

    const commitment = session.commitment;

    if (FINALIZED_ACTIVITY_STATUSES.has(session.status)) {
      const gpsPoints = await tx.gpsPoint.findMany({
        where: { activitySessionId },
        orderBy: { sequenceNumber: 'asc' },
      });
      const dist = calculateRouteDistance(gpsPoints);
      const elapsed = session.elapsedDurationSeconds ?? 0;
      const avgSpeed = session.averageSpeedMs ?? 0;

      const evaluation = session.startedAt
        ? evaluateActivityOutcome({
            startedAt: session.startedAt,
            scheduledStartAt: commitment.scheduledStartAt,
            latestStartAt: commitment.latestStartAt,
            plannedDurationSeconds: commitment.plannedDurationSeconds,
            elapsedDurationSeconds: elapsed,
            distanceMeters: session.distanceMeters ?? dist.distanceMeters,
            validPointCount: dist.validPointCount,
            rejectedPointCount: dist.rejectedPointCount,
            averageSpeedMs: avgSpeed,
          })
        : null;

      let settlement: SettlementResult | null = null;
      if (commitment.settledAt !== null) {
        settlement = await settleCommitmentInTx(tx, {
          commitmentId: commitment.id,
          outcome:
            session.status === ActivityStatus.successful
              ? 'successful'
              : 'failed',
          now,
        });
      }

      return {
        isDuplicate: true,
        activitySession: session,
        commitment,
        evaluation,
        settlement,
      };
    }

    if (session.status !== ActivityStatus.in_progress || !session.startedAt) {
      throw httpError(
        409,
        `Activity session cannot be finished from status "${session.status}".`,
      );
    }

    // Ingest any remaining unsynchronized GPS samples idempotently
    if (finalPoints.length > 0) {
      const uniqueMap = new Map<number, GpsSampleInput>();
      for (const pt of finalPoints) {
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

    const elapsedDurationSeconds = Math.max(
      0,
      Math.floor((now.getTime() - session.startedAt.getTime()) / 1000),
    );
    const dist = calculateRouteDistance(gpsPoints);
    const averageSpeedMs =
      elapsedDurationSeconds > 0
        ? Math.round((dist.distanceMeters / elapsedDurationSeconds) * 100) / 100
        : 0;

    const evaluation = evaluateActivityOutcome({
      startedAt: session.startedAt,
      scheduledStartAt: commitment.scheduledStartAt,
      latestStartAt: commitment.latestStartAt,
      plannedDurationSeconds: commitment.plannedDurationSeconds,
      elapsedDurationSeconds,
      distanceMeters: dist.distanceMeters,
      validPointCount: dist.validPointCount,
      rejectedPointCount: dist.rejectedPointCount,
      averageSpeedMs,
    });

    const nextActivityStatus =
      evaluation.outcome === 'successful'
        ? ActivityStatus.successful
        : evaluation.outcome === 'interrupted'
          ? ActivityStatus.interrupted
          : ActivityStatus.failed;

    const updatedSession = await tx.activitySession.update({
      where: { id: activitySessionId },
      data: {
        finishedAt: now,
        elapsedDurationSeconds,
        distanceMeters: dist.distanceMeters,
        averageSpeedMs,
        status: nextActivityStatus,
        trackingStoppedAt:
          nextActivityStatus === ActivityStatus.interrupted ? now : null,
      },
    });

    const nextCommitmentStatus =
      evaluation.outcome === 'successful'
        ? CommitmentStatus.successful
        : evaluation.outcome === 'failed'
          ? CommitmentStatus.failed
          : commitment.status;

    let updatedCommitment =
      nextCommitmentStatus !== commitment.status
        ? await tx.commitment.update({
            where: { id: commitment.id },
            data: { status: nextCommitmentStatus },
          })
        : commitment;

    let settlement: SettlementResult | null = null;
    if (evaluation.outcome !== 'interrupted') {
      settlement = await settleCommitmentInTx(tx, {
        commitmentId: commitment.id,
        outcome: evaluation.outcome,
        now,
      });
      updatedCommitment = {
        ...updatedCommitment,
        status: CommitmentStatus.settled,
        settledAt: settlement.settledAt,
      };
    }

    return {
      isDuplicate: false,
      activitySession: updatedSession,
      commitment: updatedCommitment,
      evaluation,
      settlement,
    };
  },
  { maxWait: 10000, timeout: 15000 },
  );
}
