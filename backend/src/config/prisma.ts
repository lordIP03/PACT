import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

// Singleton Prisma client — reused across the app
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: [
      { level: 'query', emit: 'event' },
      { level: 'error', emit: 'stdout' },
      { level: 'warn', emit: 'stdout' },
    ],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;

  // Log slow queries in development
  (prisma as any).$on('query', (e: any) => {
    if (e.duration > 200) {
      logger.warn({ msg: 'Slow query', duration: e.duration, query: e.query });
    }
  });
}
