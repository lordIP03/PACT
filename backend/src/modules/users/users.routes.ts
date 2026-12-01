import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { verifyToken } from '../../middleware/auth';

export const usersRouter = Router();

// All user routes require authentication
usersRouter.use(verifyToken);

/**
 * GET /api/v1/users/me
 * Returns the current user's profile.
 */
usersRouter.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, email: true, name: true, createdAt: true, isAdmin: true },
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    return res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/users/me
 * Updates permitted profile fields (name only for MVP).
 */
usersRouter.patch('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({
      name: z.string().min(1).max(100),
    }).safeParse(req.body);

    if (!body.success) {
      return res.status(400).json({ success: false, error: body.error.flatten() });
    }

    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { name: body.data.name },
      select: { id: true, email: true, name: true, createdAt: true },
    });

    return res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});
