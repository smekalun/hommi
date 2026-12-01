/**
 * Converts elapsed real time into a number of ticks for the current speed. Keeps the fractional
 * remainder, so on average exactly `speed` ticks run per real second.
 */
export class TickScheduler {
  /** Accumulated "speed × milliseconds"; 1000 units = one tick. Kept in ms to avoid 0.1 + 0.1… drift. */
  private carry = 0;

  constructor(
    public speed: number,
    private readonly maxElapsedMs: number,
  ) {}

  /** How many ticks to run for `elapsedMs` of real time. */
  advance(elapsedMs: number): number {
    const ms = Math.min(Math.max(elapsedMs, 0), this.maxElapsedMs);
    this.carry += ms * this.speed;
    const ticks = Math.floor(this.carry / 1000);
    this.carry -= ticks * 1000;
    return ticks;
  }

  /** Drop the accumulated fraction (e.g. on pause). */
  reset(): void {
    this.carry = 0;
  }
}
