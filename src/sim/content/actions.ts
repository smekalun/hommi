import type { DesireId } from './desireScale';

/**
 * Actions (spec 4.3, 4.4). A new action is a new entry here: the engine applies `effects`, checks the
 * end condition, computes the desire weight and rolls interrupts generically.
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
   * How long it lasts: a fixed number of ticks, or until a need falls to `atMost` (checked after
   * each tick).
   */
  duration: { ticks: number } | { untilNeed: string; atMost: number };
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

export type ModifierDef =
  /** ×(1 + perPoint·(trait − mean)), see CHOICE_CONFIG.trait. UI name: the trait's label. */
  | { kind: 'trait'; trait: string }
  /** ×night at night, ×day otherwise. UI names: «Ночь» / «День». */
  | { kind: 'timeOfDay'; night: number; day: number }
  /**
   * ×1 while the need's share is at `from` or beyond, ×factor at `to` or beyond, a smooth step in
   * between. Shown in the log only while it is not ×1.
   */
  | { kind: 'need'; label: string; need: string; from: number; to: number; factor: number };

export interface InterruptDef {
  /** UI name of the reason: «Проснулся: сильный голод» uses «сильный голод». */
  label: string;
  /** Chance per tick at the extreme end of the curve. */
  chance: number;
  curve: CurveDef;
}

/** What `available` may look at. Grows with features (inventory, location…). */
export interface ActionContext {
  readonly needs: Float64Array;
  readonly needMax: Float64Array;
  readonly traits: Float64Array;
}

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
      {
        kind: 'need',
        label: 'Сильный голод',
        need: 'satiety',
        from: STRONG_HUNGER_FROM,
        to: 0,
        factor: 0.3,
      },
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
  },
];

/** Index of an action in ACTIONS; throws on an unknown id. */
export function actionIndex(id: string): number {
  const i = ACTIONS.findIndex((a) => a.id === id);
  if (i < 0) throw new Error(`Unknown action: ${id}`);
  return i;
}
