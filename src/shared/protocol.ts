/** Messages between the UI thread and the simulation worker. */

export interface WorldSnapshot {
  seed: number;
  tick: number;
}

export type UiToWorker =
  | { type: 'init'; seed?: number }
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number };

export type WorkerToUi = {
  type: 'snapshot';
  snapshot: WorldSnapshot;
  running: boolean;
  speed: number;
};
