import { describe, expect, it } from 'vitest';
import { Rng } from './rng';

function draw(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => rng.next());
}

describe('Rng', () => {
  it('same seed gives the same sequence', () => {
    expect(draw(new Rng(42), 100)).toEqual(draw(new Rng(42), 100));
  });

  it('different seeds give different sequences', () => {
    expect(draw(new Rng(1), 10)).not.toEqual(draw(new Rng(2), 10));
  });

  it('next() stays in [0, 1)', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 100_000; i++) {
      const x = rng.next();
      expect(x >= 0 && x < 1).toBe(true);
    }
  });

  it('is roughly uniform', () => {
    const rng = new Rng(123);
    const buckets = new Array<number>(10).fill(0);
    const n = 100_000;
    for (let i = 0; i < n; i++) buckets[Math.floor(rng.next() * 10)]!++;
    for (const b of buckets) expect(b / n).toBeCloseTo(0.1, 2);
  });

  it('state can be saved and restored', () => {
    const rng = new Rng(99);
    draw(rng, 50);
    const restored = Rng.fromState(rng.getState());
    expect(draw(restored, 100)).toEqual(draw(rng, 100));
  });

  it('state survives a JSON round trip', () => {
    const rng = new Rng(5);
    const restored = Rng.fromState(JSON.parse(JSON.stringify(rng.getState())));
    expect(draw(restored, 20)).toEqual(draw(rng, 20));
  });
});
