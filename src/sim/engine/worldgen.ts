import type { AbundanceId } from '../../shared/protocol';
import { WORLD_CONFIG, abundanceMultiplier } from '../config';
import { FOOD_TYPES } from '../content/food';
import { NAME_ADJECTIVES, NAME_NOUNS } from '../content/locationNames';
import { int, normal, uniform } from './random';
import type { Rng } from './rng';
import type { Location } from './world';

interface Point {
  x: number;
  y: number;
}

type Edge = [number, number];

/** Generate locations: positions, road graph, travel times, names and food. */
export function generateLocations(rng: Rng, count: number, abundance: AbundanceId): Location[] {
  const minDist =
    WORLD_CONFIG.minDistanceFactor *
    Math.sqrt((WORLD_CONFIG.mapWidth * WORLD_CONFIG.mapHeight) / Math.max(count, 1));
  const points = placePoints(rng, count, minDist);
  const edges = buildEdges(points, minDist);
  const names = makeNames(rng, count);
  const mult = abundanceMultiplier(abundance);
  const n = FOOD_TYPES.length;

  const locations: Location[] = points.map((p, id) => {
    const capacity = new Float64Array(n);
    const growthRate = new Float64Array(n);
    const food = new Float64Array(n);
    FOOD_TYPES.forEach((f, t) => {
      const c = f.capacity;
      capacity[t] = normal(rng, c.mean, c.sd, c.min, c.max) * mult;
      const i = f.initialFill;
      const fill = normal(rng, i.mean, i.sd, i.min, i.max);
      const g = f.growthRate;
      growthRate[t] = normal(rng, g.mean, g.sd, g.min, g.max);
      food[t] = capacity[t] * fill;
    });
    return {
      id,
      name: names[id]!,
      x: p.x,
      y: p.y,
      capacity,
      growthRate,
      food,
      weather: 1,
      neighbors: [],
    };
  });

  const lengths = edges.map(([a, b]) => dist(points[a]!, points[b]!));
  const minLen = Math.min(...lengths);
  const maxLen = Math.max(...lengths);
  const { min: tMin, max: tMax } = WORLD_CONFIG.travelTicks;
  edges.forEach(([a, b], i) => {
    const t = maxLen > minLen ? (lengths[i]! - minLen) / (maxLen - minLen) : 0;
    const ticks = tMin + Math.round(t * (tMax - tMin));
    locations[a]!.neighbors.push({ id: b, ticks });
    locations[b]!.neighbors.push({ id: a, ticks });
  });
  for (const l of locations) l.neighbors.sort((x, y) => x.id - y.id);
  return locations;
}

/** Random points in the map rectangle, no two closer than `minDist` (relaxed if space runs out). */
export function placePoints(rng: Rng, count: number, minDist: number): Point[] {
  const { mapWidth: w, mapHeight: h } = WORLD_CONFIG;
  const margin = minDist / 2;
  const points: Point[] = [];
  let d = minDist;
  while (points.length < count) {
    let placed = false;
    for (let attempt = 0; attempt < 500 && !placed; attempt++) {
      const p = { x: uniform(rng, margin, w - margin), y: uniform(rng, margin, h - margin) };
      if (points.every((q) => dist(p, q) >= d)) {
        points.push(p);
        placed = true;
      }
    }
    if (!placed) d *= 0.9;
  }
  return points;
}

/**
 * Connected planar road graph: Euclidean minimum spanning tree (connected, no crossings), then the
 * shortest non-crossing edges until the average degree reaches the target.
 */
export function buildEdges(points: Point[], minDist: number): Edge[] {
  const n = points.length;
  if (n < 2) return [];
  const edges: Edge[] = [];
  const degree = new Array<number>(n).fill(0);
  const has = new Set<number>();
  const key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  const add = (a: number, b: number) => {
    edges.push([a, b]);
    degree[a]!++;
    degree[b]!++;
    has.add(key(a, b));
  };

  // Prim's algorithm.
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Array<number>(n).fill(Infinity);
  const parent = new Array<number>(n).fill(-1);
  best[0] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i]! < best[u]!)) u = i;
    inTree[u] = true;
    if (parent[u]! >= 0) add(parent[u]!, u);
    for (let v = 0; v < n; v++) {
      const dv = dist(points[u]!, points[v]!);
      if (!inTree[v] && dv < best[v]!) {
        best[v] = dv;
        parent[v] = u;
      }
    }
  }

  const candidates: { a: number; b: number; len: number }[] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) candidates.push({ a, b, len: dist(points[a]!, points[b]!) });
  candidates.sort((x, y) => x.len - y.len);

  const targetEdges = Math.round((WORLD_CONFIG.targetAvgDegree * n) / 2);
  const clearance = WORLD_CONFIG.edgeClearanceFactor * minDist;
  for (const { a, b } of candidates) {
    if (edges.length >= targetEdges) break;
    if (has.has(key(a, b))) continue;
    if (degree[a]! >= WORLD_CONFIG.maxDegree || degree[b]! >= WORLD_CONFIG.maxDegree) continue;
    const pa = points[a]!;
    const pb = points[b]!;
    if (edges.some(([c, d]) => segmentsCross(pa, pb, points[c]!, points[d]!))) continue;
    let tooClose = false;
    for (let i = 0; i < n && !tooClose; i++) {
      if (i !== a && i !== b && pointSegmentDist(points[i]!, pa, pb) < clearance) tooClose = true;
    }
    if (tooClose) continue;
    add(a, b);
  }
  return edges;
}

/** Unique names «Прилагательное существительное» with gender agreement. */
export function makeNames(rng: Rng, count: number): string[] {
  const used = new Set<string>();
  const names: string[] = [];
  const total = NAME_ADJECTIVES.length * NAME_NOUNS.length;
  while (names.length < count) {
    const adj = NAME_ADJECTIVES[int(rng, 0, NAME_ADJECTIVES.length - 1)]!;
    const noun = NAME_NOUNS[int(rng, 0, NAME_NOUNS.length - 1)]!;
    let name = `${adj[noun.gender]} ${noun.word}`;
    if (used.size >= total) name = `${name} ${names.length + 1}`; // more locations than combinations
    if (used.has(name)) continue;
    used.add(name);
    names.push(name);
  }
  return names;
}

function dist(p: Point, q: Point): number {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** True if segments AB and CD properly intersect (sharing an endpoint does not count). */
export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  if (a === c || a === d || b === c || b === d) return false;
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function pointSegmentDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
