import type { Rng } from '../engine/rng';
import type { DesireId } from './desireScale';
import { canCarryMore, eat, forage } from './foraging';
import { needIndex } from './needs';
import { canTravel, pickTarget, TRAVEL } from './travel';

/**
 * Actions (spec 4.3, 4.4). A new action is a new entry here: the engine applies `effects`, checks the
 * end condition, computes the desire weight, rolls interrupts and calls `perform` generically.
 *
 * Desire weight = base weight (verbal scale) × curves × modifiers. The chance to choose an action is
 * proportional to weight^(1/T), see CHOICE_CONFIG.temperature.
 */
export interface ActionDef {
  id: string;
  /** UI name. */
  label: string;
  /** Map category id from ACTION_CATEGORIES. */
  category: string;
  /** The hommi is asleep while doing it: no awake drift of needs, hollow dot on the map. */
  sleeping: boolean;
  /** Change of needs per tick, by need id. Values are clamped to the need's range. */
  effects: Readonly<Record<string, number>>;
  /**
   * How long it lasts: a fixed number of ticks, until a need falls to `atMost` (checked after each
   * tick), or the travel time of the road taken (only with `travel`).
   */
  duration: { ticks: number } | { untilNeed: string; atMost: number } | { edge: true };
  /** Base desire weight from the verbal scale. */
  desire: DesireId;
  /** Smooth curves multiplied into the weight. */
  curves?: readonly CurveDef[];
  /** Named multipliers of the weight; shown in the decision log. */
  modifiers?: readonly ModifierDef[];
  /** Whether the action can be chosen now; missing → always. */
  available?: (ctx: ActionContext) => boolean;
  /**
   * Conditions that may cut a multi-tick action short. Each tick of the action every condition rolls
   * its chance; on success the action ends with the effect accumulated so far.
   */
  interrupts?: readonly InterruptDef[];
  /**
   * Outcome beyond `effects`, run on every tick of the action after the effects: random finds,
   * moving food between the location and the inventory…
   */
  perform?: (ctx: ActionContext) => void;
  /**
   * The action is a trip: when it is chosen, `pickTarget` returns the index of the road in
   * `ctx.here.neighbors`. On the road the hommi is in no location and cannot be interrupted; on the
   * last tick it arrives at the other end.
   */
  travel?: { pickTarget: (ctx: ActionContext) => number };
}

/**
 * Smooth logistic curve of a need, taken as a share of its maximum (0…1). Rising by default
 * (more need → larger value), `falling` for needs that are bad when low (satiety). Normalised so
 * that it equals exactly 1 at the extreme end (share 1 when rising, share 0 when falling).
 */
export interface CurveDef {
  need: string;
  /** Share of the maximum where the curve is at half its height. */
  center: number;
  /** Steepness: a smaller width is a sharper transition, in shares of the maximum. */
  width: number;
  falling?: boolean;
}

/**
 * Smooth step between two shares: ×1 at `from` or beyond, ×factor at `to` or beyond. In between the
 * multiplier changes geometrically (×1 → ×10 → ×100 at equal steps), because weights span orders of
 * magnitude. Shown in the log only while it is not ×1.
 */
interface StepModifier {
  label: string;
  need: string;
  from: number;
  to: number;
  factor: number;
}

export type ModifierDef =
  /** ×(1 + perPoint·(trait − mean)), see CHOICE_CONFIG.trait. UI name: the trait's label. */
  | { kind: 'trait'; trait: string }
  /** ×night at night, ×day otherwise. UI names: «Ночь» / «День». */
  | { kind: 'timeOfDay'; night: number; day: number }
  /** Step by the need's share of its maximum. */
  | ({ kind: 'need' } & StepModifier)
  /**
   * Step by the need's share counting food carried that restores it: «satiety + what is in the
   * pocket». May exceed 1.
   */
  | ({ kind: 'supply' } & StepModifier)
  /**
   * Step by how full the hommi's location is with food (0…1, see `locationFill`). With `gate` it
   * acts in full only when a need (counting food carried, as `supply`) is low: no strength at
   * `gate.from` or above, full strength at `gate.to` or below.
   */
  | { kind: 'fill'; label: string; from: number; to: number; factor: number; gate?: FillGate };

export interface FillGate {
  need: string;
  from: number;
  to: number;
}

export interface InterruptDef {
  /** UI name of the reason: «Проснулся: сильный голод» uses «сильный голод». */
  label: string;
  /** Chance per tick at the extreme end of the curve. */
  chance: number;
  curve: CurveDef;
}

/** The hommi as actions see it. */
export interface HommiView {
  readonly needs: Float64Array;
  readonly needMax: Float64Array;
  readonly traits: Float64Array;
  /** Units carried per food type (FOOD_TYPES order). */
  readonly inventory: Float64Array;
  /** Carrying capacity by weight. */
  readonly carryMax: number;
}

