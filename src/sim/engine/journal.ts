import type { JournalEntry } from '../../shared/protocol';
import { CHOICE_CONFIG } from '../config';
import { choiceWeight, modifierLabels, type ActionSet } from './choice';
import { hourOfTick } from './time';

const CHOICE = 0;
const INTERRUPT = 1;

/**
 * Decision log of a hommi (spec 4.4): the last `size` choices and interrupts in a ring buffer of
 * typed arrays, allocated once, so logging costs no allocations per tick.
 */
export class Journal {
  /** Number of stored entries, ≤ size. */
  count = 0;
  /** Slot of the next entry. */
  private head = 0;
  private readonly tick: Float64Array;
  private readonly kind: Uint8Array;
  private readonly action: Int16Array;
  /** For an interrupt: index of the interrupt condition. */
  private readonly reason: Int16Array;
  /** For a choice: bit mask of active modifiers of the chosen action. */
  private readonly mods: Uint32Array;
  /** For a choice: target location of a trip, -1 otherwise. */
  private readonly target: Int16Array;
  /** For a choice: desire weights of every action, `actionCount` per entry. */
  private readonly weights: Float64Array;

  constructor(
    readonly size: number,
    private readonly actionCount: number,
  ) {
    this.tick = new Float64Array(size);
    this.kind = new Uint8Array(size);
    this.action = new Int16Array(size);
    this.reason = new Int16Array(size);
    this.mods = new Uint32Array(size);
    this.target = new Int16Array(size);
    this.weights = new Float64Array(size * actionCount);
  }

  pushChoice(tick: number, action: number, weights: Float64Array, mods: number, target = -1): void {
    const i = this.next(tick, CHOICE, action);
    this.mods[i] = mods;
    this.target[i] = target;
    this.weights.set(weights.subarray(0, this.actionCount), i * this.actionCount);
  }

  pushInterrupt(tick: number, action: number, reason: number): void {
    this.reason[this.next(tick, INTERRUPT, action)] = reason;
  }

  private next(tick: number, kind: number, action: number): number {
    const i = this.head;
    this.tick[i] = tick;
    this.kind[i] = kind;
    this.action[i] = action;
    this.head = (i + 1) % this.size;
    if (this.count < this.size) this.count++;
    return i;
  }

  /** Entries for the UI, newest first. */
  entries(set: ActionSet, temperature: number = CHOICE_CONFIG.temperature): JournalEntry[] {
    const out: JournalEntry[] = [];
    for (let k = 0; k < this.count; k++) {
      const i = (this.head - 1 - k + this.size) % this.size;
      const tick = this.tick[i]!;
      const a = set.actions[this.action[i]!]!;
      if (this.kind[i] === INTERRUPT) {
        const reason = a.interrupts[this.reason[i]!]?.label ?? '';
        out.push({ tick, kind: 'interrupt', action: a.def.id, reason });
        continue;
      }
      const base = i * this.actionCount;
      let total = 0;
      for (let j = 0; j < this.actionCount; j++) {
        total += choiceWeight(this.weights[base + j]!, temperature);
      }
      const options = [];
      for (let j = 0; j < this.actionCount; j++) {
        const weight = this.weights[base + j]!;
        if (!(weight > 0)) continue;
        options.push({
          action: set.actions[j]!.def.id,
          weight,
          p: total > 0 ? choiceWeight(weight, temperature) / total : 0,
        });
      }
      options.sort((x, y) => y.p - x.p);
      const entry: JournalEntry = {
        tick,
        kind: 'choice',
        action: a.def.id,
        options,
        modifiers: modifierLabels(a, this.mods[i]!, hourOfTick(tick)),
      };
      if (this.target[i]! >= 0) entry.target = this.target[i]!;
      out.push(entry);
    }
    return out;
  }
}
