import type { HommiInfo, HommiJournal, HommiState, SpawnMode } from '../../shared/protocol';
import { CHOICE_CONFIG, HOMMI_CONFIG, SIM_CONFIG } from '../config';
import { NAME_BLOCKLIST, NAME_ENDINGS, NAME_SHAPE, NAME_SYLLABLES } from '../content/hommiNames';
import type { ActionContext, LocationView } from '../content/actions';
import { FOOD_TYPES } from '../content/food';
import { NEEDS, needIndex, needMaxima } from '../content/needs';
import { TRAITS, traitIndex } from '../content/traits';
import {
  activeModifiers,
  chooseAction,
  DEFAULT_ACTIONS,
  rollInterrupt,
  type ActionSet,
  type CompiledAction,
} from './choice';
import { Journal } from './journal';
import { chance, clamp, int, normal } from './random';
import type { Rng } from './rng';

export interface Hommi {
  id: number;
  name: string;
  /** Age in ticks. */
  ageTicks: number;
  /** Trait values in TRAITS order. */
  traits: Float64Array;
  /** Need values in NEEDS order, each within [0, needMax[i]]. */
  needs: Float64Array;
  /** Need maxima in NEEDS order (derived from traits; traits do not change in MVP). */
  needMax: Float64Array;
  /** Current location; on the road — the one the hommi left (it arrives on the last tick). */
  location: number;
  /** On the road: id of the location the hommi is going to; -1 otherwise. */
  travelTo: number;
  /** Index in the action set of the current action (or the last one, if `actionDone`); -1 before the first tick. */
  action: number;
  /** The action has finished: on the next tick the hommi chooses a new one. */
  actionDone: boolean;
  /** Ticks already spent in the current action. */
  actionTicks: number;
  /** Length of the current action in ticks (fixed or the road's travel time); 0 for "until a need". */
  actionLength: number;
  /** Last decisions and interrupts. */
  journal: Journal;
  /** Units carried per food type (FOOD_TYPES order). */
  inventory: Float64Array;
  /** Carrying capacity by weight (derived from traits). */
  carryMax: number;
  alive: boolean;
  /** Tick of death, -1 while alive. */
  diedAt: number;
  /** Cause of death for the UI («от голода»), null while alive. */
  deathCause: string | null;
}

const TICKS_PER_YEAR = (SIM_CONFIG.hoursPerDay * SIM_CONFIG.daysPerYear) / SIM_CONFIG.hoursPerTick;

// --- creation -----------------------------------------------------------------------------------

export function createHommis(
  rng: Rng,
  count: number,
  locationCount: number,
  spawnMode: SpawnMode,
  set: ActionSet = DEFAULT_ACTIONS,
): Hommi[] {
  const names = makeHommiNames(rng, count);
  const home = int(rng, 0, locationCount - 1);
  const a = HOMMI_CONFIG.startAge;
  const hommis: Hommi[] = [];
  for (let id = 0; id < count; id++) {
    const traits = new Float64Array(TRAITS.length);
    TRAITS.forEach((t, i) => {
      traits[i] = normal(rng, t.start.mean, t.start.sd, t.start.min, t.start.max);
    });
    const needMax = needMaxima(traits);
    const needs = new Float64Array(NEEDS.length);
    NEEDS.forEach((n, i) => {
      needs[i] = n.start === 'max' ? needMax[i]! : 0;
    });
    const ageYears = normal(rng, a.mean, a.sd, a.min, a.max);
    const c = HOMMI_CONFIG.carry;
    hommis.push({
      id,
      name: names[id]!,
      ageTicks: Math.round(ageYears * TICKS_PER_YEAR),
      traits,
      needs,
      needMax,
      location: spawnMode === 'together' ? home : int(rng, 0, locationCount - 1),
      travelTo: -1,
      action: -1,
      actionDone: true,
      actionTicks: 0,
      actionLength: 0,
      journal: new Journal(CHOICE_CONFIG.journalSize, set.actions.length),
      inventory: new Float64Array(FOOD_TYPES.length),
      carryMax: c.base + c.perPoint * traits[traitIndex(c.trait)]!,
      alive: true,
      diedAt: -1,
      deathCause: null,
    });
  }
  return hommis;
}

/** Unique gender-neutral names of 2–3 syllables with an optional final consonant. */
export function makeHommiNames(rng: Rng, count: number): string[] {
  const used = new Set<string>();
  const names: string[] = [];
  let attempts = 0;
  while (names.length < count) {
    attempts++;
    const syllables = chance(rng, NAME_SHAPE.threeSyllables) ? 3 : 2;
    let raw = '';
    for (let i = 0; i < syllables; i++) raw += pick(rng, NAME_SYLLABLES);
    if (chance(rng, NAME_SHAPE.ending)) raw += pick(rng, NAME_ENDINGS);
    if (raw.length < 3 || NAME_BLOCKLIST.some((b) => raw.includes(b))) continue;
    let name = raw[0]!.toUpperCase() + raw.slice(1);
    // Practically unreachable (tens of thousands of combinations), but never loop forever.
    if (attempts > count * 50) name = `${name} ${names.length + 1}`;
    if (used.has(name)) continue;
    used.add(name);
    names.push(name);
  }
  return names;
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[int(rng, 0, items.length - 1)]!;
}

// --- tick -----------------------------------------------------------------------------------------

/** Background drift conditions compiled to indices: [need, other need, atLeast, atMost, awake, asleep]. */
interface CompiledDrift {
  need: number;
  other: number;
  atLeast: number;
  atMost: number;
  awake: number;
  asleep: number;
}

