/** Messages between the UI thread and the simulation worker. */

export type AbundanceId = 'scarce' | 'normal' | 'abundant';

/** Start conditions chosen by the user. */
export interface WorldParams {
  /** Missing → random seed. */
  seed?: number;
  locationCount: number;
  abundance: AbundanceId;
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

export interface WorldInfo {
  seed: number;
  locationCount: number;
  abundance: AbundanceId;
  mapWidth: number;
  mapHeight: number;
  locations: LocationInfo[];
}

/** Changing part of the world: sent up to 10 times per second. */
export interface WorldSnapshot {
  seed: number;
  tick: number;
  /** Food stock per location, indexed by location id. */
  food: number[];
}

export type UiToWorker =
  | { type: 'init'; params: WorldParams }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number };

export type WorkerToUi =
  | { type: 'world'; world: WorldInfo }
  | { type: 'snapshot'; snapshot: WorldSnapshot; running: boolean; speed: number };
