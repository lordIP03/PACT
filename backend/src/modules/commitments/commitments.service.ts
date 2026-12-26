import {
  ActivityStatus,
  ActivityType,
  CommitmentStatus,
  LedgerEntryType,
  Prisma,
} from '@prisma/client';
import {
  COMMITMENT_RULES,
  calculateCancellationDeadline,
  calculateLatestStartAt,
  formatRunGoal,
  getRunRequirements,
  isValidIanaTimezone,
} from '@pact/shared';
import { prisma } from '../../config/prisma';
import { getWalletBalance } from '../wallet/wallet.service';
import { AppError } from '../../middleware/errorHandler';

function httpError(statusCode: number, message: string): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Transitions pending commitments whose 2-hour cancellation cutoff has passed
 * into the locked state. Safe to run repeatedly.
 */
export async function lockDueCommitments(
  now: Date = new Date(),
  userId?: string,
): Promise<number> {
  const result = await prisma.commitment.updateMany({
    where: {
      ...(userId ? { userId } : {}),
      status: CommitmentStatus.pending,
      cancellationDeadlineAt: { lte: now },
    },
    data: {
      status: CommitmentStatus.locked,
    },
  });

  return result.count;
}

export interface CreateCommitmentInput {
  userId: string;
  scheduledStartAt: Date;
  timezone: string;
  plannedDurationSeconds: number | null;
  plannedDistanceMeters?: number | null;
  stakeAmountPaise: number;
  rulesAccepted: boolean;
  idempotencyKey?: string;
  now?: Date;
}

/**
 * Creates a running commitment, validates stake & balance, computes deadlines,
 * and atomically locks the simulated stake in the wallet ledger.
 */
