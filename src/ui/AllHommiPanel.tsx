import { ACTIONS } from '../sim/content/actions';
import { HommiRow } from './HommiRow';
import { useSimStore } from './store';

/** «Все хомми»: pinned summary by action and a scrollable list of everyone. */
export function AllHommiPanel() {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selectHommi = useSimStore((s) => s.selectHommi);
  if (!world || !snapshot || world.hommi.length === 0) return null;

  const counts = new Map<string, number>();
  let alive = 0;
  for (const h of snapshot.hommi) {
    if (h.dead) continue;
    alive++;
    if (h.action !== null) counts.set(h.action, (counts.get(h.action) ?? 0) + 1);
  }
  const summary = ACTIONS.filter((a) => counts.has(a.id))
    .map((a) => `${a.label}: ${counts.get(a.id)}`)
    .join(' · ');

  return (
    <aside className="side-panel all-hommi">
      <h2>
        Все хомми — {alive}
        {alive < world.hommi.length && (
          <span className="num"> (умерли: {world.hommi.length - alive})</span>
        )}
      </h2>
      <p className="summary">
        {alive === 0 ? 'Никого не осталось' : summary || 'Ещё ничего не делали'}
      </p>
      <ul className="hommi-list scroll">
        {/* The living first, the dead at the bottom. */}
        {[...world.hommi]
          .sort(
            (a, b) => Number(!!snapshot.hommi[a.id]?.dead) - Number(!!snapshot.hommi[b.id]?.dead),
          )
          .map((info) => {
            const state = snapshot.hommi[info.id];
            if (!state) return null;
            return (
              <HommiRow
                key={info.id}
                info={info}
                state={state}
                onSelect={() => selectHommi(info.id)}
              />
            );
          })}
      </ul>
    </aside>
  );
}
