import { prisma } from '../../config/prisma';
import { getWalletBalance } from '../wallet/wallet.service';

/**
 * Returns the authenticated user's simulated charity allocations and total.
 */
export async function getUserCharitySummary(userId: string) {
  const [wallet, allocations] = await Promise.all([
    getWalletBalance(userId),
    prisma.charityAllocation.findMany({
      where: {
        commitment: { userId },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        commitmentId: true,
        amountPaise: true,
        status: true,
        createdAt: true,
        settledAt: true,
      },
    }),
  ]);

  return {
    totalCharityAllocatedPaise: wallet.totalCharityAllocatedPaise,
    notice:
      '[DEMO] Charity allocations are simulated accounting records only. No real money is transferred.',
    allocations,
  };
}
