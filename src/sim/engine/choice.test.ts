import { describe, expect, it } from 'vitest';
import { ACTIONS, type ActionDef } from '../content/actions';
import { NEEDS, needIndex, needMaxima } from '../content/needs';
import { TRAITS, traitIndex } from '../content/traits';
import {
  activeModifiers,
  chooseAction,
  compileActions,
  DEFAULT_ACTIONS,
  desireWeightOf,
  interruptChance,
  modifierLabels,
  type ChoiceSubject,
} from './choice';
import { createHommis, stepHommi } from './hommi';
import { Rng } from './rng';
import { hourOfTick } from './time';
import { createWorld, step } from './world';

const SATIETY = needIndex('satiety');
const SLEEPINESS = needIndex('sleepiness');
const STAMINA = needIndex('stamina');
const SLEEP = ACTIONS.findIndex((a) => a.id === 'sleep');
const NIGHT = 23;
const DAY = 12;

/** An average hommi (all traits 5.5) in the fresh state, with optional need overrides. */
function subject(needs: Record<string, number> = {}, traits: Record<string, number> = {}) {
  const t = new Float64Array(TRAITS.length).fill(5.5);
  for (const [id, v] of Object.entries(traits)) t[traitIndex(id)] = v;
  const needMax = needMaxima(t);
  const n = new Float64Array(NEEDS.length);
  NEEDS.forEach((d, i) => (n[i] = d.start === 'max' ? needMax[i]! : 0));
  for (const [id, v] of Object.entries(needs)) n[needIndex(id)] = v;
  return { needs: n, needMax, traits: t } satisfies ChoiceSubject;
}

function frequencies(
  defs: readonly ActionDef[],
  s: ChoiceSubject,
  hour: number,
  trials: number,
  temperature?: number,
) {
  const set = compileActions(defs);
  const rng = new Rng(12345);
  const counts = new Array<number>(defs.length).fill(0);
  for (let i = 0; i < trials; i++) counts[chooseAction(set, s, rng, hour, temperature)]!++;
  return counts.map((c) => c / trials);
}

const plain = (id: string, desire: ActionDef['desire']): ActionDef => ({
  id,
  label: id,
  category: 'recovery',
  sleeping: false,
  effects: {},
  duration: { ticks: 1 },
  desire,
});

describe('desire weight and choice', () => {
  it('a very sleepy hommi at night mostly, but not always, chooses sleep', () => {
    const f = frequencies(ACTIONS, subject({ sleepiness: 20 }), NIGHT, 10_000);
    expect(f[SLEEP]).toBeGreaterThanOrEqual(0.8);
    expect(f[SLEEP]).toBeLessThan(1);
  });

  it('a fresh hommi in the daytime almost never chooses sleep', () => {
    const f = frequencies(ACTIONS, subject({ sleepiness: 4 }), DAY, 10_000);
    expect(f[SLEEP]).toBeLessThan(0.01);
  });

  it('choice frequencies follow weight^(1/T) within ±2 p.p.', () => {
    const defs = [plain('a', 'whyNot'), plain('b', 'probably'), plain('c', 'necessary')];
    const weights = [5, 11.67, 28.33];
    const expected = (t: number) => {
      const w = weights.map((x) => Math.pow(x, 1 / t));
      const sum = w.reduce((a, b) => a + b, 0);
      return w.map((x) => x / sum);
    };
    for (const t of [0.5, 1, 2]) {
      const f = frequencies(defs, subject(), DAY, 10_000, t);
      expected(t).forEach((p, i) => expect(Math.abs(f[i]! - p)).toBeLessThan(0.02));
    }
    // T > 1 is more even, T < 1 is sharper.
    expect(expected(2)[2]!).toBeLessThan(expected(1)[2]!);
    expect(expected(0.5)[2]!).toBeGreaterThan(expected(1)[2]!);
  });

  it('trait modifier: trait 10 → ×1.45, trait 1 → ×0.55, average → ×1', () => {
    const set = compileActions([
      { ...plain('work', 'whyNot'), modifiers: [{ kind: 'trait', trait: 'diligence' }] },
    ]);
    const a = set.actions[0]!;
    expect(desireWeightOf(a, subject({}, { diligence: 10 }), DAY)).toBeCloseTo(5 * 1.45);
    expect(desireWeightOf(a, subject({}, { diligence: 1 }), DAY)).toBeCloseTo(5 * 0.55);
    expect(desireWeightOf(a, subject({}, { diligence: 5.5 }), DAY)).toBeCloseTo(5);
  });

  it('«Сильный голод» lowers the sleep weight smoothly from 10% satiety to ×0.3 at 0', () => {
    const sleep = DEFAULT_ACTIONS.actions[SLEEP]!;
    const w = (satiety: number) => desireWeightOf(sleep, subject({ sleepiness: 18, satiety }), 23);
    expect(w(10) / w(100)).toBeCloseTo(1);
    expect(w(0) / w(100)).toBeCloseTo(0.3);
    expect(w(5) / w(100)).toBeGreaterThan(0.3);
    expect(w(5) / w(100)).toBeLessThan(1);
    expect(w(1)).toBeLessThan(w(3));
    const hungry = subject({ sleepiness: 18, satiety: 0 });
    expect(modifierLabels(sleep, activeModifiers(sleep, hungry, NIGHT), NIGHT)).toEqual([
      'Ночь',
      'Сильный голод',
    ]);
    const fed = subject({ sleepiness: 18 });
    expect(modifierLabels(sleep, activeModifiers(sleep, fed, DAY), DAY)).toEqual(['День']);
  });

  it('unavailable actions are never chosen; with nothing available the unconditional one is', () => {
    const defs: ActionDef[] = [
      { ...plain('locked', 'atAllCosts'), available: () => false },
      plain('free', 'never'),
    ];
    const f = frequencies(defs, subject(), DAY, 1000);
    expect(f[0]).toBe(0);
    expect(f[1]).toBe(1);
  });
});

