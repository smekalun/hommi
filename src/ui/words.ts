import type { AbundanceId } from '../shared/protocol';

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
