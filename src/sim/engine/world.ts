import type { WorldSnapshot } from '../../shared/protocol';
import { Rng } from './rng';

/** Whole simulation state. Grows with features (locations, hommi, ideas…). */
export interface World {
  seed: number;
  rng: Rng;
  /** Number of ticks elapsed since the start. */
  tick: number;
}

export function createWorld(seed: number): World {
  return { seed: seed >>> 0, rng: new Rng(seed), tick: 0 };
}

/** Advance the world by one tick. */
export function step(world: World): void {
  world.tick++;
}

export function snapshotOf(world: World): WorldSnapshot {
  return { seed: world.seed, tick: world.tick };
}
