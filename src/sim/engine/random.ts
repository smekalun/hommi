import type { Rng } from './rng';

/**
 * Probability helpers. All randomness in the simulation goes through these functions and a seeded
 * Rng — never through Math.random().
 */

/** True with probability p (p is clamped to [0, 1]). */
export function chance(rng: Rng, p: number): boolean {
  if (p <= 0) return false;
  if (p >= 1) return true;
  return rng.next() < p;
}

/** Uniform float in [min, max). */
export function uniform(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng.next();
}

/** Uniform integer in [min, max], both inclusive. */
export function int(rng: Rng, min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) return lo;
  return lo + Math.floor(rng.next() * (hi - lo + 1));
}

/** Standard normal value (mean 0, sd 1), Box–Muller. */
export function standardNormal(rng: Rng): number {
  let u = rng.next();
  while (u === 0) u = rng.next();
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const MAX_NORMAL_ATTEMPTS = 32;

/**
 * Truncated normal distribution: values near the mean are common, extremes are rare, and the result
 * always lies in [min, max]. Out-of-range draws are re-rolled; if that keeps failing (e.g. the range
 * is far from the mean), the value is clamped.
 */
export function normal(rng: Rng, mean: number, sd: number, min: number, max: number): number {
  if (!(sd > 0)) return clamp(mean, min, max);
  for (let i = 0; i < MAX_NORMAL_ATTEMPTS; i++) {
    const x = mean + sd * standardNormal(rng);
    if (x >= min && x <= max) return x;
  }
  return clamp(mean + sd * standardNormal(rng), min, max);
}

/**
 * Index chosen with probability proportional to its weight. Negative and non-finite weights count as
 * zero. Returns -1 when no weight is positive.
 */
export function weightedIndex(rng: Rng, weights: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += safeWeight(weights[i]);
  if (total <= 0) return -1;
  let roll = rng.next() * total;
  let last = -1;
  for (let i = 0; i < weights.length; i++) {
    const w = safeWeight(weights[i]);
    if (w <= 0) continue;
    last = i;
    roll -= w;
    if (roll < 0) return i;
  }
  return last; // floating-point edge case: roll landed exactly on the total
}

/** Item chosen with probability proportional to its weight; undefined when no weight is positive. */
export function weightedPick<T>(
  rng: Rng,
  items: readonly T[],
  weights: ArrayLike<number>,
): T | undefined {
  const i = weightedIndex(rng, weights);
  return i < 0 ? undefined : items[i];
}

export function clamp(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}

function safeWeight(w: number | undefined): number {
  return w !== undefined && w > 0 && Number.isFinite(w) ? w : 0;
}
