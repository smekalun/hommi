import { SIM_CONFIG, WORLD_CONFIG } from '../config';
import { FOOD_TYPES } from '../content/food';
import { clamp, normal } from './random';
import type { World } from './world';

/**
 * Change of a location's food stock over `dtDays`:
 * logistic growth `r·S·(1 − S/K)·weather` plus inflow from outside
 * `K·inflow·(base + average neighbour fill)`. The inflow never vanishes, so an emptied location
 * always recovers — slowly, and even slower when its whole neighbourhood is emptied too.
 */
export function foodDelta(
  stock: number,
  capacity: number,
  growthRate: number,
  weather: number,
  neighborFill: number,
  dtDays: number,
): number {
  if (capacity <= 0) return 0;
  const { inflowPerDay, inflowNeighborBase } = WORLD_CONFIG.food;
  const growth = growthRate * stock * (1 - stock / capacity) * weather;
  const inflow = capacity * inflowPerDay * (inflowNeighborBase + neighborFill);
  return (growth + inflow) * dtDays;
}

/** Grow food of every type in every location for one tick. `newDay` re-rolls each location's weather. */
export function growFood(world: World, newDay: boolean): void {
  const locs = world.locations;
  const fill = world.scratch;
  const dtDays = SIM_CONFIG.hoursPerTick / SIM_CONFIG.hoursPerDay;
  const w = WORLD_CONFIG.food.weather;

  if (newDay) {
    for (let i = 0; i < locs.length; i++) {
      locs[i]!.weather = normal(world.rng, w.mean, w.sd, w.min, w.max);
    }
  }

  for (let t = 0; t < FOOD_TYPES.length; t++) {
    // Fills are captured first, so the result does not depend on the order of locations.
    for (let i = 0; i < locs.length; i++) {
      const l = locs[i]!;
      const cap = l.capacity[t]!;
      fill[i] = cap > 0 ? l.food[t]! / cap : 0;
    }
    for (let i = 0; i < locs.length; i++) {
      const l = locs[i]!;
      let sum = 0;
      for (let j = 0; j < l.neighbors.length; j++) sum += fill[l.neighbors[j]!.id]!;
      const neighborFill = l.neighbors.length > 0 ? sum / l.neighbors.length : 0;
      const stock = l.food[t]!;
      const cap = l.capacity[t]!;
      const next = stock + foodDelta(stock, cap, l.growthRate[t]!, l.weather, neighborFill, dtDays);
      l.food[t] = clamp(next, 0, cap);
    }
  }
}
