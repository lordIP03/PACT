import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../../config/supabase';
import { prisma } from '../../config/prisma';
import { verifyToken } from '../../middleware/auth';
import { logger } from '../../utils/logger';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1).max(100).optional(),
});

/**
 * POST /api/v1/auth/register
 * Creates a Supabase Auth user, then creates our DB User + Wallet row.
 */
authRouter.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = registerSchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ success: false, error: body.error.flatten() });
    }
    const { email, password, name } = body.data;

    // 1. Create Supabase Auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // auto-confirm for MVP
    });

    if (authError) {
      const msg = authError.message?.toLowerCase() ?? '';
      const isDuplicate =
        (authError as any).code === 'email_exists' ||
        msg.includes('already been registered') ||
        msg.includes('already registered') ||
        msg.includes('email address is already');
      if (isDuplicate) {
        return res.status(409).json({ success: false, error: 'Email already in use' });
      }
      logger.error({ msg: 'Supabase auth error', error: authError.message });
      return res.status(400).json({ success: false, error: authError.message });
    }

    const supabaseId = authData.user.id;

    // 2. Create DB User + Wallet atomically
    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: { supabaseId, email, name: name ?? null },
      });
      await tx.wallet.create({ data: { userId: newUser.id } });
      return newUser;
    });

    logger.info({ msg: 'User registered', userId: user.id });

    return res.status(201).json({
      success: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name },
        message: 'Registration successful. Please sign in.',
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/auth/login
 * Signs in with Supabase and returns the access token.
 * The mobile client uses this token as Bearer for all subsequent requests.
 */
authRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }).safeParse(req.body);

    if (!body.success) {
      return res.status(400).json({ success: false, error: body.error.flatten() });
    }

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: body.data.email,
      password: body.data.password,
    });

    if (error || !data.session) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    return res.json({
      success: true,
      data: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/auth/refresh
 * Exchanges a refresh token for a new access token.
 */
authRouter.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({ refreshToken: z.string().min(1) }).safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ success: false, error: 'refreshToken is required' });
    }

    const { data, error } = await supabaseAdmin.auth.refreshSession({
      refresh_token: body.data.refreshToken,
    });

    if (error || !data.session) {
      return res.status(401).json({ success: false, error: 'Invalid or expired refresh token' });
    }

    return res.json({
      success: true,
      data: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});
