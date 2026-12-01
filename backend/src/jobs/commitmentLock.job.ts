import { lockDueCommitments } from '../modules/commitments/commitments.service';
import { logger } from '../utils/logger';

const DEFAULT_INTERVAL_MS = 60 * 1000;

/**
 * Periodically transitions pending commitments past their 2-hour cancellation
 * cutoff into the locked state.
 */
export function startCommitmentLockJob(
  intervalMs: number = DEFAULT_INTERVAL_MS,
): NodeJS.Timeout {
  const run = async () => {
    try {
      const lockedCount = await lockDueCommitments();
      if (lockedCount > 0) {
        logger.info({ msg: 'Locked commitments at cutoff', lockedCount });
      }
    } catch (err) {
      logger.error({ msg: 'Failed to lock due commitments', err });
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}
