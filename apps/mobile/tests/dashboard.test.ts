import { canCancel, groupRuns, nextDashboardTick, runState } from '@/features/dashboard/runs';
import type { CommitmentItem } from '@/services/apiClient';

const now = Date.parse('2026-12-23T06:40:00Z');

function run(id: string, offset: number, status = 'scheduled'): CommitmentItem {
  const start = now + offset * 60000;
  return {
    id, activityType: 'running', timezone: 'Asia/Kolkata', status: 'pending',
    scheduledStartAt: new Date(start).toISOString(),
    latestStartAt: new Date(start + 20 * 60000).toISOString(),
    cancellationDeadlineAt: new Date(start - 60 * 60000).toISOString(),
    plannedDurationSeconds: 1800, plannedDistanceMeters: null, minimumDurationSeconds: 1500,
    minimumDistanceMeters: 2000, stakeAmountPaise: 5000, settledAt: null,
    activitySession: {
      id, status, startedAt: null, finishedAt: null, elapsedDurationSeconds: null,
      distanceMeters: null, averageSpeedMs: null,
    },
  };
}

test('both endpoints of the start window are eligible', () => {
  const item = { ...run('a', 0), status: 'locked' };
  expect(runState(item, now - 1)).toBe('upcoming');
  expect(runState(item, now)).toBe('ready');
  const end = Date.parse(item.latestStartAt);
  expect(runState(item, end)).toBe('ready');
  expect(runState(item, end + 1)).toBe('settling');
});

test('quick tab changes reuse the clock until the next minute or a run boundary', () => {
  const item = run('next', 0.5);
  const start = Date.parse(item.scheduledStartAt);
  expect(nextDashboardTick([], now + 1234)).toBe(now + 60000);
  expect(nextDashboardTick([item], now)).toBe(start);
  expect(nextDashboardTick([item], now + 1234)).toBe(start);
  expect(nextDashboardTick([item], start)).toBe(now + 60000);
  const end = Date.parse(item.latestStartAt);
  expect(nextDashboardTick([item], end)).toBe(end + 1);
  expect(runState(item, nextDashboardTick([item], end))).toBe('settling');
});

test('an ongoing run wins even past the start window, then ready, then future', () => {
  const items = [run('later', 90), run('next', 60), run('ready', -10), run('live', -40, 'in_progress')];
  const result = groupRuns(items, now);
  expect(result.next?.id).toBe('live');
  expect(result.upcoming.map(item => item.id)).toEqual(['ready', 'next', 'later']);
  expect(result.history).toEqual([]);
});

test('expired and reviewed sessions never obscure the next scheduled run', () => {
  const past = [run('expired', -21), run('review', -10, 'under_review'),
    run('issue', -5, 'interrupted'), run('done', -60, 'approved'), run('ok', -90, 'successful')];
  const result = groupRuns([...past, run('next', 5)], now);
  expect(result.next?.id).toBe('next');
  expect(result.history).toEqual(past);
  expect(result.settling).toBe(true);
  expect(result.completed).toBe(2);
});

test('cancellation closes at the cutoff and respects server status', () => {
  const item = run('future', 60);
  expect(canCancel(item, now - 1)).toBe(true);
  expect(canCancel(item, now)).toBe(false);
  expect(canCancel({ ...item, status: 'locked' }, now - 1)).toBe(false);
  expect(groupRuns([{ ...item, status: 'cancelled' }], now).next).toBeUndefined();
});
