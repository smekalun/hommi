import type { HommiState } from '../shared/protocol';
import { ACTIONS, type ActionDef } from '../sim/content/actions';
import { ACTION_CATEGORIES, type ActionCategoryDef } from '../sim/content/actionCategories';
import { needIndex } from '../sim/content/needs';
import { gameTimeOf } from '../sim/engine/time';
import { sleepinessWord } from './words';

const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));
const CATEGORY_BY_ID = new Map(ACTION_CATEGORIES.map((c) => [c.id, c]));
const SLEEPINESS = needIndex('sleepiness');

export function actionOf(state: HommiState): ActionDef | undefined {
  return state.action !== null ? BY_ID.get(state.action) : undefined;
}

export function categoryOf(state: HommiState): ActionCategoryDef | undefined {
  const a = actionOf(state);
  return a ? CATEGORY_BY_ID.get(a.category) : undefined;
}

export function isAsleep(state: HommiState): boolean {
  return actionOf(state)?.sleeping ?? false;
}

/** On the road between two locations (in neither of them). */
export function isTravelling(state: HommiState): boolean {
  return state.travel !== null;
}

/** Short state in words for lists: «спит» or how awake the hommi is. */
export function vigourWord(state: HommiState): string {
  return isAsleep(state) ? 'спит' : sleepinessWord(state.needs[SLEEPINESS] ?? 0);
}

/** «умер от голода, день 7» */
export function deathWord(state: HommiState): string {
  if (!state.dead) return '';
  return `умер ${state.dead.cause}, день ${gameTimeOf(state.dead.tick).day}`;
}

/** Dot colour of a hommi; grey before the first tick. */
export function dotColor(state: HommiState): string {
  return categoryOf(state)?.color ?? '#999';
}
