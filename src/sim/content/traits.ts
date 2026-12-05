import type { NormalParams } from '../config';

/**
 * Innate traits (spec 4.2). A new trait is a new entry here: the engine iterates this registry and
 * never refers to traits by name, except through `traitIndex` in other registries.
 */
export interface TraitDef {
  id: string;
  /** UI name. */
  label: string;
  /** UI words for a low (1–3) and a high (8–10) value. */
  low: string;
  high: string;
  /** Distribution of the starting value. */
  start: NormalParams;
}

const DEFAULT_TRAIT: NormalParams = { mean: 5.5, sd: 2, min: 1, max: 10 };

export const TRAITS: readonly TraitDef[] = [
  { id: 'endurance', label: 'Выносливость', low: 'слабый', high: 'вынослив', start: DEFAULT_TRAIT },
  {
    id: 'sociality',
    label: 'Социальность',
    low: 'замкнут',
    high: 'общителен',
    start: DEFAULT_TRAIT,
  },
  { id: 'diligence', label: 'Трудолюбие', low: 'ленив', high: 'трудолюбив', start: DEFAULT_TRAIT },
  {
    id: 'foraging',
    label: 'Навык собирателя',
    low: 'плохой собиратель',
    high: 'умелый собиратель',
    start: DEFAULT_TRAIT,
  },
  {
    id: 'altruism',
    label: 'Альтруизм',
    low: 'думает о себе',
    high: 'думает о других',
    start: DEFAULT_TRAIT,
  },
];

/** Index of a trait in TRAITS; throws on an unknown id (a registry typo should fail loudly). */
export function traitIndex(id: string): number {
  const i = TRAITS.findIndex((t) => t.id === id);
  if (i < 0) throw new Error(`Unknown trait: ${id}`);
  return i;
}
