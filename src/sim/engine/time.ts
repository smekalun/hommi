import { SIM_CONFIG } from '../config';

export interface GameTime {
  /** Starts at 1. */
  year: number;
  /** Day of the year, starts at 1. */
  day: number;
  /** Hour of the day, 0..23. */
  hour: number;
}

/** Game hours elapsed since 00:00 of day 1 at the given tick (the world starts at `startHour`). */
function totalHoursOf(tick: number): number {
  return SIM_CONFIG.startHour + tick * SIM_CONFIG.hoursPerTick;
}

/** Game calendar time after the given number of ticks. */
export function gameTimeOf(tick: number): GameTime {
  const { hoursPerDay, daysPerYear } = SIM_CONFIG;
  const totalHours = totalHoursOf(tick);
  const totalDays = Math.floor(totalHours / hoursPerDay);
  return {
    year: Math.floor(totalDays / daysPerYear) + 1,
    day: (totalDays % daysPerYear) + 1,
    hour: totalHours % hoursPerDay,
  };
}

/** Hour of the day (0..23) at the given tick. */
export function hourOfTick(tick: number): number {
  return totalHoursOf(tick) % SIM_CONFIG.hoursPerDay;
}

/** Whether the given hour of the day is night. */
export function isNight(hour: number): boolean {
  const { nightStartHour, nightEndHour } = SIM_CONFIG;
  return nightStartHour > nightEndHour
    ? hour >= nightStartHour || hour < nightEndHour
    : hour >= nightStartHour && hour < nightEndHour;
}
