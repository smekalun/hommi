import { useEffect } from 'react';
import { SIM_CONFIG } from '../sim/config';
import { gameTimeOf } from '../sim/engine/time';
import { formatGameTime } from './format';
import { send } from './simClient';
import { useSimStore } from './store';

export function App() {
  const snapshot = useSimStore((s) => s.snapshot);
  const running = useSimStore((s) => s.running);
  const speed = useSimStore((s) => s.speed);

  useEffect(() => {
    send({ type: 'init' });
  }, []);

  const tick = snapshot?.tick ?? 0;

  return (
    <main className="app">
      <h1>Хомми</h1>
      <section className="panel">
        <div className="controls">
          <button onClick={() => send({ type: 'start' })} disabled={running}>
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
        </div>
        <dl className="info">
          <dt>Время</dt>
          <dd>{formatGameTime(gameTimeOf(tick))}</dd>
          <dt>Тик</dt>
          <dd>{tick}</dd>
          <dt>Seed</dt>
          <dd>{snapshot ? snapshot.seed : '—'}</dd>
        </dl>
      </section>
    </main>
  );
}
