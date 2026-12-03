/**
 * Coarse action categories for the map: a hommi dot is coloured by the category of its action,
 * not by the action itself, so the map stays readable when there are many actions.
 */
export interface ActionCategoryDef {
  id: string;
  label: string;
  /** CSS colour of the dot. */
  color: string;
}

export const ACTION_CATEGORIES: readonly ActionCategoryDef[] = [
  { id: 'recovery', label: 'Восстановление', color: '#4f78b8' },
  { id: 'work', label: 'Работа', color: '#c98a2b' },
  { id: 'social', label: 'Общение', color: '#b0569c' },
  { id: 'travel', label: 'В пути', color: '#7a7a7a' },
];

export function categoryOf(id: string): ActionCategoryDef {
  const c = ACTION_CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown action category: ${id}`);
  return c;
}
