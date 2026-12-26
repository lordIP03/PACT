import { COMMITMENT_RULES, MAX_STORED_INT, PAISE_PER_RUPEE } from '@pact/shared';
import type { PactGoal } from '@/services/apiClient';

export type ClockPart = 'hour' | 'minute';
export type ClockChoice = { hour: number; minute: number; day: Date | null };
export type GoalMode = 'minutes' | 'distance';

export const minStake = COMMITMENT_RULES.MINIMUM_STAKE_PAISE / PAISE_PER_RUPEE;
export const minKm = COMMITMENT_RULES.MINIMUM_DISTANCE_METERS / 1000;
export const maxStake = Math.floor(MAX_STORED_INT / PAISE_PER_RUPEE);
export const maxKm = MAX_STORED_INT / 1000;
const scheduleLimit = 14 * 24 * 60 * 60 * 1000;

export function initialClock(): ClockChoice {
  const next = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return { hour: next.getHours(), minute: 0, day: null };
}

export function shiftDay(day: Date, amount: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + amount, 12);
}

// Until a day is chosen, use the next occurrence, just like an alarm.
export function resolveStart(clock: ClockChoice, now: Date) {
  const day = clock.day ?? now;
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock.hour, clock.minute);
  if (!clock.day && start <= now) {
    start.setDate(start.getDate() + 1);
    start.setHours(clock.hour, clock.minute, 0, 0);
  }
  return start;
}

export function startError(clock: ClockChoice, start: Date, now: Date) {
  if (start.getHours() !== clock.hour || start.getMinutes() !== clock.minute) {
    return 'This time doesn’t exist on that day. Pick another time.';
  }
  if (start <= now) return 'That time has passed. Pick a later start.';
  if (start.getTime() - now.getTime() > scheduleLimit) return 'Choose a start within 14 days.';
  return null;
}

export function dialValue(part: ClockPart, x: number, y: number) {
  const steps = part === 'hour' ? 12 : 60;
  const turns = Math.atan2(x, -y) / (2 * Math.PI);
  return (Math.round(turns * steps) + steps) % steps;
}

export function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function formatTime(date: Date) {
  return `${date.getHours() % 12 || 12}:${pad(date.getMinutes())} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
}

export function parseGoal(mode: GoalMode, text: string): PactGoal | null {
  if (mode === 'minutes') {
    const minutes = Number(text);
    return /^\d+$/.test(text) && minutes >= 1 && minutes <= COMMITMENT_RULES.MAXIMUM_DURATION_MINUTES
      ? { plannedDurationMinutes: minutes } : null;
  }
  const km = text.replace(',', '.');
  const meters = Math.round(Number(km) * 1000);
  return /^\d+(\.\d{1,3})?$/.test(km) && meters >= COMMITMENT_RULES.MINIMUM_DISTANCE_METERS && meters <= MAX_STORED_INT
    ? { plannedDistanceMeters: meters } : null;
}

export function parseStake(text: string) {
  const paise = Number(text) * PAISE_PER_RUPEE;
  return /^\d+$/.test(text) && paise >= COMMITMENT_RULES.MINIMUM_STAKE_PAISE && paise <= MAX_STORED_INT
    ? paise : null;
}

export function goalDetails(goal: PactGoal) {
  return {
    plannedDurationSeconds: goal.plannedDurationMinutes == null ? null : goal.plannedDurationMinutes * 60,
    plannedDistanceMeters: goal.plannedDistanceMeters ?? null,
  };
}
