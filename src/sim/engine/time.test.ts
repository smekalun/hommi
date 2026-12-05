import { describe, expect, it } from 'vitest';
import { gameTimeOf, hourOfTick, isNight } from './time';

describe('gameTimeOf', () => {
  it('starts at year 1, day 1, 06:00', () => {
    expect(gameTimeOf(0)).toEqual({ year: 1, day: 1, hour: 6 });
  });

  it('counts hours, days and years (1 tick = 1 hour)', () => {
    expect(gameTimeOf(17)).toEqual({ year: 1, day: 1, hour: 23 });
    expect(gameTimeOf(18)).toEqual({ year: 1, day: 2, hour: 0 });
    expect(gameTimeOf(24 * 365 - 6)).toEqual({ year: 2, day: 1, hour: 0 });
    expect(gameTimeOf(24 * 365 * 80 + 24 * 10 - 1)).toEqual({ year: 81, day: 11, hour: 5 });
  });
});

describe('hourOfTick / isNight', () => {
  it('hour of day follows the start hour', () => {
    expect(hourOfTick(0)).toBe(6);
    expect(hourOfTick(18)).toBe(0);
    expect(hourOfTick(24 + 3)).toBe(9);
  });

  it('night is 22:00–06:00', () => {
    expect([21, 22, 23, 0, 5, 6].map(isNight)).toEqual([false, true, true, true, true, false]);
  });
});
