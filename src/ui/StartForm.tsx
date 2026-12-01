import { useState } from 'react';
import { WORLD_CONFIG } from '../sim/config';
import { send } from './simClient';
import { ABUNDANCE_WORDS } from './words';

const LEVELS = WORLD_CONFIG.abundance;
const COUNT = WORLD_CONFIG.locationCount;

/** Start conditions: seed, number of locations, food abundance, «Новый мир». */
export function StartForm() {
  const [seedText, setSeedText] = useState('');
  const [count, setCount] = useState<number>(COUNT.default);
  const [level, setLevel] = useState(
    LEVELS.findIndex((l) => l.id === WORLD_CONFIG.defaultAbundance),
  );

  const createWorld = () => {
    const seed = parseSeed(seedText);
    const locationCount = Math.min(
      Math.max(Math.round(count) || COUNT.default, COUNT.min),
      COUNT.max,
    );
    setCount(locationCount);
    send({
      type: 'init',
      params: {
        seed,
        locationCount,
        abundance: LEVELS[level]?.id ?? WORLD_CONFIG.defaultAbundance,
      },
    });
  };

  const abundanceId = LEVELS[level]?.id ?? WORLD_CONFIG.defaultAbundance;

  return (
    <form
      className="start-form"
      onSubmit={(e) => {
        e.preventDefault();
        createWorld();
      }}
    >
      <label>
        Seed
        <input
          type="text"
          inputMode="numeric"
          placeholder="случайный"
          value={seedText}
          onChange={(e) => setSeedText(e.target.value)}
          size={12}
        />
      </label>
      <label>
        Локаций
        <input
          type="number"
          min={COUNT.min}
          max={COUNT.max}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
        />
      </label>
      <label>
        Еда
        <input
          type="range"
          min={0}
          max={LEVELS.length - 1}
          step={1}
          value={level}
          onChange={(e) => setLevel(Number(e.target.value))}
        />
        <span className="word">{ABUNDANCE_WORDS[abundanceId]}</span>
      </label>
      <button type="submit">Новый мир</button>
    </form>
  );
}

/** Empty or invalid text → random seed (undefined). */
function parseSeed(text: string): number | undefined {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n >>> 0 : undefined;
}
