import type { LocationInfo, WorldSnapshot } from '../shared/protocol';
import { FOOD_TYPES } from '../sim/content/food';

/** Total food capacity of a location over all food types. */
export function totalCapacity(loc: LocationInfo): number {
  return loc.capacity.reduce((a, b) => a + b, 0);
}

/** Total food stock of a location over all food types. */
export function totalFood(snapshot: WorldSnapshot | null, id: number): number {
  return snapshot?.food[id]?.reduce((a, b) => a + b, 0) ?? 0;
}

/** «еда — 3»; with several food types: «фрукты — 2, корешки — 1»; «ничего». */
export function carriedWord(carried: readonly number[]): string {
  const total = carried.reduce((a, b) => a + b, 0);
  if (total === 0) return 'ничего';
  if (FOOD_TYPES.length === 1) return `еда — ${total}`;
  return FOOD_TYPES.map((f, i) => [f.label.toLowerCase(), carried[i] ?? 0] as const)
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${label} — ${n}`)
    .join(', ');
}