describe('interrupts', () => {
  const hunger = DEFAULT_ACTIONS.actions[SLEEP]!.interrupts[0]!;
  const p = (satiety: number) => interruptChance(hunger, subject({ satiety }));

  it('the sharper the hunger, the higher the chance to wake up; ~0 from 10% satiety', () => {
    expect(p(0)).toBeCloseTo(0.02, 10);
    expect(p(5)).toBeGreaterThan(0.003);
    expect(p(5)).toBeLessThan(0.007);
    expect(p(10)).toBeLessThan(0.001);
    expect(p(50)).toBeLessThan(1e-6);
    for (let s = 0; s < 30; s++) expect(p(s)).toBeGreaterThan(p(s + 1));
  });

  it('an interrupted action keeps its effect; a new action is done in the same tick', () => {
    const defs: ActionDef[] = [
      {
        ...plain('nap', 'necessary'),
        sleeping: true,
        effects: { stamina: 10, sleepiness: -2 },
        duration: { untilNeed: 'sleepiness', atMost: 0 },
        // Never chosen again, so after the interrupt the hommi must rest.
        available: () => false,
        interrupts: [
          {
            label: 'тест',
            chance: 1,
            curve: { need: 'satiety', center: 0.05, width: 0.01, falling: true },
          },
        ],
      },
      { ...plain('rest', 'whyNot'), effects: { stamina: 5 } },
    ];
    const set = compileActions(defs);
    const [h] = createHommis(new Rng(1), 1, 1, 'together', set);
    const hommi = h!;
    hommi.needs[STAMINA] = 10;
    hommi.needs[SLEEPINESS] = 20;
    hommi.action = 0;
    hommi.actionDone = false;
    const rng = new Rng(2);
    stepHommi(hommi, rng, 0, NIGHT, set);
    stepHommi(hommi, rng, 1, NIGHT, set);
    expect(hommi.action).toBe(0);
    expect(hommi.needs[STAMINA]).toBe(30);
    expect(hommi.needs[SLEEPINESS]).toBe(16);

    hommi.needs[SATIETY] = 0;
    stepHommi(hommi, rng, 2, NIGHT, set);
    expect(hommi.action).toBe(1); // rest, done in the same tick
    expect(hommi.needs[STAMINA]).toBe(35);
    // Sleep progress kept; the drift of this tick was taken while still asleep (no +1).
    expect(hommi.needs[SLEEPINESS]).toBe(16);
    const [last, prev] = hommi.journal.entries(set);
    expect(last).toMatchObject({ tick: 2, kind: 'choice', action: 'rest' });
    expect(prev).toEqual({ tick: 2, kind: 'interrupt', action: 'nap', reason: 'тест' });
  });
});

