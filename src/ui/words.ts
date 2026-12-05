import type { AbundanceId } from '../shared/protocol';
import type { TraitDef } from '../sim/content/traits';

/** Turning numbers into words for the user (spec §5: words over numbers where possible). */

export const ABUNDANCE_WORDS: Record<AbundanceId, string> = {
  scarce: 'Скудно',
  normal: 'Нормально',
  abundant: 'Изобильно',
};

/** «Еды …» by fill share of capacity. */
export function foodWord(fill: number): string {
  if (fill >= 0.75) return 'много';
  if (fill >= 0.4) return 'достаточно';
  if (fill >= 0.15) return 'мало';
  return 'почти нет';
}

/** «Растёт …» by logistic growth rate per day. */
export function growthWord(rate: number): string {
  if (rate < 0.8) return 'медленно';
  if (rate <= 1.2) return 'средне';
  return 'быстро';
}

/** Trait word by its rounded value: low (1–3) / «средне» / high (8–10). */
export function traitWord(trait: TraitDef, value: number): string {
  const v = Math.round(value);
  if (v <= 3) return trait.low;
  if (v >= 8) return trait.high;
  return 'средне';
}

/** Words for need shares of the maximum, from high to low (≥ 75%, 40–75%, 15–40%, < 15%). */
const NEED_SHARE_WORDS: Record<string, readonly [string, string, string, string]> = {
  satiety: ['сыт', 'не голоден', 'голоден', 'очень голоден'],
  stamina: ['полон сил', 'есть силы', 'мало сил', 'без сил'],
  health: ['здоров', 'нездоровится', 'болен', 'при смерти'],
  // The need to communicate is bad when high: the scale is reversed.
  social: ['очень одинок', 'скучает по общению', 'хочет пообщаться', 'общения хватает'],
};

const GENERIC_SHARE_WORDS = ['много', 'достаточно', 'мало', 'почти нет'] as const;

/** Need value in words. Sleepiness uses absolute thresholds, others — share of the maximum. */
export function needWord(needId: string, value: number, max: number): string {
  if (needId === 'sleepiness') return sleepinessWord(value);
  const words = NEED_SHARE_WORDS[needId] ?? GENERIC_SHARE_WORDS;
  const share = max > 0 ? value / max : 0;
  if (share >= 0.75) return words[0];
  if (share >= 0.4) return words[1];
  if (share >= 0.15) return words[2];
  return words[3];
}

export function sleepinessWord(value: number): string {
  if (value < 8) return 'бодр';
  if (value < 15) return 'устал';
  if (value < 20) return 'клонит в сон';
  return 'засыпает на ходу';
}

/** «3 ч», «1 ч» — remaining time of an action. */
export function hoursWord(hours: number): string {
  return `${hours} ч`;
}

/** «32 года», «41 год», «25 лет». */
export function yearsWord(years: number): string {
  const n = Math.floor(years);
  const mod10 = n % 10;
  const mod100 = n % 100;
  let w = 'лет';
  if (mod10 === 1 && mod100 !== 11) w = 'год';
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) w = 'года';
  return `${n} ${w}`;
}
