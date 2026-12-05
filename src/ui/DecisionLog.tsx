import type { JournalEntry } from '../shared/protocol';
import { ACTIONS } from '../sim/content/actions';
import { gameTimeOf } from '../sim/engine/time';
import { useSimStore } from './store';

const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));
const label = (id: string) => BY_ID.get(id)?.label ?? id;

/** «день 3, 22:00» */
function when(tick: number): string {
  const t = gameTimeOf(tick);
  return `день ${t.day}, ${String(t.hour).padStart(2, '0')}:00`;
}

/** Chance in percent; a small but real chance is «<1%», not «0%». */
function percent(p: number): string {
  if (p > 0 && p < 0.01) return '<1%';
  if (p < 1 && p > 0.99) return '>99%';
  return `${Math.round(p * 100)}%`;
}

function Entry({ e, places }: { e: JournalEntry; places: readonly { name: string }[] }) {
  if (e.kind === 'interrupt') {
    const verb = BY_ID.get(e.action)?.sleeping ? 'проснулся' : `бросил «${label(e.action)}»`;
    return (
      <li>
        <span className="num">{when(e.tick)}</span> — {verb}: {e.reason}
      </li>
    );
  }
  const weights = e.options.map((o) => `${label(o.action)}: ${o.weight.toPrecision(3)}`).join(', ');
  return (
    <li title={`Веса желания — ${weights}`}>
      <span className="num">{when(e.tick)}</span> — <b>{label(e.action)}</b>
      {e.target !== undefined && <> → {places[e.target]?.name}</>}{' '}
      <span className="num">
        ({e.options.map((o) => `${label(o.action).toLowerCase()} ${percent(o.p)}`).join(', ')})
      </span>
      {e.modifiers.length > 0 && <span className="num"> · {e.modifiers.join(', ')}</span>}
    </li>
  );
}

/** «Почему»: the last decisions of the selected hommi, newest first. */
export function DecisionLog({ id }: { id: number }) {
  const journal = useSimStore((s) => s.snapshot?.journal);
  const places = useSimStore((s) => s.world?.locations) ?? [];
  const entries = journal?.hommi === id ? journal.entries : [];
  return (
    <>
      <h3>Почему</h3>
      {entries.length === 0 ? (
        <p className="hint">Ещё ничего не решал</p>
      ) : (
        <ul className="journal">
          {entries.map((e, i) => (
            <Entry key={`${e.tick}-${e.kind}-${i}`} e={e} places={places} />
          ))}
        </ul>
      )}
    </>
  );
}
