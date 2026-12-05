import { describe, expect, it } from 'vitest';
import { foodDelta } from './food';
import { hourOfTick } from './time';
import { createWorld, step } from './world';

const DT = 1 / 24; // one tick = one hour

/** Days needed for a lone location to grow from `from` to `to` (shares of capacity). */
function daysToGrow(from: number, to: number, neighborFill: number, r = 1): number {
  const K = 30;
  let s = K * from;
  let ticks = 0;
  while (s < K * to && ticks < 24 * 365) {
    s = Math.min(K, s + foodDelta(s, K, r, 1, neighborFill, DT));
    ticks++;
  }
  return ticks / 24;
}

describe('food growth', () => {
  it('a half-eaten location recovers to 90% in 2–3 days (r = 1, no weather)', () => {
    for (const nf of [0, 0.5, 1]) {
      const d = daysToGrow(0.5, 0.9, nf);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(d).toBeLessThanOrEqual(3);
    }
  });

  it('an almost empty location (5%) recovers to 90% in 4–8 days', () => {
    for (const nf of [0, 0.5, 1]) {
      const d = daysToGrow(0.05, 0.9, nf);
      expect(d).toBeGreaterThanOrEqual(4);
      expect(d).toBeLessThanOrEqual(8);
    }
  });

  it('an emptied location recovers, slower when its neighbours are emptied too', () => {
    const withFull = daysToGrow(0, 0.5, 1);
    const withEmpty = daysToGrow(0, 0.5, 0);
    expect(withFull).toBeLessThan(365);
    expect(withEmpty).toBeLessThan(365);
    expect(withEmpty).toBeGreaterThan(withFull * 1.1);
  });

  it('growth is fastest at half capacity and zero growth at capacity apart from inflow', () => {
    const K = 30;
    const atHalf = foodDelta(15, K, 1, 1, 0, 1);
    const atLow = foodDelta(3, K, 1, 1, 0, 1);
    const atHigh = foodDelta(27, K, 1, 1, 0, 1);
    expect(atHalf).toBeGreaterThan(atLow);
    expect(atHalf).toBeGreaterThan(atHigh);
    expect(foodDelta(K, K, 1, 1, 0, 1)).toBeCloseTo(K * 0.01 * 0.5, 10);
  });

  it('in a running world stock stays within 0…capacity, no NaN, weather in range', () => {
    const w = createWorld(2024, { locationCount: 40, abundance: 'scarce' });
    for (const l of w.locations) l.food.fill(0); // start from an emptied world
    for (let t = 0; t < 24 * 60; t++) {
      step(w);
      for (const l of w.locations) {
        expect(Number.isNaN(l.food[0]!)).toBe(false);
        expect(l.food[0]!).toBeGreaterThanOrEqual(0);
        expect(l.food[0]!).toBeLessThanOrEqual(l.capacity[0]!);
        expect(l.weather).toBeGreaterThanOrEqual(0.5);
        expect(l.weather).toBeLessThanOrEqual(1.5);
      }
    }
    // After 60 days an emptied world has visibly regrown.
    const avgFill =
      w.locations.reduce((s, l) => s + l.food[0]! / l.capacity[0]!, 0) / w.locations.length;
    expect(avgFill).toBeGreaterThan(0.5);
  });

  it('weather changes once a day, not every tick', () => {
    const w = createWorld(7);
    while (hourOfTick(w.tick) !== 0) step(w);
    step(w); // midnight → new day
    const first = w.locations.map((l) => l.weather);
    for (let t = 1; t < 24; t++) step(w);
    expect(w.locations.map((l) => l.weather)).toEqual(first);
    step(w); // next midnight
    expect(w.locations.map((l) => l.weather)).not.toEqual(first);
  });
});
