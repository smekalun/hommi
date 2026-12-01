import type { GameTime } from '../sim/engine/time';

/** «Год 1, день 1, 00:00» */
export function formatGameTime(t: GameTime): string {
  return `Год ${t.year}, день ${t.day}, ${String(t.hour).padStart(2, '0')}:00`;
}
