import { weightedIndex } from '../engine/random';
import type { ActionContext, LocationView } from './actions';
import { FOOD_TYPES } from './food';
import { needIndex } from './needs';

/**
 * «Перейти» (spec 4.3, F-007). Without memory of places the hommi knows nothing about the
 * neighbouring locations: the target is a random neighbour, nearer ones more often.
 */
export const TRAVEL = {
  /** Stamina spent per tick on the road. */
  staminaPerTick: 5,
} as const;

const STAMINA = needIndex('stamina');

/**
 * How full a location is with food, 0…1, counted by what the food restores, so it does not depend
 * on the number of food types: Σ stock × restores / Σ capacity × restores.
 */
export function locationFill(here: LocationView): number {
  let food = 0;
  let cap = 0;
  for (let t = 0; t < FOOD_TYPES.length; t++) {
    const a = FOOD_TYPES[t]!.restores.amount;
    food += Math.max(0, here.food[t]!) * a;
    cap += here.capacity[t]! * a;
  }
  return cap > 0 ? Math.min(1, food / cap) : 0;
}

/** There is a road and enough stamina to reach even the farthest neighbour. */
export function canTravel(ctx: ActionContext): boolean {
  const ns = ctx.here.neighbors;
  if (ns.length === 0) return false;
  let longest = 0;
  for (let i = 0; i < ns.length; i++) longest = Math.max(longest, ns[i]!.ticks);
  return ctx.hommi.needs[STAMINA]! >= TRAVEL.staminaPerTick * longest;
}

let weights = new Float64Array(8);

/** Index in `ctx.here.neighbors` of the road taken: weight 1 / travel time. */
export function pickTarget(ctx: ActionContext): number {
  const ns = ctx.here.neighbors;
  if (weights.length < ns.length) weights = new Float64Array(ns.length * 2);
  weights.fill(0);
  for (let i = 0; i < ns.length; i++) weights[i] = 1 / Math.max(1, ns[i]!.ticks);
  return weightedIndex(ctx.rng, weights);
}
