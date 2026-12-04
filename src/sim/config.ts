import type { AbundanceId, SpawnMode } from '../shared/protocol';

/** Global simulation constants. Balance values live here or in content registries, never in engine code. */
export const SIM_CONFIG = {
  /** Game hours per tick. */
  hoursPerTick: 1,
  hoursPerDay: 24,
  daysPerYear: 365,
  /** Hour of day at tick 0. */
  startHour: 6,
  /** Night is [nightStartHour, 24) ∪ [0, nightEndHour): more wish to sleep, darker map. */
  nightStartHour: 22,
  nightEndHour: 6,
  /** Available speeds, in ticks per real second. The first one is the default. */
  speeds: [1, 5, 10],
  /** How often the worker advances the world and sends a snapshot to the UI, in ms (≤ 10 per second). */
  frameIntervalMs: 100,
  /**
   * Upper bound on real time accounted for in a single frame, in ms. Protects against a burst of
   * ticks after the tab was suspended.
   */
  maxFrameElapsedMs: 1000,
} as const;

export type Speed = (typeof SIM_CONFIG.speeds)[number];

/** Truncated normal distribution parameters, see engine/random.ts `normal`. */
export interface NormalParams {
  mean: number;
  sd: number;
  min: number;
  max: number;
}

export const WORLD_CONFIG = {
  locationCount: { default: 20, min: 5, max: 60 },
  /** Map area in abstract units; also the aspect ratio of the drawn map. */
  mapWidth: 1.5,
  mapHeight: 1,
  /** Minimum distance between locations = factor × sqrt(map area / N). */
  minDistanceFactor: 0.55,
  /** Edges are added until the average number of neighbours reaches this value. */
  targetAvgDegree: 3,
  maxDegree: 5,
  /** An edge may not pass closer than this × min distance to a third location. */
  edgeClearanceFactor: 0.35,
  /** Travel time along an edge, in ticks: the shortest edge of the world → min, the longest → max. */
  travelTicks: { min: 1, max: 3 },

  food: {
    /** Capacity K, food units (1 unit = 10 satiety), before the abundance multiplier. */
    capacity: { mean: 30, sd: 12, min: 5, max: 80 } satisfies NormalParams,
    /** Logistic growth rate r, per day. */
    growthRate: { mean: 1.0, sd: 0.25, min: 0.4, max: 1.6 } satisfies NormalParams,
    /** Initial stock as a share of capacity. */
    initialFill: { mean: 0.7, sd: 0.2, min: 0.3, max: 1.0 } satisfies NormalParams,
    /** Inflow from outside, share of capacity per day, before the neighbour modifier. */
    inflowPerDay: 0.01,
    /** Inflow multiplier = base + average neighbour fill (0.5…1.5). */
    inflowNeighborBase: 0.5,
    /** Daily random growth multiplier ("weather"). */
    weather: { mean: 1, sd: 0.2, min: 0.5, max: 1.5 } satisfies NormalParams,
  },

  /** Food abundance levels in UI order; the multiplier scales location capacity. */
  abundance: [
    { id: 'scarce', multiplier: 0.5 },
    { id: 'normal', multiplier: 1 },
    { id: 'abundant', multiplier: 2 },
  ] satisfies { id: AbundanceId; multiplier: number }[],
  defaultAbundance: 'normal' satisfies AbundanceId,
} as const;

export function abundanceMultiplier(id: AbundanceId): number {
  return WORLD_CONFIG.abundance.find((a) => a.id === id)?.multiplier ?? 1;
}

export const HOMMI_CONFIG = {
  count: { default: 10, min: 1, max: 100 },
  defaultSpawnMode: 'together' satisfies SpawnMode,
  /** Starting age, years. */
  startAge: { mean: 30, sd: 8, min: 15, max: 50 } satisfies NormalParams,
} as const;

/** Action choice (spec 4.4, F-005). */
export const CHOICE_CONFIG = {
  /**
   * Temperature T: the chance to choose an action is proportional to weight^(1/T). T = 1 — the chance
   * equals the share of the weight; T > 1 — more random; T < 1 — more "rational".
   */
  temperature: 1,
  /** Trait modifier ×(1 + perPoint·(trait − mean)): 1 → ×0.55, 10 → ×1.45. */
  trait: { mean: 5.5, perPoint: 0.1 },
  /** Decision log entries kept per hommi. */
  journalSize: 20,
} as const;
