import type { AbundanceId, WorldInfo, WorldParams, WorldSnapshot } from '../../shared/protocol';
import { SIM_CONFIG, WORLD_CONFIG } from '../config';
import { growFood } from './food';
import { Rng } from './rng';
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
  /** Reusable buffer for per-tick calculations (not part of the saved state). */
  scratch: Float64Array;
}

export const DEFAULT_PARAMS: Required<Omit<WorldParams, 'seed'>> = {
  locationCount: WORLD_CONFIG.locationCount.default,
  abundance: WORLD_CONFIG.defaultAbundance,
};

export function createWorld(
  seed: number,
  params: Omit<WorldParams, 'seed'> = DEFAULT_PARAMS,
): World {
  const { min, max } = WORLD_CONFIG.locationCount;
  const locationCount = Math.round(Math.min(Math.max(params.locationCount, min), max));
  const rng = new Rng(seed);
  const locations = generateLocations(rng, locationCount, params.abundance);
  return {
    seed: seed >>> 0,
    rng,
    tick: 0,
    locationCount,
    abundance: params.abundance,
    locations,
    scratch: new Float64Array(locations.length),
  };
}

/** Advance the world by one tick. */
export function step(world: World): void {
  const hourOfDay = (world.tick * SIM_CONFIG.hoursPerTick) % SIM_CONFIG.hoursPerDay;
  growFood(world, hourOfDay === 0);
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
  };
}

export function snapshotOf(world: World): WorldSnapshot {
  return { seed: world.seed, tick: world.tick, food: world.locations.map((l) => l.food) };
}
