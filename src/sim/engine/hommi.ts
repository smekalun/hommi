import type { HommiInfo, HommiJournal, HommiState, SpawnMode } from '../../shared/protocol';
import { CHOICE_CONFIG, HOMMI_CONFIG, SIM_CONFIG } from '../config';
import { NAME_BLOCKLIST, NAME_ENDINGS, NAME_SHAPE, NAME_SYLLABLES } from '../content/hommiNames';
import { NEEDS, needMaxima } from '../content/needs';
import { TRAITS } from '../content/traits';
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
  location: number;
  /** Index in the action set of the current action (or the last one, if `actionDone`); -1 before the first tick. */
  action: number;
  /** The action has finished: on the next tick the hommi chooses a new one. */
  actionDone: boolean;
  /** Ticks already spent in the current action. */
  actionTicks: number;
  /** Last decisions and interrupts. */
  journal: Journal;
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
      journal: new Journal(CHOICE_CONFIG.journalSize, set.actions.length),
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

/**
 * One tick of a hommi: background drift → maybe interrupt the running action → choose a new action
 * if idle → apply it → maybe finish it. `tick` is the world tick being played, `hour` its hour.
 */
export function stepHommi(
  h: Hommi,
  rng: Rng,
  tick: number,
  hour: number,
  set: ActionSet = DEFAULT_ACTIONS,
): void {
  h.ageTicks++;

  const asleep = !h.actionDone && set.actions[h.action]!.def.sleeping;
  for (let i = 0; i < NEEDS.length; i++) {
    const d = NEEDS[i]!.drift;
    addNeed(h, i, asleep ? d.asleep : d.awake);
  }

  if (!h.actionDone) {
    const reason = rollInterrupt(set.actions[h.action]!, h, rng);
    if (reason >= 0) {
      h.journal.pushInterrupt(tick, h.action, reason);
      h.actionDone = true;
    }
  }

  if (h.actionDone) {
    const chosen = chooseAction(set, h, rng, hour);
    h.journal.pushChoice(tick, chosen, set.scratch, activeModifiers(set.actions[chosen]!, h, hour));
    h.action = chosen;
    h.actionDone = false;
    h.actionTicks = 0;
  }

  const a = set.actions[h.action]!;
  for (let i = 0; i < a.needIdx.length; i++) addNeed(h, a.needIdx[i]!, a.delta[i]!);
  h.actionTicks++;

  const done = a.untilNeed >= 0 ? h.needs[a.untilNeed]! <= a.atMost : h.actionTicks >= a.fixedTicks;
  if (done) h.actionDone = true;
}

function addNeed(h: Hommi, i: number, delta: number): void {
  if (delta !== 0) h.needs[i] = clamp(h.needs[i]! + delta, 0, h.needMax[i]!);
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

export function hommiJournalOf(h: Hommi, set: ActionSet = DEFAULT_ACTIONS): HommiJournal {
  return { hommi: h.id, entries: h.journal.entries(set) };
}
