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
  capacity: number;
  /** Logistic growth rate, per day. */
  growthRate: number;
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
  /** Age in years (fractional). */
  age: number;
  /** Need values in NEEDS order. */
  needs: number[];
}

/** Changing part of the world: sent up to 10 times per second. */
export interface WorldSnapshot {
  seed: number;
  tick: number;
  /** Food stock per location, indexed by location id. */
  food: number[];
  hommi: HommiState[];
}

export type UiToWorker =
  | { type: 'init'; params: WorldParams }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number };

export type WorkerToUi =
  | { type: 'world'; world: WorldInfo }
  | { type: 'snapshot'; snapshot: WorldSnapshot; running: boolean; speed: number };
