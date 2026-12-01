import { Router, Request, Response, NextFunction } from 'express';
import { verifyToken } from '../../middleware/auth';
import { getUserCharitySummary } from './charity.service';

export const charityRouter = Router();

charityRouter.use(verifyToken);

/**
 * GET /api/v1/charity/summary
 * Returns the authenticated user's simulated charity allocation total and history.
 */
charityRouter.get(
  '/summary',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getUserCharitySummary(req.userId);
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
