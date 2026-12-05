import { describe, expect, it } from 'vitest';
import type { AbundanceId } from '../../shared/protocol';
import { WORLD_CONFIG } from '../config';
import { segmentsCross } from './worldgen';
import { createWorld, type World } from './world';

function edgesOf(world: World): [number, number][] {
  const edges: [number, number][] = [];
  for (const l of world.locations)
    for (const n of l.neighbors) if (l.id < n.id) edges.push([l.id, n.id]);
  return edges;
}

function isConnected(world: World): boolean {
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const id = queue.pop()!;
    for (const n of world.locations[id]!.neighbors) {
      if (!seen.has(n.id)) {
        seen.add(n.id);
        queue.push(n.id);
      }
    }
  }
  return seen.size === world.locations.length;
}

function hasCrossings(world: World): boolean {
  const edges = edgesOf(world);
  const p = world.locations;
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const [a, b] = edges[i]!;
      const [c, d] = edges[j]!;
      if (segmentsCross(p[a]!, p[b]!, p[c]!, p[d]!)) return true;
    }
  return false;
}

const make = (seed: number, locationCount: number, abundance: AbundanceId = 'normal') =>
  createWorld(seed, { locationCount, abundance });

describe('world generation', () => {
  it('same seed and parameters give the same world', () => {
    const a = make(42, 20);
    const b = make(42, 20);
    expect(a.locations).toEqual(b.locations);
    expect(make(43, 20).locations).not.toEqual(a.locations);
  });

  it('creates the requested number of locations (clamped to the allowed range)', () => {
    expect(make(1, 20).locations).toHaveLength(20);
    expect(make(1, 1).locations).toHaveLength(WORLD_CONFIG.locationCount.min);
    expect(make(1, 1000).locations).toHaveLength(WORLD_CONFIG.locationCount.max);
  });

  it('200 seeds × sizes 5…60: connected, planar, travel times 1–3, symmetric', () => {
    for (let seed = 0; seed < 200; seed++) {
      const n = 5 + (seed % 56);
      const w = make(seed * 7919 + 1, n);
      expect(isConnected(w), `seed ${seed}`).toBe(true);
      expect(hasCrossings(w), `seed ${seed}`).toBe(false);
      for (const l of w.locations) {
        expect(l.neighbors.length).toBeGreaterThan(0);
        expect(l.neighbors.length).toBeLessThanOrEqual(WORLD_CONFIG.maxDegree);
        for (const nb of l.neighbors) {
          expect([1, 2, 3]).toContain(nb.ticks);
          const back = w.locations[nb.id]!.neighbors.find((x) => x.id === l.id);
          expect(back?.ticks).toBe(nb.ticks);
        }
      }
    }
  });

  it('average number of neighbours is 2.5–3.5', () => {
    for (let seed = 0; seed < 200; seed++) {
      const n = 5 + (seed % 56);
      const w = make(seed * 104729 + 3, n);
      const avg = w.locations.reduce((s, l) => s + l.neighbors.length, 0) / n;
      expect(avg, `seed ${seed}, n ${n}`).toBeGreaterThanOrEqual(2.5);
      expect(avg, `seed ${seed}, n ${n}`).toBeLessThanOrEqual(3.5);
    }
  });

  it('names are unique and agree in gender', () => {
    for (let seed = 0; seed < 50; seed++) {
      const names = make(seed, 60).locations.map((l) => l.name);
      expect(new Set(names).size).toBe(names.length);
    }
    const all = make(5, 60).locations.map((l) => l.name);
    expect(all.some((n) => /^\S+ая /.test(n) || /^\S+ий /.test(n) || /^\S+ый /.test(n))).toBe(true);
    expect(all.some((n) => /ый роща|ий роща|ая ручей/.test(n))).toBe(false);
  });

  it('average capacity ≈ 30 × abundance multiplier; initial stock is within 30–100%', () => {
    for (const a of WORLD_CONFIG.abundance) {
      let sum = 0;
      let count = 0;
      for (let seed = 0; seed < 100; seed++) {
        for (const l of make(seed, 60, a.id).locations) {
          sum += l.capacity[0]!;
          count++;
          expect(l.food[0]! / l.capacity[0]!).toBeGreaterThanOrEqual(0.3 - 1e-9);
          expect(l.food[0]!).toBeLessThanOrEqual(l.capacity[0]! + 1e-9);
        }
      }
      expect(sum / count / a.multiplier).toBeGreaterThan(28.5);
      expect(sum / count / a.multiplier).toBeLessThan(31.5);
    }
  });
});