export async function createCommitment({
  userId,
  scheduledStartAt,
  timezone,
  plannedDurationSeconds,
  plannedDistanceMeters = null,
  stakeAmountPaise,
  rulesAccepted,
  idempotencyKey,
  now = new Date(),
}: CreateCommitmentInput) {
  if (!rulesAccepted) {
    throw httpError(400, 'You must accept the commitment rules before confirming.');
  }
  if (!isValidIanaTimezone(timezone)) {
    throw httpError(400, 'Invalid IANA timezone.');
  }
  if (Number.isNaN(scheduledStartAt.getTime()) || scheduledStartAt <= now) {
    throw httpError(400, 'scheduledStartAt must be a valid future timestamp.');
  }
  if (
    !Number.isInteger(stakeAmountPaise) ||
    stakeAmountPaise < COMMITMENT_RULES.MINIMUM_STAKE_PAISE
  ) {
    throw httpError(
      400,
      `Minimum stake is ${COMMITMENT_RULES.MINIMUM_STAKE_PAISE} paise (₹10).`,
    );
  }
  if ((plannedDurationSeconds == null) === (plannedDistanceMeters == null)) {
    throw httpError(400, 'Choose either minutes or distance for your run.');
  }
  if (plannedDurationSeconds != null && (!Number.isInteger(plannedDurationSeconds) ||
    plannedDurationSeconds < 60 || plannedDurationSeconds > COMMITMENT_RULES.MAXIMUM_DURATION_MINUTES * 60)) {
    throw httpError(400, 'Planned duration must be between 1 and 360 minutes.');
  }
  if (plannedDistanceMeters != null && (!Number.isInteger(plannedDistanceMeters) ||
    plannedDistanceMeters < COMMITMENT_RULES.MINIMUM_DISTANCE_METERS)) {
    throw httpError(400, 'Planned distance must be at least 1 km.');
  }

  const cancellationDeadlineAt = calculateCancellationDeadline(scheduledStartAt);
  const latestStartAt = calculateLatestStartAt(scheduledStartAt);
  const initialStatus =
    now >= cancellationDeadlineAt
      ? CommitmentStatus.locked
      : CommitmentStatus.pending;

  const customLockRef = idempotencyKey
    ? `commitment-lock:${userId}:${idempotencyKey}`
    : null;

  try {
    return await prisma.$transaction(async (tx) => {
      if (customLockRef) {
        const existingEntry = await tx.walletLedgerEntry.findUnique({
          where: { referenceId: customLockRef },
          select: { commitmentId: true },
        });
        if (existingEntry?.commitmentId) {
          const existingCommitment = await tx.commitment.findUnique({
            where: { id: existingEntry.commitmentId },
            include: { activitySession: true },
          });
          if (existingCommitment) {
            const wallet = await getWalletBalance(userId, tx);
            return {
              commitment: formatCommitment(existingCommitment),
              wallet,
              isDuplicate: true,
            };
          }
        }
      }

      // Row-level lock on user's wallet serializes concurrent commitment creations
      const walletRows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM wallets WHERE user_id = ${userId} FOR UPDATE
      `;
      if (walletRows.length === 0) {
        throw httpError(404, 'Wallet not found for user.');
      }

      const currentBalance = await getWalletBalance(userId, tx);
      if (currentBalance.availableBalancePaise < stakeAmountPaise) {
        throw httpError(
          400,
          'Insufficient available simulated funds for this stake.',
        );
      }

      const commitment = await tx.commitment.create({
        data: {
          userId,
          activityType: ActivityType.running,
          scheduledStartAt,
          timezone,
          plannedDurationSeconds,
          plannedDistanceMeters,
          stakeAmountPaise,
          cancellationDeadlineAt,
          latestStartAt,
          status: initialStatus,
          rulesAcceptedAt: now,
          activitySession: {
            create: {
              status: ActivityStatus.scheduled,
            },
          },
        },
        include: { activitySession: true },
      });

      await tx.walletLedgerEntry.create({
        data: {
          userId,
          commitmentId: commitment.id,
          entryType: LedgerEntryType.commitment_lock,
          amountPaise: stakeAmountPaise,
          description: `Simulated stake locked for running commitment (${formatRunGoal(commitment)})`,
          referenceId: customLockRef ?? `commitment-lock:${commitment.id}`,
        },
      });

      const wallet = await getWalletBalance(userId, tx);

      return {
        commitment: formatCommitment(commitment),
        wallet,
        isDuplicate: false,
      };
    },
    { maxWait: 10000, timeout: 15000 },
    );
  } catch (err) {
    if (
      customLockRef &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const existingEntry = await prisma.walletLedgerEntry.findUnique({
        where: { referenceId: customLockRef },
        select: { commitmentId: true },
      });
      if (existingEntry?.commitmentId) {
        const existingCommitment = await prisma.commitment.findUnique({
          where: { id: existingEntry.commitmentId },
          include: { activitySession: true },
        });
        if (existingCommitment) {
          const wallet = await getWalletBalance(userId);
          return {
            commitment: formatCommitment(existingCommitment),
            wallet,
            isDuplicate: true,
          };
        }
      }
    }
    throw err;
  }
}

/**
 * Lists commitments belonging to the authenticated user after syncing due locks.
 */
export async function listCommitments(
  userId: string,
  options: { status?: CommitmentStatus; page: number; pageSize: number },
) {
  await lockDueCommitments(new Date(), userId);

  const where: Prisma.CommitmentWhereInput = {
    userId,
    ...(options.status ? { status: options.status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.commitment.findMany({
      where,
      orderBy: { scheduledStartAt: 'desc' },
      skip: (options.page - 1) * options.pageSize,
      take: options.pageSize,
      include: { activitySession: true },
    }),
    prisma.commitment.count({ where }),
  ]);

  return {
    items: items.map(formatCommitment),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

/**
 * Fetches a single commitment owned by the authenticated user.
 */
export async function getCommitmentById(userId: string, commitmentId: string) {
  await lockDueCommitments(new Date(), userId);

  const commitment = await prisma.commitment.findFirst({
    where: { id: commitmentId, userId },
    include: { activitySession: true },
  });

  if (!commitment) {
    throw httpError(404, 'Commitment not found.');
  }

  return formatCommitment(commitment);
}

/**
 * Cancels a commitment before the 2-hour cutoff and releases its locked stake.
 * Idempotent: repeated cancellations on an already-cancelled commitment do not
 * release funds twice.
 */
export async function cancelCommitment(
  userId: string,
  commitmentId: string,
  now: Date = new Date(),
) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM wallets WHERE user_id = ${userId} FOR UPDATE
    `;

    const commitment = await tx.commitment.findFirst({
      where: { id: commitmentId, userId },
      include: { activitySession: true },
    });

    if (!commitment) {
      throw httpError(404, 'Commitment not found.');
    }

    if (commitment.status === CommitmentStatus.cancelled) {
      const wallet = await getWalletBalance(userId, tx);
      return {
        outcome: 'duplicate' as const,
        commitment: formatCommitment(commitment),
        wallet,
      };
    }

    if (commitment.status !== CommitmentStatus.pending) {
      return {
        outcome: 'not_cancellable' as const,
        status: commitment.status,
      };
    }

    if (now >= commitment.cancellationDeadlineAt) {
      await tx.commitment.update({
        where: { id: commitment.id },
        data: { status: CommitmentStatus.locked },
      });
      return {
        outcome: 'cutoff_passed' as const,
      };
    }

    const updated = await tx.commitment.update({
      where: { id: commitment.id },
      data: {
        status: CommitmentStatus.cancelled,
        activitySession: commitment.activitySession
          ? { update: { status: ActivityStatus.cancelled } }
          : undefined,
      },
      include: { activitySession: true },
    });

    await tx.walletLedgerEntry.create({
      data: {
        userId,
        commitmentId: commitment.id,
        entryType: LedgerEntryType.cancellation_release,
        amountPaise: commitment.stakeAmountPaise,
        description: 'Commitment cancelled before cutoff; simulated stake released.',
        referenceId: `cancellation-release:${commitment.id}`,
      },
    });

    const wallet = await getWalletBalance(userId, tx);

    return {
      outcome: 'cancelled' as const,
      commitment: formatCommitment(updated),
      wallet,
    };
  },
  { maxWait: 10000, timeout: 15000 },
  );

  if (result.outcome === 'cutoff_passed') {
    throw httpError(
      409,
      'Cancellation cutoff (2 hours before start) has passed; commitment is now locked.',
    );
  }

  if (result.outcome === 'not_cancellable') {
    throw httpError(
      409,
      `Commitment cannot be cancelled in status "${result.status}".`,
    );
  }

  return {
    isDuplicate: result.outcome === 'duplicate',
    commitment: result.commitment,
    wallet: result.wallet,
  };
}

function formatCommitment<
  T extends {
    plannedDurationSeconds: number | null;
    plannedDistanceMeters: number | null;
  },
>(commitment: T) {
  return {
    ...commitment,
    ...getRunRequirements(commitment),
  };
}
