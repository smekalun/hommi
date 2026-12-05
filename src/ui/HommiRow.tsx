import type { HommiInfo, HommiState } from '../shared/protocol';
import { actionOf, deathWord, dotColor, isAsleep, vigourWord } from './hommiView';

/** One line of a hommi list: dot, name (clickable), action, vigour. */
export function HommiRow(props: { info: HommiInfo; state: HommiState; onSelect: () => void }) {
  const { info, state, onSelect } = props;
  const color = dotColor(state);
  if (state.dead) {
    return (
      <li className="hommi-row dead">
        <span className="dot" />
        <button className="link" onClick={onSelect}>
          {info.name}
        </button>
        <span className="row-action">{deathWord(state)}</span>
      </li>
    );
  }
  return (
    <li className="hommi-row">
      <span
        className="dot"
        style={isAsleep(state) ? { borderColor: color } : { background: color, borderColor: color }}
      />
      <button className="link" onClick={onSelect}>
        {info.name}
      </button>
      <span className="row-action">{actionOf(state)?.label ?? '—'}</span>
      <span className="row-vigour">{vigourWord(state)}</span>
    </li>
  );
}