/** The hommi's location as actions see it. Arrays are per food type. */
export interface LocationView {
  readonly food: Float64Array;
  readonly capacity: Float64Array;
  /** Roads from here: neighbour location id and travel time in ticks. */
  readonly neighbors: readonly { readonly id: number; readonly ticks: number }[];
}

/** What `available` and `perform` work with. Typed arrays may be changed by `perform`. */
export interface ActionContext {
  hommi: HommiView;
  here: LocationView;
  rng: Rng;
}

const STAMINA = needIndex('stamina');

/** Strong hunger: satiety below 10% of the maximum, at full strength at 0. */
const STRONG_HUNGER_FROM = 0.1;

export const ACTIONS: readonly ActionDef[] = [
  {
    id: 'sleep',
    label: 'Сон',
    category: 'recovery',
    sleeping: true,
    effects: { stamina: 10, sleepiness: -2 },
    duration: { untilNeed: 'sleepiness', atMost: 0 },
    desire: 'necessary',
    // Sleepiness max is 48, so 16 h awake ≈ share 0.33.
    curves: [{ need: 'sleepiness', center: 0.36, width: 0.025 }],
    modifiers: [
      { kind: 'timeOfDay', night: 1.5, day: 0.2 },
      // A starving hommi keeps awake hoping to find food…
      {
        kind: 'need',
        label: 'Сильный голод',
        need: 'satiety',
        from: STRONG_HUNGER_FROM,
        to: 0,
        factor: 0.01,
      },
      // …until a day or two without sleep outweighs even the hunger (sleepiness 24 → 48).
      { kind: 'need', label: 'Валится с ног', need: 'sleepiness', from: 0.5, to: 1, factor: 1e5 },
    ],
    interrupts: [
      {
        label: 'сильный голод',
        // 2% per hour at satiety 0, ≈ 0.5% at 5%, practically 0 from 10%.
        chance: 0.02,
        curve: { need: 'satiety', center: 0.035, width: 0.012, falling: true },
      },
    ],
  },
  {
    id: 'rest',
    label: 'Отдых',
    category: 'recovery',
    sleeping: false,
    effects: { stamina: 5 },
    duration: { ticks: 1 },
    desire: 'whyNot',
    modifiers: [{ kind: 'need', label: 'Нет сил', need: 'stamina', from: 0.4, to: 0, factor: 10 }],
  },
  {
    id: 'forage',
    label: 'Поиск еды',
    category: 'work',
    sleeping: false,
    effects: { stamina: -10 },
    duration: { ticks: 1 },
    desire: 'whyNot',
    modifiers: [
      { kind: 'trait', trait: 'diligence' },
      { kind: 'timeOfDay', night: 0.1, day: 1 },
      // The hommi sees that the place is bare: searching it is mostly useless (F-007).
      { kind: 'fill', label: 'Здесь мало еды', from: 0.5, to: 0, factor: 0.1 },
      // Hunger not covered by the food in the pocket: a fed hommi with an empty pocket still
      // gathers in advance, a hungry one with nothing to eat searches at all costs.
      { kind: 'supply', label: 'Голод', need: 'satiety', from: 1.5, to: 0, factor: 200 },
    ],
    available: (ctx) => ctx.hommi.needs[STAMINA]! >= 10 && canCarryMore(ctx),
    perform: forage,
  },
  {
    id: 'eat',
    label: 'Еда',
    category: 'recovery',
    sleeping: false,
    effects: {},
    duration: { ticks: 1 },
    desire: 'unlikely',
    modifiers: [{ kind: 'need', label: 'Голод', need: 'satiety', from: 0.8, to: 0, factor: 3800 }],
    available: (ctx) => ctx.hommi.inventory.some((n) => n >= 1),
    perform: eat,
  },
  {
    id: 'travel',
    label: 'Переход',
    category: 'travel',
    sleeping: false,
    effects: { stamina: -TRAVEL.staminaPerTick },
    duration: { edge: true },
    // A fed hommi sometimes wanders off for no reason.
    desire: 'unlikely',
    modifiers: [
      { kind: 'timeOfDay', night: 0.1, day: 1 },
      // Hunger not covered by the food in the pocket, as for foraging, but weaker: a hungry hommi
      // in a good place mostly searches here.
      { kind: 'supply', label: 'Голод', need: 'satiety', from: 1.5, to: 0, factor: 50 },
      // A bare place pushes out only the hungry: a fed hommi with food in hand stays.
      {
        kind: 'fill',
        label: 'Здесь мало еды',
        from: 0.5,
        to: 0,
        factor: 10,
        gate: { need: 'satiety', from: 0.8, to: 0.3 },
      },
    ],
    available: canTravel,
    travel: { pickTarget },
  },
];

/** Index of an action in ACTIONS; throws on an unknown id. */
export function actionIndex(id: string): number {
  const i = ACTIONS.findIndex((a) => a.id === id);
  if (i < 0) throw new Error(`Unknown action: ${id}`);
  return i;
}
