import { Router, Request, Response, NextFunction } from 'express';
import { ReviewDecision } from '@prisma/client';
import { z } from 'zod';
import { verifyToken, requireAdmin } from '../../middleware/auth';
import {
  getAdminReviewEvidence,
  listAdminReviews,
  submitAdminDecision,
} from './admin.service';

export const adminRouter = Router();

// All admin endpoints require authenticated user with isAdmin=true
adminRouter.use(verifyToken, requireAdmin);

/**
 * GET /api/v1/admin/reviews
 * Lists technical interruption reports (defaults to pending).
 */
adminRouter.get(
  '/reviews',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = z
        .object({
          status: z
            .enum(['pending', 'approved', 'rejected', 'all'])
            .default('pending'),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .safeParse(req.query);

      if (!query.success) {
        return res
          .status(400)
          .json({ success: false, error: query.error.flatten() });
      }

      const data = await listAdminReviews(query.data);
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/v1/admin/reviews/:id
 * Returns full evidence (route, GPS points, timestamps, logs, user reason) for review.
 */
adminRouter.get(
  '/reviews/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid review report ID.' });
      }

      const data = await getAdminReviewEvidence(idParam.data);
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/admin/reviews/:id/decision
 * Approves or rejects a technical interruption report with a mandatory reason
 * and triggers exactly-once settlement.
 */
adminRouter.post(
  '/reviews/:id/decision',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid review report ID.' });
      }

      const body = z
        .object({
          decision: z.nativeEnum(ReviewDecision),
          decisionReason: z
            .string()
            .trim()
            .min(3, 'A decision reason (at least 3 characters) is required.')
            .max(1000),
        })
        .safeParse(req.body);

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const data = await submitAdminDecision({
        reportId: idParam.data,
        adminId: req.userId,
        decision: body.data.decision,
        decisionReason: body.data.decisionReason,
      });

      return res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
