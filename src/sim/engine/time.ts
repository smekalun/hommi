import { SIM_CONFIG } from '../config';

export interface GameTime {
  /** Starts at 1. */
  year: number;
  /** Day of the year, starts at 1. */
  day: number;
  /** Hour of the day, 0..23. */
  hour: number;
}

/** Game calendar time after the given number of ticks. */
export function gameTimeOf(tick: number): GameTime {
  const { hoursPerTick, hoursPerDay, daysPerYear } = SIM_CONFIG;
  const totalHours = tick * hoursPerTick;
  const totalDays = Math.floor(totalHours / hoursPerDay);
  return {
    year: Math.floor(totalDays / daysPerYear) + 1,
    day: (totalDays % daysPerYear) + 1,
    hour: totalHours % hoursPerDay,
  };
}
