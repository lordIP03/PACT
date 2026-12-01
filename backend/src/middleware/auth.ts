import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { prisma } from '../config/prisma';
import { AppError } from './errorHandler';

// Extend Express Request to carry the authenticated user
declare global {
  namespace Express {
    interface Request {
      userId: string;
      isAdmin: boolean;
    }
  }
}

/**
 * Verifies the Bearer token from Supabase Auth.
 * Attaches req.userId and req.isAdmin from our DB.
 */
export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      const err: AppError = new Error('Missing or invalid Authorization header');
      err.statusCode = 401;
      return next(err);
    }

    const token = authHeader.slice(7);

    // Verify the JWT with Supabase
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      const err: AppError = new Error('Invalid or expired token');
      err.statusCode = 401;
      return next(err);
    }

    // Look up our DB user by supabaseId
    const dbUser = await prisma.user.findUnique({
      where: { supabaseId: data.user.id },
      select: { id: true, isAdmin: true },
    });

    if (!dbUser) {
      const err: AppError = new Error('User account not found. Please register.');
      err.statusCode = 401;
      return next(err);
    }

    req.userId = dbUser.id;
    req.isAdmin = dbUser.isAdmin;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Must be used after verifyToken.
 * Rejects non-admin users with 403.
 */
export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.isAdmin) {
    const err: AppError = new Error('Forbidden: admin access required');
    err.statusCode = 403;
    return next(err);
  }
  next();
}
