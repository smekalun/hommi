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
  for (const h of snapshot.hommi) {
    if (h.action !== null) counts.set(h.action, (counts.get(h.action) ?? 0) + 1);
  }
  const summary = ACTIONS.filter((a) => counts.has(a.id))
    .map((a) => `${a.label}: ${counts.get(a.id)}`)
    .join(' · ');

  return (
    <aside className="side-panel all-hommi">
      <h2>Все хомми — {world.hommi.length}</h2>
      <p className="summary">{summary || 'Ещё ничего не делали'}</p>
      <ul className="hommi-list scroll">
        {world.hommi.map((info) => {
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
