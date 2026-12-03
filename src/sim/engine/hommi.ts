import type { HommiInfo, HommiState, SpawnMode } from '../../shared/protocol';
import { HOMMI_CONFIG, SIM_CONFIG } from '../config';
import { ACTIONS, actionIndex, type ActionDef } from '../content/actions';
import { NAME_BLOCKLIST, NAME_ENDINGS, NAME_SHAPE, NAME_SYLLABLES } from '../content/hommiNames';
import { NEEDS, needIndex, needMaxima } from '../content/needs';
import { TRAITS } from '../content/traits';
import { chance, clamp, int, normal } from './random';
import type { Rng } from './rng';
import { isNight } from './time';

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
  location: number;
  /** Index in ACTIONS of the current action (or the last one, if `actionDone`); -1 before the first tick. */
  action: number;
  /** The action has finished: on the next tick the hommi chooses a new one. */
  actionDone: boolean;
  /** Ticks already spent in the current action. */
  actionTicks: number;
}

/** Action effects compiled to need indices once, so a tick does no lookups or allocations. */
interface CompiledAction {
  def: ActionDef;
  needIdx: Int32Array;
  delta: Float64Array;
  fixedTicks: number;
  /** For "until a need falls to atMost" actions: the need index, otherwise -1. */
  untilNeed: number;
  atMost: number;
}

const COMPILED: readonly CompiledAction[] = ACTIONS.map((def) => {
  const entries = Object.entries(def.effects);
  const d = def.duration;
  return {
    def,
    needIdx: Int32Array.from(entries.map(([id]) => needIndex(id))),
    delta: Float64Array.from(entries.map(([, v]) => v)),
    fixedTicks: 'ticks' in d ? d.ticks : 0,
    untilNeed: 'untilNeed' in d ? needIndex(d.untilNeed) : -1,
    atMost: 'untilNeed' in d ? d.atMost : 0,
  };
});

const TICKS_PER_YEAR = (SIM_CONFIG.hoursPerDay * SIM_CONFIG.daysPerYear) / SIM_CONFIG.hoursPerTick;

// --- creation -----------------------------------------------------------------------------------

export function createHommis(
  rng: Rng,
  count: number,
  locationCount: number,
  spawnMode: SpawnMode,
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
    hommis.push({
      id,
      name: names[id]!,
      ageTicks: Math.round(ageYears * TICKS_PER_YEAR),
      traits,
      needs,
      needMax,
      location: spawnMode === 'together' ? home : int(rng, 0, locationCount - 1),
      action: -1,
      actionDone: true,
      actionTicks: 0,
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

const SLEEP = actionIndex('sleep');
const REST = actionIndex('rest');
const SLEEPINESS = needIndex('sleepiness');

/** One tick of a hommi: background drift → choose an action if idle → apply it → maybe finish it. */
export function stepHommi(h: Hommi, rng: Rng, hour: number): void {
  h.ageTicks++;

  const asleep = !h.actionDone && ACTIONS[h.action]!.sleeping;
  for (let i = 0; i < NEEDS.length; i++) {
    const d = NEEDS[i]!.drift;
    addNeed(h, i, asleep ? d.asleep : d.awake);
  }

  if (h.actionDone) {
    h.action = chooseActionTemporary(h, rng, hour);
    h.actionDone = false;
    h.actionTicks = 0;
  }

  const a = COMPILED[h.action]!;
  for (let i = 0; i < a.needIdx.length; i++) addNeed(h, a.needIdx[i]!, a.delta[i]!);
  h.actionTicks++;

  const done = a.untilNeed >= 0 ? h.needs[a.untilNeed]! <= a.atMost : h.actionTicks >= a.fixedTicks;
  if (done) h.actionDone = true;
}

function addNeed(h: Hommi, i: number, delta: number): void {
  if (delta !== 0) h.needs[i] = clamp(h.needs[i]! + delta, 0, h.needMax[i]!);
}

/**
 * TEMPORARY choice for F-004 (replaced by utility + softmax in F-005): fall asleep with a probability
 * that grows smoothly with sleepiness and is higher at night; otherwise rest.
 */
export function chooseActionTemporary(h: Hommi, rng: Rng, hour: number): number {
  return chance(rng, sleepOnsetChance(h.needs[SLEEPINESS]!, hour)) ? SLEEP : REST;
}

export function sleepOnsetChance(sleepiness: number, hour: number): number {
  const c = HOMMI_CONFIG.sleepOnset;
  const logistic = 1 / (1 + Math.exp(-(sleepiness - c.center) / c.width));
  const mult = isNight(hour) ? c.nightMultiplier : c.dayMultiplier;
  return clamp(logistic * mult, 0, 1);
}

// --- protocol -------------------------------------------------------------------------------------

export function hommiInfoOf(h: Hommi): HommiInfo {
  return { id: h.id, name: h.name, traits: Array.from(h.traits), needMax: Array.from(h.needMax) };
}

export function hommiStateOf(h: Hommi): HommiState {
  const a = h.action >= 0 ? COMPILED[h.action]! : undefined;
  return {
    location: h.location,
    action: a ? a.def.id : null,
    remaining: a && !h.actionDone ? remainingTicks(h, a) : 0,
    age: h.ageTicks / TICKS_PER_YEAR,
    needs: Array.from(h.needs),
  };
}

function remainingTicks(h: Hommi, a: CompiledAction): number {
  if (a.untilNeed < 0) return Math.max(0, a.fixedTicks - h.actionTicks);
  let rate = 0;
  for (let i = 0; i < a.needIdx.length; i++) if (a.needIdx[i] === a.untilNeed) rate = a.delta[i]!;
  if (rate >= 0) return 0;
  return Math.max(0, Math.ceil((h.needs[a.untilNeed]! - a.atMost) / -rate));
}
