import type { NormalParams } from '../config';

/**
 * Food types (D-004, F-006). A new type is a new entry here: location stocks, inventories, foraging
 * and eating iterate this registry and never name a type.
 */
export interface FoodDef {
  id: string;
  /** UI name. */
  label: string;
  /** What one unit restores when eaten: a need and the amount. */
  restores: { need: string; amount: number };
  /** Weight of one unit, against the carrying capacity. */
  weight: number;
  /** Capacity K of a location, units, before the abundance multiplier. */
  capacity: NormalParams;
  /** Logistic growth rate r, per day. */
  growthRate: NormalParams;
  /** Initial stock as a share of capacity. */
  initialFill: NormalParams;
}

export const FOOD_TYPES: readonly FoodDef[] = [
  {
    id: 'fruit',
    label: 'Фрукты',
    restores: { need: 'satiety', amount: 10 },
    weight: 5,
    capacity: { mean: 30, sd: 12, min: 5, max: 80 },
    growthRate: { mean: 1.0, sd: 0.25, min: 0.4, max: 1.6 },
    initialFill: { mean: 0.7, sd: 0.2, min: 0.3, max: 1.0 },
  },
];

/** Index of a food type in FOOD_TYPES; throws on an unknown id. */
export function foodIndex(id: string): number {
  const i = FOOD_TYPES.findIndex((f) => f.id === id);
  if (i < 0) throw new Error(`Unknown food type: ${id}`);
  return i;
}
