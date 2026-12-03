import { useState } from 'react';
import type { SpawnMode } from '../shared/protocol';
import { HOMMI_CONFIG, WORLD_CONFIG } from '../sim/config';
import { send } from './simClient';
import { ABUNDANCE_WORDS } from './words';

const LEVELS = WORLD_CONFIG.abundance;
const COUNT = WORLD_CONFIG.locationCount;
const HOMMI = HOMMI_CONFIG.count;

const SPAWN_MODES: { id: SpawnMode; label: string }[] = [
  { id: 'together', label: 'все в одной локации' },
  { id: 'scattered', label: 'каждый в случайной' },
];

/** Start conditions: seed, locations, food abundance, hommi count and spawn mode, «Новый мир». */
export function StartForm() {
  const [seedText, setSeedText] = useState('');
  const [count, setCount] = useState<number>(COUNT.default);
  const [hommiCount, setHommiCount] = useState<number>(HOMMI.default);
  const [spawnMode, setSpawnMode] = useState<SpawnMode>(HOMMI_CONFIG.defaultSpawnMode);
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
    const hommi = Math.min(Math.max(Math.round(hommiCount) || HOMMI.default, HOMMI.min), HOMMI.max);
    setHommiCount(hommi);
    send({
      type: 'init',
      params: {
        seed,
        locationCount,
        abundance: LEVELS[level]?.id ?? WORLD_CONFIG.defaultAbundance,
        hommiCount: hommi,
        spawnMode,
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
      <label>
        Хомми
        <input
          type="number"
          min={HOMMI.min}
          max={HOMMI.max}
          value={hommiCount}
          onChange={(e) => setHommiCount(Number(e.target.value))}
        />
      </label>
      <label>
        Появляются
        <select value={spawnMode} onChange={(e) => setSpawnMode(e.target.value as SpawnMode)}>
          {SPAWN_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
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
