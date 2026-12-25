import type { CommitmentItem } from '@/services/apiClient';
import { runState } from './runs';

const DAY = 86400000;

// Compare calendar dates, even when a local day has 23 or 25 hours.
function localDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

export type DayActivity = {
  run: CommitmentItem;
  time: number;
  timeKind: 'finished' | 'started' | 'planned';
  status: string;
  outcome: 'won' | 'forfeited' | 'other';
};

function calendarActivity(run: CommitmentItem, now: number): DayActivity | null {
  const session = run.activitySession;
  const status = runState(run, now);
  const won = status === 'successful' || status === 'approved';
  const forfeited = status === 'failed' || status === 'rejected';
  // The server stamps missed starts with the time it processed the forfeit.
  const missed = status === 'failed' && !session?.startedAt;
  const finishedAt = missed ? null : session?.finishedAt;
  const time = Date.parse(finishedAt ?? session?.startedAt ?? run.scheduledStartAt);
  if (!Number.isFinite(time) || ((won || forfeited) && time > now)) return null;
  return {
    run, time, status,
    timeKind: finishedAt ? 'finished' : session?.startedAt ? 'started' : 'planned',
    outcome: won ? 'won' : forfeited ? 'forfeited' : 'other',
  };
}

export function getStreak(runs: CommitmentItem[], now: number) {
  const today = localDay(new Date(now));
  const monday = today - (new Date(now).getDay() + 6) % 7;
  const weeklyTotals = { runs: 0, meters: 0, seconds: 0 };
  const activities = new Map<number, DayActivity[]>();
  const lengths = new Map<number, number>();
  for (const run of runs) {
    const activity = calendarActivity(run, now);
    if (!activity) continue;
    const day = localDay(new Date(activity.time));
    const entries = activities.get(day);
    if (entries) entries.push(activity);
    else activities.set(day, [activity]);
    if (activity.outcome !== 'won') continue;
    lengths.set(day, 0);
    if (day >= monday) {
      weeklyTotals.runs++;
      weeklyTotals.meters += run.activitySession?.distanceMeters ?? 0;
      weeklyTotals.seconds += run.activitySession?.elapsedDurationSeconds ?? 0;
    }
  }

  let best = 0;
  for (const start of lengths.keys()) {
    if (lengths.has(start - 1)) continue;
    let length = 0;
    while (lengths.has(start + length)) {
      lengths.set(start + length, length + 1);
      length++;
    }
    best = Math.max(best, length);
  }
  const doneToday = lengths.has(today);
  const current = lengths.get(today) ?? lengths.get(today - 1) ?? 0;

  function getDay(day: number) {
    const entries = activities.get(day) ?? [];
    return {
      day, date: new Date(day * DAY), today: day === today, future: day > today,
      streak: day === today ? current : lengths.get(day) ?? 0,
      endedStreak: day < today && !lengths.has(day) ? lengths.get(day - 1) : undefined,
      done: lengths.has(day),
      forfeited: entries.some(entry => entry.outcome === 'forfeited'),
      other: entries.some(entry => entry.outcome === 'other'),
      entries,
    };
  }

  function getMonth(offset: number) {
    const date = new Date(today * DAY);
    date.setUTCMonth(date.getUTCMonth() + offset, 1);
    const first = date.getTime() / DAY;
    const padding = (date.getUTCDay() + 6) % 7;
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY;
    const weeks = Array.from({ length: Math.ceil((next - first + padding) / 7) }, (_, row) =>
      Array.from({ length: 7 }, (_, column) => {
        const day = first - padding + row * 7 + column;
        return day < first || day >= next ? null : getDay(day);
      }),
    );
    return { date, weeks };
  }
  const week = Array.from({ length: 7 }, (_, column) => getDay(monday + column));
  return { current, best, today, doneToday, week, weeklyTotals, getDay, getMonth };
}

export type RunStreak = ReturnType<typeof getStreak>;
export type CalendarDay = ReturnType<RunStreak['getDay']>;

export function streakMessage({ current, doneToday }: ReturnType<typeof getStreak>) {
  if (doneToday) return 'Today’s run counts. See you tomorrow!';
  if (current) return 'Complete a run today to keep it going.';
  return 'Your first run starts a streak.';
}
