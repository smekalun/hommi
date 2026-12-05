import { CHOICE_CONFIG } from '../config';
import {
  ACTIONS,
  type ActionContext,
  type ActionDef,
  type CurveDef,
  type HommiView,
  type ModifierDef,
} from '../content/actions';
import { desireWeight } from '../content/desireScale';
import { FOOD_TYPES } from '../content/food';
import { needIndex } from '../content/needs';
import { locationFill } from '../content/travel';
import { TRAITS, traitIndex } from '../content/traits';
import { chance, weightedIndex } from './random';
import { isNight } from './time';

/**
 * Action choice (spec 4.4, D-005, D-009): desire weight = base × curves × modifiers, the chance to
 * choose ∝ weight^(1/T); and interrupts of multi-tick actions. The action registry is compiled once
 * into need/trait indices, so a tick does no lookups and no allocations.
 */

/** What the choice reads: the hommi, its location, the random generator. */
export type ChoiceSubject = ActionContext;

interface CompiledCurve {
  need: number;
  center: number;
  width: number;
  /** +1 rising, −1 falling. */
  sign: number;
  /** Value of the raw logistic at the extreme end: the curve is divided by it. */
  norm: number;
}

type ModKind = ModifierDef['kind'];

interface CompiledModifier {
  kind: ModKind;
  /** Trait or need index. */
  index: number;
  night: number;
  day: number;
  from: number;
  to: number;
  factor: number;
  label: string;
  /** For 'supply': amount each food type adds to the need per unit carried (0 if it does not). */
  supply: Float64Array | null;
  /** For 'fill' with a gate: the gate need (-1 — no gate), its bounds and supply per food type. */
  gateNeed: number;
  gateFrom: number;
  gateTo: number;
  gateSupply: Float64Array | null;
}

interface CompiledInterrupt {
  label: string;
  chance: number;
  curve: CompiledCurve;
}

export interface CompiledAction {
  def: ActionDef;
  needIdx: Int32Array;
  delta: Float64Array;
  fixedTicks: number;
  /** Lasts the travel time of the road taken (`duration: { edge: true }`). */
  edge: boolean;
  /** For "until a need falls to atMost" actions: the need index, otherwise -1. */
  untilNeed: number;
  atMost: number;
  base: number;
  curves: readonly CompiledCurve[];
  modifiers: readonly CompiledModifier[];
  interrupts: readonly CompiledInterrupt[];
}

/** A compiled action registry. The world uses DEFAULT_ACTIONS; tests may build their own. */
export interface ActionSet {
  actions: readonly CompiledAction[];
  /** Reusable buffer for weights during a choice. */
  scratch: Float64Array;
}

export function compileActions(defs: readonly ActionDef[]): ActionSet {
  const actions = defs.map((def): CompiledAction => {
    const entries = Object.entries(def.effects);
    const d = def.duration;
    if ((def.modifiers?.length ?? 0) > 32) throw new Error(`Too many modifiers: ${def.id}`);
    if ('edge' in d !== (def.travel !== undefined)) {
      throw new Error(`Travel and edge duration go together: ${def.id}`);
    }
    return {
      def,
      needIdx: Int32Array.from(entries.map(([id]) => needIndex(id))),
      delta: Float64Array.from(entries.map(([, v]) => v)),
      fixedTicks: 'ticks' in d ? d.ticks : 0,
      edge: 'edge' in d,
      untilNeed: 'untilNeed' in d ? needIndex(d.untilNeed) : -1,
      atMost: 'untilNeed' in d ? d.atMost : 0,
      base: desireWeight(def.desire),
      curves: (def.curves ?? []).map(compileCurve),
      modifiers: (def.modifiers ?? []).map(compileModifier),
      interrupts: (def.interrupts ?? []).map((i) => ({
        label: i.label,
        chance: i.chance,
        curve: compileCurve(i.curve),
      })),
    };
  });
  return { actions, scratch: new Float64Array(actions.length) };
}

