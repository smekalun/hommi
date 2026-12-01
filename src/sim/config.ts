/** Global simulation constants. Balance values live here or in content registries, never in engine code. */
export const SIM_CONFIG = {
  /** Game hours per tick. */
  hoursPerTick: 1,
  hoursPerDay: 24,
  daysPerYear: 365,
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
