import { Router, Request, Response, NextFunction } from 'express';
import { CommitmentStatus } from '@prisma/client';
import { z } from 'zod';
import { COMMITMENT_RULES, MAX_STORED_INT } from '@pact/shared';
import { verifyToken } from '../../middleware/auth';
import {
  cancelCommitment,
  createCommitment,
  getCommitmentById,
  listCommitments,
} from './commitments.service';

export const commitmentsRouter = Router();

commitmentsRouter.use(verifyToken);

const createCommitmentSchema = z.object({
  activityType: z.literal('running', {
    errorMap: () => ({
      message: 'Only "running" commitments are supported in the MVP.',
    }),
  }),
  scheduledStartAt: z
    .string()
    .datetime({ offset: true, message: 'scheduledStartAt must be an ISO 8601 timestamp with timezone/Z' }),
  timezone: z.string().trim().min(1).max(64),
  plannedDurationMinutes: z
    .number()
    .int('plannedDurationMinutes must be an integer')
    .min(1, 'Minimum planned duration is 1 minute')
    .max(COMMITMENT_RULES.MAXIMUM_DURATION_MINUTES)
    .optional(),
  plannedDistanceMeters: z.number().int().min(COMMITMENT_RULES.MINIMUM_DISTANCE_METERS)
    .max(MAX_STORED_INT).optional(),
  stakeAmountPaise: z
    .number()
    .int('stakeAmountPaise must be an integer in paise')
    .max(MAX_STORED_INT)
    .min(
      COMMITMENT_RULES.MINIMUM_STAKE_PAISE,
      `Minimum stake is ${COMMITMENT_RULES.MINIMUM_STAKE_PAISE} paise (₹10)`,
    ),
  rulesAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'You must explicitly accept the commitment rules.',
    }),
  }),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

/**
 * POST /api/v1/commitments
 * Creates a running commitment and locks the simulated stake in the ledger.
 */
commitmentsRouter.post(
  '/',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = createCommitmentSchema.safeParse(req.body);
      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const headerKey = req.header('idempotency-key');
      const resolvedKey =
        body.data.idempotencyKey ??
        (headerKey && headerKey.trim().length > 0
          ? headerKey.trim().slice(0, 128)
          : undefined);

      const result = await createCommitment({
        userId: req.userId,
        scheduledStartAt: new Date(body.data.scheduledStartAt),
        timezone: body.data.timezone,
        plannedDurationSeconds: body.data.plannedDurationMinutes === undefined
          ? null : body.data.plannedDurationMinutes * 60,
        plannedDistanceMeters: body.data.plannedDistanceMeters,
        stakeAmountPaise: body.data.stakeAmountPaise,
        rulesAccepted: body.data.rulesAccepted,
        idempotencyKey: resolvedKey,
      });

      return res.status(result.isDuplicate ? 200 : 201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/v1/commitments
 * Lists the authenticated user's commitments.
 */
commitmentsRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = z
        .object({
          status: z.nativeEnum(CommitmentStatus).optional(),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .safeParse(req.query);

      if (!query.success) {
        return res
          .status(400)
          .json({ success: false, error: query.error.flatten() });
      }

      const data = await listCommitments(req.userId, query.data);
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * GET /api/v1/commitments/:id
 * Returns a single commitment belonging to the authenticated user.
 */
commitmentsRouter.get(
  '/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid commitment ID.' });
      }

      const commitment = await getCommitmentById(req.userId, idParam.data);
      return res.json({ success: true, data: { commitment } });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/commitments/:id/cancel
 * Cancels a commitment before the 2-hour cutoff and releases locked stake.
 * Idempotent: repeating on an already cancelled commitment does not double-credit.
 */
commitmentsRouter.post(
  '/:id/cancel',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid commitment ID.' });
      }

      const result = await cancelCommitment(req.userId, idParam.data);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);
