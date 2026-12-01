/** Location name parts. A name = adjective (in the noun's gender) + noun: «Тихий ручей», «Тихая роща». */

export type Gender = 'm' | 'f' | 'n';

export const NAME_ADJECTIVES: readonly Record<Gender, string>[] = [
  { m: 'Тихий', f: 'Тихая', n: 'Тихое' },
  { m: 'Каменный', f: 'Каменная', n: 'Каменное' },
  { m: 'Солнечный', f: 'Солнечная', n: 'Солнечное' },
  { m: 'Тёмный', f: 'Тёмная', n: 'Тёмное' },
  { m: 'Зелёный', f: 'Зелёная', n: 'Зелёное' },
  { m: 'Сухой', f: 'Сухая', n: 'Сухое' },
  { m: 'Дальний', f: 'Дальняя', n: 'Дальнее' },
  { m: 'Светлый', f: 'Светлая', n: 'Светлое' },
  { m: 'Широкий', f: 'Широкая', n: 'Широкое' },
  { m: 'Глубокий', f: 'Глубокая', n: 'Глубокое' },
  { m: 'Ясный', f: 'Ясная', n: 'Ясное' },
  { m: 'Северный', f: 'Северная', n: 'Северное' },
  { m: 'Южный', f: 'Южная', n: 'Южное' },
  { m: 'Берёзовый', f: 'Берёзовая', n: 'Берёзовое' },
  { m: 'Песчаный', f: 'Песчаная', n: 'Песчаное' },
  { m: 'Холодный', f: 'Холодная', n: 'Холодное' },
  { m: 'Красный', f: 'Красная', n: 'Красное' },
  { m: 'Высокий', f: 'Высокая', n: 'Высокое' },
];

export const NAME_NOUNS: readonly { word: string; gender: Gender }[] = [
  { word: 'ручей', gender: 'm' },
  { word: 'холм', gender: 'm' },
  { word: 'лог', gender: 'm' },
  { word: 'бор', gender: 'm' },
  { word: 'луг', gender: 'm' },
  { word: 'яр', gender: 'm' },
  { word: 'берег', gender: 'm' },
  { word: 'роща', gender: 'f' },
  { word: 'поляна', gender: 'f' },
  { word: 'долина', gender: 'f' },
  { word: 'лощина', gender: 'f' },
  { word: 'падь', gender: 'f' },
  { word: 'заводь', gender: 'f' },
  { word: 'озеро', gender: 'n' },
  { word: 'поле', gender: 'n' },
  { word: 'урочище', gender: 'n' },
  { word: 'плато', gender: 'n' },
  { word: 'болото', gender: 'n' },
];
