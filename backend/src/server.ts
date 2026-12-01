import { env } from './config/env';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { healthRouter } from './modules/health/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { walletRouter } from './modules/wallet/wallet.routes';
import { commitmentsRouter } from './modules/commitments/commitments.routes';
import { activitiesRouter } from './modules/activities/activities.routes';
import { charityRouter } from './modules/charity/charity.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { errorHandler } from './middleware/errorHandler';
import { startCommitmentLockJob } from './jobs/commitmentLock.job';
import { logger } from './utils/logger';

const app = express();
const PORT = env.PORT;

// ─── Security & logging middleware ───────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(morgan('combined'));
app.use(express.json({ limit: '1mb' }));

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/v1', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1/wallet', walletRouter);
app.use('/api/v1/commitments', commitmentsRouter);
app.use('/api/v1/activities', activitiesRouter);
app.use('/api/v1/charity', charityRouter);
app.use('/api/v1/admin', adminRouter);

// ─── 404 handler ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// ─── Error handling ───────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start ────────────────────────────────────────────────────────────────────
// Only bind to a port when run directly (not when imported by tests)
if (require.main === module) {
  startCommitmentLockJob();
  app.listen(PORT, () => {
    logger.info(`PACT backend running on port ${PORT}`);
  });
}

export default app;
