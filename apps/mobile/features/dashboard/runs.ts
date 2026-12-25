import type { CommitmentItem } from '@/services/apiClient';

// Reuse the displayed time across quick tab switches unless a run or minute changes.
export function nextDashboardTick(items: CommitmentItem[], now: number) {
  let next = now - (now % 60000) + 60000;
  for (const run of items) {
    for (const at of [Date.parse(run.scheduledStartAt), Date.parse(run.latestStartAt) + 1]) {
      if (at > now && at < next) next = at;
    }
  }
  return next;
}

export function runState(run: CommitmentItem, now: number) {
  const session = run.activitySession?.status;
  if (run.status === 'cancelled') return 'cancelled';
  if (session === 'in_progress') return 'active';
  if (session && session !== 'scheduled') return session;
  if (run.status !== 'pending' && run.status !== 'locked') return run.status;
  if (now > Date.parse(run.latestStartAt)) return 'settling';
  if (session === 'scheduled' && now >= Date.parse(run.scheduledStartAt)) return 'ready';
  return 'upcoming';
}

export function canCancel(run: CommitmentItem, now: number) {
  return run.status === 'pending' && now < Date.parse(run.cancellationDeadlineAt)
    && runState(run, now) === 'upcoming';
}

export function groupRuns(items: CommitmentItem[], now: number) {
  const upcoming: CommitmentItem[] = [];
  const history: CommitmentItem[] = [];
  let completed = 0;
  let settling = false;
  const priority = ['active', 'ready', 'upcoming'];
  for (const run of items) {
    const state = runState(run, now);
    if (priority.includes(state)) upcoming.push(run);
    else history.push(run);
    if (state === 'successful' || state === 'approved') completed++;
    if (state === 'settling') settling = true;
  }
  upcoming.sort((a, b) =>
    priority.indexOf(runState(a, now)) - priority.indexOf(runState(b, now))
    || Date.parse(a.scheduledStartAt) - Date.parse(b.scheduledStartAt),
  );
  return { next: upcoming.shift(), upcoming, history, completed, settling };
}
