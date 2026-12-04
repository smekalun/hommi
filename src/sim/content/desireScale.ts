/**
 * Verbal desire scale (spec 4.4, prototype weights): ready-made base weights for actions, so the
 * registry reads «sleep — "надо"» instead of a bare number.
 */
export interface DesireLevel {
  id: string;
  label: string;
  weight: number;
}

export const DESIRE_SCALE = [
  { id: 'never', label: 'никогда', weight: 0.005 },
  { id: 'unlikely', label: 'вряд ли', weight: 0.263 },
  { id: 'justForFun', label: 'просто так', weight: 1.25 },
  { id: 'whyNot', label: 'почему бы нет', weight: 5 },
  { id: 'probably', label: 'скорее да', weight: 11.67 },
  { id: 'necessary', label: 'надо', weight: 28.33 },
  { id: 'atAllCosts', label: 'любой ценой', weight: 995 },
] as const satisfies readonly DesireLevel[];

export type DesireId = (typeof DESIRE_SCALE)[number]['id'];

export function desireWeight(id: DesireId): number {
  return DESIRE_SCALE.find((d) => d.id === id)!.weight;
}
