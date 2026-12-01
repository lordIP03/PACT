import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { PAISE_PER_RUPEE } from '@pact/shared';
import { env } from '../../config/env';
import { verifyToken } from '../../middleware/auth';
import {
  createDemoTopup,
  getLedgerHistory,
  getWalletBalance,
} from './wallet.service';

export const walletRouter = Router();

const demoTopupRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many demo top-up requests. Please wait a moment.',
  },
});

walletRouter.use(verifyToken);

/**
 * GET /api/v1/wallet
 * Returns simulated wallet balance summary derived from the ledger.
 */
walletRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const balance = await getWalletBalance(req.userId);
    return res.json({ success: true, data: balance });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/wallet/transactions
 * Returns paginated immutable ledger entries for the authenticated user.
 */
walletRouter.get(
  '/transactions',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = z
        .object({
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .safeParse(req.query);

      if (!query.success) {
        return res
          .status(400)
          .json({ success: false, error: query.error.flatten() });
      }

      const result = await getLedgerHistory(
        req.userId,
        query.data.page,
        query.data.pageSize,
      );
      return res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/wallet/demo-topups
 * SIMULATED FUNDS ONLY — development/testing mechanism, not a real payment.
 */
walletRouter.post(
  '/demo-topups',
  demoTopupRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!env.DEMO_TOPUP_ENABLED) {
        return res.status(403).json({
          success: false,
          error: 'Demo top-ups are disabled in this environment.',
        });
      }

      const headerKey = req.header('idempotency-key');
      const body = z
        .object({
          amountRupees: z
            .number()
            .int('Amount must be a whole rupee integer')
            .min(1, 'Minimum demo top-up is ₹1')
            .max(10000, 'Maximum demo top-up is ₹10,000'),
          idempotencyKey: z.string().trim().min(1).max(128).optional(),
        })
        .safeParse(req.body);

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const resolvedKey =
        body.data.idempotencyKey ??
        (headerKey && headerKey.trim().length > 0
          ? headerKey.trim().slice(0, 128)
          : undefined);

      const amountPaise = body.data.amountRupees * PAISE_PER_RUPEE;

      const { entry, isDuplicate } = await createDemoTopup({
        userId: req.userId,
        amountPaise,
        idempotencyKey: resolvedKey,
      });

      const balance = await getWalletBalance(req.userId);

      return res.status(isDuplicate ? 200 : 201).json({
        success: true,
        data: {
          isDuplicate,
          notice: '[DEMO] These are simulated funds only. Not real money.',
          entry: {
            id: entry.id,
            amountPaise: entry.amountPaise,
            amountRupees: entry.amountPaise / PAISE_PER_RUPEE,
            entryType: entry.entryType,
            description: entry.description,
            createdAt: entry.createdAt,
          },
          newBalance: balance,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
