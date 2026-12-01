import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { GPS_RULES } from '@pact/shared';
import { verifyToken } from '../../middleware/auth';
import {
  finishActivitySession,
  getActivitySession,
  ingestGpsBatch,
  startActivitySession,
} from './activities.service';
import { reportTechnicalIssue } from '../technical-reports/technicalReports.service';

export const activitiesRouter = Router();

activitiesRouter.use(verifyToken);

const gpsSampleSchema = z.object({
  sequenceNumber: z.number().int().min(0),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  recordedAt: z.string().datetime({ offset: true }),
  accuracyMeters: z.number().min(0).nullable().optional(),
  speedMs: z.number().min(0).nullable().optional(),
});

/**
 * POST /api/v1/activities/start
 * Starts a GPS-tracked session for a commitment within the 20-minute grace window.
 */
activitiesRouter.post(
  '/start',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = z
        .object({
          commitmentId: z.string().uuid('commitmentId must be a valid UUID'),
        })
        .safeParse(req.body);

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const result = await startActivitySession(
        req.userId,
        body.data.commitmentId,
      );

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
 * POST /api/v1/activities/:id/locations
 * Idempotent batch GPS sample upload.
 */
activitiesRouter.post(
  '/:id/locations',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid activity session ID.' });
      }

      const body = z
        .object({
          points: z
            .array(gpsSampleSchema)
            .min(1, 'At least 1 GPS point is required')
            .max(
              GPS_RULES.MAX_BATCH_SIZE,
              `Maximum ${GPS_RULES.MAX_BATCH_SIZE} GPS points per batch`,
            ),
        })
        .safeParse(req.body);

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const result = await ingestGpsBatch(
        req.userId,
        idParam.data,
        body.data.points,
      );

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/activities/:id/finish
 * Finalizes the activity session, optionally ingests trailing GPS points,
 * and computes duration, distance, speed, and outcome.
 */
activitiesRouter.post(
  '/:id/finish',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid activity session ID.' });
      }

      const body = z
        .object({
          finalPoints: z
            .array(gpsSampleSchema)
            .max(
              GPS_RULES.MAX_BATCH_SIZE,
              `Maximum ${GPS_RULES.MAX_BATCH_SIZE} final GPS points allowed`,
            )
            .optional(),
        })
        .safeParse(req.body ?? {});

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const result = await finishActivitySession(
        req.userId,
        idParam.data,
        body.data.finalPoints ?? [],
      );

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * POST /api/v1/activities/:id/report-issue
 * Reports a technical interruption within 24 hours, preserving GPS evidence
 * and app lifecycle logs and placing the activity in `under_review`.
 */
activitiesRouter.post(
  '/:id/report-issue',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid activity session ID.' });
      }

      const body = z
        .object({
          reason: z
            .string()
            .trim()
            .min(5, 'Please provide a reason of at least 5 characters.')
            .max(1000),
          trackingStoppedAt: z.string().datetime({ offset: true }).optional(),
          appEvents: z
            .array(
              z.object({
                event: z.string().trim().min(1).max(120),
                timestamp: z.string().datetime({ offset: true }),
                detail: z.string().max(500).optional(),
              }),
            )
            .max(50)
            .optional(),
          trailingPoints: z
            .array(gpsSampleSchema)
            .max(GPS_RULES.MAX_BATCH_SIZE)
            .optional(),
        })
        .safeParse(req.body);

      if (!body.success) {
        return res
          .status(400)
          .json({ success: false, error: body.error.flatten() });
      }

      const result = await reportTechnicalIssue({
        userId: req.userId,
        activitySessionId: idParam.data,
        reason: body.data.reason,
        trackingStoppedAt: body.data.trackingStoppedAt
          ? new Date(body.data.trackingStoppedAt)
          : undefined,
        appEvents: body.data.appEvents ?? [],
        trailingPoints: body.data.trailingPoints ?? [],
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
 * GET /api/v1/activities/:id
 * Returns the activity session details and ordered GPS points for the owner.
 */
activitiesRouter.get(
  '/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParam = z.string().uuid().safeParse(req.params.id);
      if (!idParam.success) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid activity session ID.' });
      }

      const data = await getActivitySession(req.userId, idParam.data);
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
