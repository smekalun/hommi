import { useEffect } from 'react';
import { SIM_CONFIG } from '../sim/config';
import { gameTimeOf } from '../sim/engine/time';
import { DEFAULT_PARAMS } from '../sim/engine/world';
import { AllHommiPanel } from './AllHommiPanel';
import { EndBanner, useAllDead } from './EndBanner';
import { formatGameTime } from './format';
import { HommiCard } from './HommiCard';
import { LocationPanel } from './LocationPanel';
import { MapCanvas } from './MapCanvas';
import { send } from './simClient';
import { StartForm } from './StartForm';
import { useSimStore } from './store';

export function App() {
  const snapshot = useSimStore((s) => s.snapshot);
  const running = useSimStore((s) => s.running);
  const speed = useSimStore((s) => s.speed);
  const selectedHommi = useSimStore((s) => s.selectedHommi);
  const allDead = useAllDead();

  useEffect(() => {
    send({ type: 'init', params: DEFAULT_PARAMS });
  }, []);

  const tick = snapshot?.tick ?? 0;

  return (
    <main className="app">
      <h1>Хомми</h1>
      <section className="panel">
        <StartForm />
      </section>
      <section className="panel">
        <div className="controls">
          <button onClick={() => send({ type: 'start' })} disabled={running || allDead}>
            ▶ Старт
          </button>
          <button onClick={() => send({ type: 'pause' })} disabled={!running}>
            ⏸ Пауза
          </button>
          <span className="speed">
            Скорость:
            {SIM_CONFIG.speeds.map((s) => (
              <button
                key={s}
                className={s === speed ? 'active' : undefined}
                onClick={() => send({ type: 'setSpeed', speed: s })}
              >
                x{s}
              </button>
            ))}
          </span>
          <span className="clock">{formatGameTime(gameTimeOf(tick))}</span>
          <span className="seed">
            Seed: <span className="selectable">{snapshot ? snapshot.seed : '—'}</span>
          </span>
        </div>
      </section>
      <EndBanner />
      <section className="world">
        <div className="panel map-panel">
          <MapCanvas />
        </div>
        <div className="side-column">
          {selectedHommi !== null ? <HommiCard id={selectedHommi} /> : <LocationPanel />}
          <AllHommiPanel />
        </div>
      </section>
    </main>
  );
}