describe('strong hunger in a world without food', () => {
  it('hungry hommi sleep worse: less of it at night, higher sleepiness, 1–3% wake-ups per hour', () => {
    const g = () => ({ sleep: 0, night: 0, sleepiness: 0, hours: 0, sleepAt0: 0, wakes: 0 });
    const fed = g();
    const hungry = g();
    for (let seed = 1; seed <= 10; seed++) {
      const w = createWorld(500 + seed, {
        locationCount: 10,
        abundance: 'normal',
        hommiCount: 100,
        spawnMode: 'scattered',
      });
      // Days 1–3: fed; from day 7: everyone at satiety 0 (it reaches 0 after ~4 days).
      for (let t = 0; t < 24 * 20; t++) {
        const hour = hourOfTick(w.tick);
        const grp = t < 72 ? fed : t >= 144 ? hungry : null;
        const before = grp ? w.hommis.map((h) => !h.actionDone && h.action === SLEEP) : [];
        step(w);
        if (!grp) continue;
        w.hommis.forEach((h, i) => {
          grp.hours++;
          grp.sleepiness += h.needs[SLEEPINESS]!;
          if (h.action === SLEEP) {
            grp.sleep++;
            if (hour >= 21 || hour < 7) grp.night++;
          }
          if (before[i] && h.needs[SATIETY] === 0) {
            grp.sleepAt0++;
            if (h.actionTicks === 1) grp.wakes++; // a new action began during a sleep tick
          }
        });
      }
    }
    expect(hungry.night / hungry.sleep).toBeLessThan(fed.night / fed.sleep - 0.08);
    expect(hungry.sleepiness / hungry.hours).toBeGreaterThan(fed.sleepiness / fed.hours + 0.5);
    const wakeRate = hungry.wakes / hungry.sleepAt0;
    expect(wakeRate).toBeGreaterThanOrEqual(0.01);
    expect(wakeRate).toBeLessThanOrEqual(0.03);
    expect(fed.wakes).toBe(0);
  }, 30_000);
});

describe('registry extension', () => {
  it('a new action with a curve, modifiers, a condition and an interrupt needs no engine change', () => {
    const defs: ActionDef[] = [
      ...ACTIONS,
      {
        id: 'daydream',
        label: 'Мечтать',
        category: 'social',
        sleeping: false,
        effects: { stamina: 1 },
        duration: { ticks: 3 },
        desire: 'probably',
        curves: [{ need: 'social', center: 0.5, width: 0.1 }],
        modifiers: [
          { kind: 'trait', trait: 'sociality' },
          { kind: 'timeOfDay', night: 0.1, day: 1 },
          { kind: 'need', label: 'Усталость', need: 'stamina', from: 0.5, to: 0.1, factor: 0.5 },
        ],
        available: (ctx) => ctx.needs[SATIETY]! > 20,
        interrupts: [
          { label: 'сон', chance: 0.5, curve: { need: 'sleepiness', center: 0.4, width: 0.05 } },
        ],
      },
    ];
    const set = compileActions(defs);
    const rng = new Rng(9);
    const hommis = createHommis(rng, 50, 1, 'together', set);
    const seen = new Set<number>();
    for (let t = 0; t < 24 * 30; t++) {
      for (const h of hommis) {
        stepHommi(h, rng, t, hourOfTick(t), set);
        seen.add(h.action);
        for (let i = 0; i < NEEDS.length; i++) {
          const v = h.needs[i]!;
          expect(v >= 0 && v <= h.needMax[i]!).toBe(true);
        }
      }
    }
    expect(seen).toEqual(new Set([0, 1, 2]));
    const entries = hommis[0]!.journal.entries(set);
    expect(entries.length).toBe(20);
  });
});

describe('decision log', () => {
  it('keeps the last 20 entries, newest first; chances of a choice sum to 100%', () => {
    const w = createWorld(31, { locationCount: 10, abundance: 'normal', hommiCount: 20 });
    for (let t = 0; t < 24 * 10; t++) step(w);
    for (const h of w.hommis) {
      const entries = h.journal.entries(DEFAULT_ACTIONS);
      expect(entries.length).toBe(20);
      for (let i = 1; i < entries.length; i++) {
        expect(entries[i]!.tick).toBeLessThanOrEqual(entries[i - 1]!.tick);
      }
      for (const e of entries) {
        if (e.kind !== 'choice') continue;
        expect(e.options.reduce((s, o) => s + o.p, 0)).toBeCloseTo(1, 9);
        expect(e.options.some((o) => o.action === e.action)).toBe(true);
        for (let i = 1; i < e.options.length; i++) {
          expect(e.options[i]!.p).toBeLessThanOrEqual(e.options[i - 1]!.p);
        }
      }
    }
  });

  it('a young journal holds only what happened, starting with the first choice', () => {
    const w = createWorld(32, { locationCount: 10, abundance: 'normal', hommiCount: 1 });
    step(w);
    const entries = w.hommis[0]!.journal.entries(DEFAULT_ACTIONS);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tick: 0, kind: 'choice', action: 'rest', modifiers: [] });
    if (entries[0]!.kind === 'choice') {
      expect(entries[0]!.options.map((o) => o.action)).toEqual(['rest', 'sleep']);
    }
  });
});
