import { Router, Request, Response } from 'express';
import { prisma } from '../../config/prisma';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  let dbStatus: 'ok' | 'error' = 'ok';
  try {
    await prisma.$queryRaw`SELECT planned_duration_seconds, planned_distance_meters FROM commitments LIMIT 0`;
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
      runGoals: ['minutes', 'distance'],
      checks: { database: dbStatus },
    },
  });
});
