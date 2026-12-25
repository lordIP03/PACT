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
  const { weeks } = result.getMonth(0);
  expect(weeks).toHaveLength(5);
  expect(weeks.flat().filter(day => day?.today)).toHaveLength(1);
  expect(weeks[0][4]).toMatchObject({ today: true, done: false, streak: 0, entries: [] });
  expect(weeks[0][5]?.future).toBe(true);
  expect(result.week[4]).toEqual(weeks[0][4]);
});

test('counts unique local dates across New Year independent of order and time of day', () => {
  const result = getStreak([run(1), run(2, 'successful', 0), run(0, 'approved', 23), run(1)], now);
  expect(result).toMatchObject({ current: 3, best: 3, doneToday: true });
  expect(result.week.filter(day => day.done)).toHaveLength(3);
  expect(result.week.slice(2, 5).map(day => day.streak)).toEqual([1, 2, 3]);
  expect(result.getMonth(-1).weeks.flat().filter(day => day?.done)).toEqual([result.week[2]]);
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

test('a mixed day lists each pact and adds only one day to the streak', () => {
  const result = getStreak([run(2), run(1, 'approved'), run(1), run(1, 'rejected'), run(0)], now);
  const day = result.getDay(result.today - 1);
  expect(day).toMatchObject({ streak: 2, done: true, forfeited: true, other: false });
  expect(day.entries.map(entry => entry.outcome)).toEqual(['won', 'won', 'forfeited']);
  expect(result.current).toBe(3);
});

test('no-shows stay on the planned day even if settled the following morning', () => {
  const missed = run(2, 'failed', 2);
  missed.scheduledStartAt = new Date(2026, 0, 1, 23, 50).toISOString();
  missed.activitySession!.startedAt = null;
  const result = getStreak([run(0), missed, run(2)], now);
  expect(result.week[3]).toMatchObject({
    forfeited: true, done: false, streak: 0, endedStreak: 1, entries: [{ timeKind: 'planned' }],
  });
  expect(result.week[4]).toMatchObject({ forfeited: false, done: true, streak: 1 });
});

test('a run across midnight is shown on the local finish date', () => {
  const overnight = run(2, 'failed', 0);
  overnight.scheduledStartAt = new Date(2026, 0, 1, 23).toISOString();
  overnight.activitySession!.startedAt = overnight.scheduledStartAt;
  const result = getStreak([overnight, run(1)], now);
  expect(result.week[3].forfeited).toBe(false);
  expect(result.week[4]).toMatchObject({
    forfeited: true, done: false, streak: 1, endedStreak: undefined, entries: [{ timeKind: 'finished' }],
  });
});

test('unsettled, cancelled and upcoming pacts stay visible without a win or forfeit', () => {
  const upcoming = run(3, 'scheduled');
  upcoming.status = 'pending';
  upcoming.activitySession!.finishedAt = null;
  const items = ['cancelled', 'under_review', 'interrupted', 'in_progress'].map(status => run(1, status));
  const expired = { ...upcoming, scheduledStartAt: run(2).scheduledStartAt, latestStartAt: run(2, 'scheduled', 11).scheduledStartAt };
  const result = getStreak([...items, upcoming, expired], now);
  expect(result.week[3]).toMatchObject({ other: true, done: false, forfeited: false, streak: 0 });
  expect(result.week[3].entries).toHaveLength(4);
  expect(result.week[4]).toMatchObject({ forfeited: false, entries: [{ status: 'settling' }] });
  expect(result.week[5]).toMatchObject({ other: true, future: true, entries: [{ status: 'upcoming' }] });
  expect(result.week[6].entries).toEqual([]);
});

test('month navigation handles leap years and months spanning six Monday-first weeks', () => {
  const result = getStreak([], new Date(2024, 2, 31).getTime());
  const feb = result.getMonth(-1);
  expect(feb.weeks.flat().filter(Boolean)).toHaveLength(29);
  expect(feb.weeks[0][2]).toBeNull();
  expect(feb.weeks[4][3]?.date.getUTCDate()).toBe(29);
  const september = result.getMonth(6);
  expect(september.weeks).toHaveLength(6);
  expect(september.weeks[0][6]?.date.getUTCDate()).toBe(1);
  expect(september.weeks[5][0]?.date.getUTCDate()).toBe(30);
});
