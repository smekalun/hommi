import { describe, expect, it } from 'vitest';
import { chance, int, normal, uniform, weightedIndex, weightedPick } from './random';
import { Rng } from './rng';

const N = 100_000;

describe('chance', () => {
  it('fires with frequency ≈ p', () => {
    const rng = new Rng(1);
    let hits = 0;
    for (let i = 0; i < N; i++) if (chance(rng, 0.3)) hits++;
    expect(hits / N).toBeGreaterThan(0.29);
    expect(hits / N).toBeLessThan(0.31);
  });

  it('p ≤ 0 never fires, p ≥ 1 always fires', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 1000; i++) {
      expect(chance(rng, 0)).toBe(false);
      expect(chance(rng, -1)).toBe(false);
      expect(chance(rng, 1)).toBe(true);
    }
  });
});

describe('uniform / int', () => {
  it('uniform stays in range and has the right mean', () => {
    const rng = new Rng(3);
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const x = uniform(rng, 10, 20);
      expect(x >= 10 && x < 20).toBe(true);
      sum += x;
    }
    expect(sum / N).toBeCloseTo(15, 1);
  });

  it('int covers both bounds with equal frequency', () => {
    const rng = new Rng(4);
    const counts = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      const x = int(rng, 1, 3);
      counts.set(x, (counts.get(x) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([1, 2, 3]);
    for (const c of counts.values()) expect(c / N).toBeCloseTo(1 / 3, 1);
  });
});

describe('normal (truncated)', () => {
  // Trait-like distribution: 1..10, mean 5.5.
  const mean = 5.5;
  const sd = 1.5;
  const min = 1;
  const max = 10;

  function sample(seed: number): number[] {
    const rng = new Rng(seed);
    return Array.from({ length: N }, () => normal(rng, mean, sd, min, max));
  }

  it('never leaves [min, max] and never returns NaN', () => {
    for (const x of sample(5)) {
      expect(Number.isNaN(x)).toBe(false);
      expect(x >= min && x <= max).toBe(true);
    }
  });

  it('mean ≈ the given mean', () => {
    const xs = sample(6);
    const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(avg).toBeGreaterThan(mean - 0.05);
    expect(avg).toBeLessThan(mean + 0.05);
  });

  it('values near the mean are common, edges are rare', () => {
    const xs = sample(7);
    const near = xs.filter((x) => Math.abs(x - mean) <= sd).length / xs.length;
    const lowEdge = xs.filter((x) => x < 2).length / xs.length;
    const highEdge = xs.filter((x) => x > 9).length / xs.length;
    expect(near).toBeGreaterThan(0.65); // ≈ 68% within one sd
    expect(lowEdge).toBeLessThan(0.02);
    expect(highEdge).toBeLessThan(0.02);
    expect(lowEdge).toBeGreaterThan(0); // rare, but it does happen
    expect(highEdge).toBeGreaterThan(0);
  });

  it('sd = 0 returns the mean clamped to the range', () => {
    const rng = new Rng(8);
    expect(normal(rng, 5, 0, 1, 10)).toBe(5);
    expect(normal(rng, 50, 0, 1, 10)).toBe(10);
  });

  it('range far from the mean still returns a value inside the range', () => {
    const rng = new Rng(9);
    for (let i = 0; i < 1000; i++) {
      const x = normal(rng, 0, 1, 50, 60);
      expect(x >= 50 && x <= 60).toBe(true);
    }
  });
});

describe('weightedPick', () => {
  it('picks items with frequencies ≈ their weights', () => {
    const rng = new Rng(10);
    const items = ['sleep', 'eat', 'talk'] as const;
    const weights = [6, 3, 1];
    const counts: Record<string, number> = { sleep: 0, eat: 0, talk: 0 };
    for (let i = 0; i < N; i++) counts[weightedPick(rng, items, weights)!]!++;
    expect(counts.sleep! / N).toBeCloseTo(0.6, 1);
    expect(counts.eat! / N).toBeCloseTo(0.3, 1);
    expect(counts.talk! / N).toBeCloseTo(0.1, 1);
  });

  it('never picks zero, negative or NaN weights', () => {
    const rng = new Rng(11);
    for (let i = 0; i < 10_000; i++) {
      const idx = weightedIndex(rng, [0, 2, -5, Number.NaN, 1]);
      expect([1, 4]).toContain(idx);
    }
  });

  it('returns -1 / undefined when nothing can be picked', () => {
    const rng = new Rng(12);
    expect(weightedIndex(rng, [])).toBe(-1);
    expect(weightedIndex(rng, [0, 0])).toBe(-1);
    expect(weightedPick(rng, ['a'], [0])).toBeUndefined();
  });

  it('a tiny weight is rare but possible', () => {
    const rng = new Rng(13);
    let rare = 0;
    for (let i = 0; i < N; i++) if (weightedIndex(rng, [999, 1]) === 1) rare++;
    expect(rare).toBeGreaterThan(0);
    expect(rare / N).toBeLessThan(0.003);
  });
});
