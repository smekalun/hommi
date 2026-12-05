/**
 * Syllables for gender-neutral "primitive" hommi names: «Ука», «Мбоа», «Тари», «Гунах».
 * A name is 2–3 syllables plus an optional final consonant.
 */
export const NAME_SYLLABLES: readonly string[] = [
  'у',
  'а',
  'о',
  'ка',
  'ту',
  'ри',
  'мбо',
  'на',
  'го',
  'ли',
  'ша',
  'та',
  'ну',
  'бо',
  'ла',
  'ки',
  'ра',
  'со',
  'ва',
  'гу',
  'ми',
  'ма',
  'нга',
  'ре',
  'зи',
  'тэ',
  'ло',
  'ба',
  'ню',
  'ко',
];

export const NAME_ENDINGS: readonly string[] = ['х', 'р', 'н', 'к', 'м'];

/** Generated names containing any of these are rejected. */
export const NAME_BLOCKLIST: readonly string[] = [
  'ху',
  'пиз',
  'еб',
  'бля',
  'сук',
  'жоп',
  'дур',
  'гов',
  'срак',
  'мраз',
];

/** Shares of name shapes. */
export const NAME_SHAPE = { threeSyllables: 0.3, ending: 0.25 } as const;
