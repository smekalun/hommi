import { traitIndex } from './traits';

/**
 * Changing state values — needs and resources of the body (spec 4.2). A new need is a new entry
 * here; the engine stores needs in an array in this order.
 */
export interface NeedDef {
  id: string;
  /** UI name. */
  label: string;
  /** Maximum = base + perPoint × trait (trait omitted → constant). */
  max: { base: number; trait?: string; perPoint?: number };
  /** Starting value: at the maximum or at zero. */
  start: 'max' | 'zero';
  /** Background change per tick while awake and while asleep. */
  drift: { awake: number; asleep: number };
  /**
   * Extra background change while another need is within a range (shares of its maximum, both
   * bounds inclusive). Needs are drifted in registry order, so a condition sees the values of needs
   * above it already drifted in this tick.
   */
  driftWhen?: readonly DriftCondition[];
  /** The hommi dies when this need reaches 0; the cause for the UI («от голода»). */
  deathAtZero?: string;
}

export interface DriftCondition {
  need: string;
  /** Share of the maximum, default 0. */
  atLeast?: number;
  /** Share of the maximum, default 1. */
  atMost?: number;
  awake: number;
  asleep: number;
}

export const NEEDS: readonly NeedDef[] = [
  {
    id: 'satiety',
    label: 'Сытость',
    max: { base: 100 },
    start: 'max',
    drift: { awake: -1, asleep: -1 },
  },
  {
    id: 'stamina',
    label: 'Стамина',
    max: { base: 50, trait: 'endurance', perPoint: 2 },
    start: 'max',
    drift: { awake: 0, asleep: 0 },
  },
  {
    id: 'health',
    label: 'Здоровье',
    max: { base: 50, trait: 'endurance', perPoint: 2 },
    start: 'max',
    drift: { awake: 0, asleep: 0 },
    driftWhen: [
      // Starving: −1 per hour → death ~2.5 days after satiety reaches 0 (~6.5 days from full).
      { need: 'satiety', atMost: 0, awake: -1, asleep: -1 },
      // Fed: slow recovery, faster in sleep.
      { need: 'satiety', atLeast: 0.5, awake: 0.5, asleep: 1 },
    ],
    deathAtZero: 'от голода',
  },
  {
    id: 'sleepiness',
    label: 'Сонливость',
    // Upper bound is rarely reached, but the sleep curve takes sleepiness as a share of it: changing
    // the maximum shifts when hommi fall asleep (see the sleep curve in actions.ts).
    max: { base: 48 },
    start: 'zero',
    drift: { awake: 1, asleep: 0 },
  },
  {
    id: 'social',
    label: 'Потребность в общении',
    max: { base: 80, trait: 'sociality', perPoint: 3 },
    start: 'zero',
    // F-008 will stop the growth on ticks with successful communication.
    drift: { awake: 5, asleep: 5 },
  },
];

/** Index of a need in NEEDS; throws on an unknown id. */
export function needIndex(id: string): number {
  const i = NEEDS.findIndex((n) => n.id === id);
  if (i < 0) throw new Error(`Unknown need: ${id}`);
  return i;
}

/** Maximum of every need for the given traits (TRAITS order), in NEEDS order. */
export function needMaxima(traits: ArrayLike<number>): Float64Array {
  const out = new Float64Array(NEEDS.length);
  NEEDS.forEach((n, i) => {
    const t = n.max.trait !== undefined ? traits[traitIndex(n.max.trait)]! : 0;
    out[i] = n.max.base + (n.max.perPoint ?? 0) * t;
  });
  return out;
}
