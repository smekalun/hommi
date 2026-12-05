/** Messages between the UI thread and the simulation worker. */

export type AbundanceId = 'scarce' | 'normal' | 'abundant';

/** Where hommi appear: all in one random location, or each in its own random location. */
export type SpawnMode = 'together' | 'scattered';

/** Start conditions chosen by the user. */
export interface WorldParams {
  /** Missing → random seed. */
  seed?: number;
  locationCount: number;
  abundance: AbundanceId;
  /** Missing → default from HOMMI_CONFIG. */
  hommiCount?: number;
  /** Missing → default from HOMMI_CONFIG. */
  spawnMode?: SpawnMode;
}

export interface NeighborInfo {
  id: number;
  /** Travel time in ticks. */
  ticks: number;
}

/** Static part of a location: sent to the UI once per world. */
export interface LocationInfo {
  id: number;
  name: string;
  x: number;
  y: number;
  /** Food capacity per food type (FOOD_TYPES order), units. */
  capacity: number[];
  /** Logistic growth rate per food type, per day. */
  growthRate: number[];
  neighbors: NeighborInfo[];
}

/** Static part of a hommi: sent once per world. Arrays follow the order of the content registries. */
export interface HommiInfo {
  id: number;
  name: string;
  /** Trait values in TRAITS order, 1…10. */
  traits: number[];
  /** Maximum of every need in NEEDS order. */
  needMax: number[];
}

export interface WorldInfo {
  seed: number;
  locationCount: number;
  abundance: AbundanceId;
  mapWidth: number;
  mapHeight: number;
  locations: LocationInfo[];
  hommi: HommiInfo[];
}

/** Changing part of a hommi, indexed like WorldInfo.hommi. */
export interface HommiState {
  location: number;
  /** Id (from ACTIONS) of the action done during the last tick; null before the first tick. */
  action: string | null;
  /** Ticks left in the action, 0 if it has just finished (an estimate for "until a need is met"). */
  remaining: number;
  /**
   * On the road (in no location): where to, ticks walked and the road's travel time. `location` is
   * the location left. Null otherwise, also on the tick of arrival.
   */
  travel: { to: number; done: number; total: number } | null;
  /** Age in years (fractional). */
  age: number;
  /** Need values in NEEDS order. */
  needs: number[];
  /** Units carried per food type (FOOD_TYPES order). */
  carried: number[];
  /** Null while alive. `tick` — when the hommi died; `cause` — for the UI («от голода»). */
  dead: { tick: number; cause: string } | null;
}

/** Changing part of the world: sent up to 10 times per second. */
export interface WorldSnapshot {
  seed: number;
  tick: number;
  /** Food stock per location (by id) and food type (FOOD_TYPES order), units. */
  food: number[][];
  hommi: HommiState[];
  /** Decision log of the selected hommi (see the `select` command); missing if none is selected. */
  journal?: HommiJournal;
}

/** One option of a choice: desire weight and the chance it had to be chosen. */
export interface JournalOption {
  /** Action id. */
  action: string;
  weight: number;
  /** 0…1; the chances of all options of a choice sum to 1. */
  p: number;
}

/** A decision log entry: a new action was chosen, or the current one was interrupted. */
export type JournalEntry =
  | {
      tick: number;
      kind: 'choice';
      /** Chosen action id. */
      action: string;
      /** Available options, most likely first. */
      options: JournalOption[];
      /** UI names of the modifiers that acted on the chosen action («Ночь», «Сильный голод»). */
      modifiers: string[];
      /** For a trip: id of the target location. */
      target?: number;
    }
  | {
      tick: number;
      kind: 'interrupt';
      /** Interrupted action id. */
      action: string;
      /** UI name of the reason («сильный голод»). */
      reason: string;
    };

export interface HommiJournal {
  hommi: number;
  /** Newest first. */
  entries: JournalEntry[];
}

export type UiToWorker =
  | { type: 'init'; params: WorldParams }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number }
  /** Which hommi's decision log to include in snapshots; null — none. */
  | { type: 'select'; hommi: number | null };

export type WorkerToUi =
  | { type: 'world'; world: WorldInfo }
  | { type: 'snapshot'; snapshot: WorldSnapshot; running: boolean; speed: number };
