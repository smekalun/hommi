import { describe, expect, it } from 'vitest';
import { gameTimeOf } from './time';

describe('gameTimeOf', () => {
  it('starts at year 1, day 1, 00:00', () => {
    expect(gameTimeOf(0)).toEqual({ year: 1, day: 1, hour: 0 });
  });

  it('counts hours, days and years (1 tick = 1 hour)', () => {
    expect(gameTimeOf(23)).toEqual({ year: 1, day: 1, hour: 23 });
    expect(gameTimeOf(24)).toEqual({ year: 1, day: 2, hour: 0 });
    expect(gameTimeOf(24 * 365)).toEqual({ year: 2, day: 1, hour: 0 });
    expect(gameTimeOf(24 * 365 * 80 + 24 * 10 + 5)).toEqual({ year: 81, day: 11, hour: 5 });
  });
});
