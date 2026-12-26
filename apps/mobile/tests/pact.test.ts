import { formatRunGoal, getRunRequirements } from '@pact/shared';
import {
  dialValue, formatTime, goalDetails, parseGoal, parseStake, resolveStart, shiftDay, startError,
} from '@/features/create/pact';

describe('alarm clock', () => {
  const now = new Date(2026, 11, 31, 16, 24, 45);

  it('picks all 60 minutes and all 12 hours clockwise from the top', () => {
    for (const part of ['minute', 'hour'] as const) {
      const count = part === 'minute' ? 60 : 12;
      for (let n = 0; n < count; n++) {
        const angle = n * 2 * Math.PI / count;
        expect(dialValue(part, 100 * Math.sin(angle), -100 * Math.cos(angle))).toBe(n);
      }
    }
  });

  it('defaults to the next occurrence on the device calendar with no stray seconds', () => {
    expect(resolveStart({ hour: 16, minute: 25, day: null }, now)).toEqual(new Date(2026, 11, 31, 16, 25));
    expect(resolveStart({ hour: 16, minute: 24, day: null }, now)).toEqual(new Date(2027, 0, 1, 16, 24));
    const midnight = resolveStart({ hour: 0, minute: 0, day: null }, now);
    expect(midnight).toEqual(new Date(2027, 0, 1, 0, 0));
    expect(formatTime(midnight)).toBe('12:00 AM');
    expect(formatTime(resolveStart({ hour: 12, minute: 7, day: null }, now))).toBe('12:07 PM');
  });

  it('preserves a chosen date and detects expired or out-of-range starts', () => {
    const clock = { hour: 8, minute: 13, day: shiftDay(now, 2) };
    const selected = resolveStart(clock, now);
    expect(selected).toEqual(new Date(2027, 0, 2, 8, 13));
    expect(startError(clock, selected, now)).toBeNull();
    expect(startError(clock, selected, selected)).toMatch(/passed/);
    expect(startError(clock, resolveStart({ ...clock, day: shiftDay(now, 15) }, now), now)).toMatch(/14 days/);
  });
});

describe('pact choices', () => {
  it('submits only the active goal, converting decimal kilometres to whole metres', () => {
    expect(parseGoal('distance', '2,5')).toEqual({ plannedDistanceMeters: 2500 });
    const goal = goalDetails(parseGoal('distance', '3.125')!);
    expect(formatRunGoal(goal)).toBe('3.125 km');
    expect(getRunRequirements(goal)).toEqual({ minimumDurationSeconds: 0, minimumDistanceMeters: 3125 });
    expect(parseGoal('minutes', '30')).toEqual({ plannedDurationMinutes: 30 });
    const timed = goalDetails(parseGoal('minutes', '30')!);
    expect(formatRunGoal(timed)).toBe('30 min');
    expect(getRunRequirements(timed)).toEqual({ minimumDurationSeconds: 1350, minimumDistanceMeters: 1000 });
  });

  it('rejects invalid, unsupported and ambiguous values', () => {
    for (const bad of ['', '0', '0.999', '1e3', '-10', '1.1111', 'a', '99999999999']) {
      expect(parseGoal('distance', bad)).toBeNull();
      expect(parseGoal('minutes', bad)).toBeNull();
      expect(parseStake(bad)).toBeNull();
    }
    expect(parseGoal('minutes', '30.5')).toBeNull();
    expect(parseGoal('minutes', '361')).toBeNull();
    expect(parseGoal('minutes', '360')).toEqual({ plannedDurationMinutes: 360 });
    expect(parseStake('9')).toBeNull();
    expect(parseStake('10.5')).toBeNull();
    expect(parseStake('10')).toBe(1000);
  });
});