function compileCurve(c: CurveDef): CompiledCurve {
  const sign = c.falling ? -1 : 1;
  const extreme = c.falling ? 0 : 1;
  return {
    need: needIndex(c.need),
    center: c.center,
    width: c.width,
    sign,
    norm: logistic((sign * (extreme - c.center)) / c.width),
  };
}

function compileModifier(m: ModifierDef): CompiledModifier {
  const base = {
    night: 1,
    day: 1,
    from: 0,
    to: 0,
    factor: 1,
    index: -1,
    supply: null,
    gateNeed: -1,
    gateFrom: 0,
    gateTo: 0,
    gateSupply: null,
  };
  switch (m.kind) {
    case 'trait': {
      const index = traitIndex(m.trait);
      return { ...base, kind: 'trait', index, label: TRAITS[index]!.label };
    }
    case 'timeOfDay':
      return { ...base, kind: 'timeOfDay', night: m.night, day: m.day, label: '' };
    case 'need':
    case 'supply': {
      const index = needIndex(m.need);
      return {
        ...base,
        kind: m.kind,
        index,
        from: m.from,
        to: m.to,
        factor: m.factor,
        label: m.label,
        supply: m.kind === 'supply' ? supplyOf(m.need) : null,
      };
    }
    case 'fill':
      return {
        ...base,
        kind: 'fill',
        from: m.from,
        to: m.to,
        factor: m.factor,
        label: m.label,
        gateNeed: m.gate ? needIndex(m.gate.need) : -1,
        gateFrom: m.gate?.from ?? 0,
        gateTo: m.gate?.to ?? 0,
        gateSupply: m.gate ? supplyOf(m.gate.need) : null,
      };
  }
}

/** Amount each food type adds to a need per unit carried (0 if it does not). */
function supplyOf(need: string): Float64Array {
  return Float64Array.from(FOOD_TYPES, (f) => (f.restores.need === need ? f.restores.amount : 0));
}

export const DEFAULT_ACTIONS: ActionSet = compileActions(ACTIONS);

// --- curves and modifiers -------------------------------------------------------------------------

function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function share(h: HommiView, need: number): number {
  const max = h.needMax[need]!;
  return max > 0 ? h.needs[need]! / max : 0;
}

function curveValue(c: CompiledCurve, s: number): number {
  return logistic((c.sign * (s - c.center)) / c.width) / c.norm;
}

function modifierFactor(m: CompiledModifier, ctx: ChoiceSubject, hour: number): number {
  const h = ctx.hommi;
  switch (m.kind) {
    case 'trait': {
      const { mean, perPoint } = CHOICE_CONFIG.trait;
      return Math.max(0, 1 + perPoint * (h.traits[m.index]! - mean));
    }
    case 'timeOfDay':
      return isNight(hour) ? m.night : m.day;
    case 'need':
      return stepFactor(m, share(h, m.index));
    case 'supply':
      return stepFactor(m, supplyShare(h, m.index, m.supply!));
    case 'fill': {
      let strength = smoothStep(m.from, m.to, locationFill(ctx.here));
      if (m.gateNeed >= 0) {
        strength *= smoothStep(m.gateFrom, m.gateTo, supplyShare(h, m.gateNeed, m.gateSupply!));
      }
      return Math.pow(m.factor, strength);
    }
  }
}

/** Share of a need's maximum counting the food carried that restores it; may exceed 1. */
function supplyShare(h: HommiView, need: number, supply: Float64Array): number {
  let v = h.needs[need]!;
  for (let t = 0; t < supply.length; t++) v += h.inventory[t]! * supply[t]!;
  const max = h.needMax[need]!;
  return max > 0 ? v / max : 0;
}

/** 0 at `from` or beyond, 1 at `to` or beyond, smooth in between. */
function smoothStep(from: number, to: number, s: number): number {
  const t = clamp01((from - s) / (from - to));
  return t * t * (3 - 2 * t);
}

