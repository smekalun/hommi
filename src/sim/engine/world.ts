import type { AbundanceId, WorldInfo, WorldParams, WorldSnapshot } from '../../shared/protocol';
import { HOMMI_CONFIG, WORLD_CONFIG } from '../config';
import { growFood } from './food';
import {
  createHommis,
  hommiInfoOf,
  hommiJournalOf,
  hommiStateOf,
  stepHommi,
  type Hommi,
} from './hommi';
import { Rng } from './rng';
import { hourOfTick } from './time';
import { generateLocations } from './worldgen';

export interface Neighbor {
  id: number;
  /** Travel time in ticks. */
  ticks: number;
}

export interface Location {
  id: number;
  name: string;
  x: number;
  y: number;
  /** Food capacity K, units. */
  capacity: number;
  /** Logistic growth rate r, per day. */
  growthRate: number;
  /** Current food stock, units, 0…capacity. */
  food: number;
  /** Today's random growth multiplier. */
  weather: number;
  neighbors: Neighbor[];
}

/** Whole simulation state. Grows with features (hommi, ideas…). */
export interface World {
  seed: number;
  rng: Rng;
  /** Number of ticks elapsed since the start. */
  tick: number;
  locationCount: number;
  abundance: AbundanceId;
  locations: Location[];
  hommis: Hommi[];
  /** Reusable buffer for per-tick calculations (not part of the saved state). */
  scratch: Float64Array;
}

export const DEFAULT_PARAMS: Required<Omit<WorldParams, 'seed'>> = {
  locationCount: WORLD_CONFIG.locationCount.default,
  abundance: WORLD_CONFIG.defaultAbundance,
  hommiCount: HOMMI_CONFIG.count.default,
  spawnMode: HOMMI_CONFIG.defaultSpawnMode,
};

export function createWorld(
  seed: number,
  params: Omit<WorldParams, 'seed'> = DEFAULT_PARAMS,
): World {
  const { min, max } = WORLD_CONFIG.locationCount;
  const locationCount = Math.round(Math.min(Math.max(params.locationCount, min), max));
  const rng = new Rng(seed);
  const locations = generateLocations(rng, locationCount, params.abundance);
  // Hommi are generated after the map, so the map of a seed does not depend on hommi parameters.
  const hc = HOMMI_CONFIG.count;
  const hommiCount = Math.round(
    Math.min(Math.max(params.hommiCount ?? hc.default, hc.min), hc.max),
  );
  const hommis = createHommis(
    rng,
    hommiCount,
    locationCount,
    params.spawnMode ?? HOMMI_CONFIG.defaultSpawnMode,
  );
  return {
    seed: seed >>> 0,
    rng,
    tick: 0,
    locationCount,
    abundance: params.abundance,
    locations,
    hommis,
    scratch: new Float64Array(locations.length),
  };
}

/** Advance the world by one tick. */
export function step(world: World): void {
  const hour = hourOfTick(world.tick);
  growFood(world, hour === 0);
  for (let i = 0; i < world.hommis.length; i++) {
    stepHommi(world.hommis[i]!, world.rng, world.tick, hour);
  }
  world.tick++;
}

export function worldInfoOf(world: World): WorldInfo {
  return {
    seed: world.seed,
    locationCount: world.locationCount,
    abundance: world.abundance,
    mapWidth: WORLD_CONFIG.mapWidth,
    mapHeight: WORLD_CONFIG.mapHeight,
    locations: world.locations.map((l) => ({
      id: l.id,
      name: l.name,
      x: l.x,
      y: l.y,
      capacity: l.capacity,
      growthRate: l.growthRate,
      neighbors: l.neighbors.map((n) => ({ ...n })),
    })),
    hommi: world.hommis.map(hommiInfoOf),
  };
}

/** Changing part of the world; with the decision log of `selectedHommi`, if given. */
export function snapshotOf(world: World, selectedHommi: number | null = null): WorldSnapshot {
  const snapshot: WorldSnapshot = {
    seed: world.seed,
    tick: world.tick,
    food: world.locations.map((l) => l.food),
    hommi: world.hommis.map((h) => hommiStateOf(h)),
  };
  const selected = selectedHommi !== null ? world.hommis[selectedHommi] : undefined;
  if (selected) snapshot.journal = hommiJournalOf(selected);
  return snapshot;
}
