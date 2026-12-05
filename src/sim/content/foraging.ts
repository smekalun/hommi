import { CHOICE_CONFIG } from '../config';
import { chance, weightedIndex } from '../engine/random';
import type { ActionContext } from './actions';
import { FOOD_TYPES } from './food';
import { needIndex } from './needs';
import { traitIndex } from './traits';

/**
 * Outcomes of «Поиск еды» and «Еда» (spec 4.3, F-006). Iterate FOOD_TYPES, never name a type.
 */
export const FORAGE = {
  /** Success chance of an average gatherer in a full location. */
  baseChance: 0.7,
  /** The chance scales with the location's fill (stock / capacity) to this power. */
  fillPower: 0.85,
  /** Units found on success: 1, 2, 3 with these weights. */
  amountWeights: [0.5, 0.35, 0.15],
} as const;

const FORAGING = traitIndex('foraging');

/** Total weight carried. */
export function carriedWeight(ctx: ActionContext): number {
  let w = 0;
  const inv = ctx.hommi.inventory;
  for (let t = 0; t < FOOD_TYPES.length; t++) w += inv[t]! * FOOD_TYPES[t]!.weight;
  return w;
}

/** Whole units of a food type that still fit by weight. */
function room(ctx: ActionContext, t: number): number {
  return Math.floor((ctx.hommi.carryMax - carriedWeight(ctx)) / FOOD_TYPES[t]!.weight + 1e-9);
}

/** At least one unit of some food type still fits. */
export function canCarryMore(ctx: ActionContext): boolean {
  for (let t = 0; t < FOOD_TYPES.length; t++) if (room(ctx, t) >= 1) return true;
  return false;
}

/** Skill multiplier: the standard trait rule ±10% per point from the mean (spec 4.4). */
function skillFactor(ctx: ActionContext): number {
  const { mean, perPoint } = CHOICE_CONFIG.trait;
  return Math.max(0, 1 + perPoint * (ctx.hommi.traits[FORAGING]! - mean));
}

/** Chance to find food of type `t` in the hommi's location in one tick. */
export function forageChance(ctx: ActionContext, t: number): number {
  const cap = ctx.here.capacity[t]!;
  if (!(cap > 0) || ctx.here.food[t]! < 1) return 0;
  const fill = Math.min(1, ctx.here.food[t]! / cap);
  return Math.min(1, FORAGE.baseChance * skillFactor(ctx) * Math.pow(fill, FORAGE.fillPower));
}

const typeWeights = new Float64Array(FOOD_TYPES.length);

/**
 * One tick of foraging: pick a food type (more likely where there is more of it), roll the chance,
 * take 1–3 whole units — no more than the location has and the hommi can carry.
 */
export function forage(ctx: ActionContext): void {
  for (let t = 0; t < FOOD_TYPES.length; t++) {
    typeWeights[t] = room(ctx, t) >= 1 ? Math.floor(ctx.here.food[t]!) : 0;
  }
  const t = weightedIndex(ctx.rng, typeWeights);
  if (t < 0 || !chance(ctx.rng, forageChance(ctx, t))) return;
  const wanted = weightedIndex(ctx.rng, FORAGE.amountWeights) + 1;
  const n = Math.min(wanted, Math.floor(ctx.here.food[t]!), room(ctx, t));
  if (n <= 0) return;
  ctx.here.food[t] = ctx.here.food[t]! - n;
  ctx.hommi.inventory[t] = ctx.hommi.inventory[t]! + n;
}

const RESTORES = FOOD_TYPES.map((f) => needIndex(f.restores.need));

/**
 * One tick of eating: whole units, as many as keep each restored need at or below its maximum and as
 * close to it as possible; all of it if there is less.
 */
export function eat(ctx: ActionContext): void {
  const { needs, needMax, inventory } = ctx.hommi;
  for (let t = 0; t < FOOD_TYPES.length; t++) {
    const need = RESTORES[t]!;
    const amount = FOOD_TYPES[t]!.restores.amount;
    const fit = Math.floor((needMax[need]! - needs[need]!) / amount + 1e-9);
    const n = Math.min(fit, Math.floor(inventory[t]!));
    if (n <= 0) continue;
    inventory[t] = inventory[t]! - n;
    needs[need] = needs[need]! + n * amount;
  }
}
