import { Router, Request, Response } from 'express';
import { prisma } from '../../config/prisma';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  let dbStatus: 'ok' | 'error' = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'error';
  }

  const status = dbStatus === 'ok' ? 'ok' : 'degraded';
  res.status(dbStatus === 'ok' ? 200 : 503).json({
    success: dbStatus === 'ok',
    data: {
      status,
      service: 'pact-backend',
      timestamp: new Date().toISOString(),
      version: '0.1.0',
      checks: { database: dbStatus },
    },
  });
});
