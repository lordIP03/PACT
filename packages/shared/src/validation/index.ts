import { COMMITMENT_RULES } from '../constants';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

/**
 * Validates whether a string is a recognized IANA timezone identifier
 * (e.g. "Asia/Kolkata", "UTC", "America/New_York").
 */
export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || timezone.trim().length === 0) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Calculates the cancellation cutoff timestamp (scheduledStartAt - 2 hours).
 */
export function calculateCancellationDeadline(scheduledStartAt: Date): Date {
  return new Date(
    scheduledStartAt.getTime() -
      COMMITMENT_RULES.CANCELLATION_CUTOFF_HOURS * MS_PER_HOUR,
  );
}

/**
 * Calculates the latest eligible start timestamp (scheduledStartAt + 20 minutes).
 */
export function calculateLatestStartAt(scheduledStartAt: Date): Date {
  return new Date(
    scheduledStartAt.getTime() +
      COMMITMENT_RULES.GRACE_WINDOW_MINUTES * MS_PER_MINUTE,
  );
}

/**
 * Calculates minimum required elapsed duration in integer seconds (75% of planned).
 */
export function calculateMinimumDurationSeconds(
  plannedDurationSeconds: number,
): number {
  return Math.ceil(
    (plannedDurationSeconds * COMMITMENT_RULES.MINIMUM_DURATION_PERCENT) / 100,
  );
}
