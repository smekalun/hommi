import { NEEDS } from '../sim/content/needs';
import { TRAITS } from '../sim/content/traits';
import { DecisionLog } from './DecisionLog';
import { carriedWord } from './foodView';
import { actionOf, deathWord, dotColor, isAsleep } from './hommiView';
import { useSimStore } from './store';
import { hoursWord, needWord, traitWord, yearsWord } from './words';

/** Card of the selected hommi: traits, needs, current action, decision log. */
export function HommiCard({ id }: { id: number }) {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selectLocation = useSimStore((s) => s.selectLocation);
  const info = world?.hommi[id];
  const state = snapshot?.hommi[id];
  if (!world || !info || !state) return null;

  const action = actionOf(state);
  const color = dotColor(state);
  return (
    <aside className="side-panel">
      <h2>{info.name}</h2>
      <p>
        {yearsWord(state.age)},{' '}
        {state.travel ? (
          <>
            идёт:{' '}
            <button className="link" onClick={() => selectLocation(state.location)}>
              {world.locations[state.location]?.name}
            </button>{' '}
            →{' '}
            <button className="link" onClick={() => selectLocation(state.travel!.to)}>
              {world.locations[state.travel.to]?.name}
            </button>
            , осталось {hoursWord(state.travel.total - state.travel.done)}
          </>
        ) : (
          <button className="link" onClick={() => selectLocation(state.location)}>
            {world.locations[state.location]?.name}
          </button>
        )}
      </p>
      {state.dead ? (
        <p className="dead-mark">Умер — {deathWord(state).replace(/^умер /, '')}</p>
      ) : (
        <p>
          <span
            className="dot"
            style={
              isAsleep(state) ? { borderColor: color } : { background: color, borderColor: color }
            }
          />{' '}
          {action ? action.label : 'Ещё ничего не делал'}
          {state.remaining > 0 && !state.travel && (
            <span className="num"> — ещё ~{hoursWord(state.remaining)}</span>
          )}
        </p>
      )}
      <p>Несёт: {carriedWord(state.carried)}</p>

      <h3>Состояние</h3>
      <ul className="stats">
        {NEEDS.map((n, i) => {
          const v = state.needs[i] ?? 0;
          const max = info.needMax[i] ?? 1;
          return (
            <li key={n.id}>
              <div className="stat-line">
                <span>{n.label}</span>
                <span>
                  {needWord(n.id, v, max)}{' '}
                  <span className="num">
                    {Math.round(v)}/{Math.round(max)}
                  </span>
                </span>
              </div>
              <div className="bar">
                <div style={{ width: `${Math.min(100, (100 * v) / max)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>

      <h3>Черты</h3>
      <ul className="stats">
        {TRAITS.map((t, i) => {
          const v = info.traits[i] ?? 0;
          return (
            <li key={t.id} className="stat-line">
              <span>{t.label}</span>
              <span>
                {traitWord(t, v)} <span className="num">{Math.round(v)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <DecisionLog id={id} />
    </aside>
  );
}
