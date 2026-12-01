import { lockDueCommitments } from '../modules/commitments/commitments.service';
import { settleExpiredNoShowCommitments } from '../modules/settlement/settlement.service';
import { logger } from '../utils/logger';

const DEFAULT_INTERVAL_MS = 60 * 1000;

/**
 * Periodically transitions pending commitments past their 2-hour cancellation
 * cutoff into locked, and settles expired no-show commitments past their
 * 20-minute start grace window.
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

      const noShowSettledCount = await settleExpiredNoShowCommitments();
      if (noShowSettledCount > 0) {
        logger.info({
          msg: 'Settled expired no-show commitments',
          noShowSettledCount,
        });
      }
    } catch (err) {
      logger.error({ msg: 'Failed commitment lifecycle job tick', err });
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}
