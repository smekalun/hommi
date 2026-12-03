/**
 * Actions (spec 4.3). A new action is a new entry here: the engine applies `effects` and checks the
 * end condition generically.
 */
export interface ActionDef {
  id: string;
  /** UI name. */
  label: string;
  /** Map category id from ACTION_CATEGORIES. */
  category: string;
  /** The hommi is asleep while doing it: no awake drift of needs, hollow dot on the map. */
  sleeping: boolean;
  /** Change of needs per tick, by need id. Values are clamped to the need's range. */
  effects: Readonly<Record<string, number>>;
  /**
   * How long it lasts: a fixed number of ticks, or until a need falls to `atMost` (checked after
   * each tick).
   */
  duration: { ticks: number } | { untilNeed: string; atMost: number };
}

export const ACTIONS: readonly ActionDef[] = [
  {
    id: 'sleep',
    label: 'Сон',
    category: 'recovery',
    sleeping: true,
    effects: { stamina: 10, sleepiness: -2 },
    duration: { untilNeed: 'sleepiness', atMost: 0 },
  },
  {
    id: 'rest',
    label: 'Отдых',
    category: 'recovery',
    sleeping: false,
    effects: { stamina: 5 },
    duration: { ticks: 1 },
  },
];

/** Index of an action in ACTIONS; throws on an unknown id. */
export function actionIndex(id: string): number {
  const i = ACTIONS.findIndex((a) => a.id === id);
  if (i < 0) throw new Error(`Unknown action: ${id}`);
  return i;
}