const DRIFT_WHEN: readonly CompiledDrift[][] = NEEDS.map((n, need) =>
  (n.driftWhen ?? []).map((c) => ({
    need,
    other: needIndex(c.need),
    atLeast: c.atLeast ?? 0,
    atMost: c.atMost ?? 1,
    awake: c.awake,
    asleep: c.asleep,
  })),
);

/** Reused for every hommi of a tick: no allocation per step. */
const ctx: ActionContext = {
  hommi: null as unknown as Hommi,
  here: null as unknown as LocationView,
  rng: null as unknown as Rng,
};

/**
 * One tick of a living hommi: background drift → maybe die → maybe interrupt the running action →
 * choose a new action if idle → apply it (effects, then `perform`) → maybe die → maybe finish it.
 * `tick` is the world tick being played, `hour` its hour, `here` the hommi's location.
 */
export function stepHommi(
  h: Hommi,
  rng: Rng,
  tick: number,
  hour: number,
  here: LocationView,
  set: ActionSet = DEFAULT_ACTIONS,
): void {
  if (!h.alive) return;
  h.ageTicks++;
  ctx.hommi = h;
  ctx.here = here;
  ctx.rng = rng;

  const asleep = !h.actionDone && set.actions[h.action]!.def.sleeping;
  for (let i = 0; i < NEEDS.length; i++) {
    const d = NEEDS[i]!.drift;
    addNeed(h, i, asleep ? d.asleep : d.awake);
    const conds = DRIFT_WHEN[i]!;
    for (let j = 0; j < conds.length; j++) {
      const c = conds[j]!;
      const max = h.needMax[c.other]!;
      const share = max > 0 ? h.needs[c.other]! / max : 0;
      if (share >= c.atLeast && share <= c.atMost) addNeed(h, i, asleep ? c.asleep : c.awake);
    }
  }
  if (checkDeath(h, tick)) return;

  // A trip is never interrupted: the hommi is on the road.
  if (!h.actionDone && h.travelTo < 0) {
    const reason = rollInterrupt(set.actions[h.action]!, ctx);
    if (reason >= 0) {
      h.journal.pushInterrupt(tick, h.action, reason);
      h.actionDone = true;
    }
  }

  if (h.actionDone) {
    const chosen = chooseAction(set, ctx, hour);
    const c = set.actions[chosen]!;
    h.actionLength = c.fixedTicks;
    h.travelTo = -1;
    if (c.def.travel) {
      const road = here.neighbors[c.def.travel.pickTarget(ctx)]!;
      h.travelTo = road.id;
      h.actionLength = road.ticks;
    }
    h.journal.pushChoice(tick, chosen, set.scratch, activeModifiers(c, ctx, hour), h.travelTo);
    h.action = chosen;
    h.actionDone = false;
    h.actionTicks = 0;
  }

  const a = set.actions[h.action]!;
  for (let i = 0; i < a.needIdx.length; i++) addNeed(h, a.needIdx[i]!, a.delta[i]!);
  a.def.perform?.(ctx);
  h.actionTicks++;
  if (checkDeath(h, tick)) return;

  const done =
    a.untilNeed >= 0 ? h.needs[a.untilNeed]! <= a.atMost : h.actionTicks >= h.actionLength;
  if (done) {
    h.actionDone = true;
    if (h.travelTo >= 0) {
      h.location = h.travelTo;
      h.travelTo = -1;
    }
  }
}

function addNeed(h: Hommi, i: number, delta: number): void {
  if (delta !== 0) h.needs[i] = clamp(h.needs[i]! + delta, 0, h.needMax[i]!);
}

/** Die if a need with `deathAtZero` has reached 0. The last action stays as it was. */
function checkDeath(h: Hommi, tick: number): boolean {
  for (let i = 0; i < NEEDS.length; i++) {
    const cause = NEEDS[i]!.deathAtZero;
    if (cause !== undefined && h.needs[i]! <= 0) {
      h.alive = false;
      h.diedAt = tick;
      h.deathCause = cause;
      h.actionDone = true;
      // Died on the road: counted in the location it left.
      h.travelTo = -1;
      return true;
    }
  }
  return false;
}

// --- protocol -------------------------------------------------------------------------------------

export function hommiInfoOf(h: Hommi): HommiInfo {
  return { id: h.id, name: h.name, traits: Array.from(h.traits), needMax: Array.from(h.needMax) };
}

export function hommiStateOf(h: Hommi, set: ActionSet = DEFAULT_ACTIONS): HommiState {
  const a = h.action >= 0 ? set.actions[h.action]! : undefined;
  return {
    location: h.location,
    action: a ? a.def.id : null,
    remaining: a && !h.actionDone ? remainingTicks(h, a) : 0,
    travel:
      h.travelTo >= 0 && !h.actionDone
        ? { to: h.travelTo, done: h.actionTicks, total: h.actionLength }
        : null,
    age: h.ageTicks / TICKS_PER_YEAR,
    needs: Array.from(h.needs),
    carried: Array.from(h.inventory),
    dead: h.alive ? null : { tick: h.diedAt, cause: h.deathCause ?? '' },
  };
}

function remainingTicks(h: Hommi, a: CompiledAction): number {
  if (a.untilNeed < 0) return Math.max(0, h.actionLength - h.actionTicks);
  let rate = 0;
  for (let i = 0; i < a.needIdx.length; i++) if (a.needIdx[i] === a.untilNeed) rate = a.delta[i]!;
  if (rate >= 0) return 0;
  return Math.max(0, Math.ceil((h.needs[a.untilNeed]! - a.atMost) / -rate));
}

export function hommiJournalOf(h: Hommi, set: ActionSet = DEFAULT_ACTIONS): HommiJournal {
  return { hommi: h.id, entries: h.journal.entries(set) };
}
