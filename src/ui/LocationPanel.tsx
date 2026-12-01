import { useSimStore } from './store';
import { foodWord, growthWord } from './words';

/** Side panel of the selected location. */
export function LocationPanel() {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selected = useSimStore((s) => s.selectedLocation);
  const selectLocation = useSimStore((s) => s.selectLocation);

  const loc = world && selected !== null ? world.locations[selected] : undefined;
  if (!world || !loc) {
    return (
      <aside className="side-panel">
        <p className="hint">Нажми на локацию на карте, чтобы посмотреть её.</p>
      </aside>
    );
  }

  const food = snapshot?.food[loc.id] ?? 0;
  return (
    <aside className="side-panel">
      <h2>{loc.name}</h2>
      <p>
        Еды {foodWord(food / loc.capacity)}{' '}
        <span className="num">
          — {Math.round(food)} из {Math.round(loc.capacity)}
        </span>
      </p>
      <p>Растёт {growthWord(loc.growthRate)}</p>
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
    </aside>
  );
}
