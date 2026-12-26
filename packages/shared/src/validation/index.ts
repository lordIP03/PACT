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

type RunGoal = {
  plannedDurationSeconds: number | null;
  plannedDistanceMeters?: number | null;
};

/** Use the same thresholds for the agreement, tracker and settlement. */
export function getRunRequirements(goal: RunGoal) {
  if (goal.plannedDistanceMeters != null) {
    return { minimumDurationSeconds: 0, minimumDistanceMeters: goal.plannedDistanceMeters };
  }
  if (goal.plannedDurationSeconds == null) throw new Error('Missing run goal.');
  return {
    minimumDurationSeconds: calculateMinimumDurationSeconds(goal.plannedDurationSeconds),
    minimumDistanceMeters: COMMITMENT_RULES.MINIMUM_DISTANCE_METERS,
  };
}

export function formatRunGoal(goal: RunGoal) {
  return goal.plannedDistanceMeters != null
    ? `${goal.plannedDistanceMeters / 1000} km`
    : `${Number(goal.plannedDurationSeconds) / 60} min`;
}
