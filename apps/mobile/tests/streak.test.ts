import { getStreak } from '@/features/dashboard/streak';
import type { CommitmentItem } from '@/services/apiClient';

const now = new Date(2026, 0, 2, 16).getTime();

function run(day: number, status = 'successful', hour = 10) {
  const finishedAt = new Date(2026, 0, day, hour).toISOString();
  return { scheduledStartAt: finishedAt, activitySession: { status, finishedAt } } as CommitmentItem;
}

test('a new account has no streak and the calendar includes today exactly once', () => {
  const result = getStreak([], now);
  expect(result).toMatchObject({ current: 0, best: 0, doneToday: false });
  expect(result.weeks).toHaveLength(5);
  expect(result.weeks.flat().filter(day => day.today)).toHaveLength(1);
  expect(result.weeks[4][4]).toMatchObject({ today: true, done: false });
  expect(result.weeks[4][5].future).toBe(true);
});

test('counts unique local dates across New Year independent of order and time of day', () => {
  const result = getStreak([run(1), run(2, 'successful', 0), run(0, 'approved', 23), run(1)], now);
  expect(result).toMatchObject({ current: 3, best: 3, doneToday: true });
  expect(result.weeks.flat().filter(day => day.done)).toHaveLength(3);
});

test('a streak through yesterday expires at the next local midnight', () => {
  const items = [run(0), run(1)];
  expect(getStreak(items, now)).toMatchObject({ current: 2, doneToday: false });
  expect(getStreak(items, new Date(2026, 0, 3).getTime())).toMatchObject({ current: 0, best: 2 });
});

test('a gap resets current without discarding an older personal best', () => {
  const result = getStreak([run(-60), run(-59), run(-58), run(2)], now);
  expect(result).toMatchObject({ current: 1, best: 3 });
});

test('only confirmed outcomes count, with approval credited to the original run day', () => {
  const items = ['cancelled', 'failed', 'under_review', 'interrupted', 'scheduled', 'rejected'].map(s => run(2, s));
  expect(getStreak([...items, run(3)], now).best).toBe(0);
  const approved = run(1, 'approved');
  approved.activitySession!.startedAt = approved.activitySession!.finishedAt;
  approved.activitySession!.finishedAt = null;
  approved.settledAt = new Date(now).toISOString();
  expect(getStreak([approved, ...items], now)).toMatchObject({ current: 1, doneToday: false });
});

test('weekly totals count each completed run, including two on one local day', () => {
  const first = run(2);
  first.activitySession!.distanceMeters = 1350;
  first.activitySession!.elapsedDurationSeconds = 700;
  const second = run(2, 'approved');
  second.activitySession!.distanceMeters = 900;
  second.activitySession!.elapsedDurationSeconds = 500;
  const result = getStreak([first, second, run(2, 'failed'), run(3), run(-5)], now);
  expect(result.weeklyTotals).toEqual({ runs: 2, meters: 2250, seconds: 1200 });
  expect(result.current).toBe(1);
});
