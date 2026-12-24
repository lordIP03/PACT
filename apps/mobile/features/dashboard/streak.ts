import type { CommitmentItem } from '@/services/apiClient';

const DAY = 86400000;

// Compare calendar dates, even when a local day has 23 or 25 hours.
function localDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

export function getStreak(runs: CommitmentItem[], now: number) {
  const today = localDay(new Date(now));
  const monday = today - (new Date(now).getDay() + 6) % 7;
  const weeklyTotals = { runs: 0, meters: 0, seconds: 0 };
  const days = new Set<number>();
  for (const run of runs) {
    const session = run.activitySession;
    if (session?.status !== 'successful' && session?.status !== 'approved') continue;
    const date = new Date(session.finishedAt ?? session.startedAt ?? run.scheduledStartAt);
    if (!Number.isFinite(date.getTime()) || date.getTime() > now) continue;
    const day = localDay(date);
    days.add(day);
    if (day >= monday) {
      weeklyTotals.runs++;
      weeklyTotals.meters += session.distanceMeters ?? 0;
      weeklyTotals.seconds += session.elapsedDurationSeconds ?? 0;
    }
  }

  let best = 0;
  for (const start of days) {
    if (days.has(start - 1)) continue;
    let length = 1;
    while (days.has(start + length)) length++;
    best = Math.max(best, length);
  }
  const doneToday = days.has(today);
  const end = doneToday ? today : today - 1;
  let current = 0;
  while (days.has(end - current)) current++;

  const weeks = Array.from({ length: 5 }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = monday - (4 - week) * 7 + column;
      return { date: new Date(day * DAY), done: days.has(day), today: day === today, future: day > today };
    }),
  );
  return { current, best, doneToday, weeks, weeklyTotals };
}

export function streakMessage({ current, doneToday }: ReturnType<typeof getStreak>) {
  if (doneToday) return 'Today’s run counts. See you tomorrow!';
  if (current) return 'Complete a run today to keep it going.';
  return 'Your first run starts a streak.';
}
