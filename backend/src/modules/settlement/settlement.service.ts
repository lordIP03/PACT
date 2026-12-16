import {
  ActivityStatus,
  CharityAllocation,
  CommitmentStatus,
  LedgerEntryType,
  Prisma,
  WalletLedgerEntry,
} from '@prisma/client';
import { WalletSummary } from '@pact/shared';
import { prisma } from '../../config/prisma';
import { getWalletBalance } from '../wallet/wallet.service';
import { AppError } from '../../middleware/errorHandler';

function httpError(statusCode: number, message: string): AppError {
  const err: AppError = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export type SettlementOutcome = 'successful' | 'failed';

export interface SettleCommitmentParams {
  commitmentId: string;
  outcome: SettlementOutcome;
  /** Set true only when invoked by an admin review rejection/approval decision */
  fromAdminReview?: boolean;
  now?: Date;
}

export interface SettlementResult {
  isDuplicate: boolean;
  outcome: SettlementOutcome;
  commitmentId: string;
  settledAt: Date;
  ledgerEntry: WalletLedgerEntry;
  charityAllocation: CharityAllocation | null;
  wallet: WalletSummary;
}

/**
 * Atomically settles a commitment inside an existing Prisma transaction.
 * Guarantees exactly-once settlement via row-level locks on Commitment + Wallet
 * and unique database constraints on WalletLedgerEntry.referenceId and
 * CharityAllocation.commitmentId.
 *
 * - Success: 100% of stake returned to user's available balance (no fee, no rewards).
 * - Failure: 100% of stake forfeited and 100% allocated to CharityAllocation.
 */
export async function settleCommitmentInTx(
  tx: Prisma.TransactionClient,
  {
    commitmentId,
    outcome,
    fromAdminReview = false,
    now = new Date(),
  }: SettleCommitmentParams,
): Promise<SettlementResult> {
  // Lock commitment row first to serialize concurrent settlement attempts
  const lockedCommitment = await tx.$queryRaw<{ id: string; user_id: string }[]>`
    SELECT id, user_id FROM commitments WHERE id = ${commitmentId} FOR UPDATE
  `;

  if (lockedCommitment.length === 0) {
    throw httpError(404, 'Commitment not found.');
  }

  const userId = lockedCommitment[0].user_id;

  // Lock wallet row to serialize balance/ledger reads & writes for this user
  await tx.$queryRaw`
    SELECT id FROM wallets WHERE user_id = ${userId} FOR UPDATE
  `;

  const commitment = await tx.commitment.findUnique({
    where: { id: commitmentId },
    include: {
      activitySession: {
        include: { technicalReport: true },
      },
      charityAllocation: true,
    },
  });

  if (!commitment) {
    throw httpError(404, 'Commitment not found.');
  }

  const referenceId = `commitment-settlement:${commitment.id}`;

  // Idempotency check: if already settled, return the original settlement record
  if (
    commitment.status === CommitmentStatus.settled ||
    commitment.settledAt !== null
  ) {
    const existingEntry = await tx.walletLedgerEntry.findUnique({
      where: { referenceId },
    });

    if (!existingEntry) {
      throw httpError(
        409,
        'Commitment is marked settled but settlement ledger entry is missing.',
      );
    }

    const existingOutcome: SettlementOutcome =
      existingEntry.entryType === LedgerEntryType.commitment_return
        ? 'successful'
        : 'failed';

    const wallet = await getWalletBalance(userId, tx);

    return {
      isDuplicate: true,
      outcome: existingOutcome,
      commitmentId: commitment.id,
      settledAt: commitment.settledAt ?? existingEntry.createdAt,
      ledgerEntry: existingEntry,
      charityAllocation: commitment.charityAllocation,
      wallet,
    };
  }

  if (commitment.status === CommitmentStatus.cancelled) {
    throw httpError(409, 'Cancelled commitment cannot be settled.');
  }

  const session = commitment.activitySession;
  if (
    !fromAdminReview &&
    session &&
    (session.status === ActivityStatus.interrupted ||
      session.status === ActivityStatus.under_review ||
      session.technicalReport?.reviewStatus === 'pending')
  ) {
    throw httpError(
      409,
      'Commitment is interrupted or under technical review and cannot be settled automatically.',
    );
  }

  let ledgerEntry: WalletLedgerEntry;
  let charityAllocation: CharityAllocation | null = null;

  if (outcome === 'successful') {
    ledgerEntry = await tx.walletLedgerEntry.create({
      data: {
        userId,
        commitmentId: commitment.id,
        entryType: LedgerEntryType.commitment_return,
        amountPaise: commitment.stakeAmountPaise,
        description:
          'Commitment completed successfully; 100% simulated stake returned.',
        referenceId,
      },
    });
  } else {
    ledgerEntry = await tx.walletLedgerEntry.create({
      data: {
        userId,
        commitmentId: commitment.id,
        entryType: LedgerEntryType.commitment_forfeiture,
        amountPaise: commitment.stakeAmountPaise,
        description:
          'Commitment failed; 100% simulated stake forfeited and allocated to charity.',
        referenceId,
      },
    });

    charityAllocation = await tx.charityAllocation.create({
      data: {
        commitmentId: commitment.id,
        amountPaise: commitment.stakeAmountPaise,
        status: 'allocated',
      },
    });
  }

  const updatedCommitment = await tx.commitment.update({
    where: { id: commitment.id },
    data: {
      status: CommitmentStatus.settled,
      settledAt: now,
    },
  });

  const wallet = await getWalletBalance(userId, tx);

  return {
    isDuplicate: false,
    outcome,
    commitmentId: updatedCommitment.id,
    settledAt: updatedCommitment.settledAt ?? now,
    ledgerEntry,
    charityAllocation,
    wallet,
  };
}

/**
 * Standalone entry point for settling a commitment atomically.
 * Concurrent calls serialize via FOR UPDATE locks; duplicate calls return isDuplicate=true.
 */
export async function settleCommitment(
  params: SettleCommitmentParams,
): Promise<SettlementResult> {
  return prisma.$transaction((tx) => settleCommitmentInTx(tx, params), {
    maxWait: 10000,
    timeout: 15000,
  });
}

/**
 * Finds locked/pending commitments whose 20-minute start grace window has expired
 * without the user ever starting the session, marks them failed, and forfeits
 * 100% of the stake to CharityAllocation atomically.
 */
export async function settleExpiredNoShowCommitments(
  now: Date = new Date(),
  userId?: string,
): Promise<number> {
  const candidates = await prisma.commitment.findMany({
    where: {
      userId,
      status: { in: [CommitmentStatus.pending, CommitmentStatus.locked] },
      settledAt: null,
      latestStartAt: { lt: now },
      activitySession: {
        status: ActivityStatus.scheduled,
        technicalReport: null,
      },
    },
    orderBy: [{ latestStartAt: 'asc' }, { id: 'asc' }],
    take: 50,
    select: { id: true },
  });

  let settledCount = 0;

  for (const candidate of candidates) {
    const settled = await prisma.$transaction(async (tx) => {
      // A start, report, or another job may have won the race after discovery.
      // Acquire the same locks as finish/report before checking the state again.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT c.id FROM commitments c
        JOIN activity_sessions a ON a.commitment_id = c.id
        WHERE c.id = ${candidate.id}
        FOR UPDATE SKIP LOCKED
      `;
      if (!locked.length) return false;

      const fresh = await tx.commitment.findUnique({
        where: { id: candidate.id },
        include: { activitySession: { include: { technicalReport: true } } },
      });

      if (
        !fresh ||
        (fresh.status !== CommitmentStatus.locked && fresh.status !== CommitmentStatus.pending) ||
        fresh.latestStartAt >= now ||
        fresh.settledAt !== null ||
        !fresh.activitySession ||
        fresh.activitySession.status !== ActivityStatus.scheduled ||
        fresh.activitySession.technicalReport !== null
      ) {
        return false;
      }

      await tx.activitySession.update({
        where: { id: fresh.activitySession.id },
        data: {
          status: ActivityStatus.failed,
          finishedAt: now,
        },
      });

      const res = await settleCommitmentInTx(tx, {
        commitmentId: fresh.id,
        outcome: 'failed',
        now,
      });

      return !res.isDuplicate;
    }, { maxWait: 10000, timeout: 15000 });
    if (settled) settledCount += 1;
  }

  return settledCount;
}
