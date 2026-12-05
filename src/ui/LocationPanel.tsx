import { HommiRow } from './HommiRow';
import { useSimStore } from './store';
import { FOOD_TYPES } from '../sim/content/food';
import { foodWord, growthWord } from './words';

/** Side panel of the selected location. */
export function LocationPanel() {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selected = useSimStore((s) => s.selectedLocation);
  const selectLocation = useSimStore((s) => s.selectLocation);
  const selectHommi = useSimStore((s) => s.selectHommi);

  const loc = world && selected !== null ? world.locations[selected] : undefined;
  if (!world || !loc) {
    return (
      <aside className="side-panel">
        <p className="hint">Нажми на локацию или хомми на карте, чтобы посмотреть подробности.</p>
      </aside>
    );
  }

  const here = snapshot
    ? world.hommi.filter((h) => {
        const s = snapshot.hommi[h.id];
        return s?.location === loc.id && !s.dead && !s.travel;
      })
    : [];
  return (
    <aside className="side-panel">
      <h2>{loc.name}</h2>
      {FOOD_TYPES.map((f, t) => {
        const food = snapshot?.food[loc.id]?.[t] ?? 0;
        const cap = loc.capacity[t] ?? 0;
        return (
          <p key={f.id}>
            {f.label}: {cap > 0 ? foodWord(food / cap) : 'нет'}{' '}
            <span className="num">
              — {Math.round(food)} из {Math.round(cap)}
            </span>
            , растут {growthWord(loc.growthRate[t] ?? 0)}
          </p>
        );
      })}
      <h3>Соседи</h3>
      <ul className="neighbors">
        {loc.neighbors.map((n) => (
          <li key={n.id}>
            <button className="link" onClick={() => selectLocation(n.id)}>
              {world.locations[n.id]?.name}
            </button>{' '}
            <span className="num">— {n.ticks} ч</span>
          </li>
        ))}
      </ul>
      <h3>Хомми здесь{here.length > 0 ? ` — ${here.length}` : ''}</h3>
      {here.length === 0 ? (
        <p className="hint">Никого нет</p>
      ) : (
        <ul className="hommi-list scroll">
          {here.map((info) => (
            <HommiRow
              key={info.id}
              info={info}
              state={snapshot!.hommi[info.id]!}
              onSelect={() => selectHommi(info.id)}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}