/** ×1 at `from`, ×factor at `to`, a smooth step in between, geometric in the multiplier. */
function stepFactor(m: CompiledModifier, s: number): number {
  return Math.pow(m.factor, smoothStep(m.from, m.to, s));
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** Desire weight of an action for a hommi at an hour; 0 if the action is not available. */
export function desireWeightOf(a: CompiledAction, ctx: ChoiceSubject, hour: number): number {
  if (a.def.available && !a.def.available(ctx)) return 0;
  let w = a.base;
  for (let i = 0; i < a.curves.length; i++) {
    const c = a.curves[i]!;
    w *= curveValue(c, share(ctx.hommi, c.need));
  }
  for (let i = 0; i < a.modifiers.length; i++) w *= modifierFactor(a.modifiers[i]!, ctx, hour);
  return w;
}

/**
 * Bit mask of the modifiers shown in the log for an action: time of day always, others while they
 * change the weight.
 */
export function activeModifiers(a: CompiledAction, ctx: ChoiceSubject, hour: number): number {
  let mask = 0;
  for (let i = 0; i < a.modifiers.length; i++) {
    const m = a.modifiers[i]!;
    if (m.kind === 'timeOfDay' || Math.abs(modifierFactor(m, ctx, hour) - 1) > 1e-9) {
      mask |= 1 << i;
    }
  }
  return mask;
}

/** UI names of the modifiers in a mask, for an entry made at the given hour. */
export function modifierLabels(a: CompiledAction, mask: number, hour: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < a.modifiers.length; i++) {
    if (!(mask & (1 << i))) continue;
    const m = a.modifiers[i]!;
    out.push(m.kind === 'timeOfDay' ? (isNight(hour) ? 'Ночь' : 'День') : m.label);
  }
  return out;
}

/** Choice weight from a desire weight: weight^(1/T). */
export function choiceWeight(weight: number, temperature: number): number {
  if (!(weight > 0)) return 0;
  return temperature === 1 ? weight : Math.pow(weight, 1 / temperature);
}

/**
 * Fill `set.scratch` with desire weights of every action and pick one with chance ∝ weight^(1/T).
 * Returns the index; the weights stay in `set.scratch` for the decision log.
 */
export function chooseAction(
  set: ActionSet,
  ctx: ChoiceSubject,
  hour: number,
  temperature: number = CHOICE_CONFIG.temperature,
): number {
  const w = set.scratch;
  const n = set.actions.length;
  for (let i = 0; i < n; i++) w[i] = desireWeightOf(set.actions[i]!, ctx, hour);
  let picked: number;
  if (temperature === 1) {
    picked = weightedIndex(ctx.rng, w);
  } else {
    // Rare path (T ≠ 1): transform into a second buffer, keep raw weights for the log.
    const t = transformed(set, n);
    for (let i = 0; i < n; i++) t[i] = choiceWeight(w[i]!, temperature);
    picked = weightedIndex(ctx.rng, t);
  }
  if (picked >= 0) return picked;
  // No positive weight (every action unavailable or "never" rounded to 0): the first action that
  // has no availability condition.
  const fallback = set.actions.findIndex((a) => !a.def.available);
  return fallback >= 0 ? fallback : 0;
}

const transformedBuffers = new WeakMap<ActionSet, Float64Array>();
function transformed(set: ActionSet, n: number): Float64Array {
  let b = transformedBuffers.get(set);
  if (!b) transformedBuffers.set(set, (b = new Float64Array(n)));
  return b;
}

/** Chance per tick of one interrupt condition. */
export function interruptChance(i: CompiledInterrupt, h: HommiView): number {
  return i.chance * curveValue(i.curve, share(h, i.curve.need));
}

/** Roll every interrupt condition of a running action; index of the one that fired, or -1. */
export function rollInterrupt(a: CompiledAction, ctx: ChoiceSubject): number {
  for (let i = 0; i < a.interrupts.length; i++) {
    if (chance(ctx.rng, interruptChance(a.interrupts[i]!, ctx.hommi))) return i;
  }
  return -1;
}
