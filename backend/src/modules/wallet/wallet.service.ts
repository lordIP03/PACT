import { LedgerEntryType, Prisma, PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { WalletSummary } from '@pact/shared';
import { prisma } from '../../config/prisma';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface LedgerEntrySummary {
  entryType: LedgerEntryType;
  amountPaise: number;
}

/**
 * Derives wallet balances strictly from immutable ledger entries.
 * Never store or edit a mutable balance column directly.
 */
export function calculateWalletSummary(
  entries: LedgerEntrySummary[],
): WalletSummary {
  let availableBalancePaise = 0;
  let lockedBalancePaise = 0;
  let totalReturnedPaise = 0;
  let totalForfeitedPaise = 0;
  let totalCharityAllocatedPaise = 0;

  for (const entry of entries) {
    switch (entry.entryType) {
      case LedgerEntryType.demo_topup:
        availableBalancePaise += entry.amountPaise;
        break;
      case LedgerEntryType.commitment_lock:
        availableBalancePaise -= entry.amountPaise;
        lockedBalancePaise += entry.amountPaise;
        break;
      case LedgerEntryType.commitment_return:
        lockedBalancePaise -= entry.amountPaise;
        availableBalancePaise += entry.amountPaise;
        totalReturnedPaise += entry.amountPaise;
        break;
      case LedgerEntryType.commitment_forfeiture:
        lockedBalancePaise -= entry.amountPaise;
        totalForfeitedPaise += entry.amountPaise;
        totalCharityAllocatedPaise += entry.amountPaise;
        break;
      case LedgerEntryType.cancellation_release:
        lockedBalancePaise -= entry.amountPaise;
        availableBalancePaise += entry.amountPaise;
        break;
    }
  }

  return {
    availableBalancePaise,
    lockedBalancePaise,
    totalReturnedPaise,
    totalForfeitedPaise,
    totalCharityAllocatedPaise,
  };
}

/**
 * Computes the user's current simulated wallet summary from their ledger.
 */
export async function getWalletBalance(
  userId: string,
  db: DbClient = prisma,
): Promise<WalletSummary> {
  const entries = await db.walletLedgerEntry.findMany({
    where: { userId },
    select: { entryType: true, amountPaise: true },
  });

  return calculateWalletSummary(entries);
}

export interface DemoTopupParams {
  userId: string;
  amountPaise: number;
  idempotencyKey?: string;
}

/**
 * Records a simulated demo top-up entry in the immutable wallet ledger.
 * Scopes idempotency keys per user and handles concurrent duplicate requests safely.
 */
export async function createDemoTopup({
  userId,
  amountPaise,
  idempotencyKey,
}: DemoTopupParams) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    const err = new Error('Top-up amount must be a positive integer in paise');
    (err as Error & { statusCode: number }).statusCode = 400;
    throw err;
  }

  const referenceId = idempotencyKey
    ? `demo-topup:${userId}:${idempotencyKey}`
    : `demo-topup:${userId}:${uuidv4()}`;

  const existing = await prisma.walletLedgerEntry.findUnique({
    where: { referenceId },
  });
  if (existing) {
    return { entry: existing, isDuplicate: true };
  }

  try {
    const entry = await prisma.walletLedgerEntry.create({
      data: {
        userId,
        entryType: LedgerEntryType.demo_topup,
        amountPaise,
        description: '[DEMO] Simulated funds added for testing. Not real money.',
        referenceId,
      },
    });
    return { entry, isDuplicate: false };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const concurrentExisting = await prisma.walletLedgerEntry.findUnique({
        where: { referenceId },
      });
      if (concurrentExisting) {
        return { entry: concurrentExisting, isDuplicate: true };
      }
    }
    throw err;
  }
}

/**
 * Returns paginated immutable ledger entries for the authenticated user.
 */
export async function getLedgerHistory(
  userId: string,
  page: number,
  pageSize: number,
) {
  const [items, total] = await Promise.all([
    prisma.walletLedgerEntry.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        entryType: true,
        amountPaise: true,
        description: true,
        referenceId: true,
        createdAt: true,
        commitmentId: true,
      },
    }),
    prisma.walletLedgerEntry.count({ where: { userId } }),
  ]);

  return { items, total, page, pageSize };
}
