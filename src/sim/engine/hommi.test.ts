import { describe, expect, it } from 'vitest';
import { HOMMI_CONFIG, SIM_CONFIG } from '../config';
import { ACTIONS } from '../content/actions';
import { ACTION_CATEGORIES } from '../content/actionCategories';
import { NEEDS, needIndex } from '../content/needs';
import { TRAITS, traitIndex } from '../content/traits';
import { createHommis, makeHommiNames, sleepOnsetChance, stepHommi } from './hommi';
import { Rng } from './rng';
import { hourOfTick } from './time';
import { createWorld, snapshotOf, step, worldInfoOf } from './world';

const params = (hommiCount: number, spawnMode: 'together' | 'scattered' = 'together') => ({
  locationCount: 20,
  abundance: 'normal' as const,
  hommiCount,
  spawnMode,
});

describe('traits', () => {
  const hommis = createHommis(new Rng(101), 10_000, 20, 'scattered');

  it.each(TRAITS.map((t, i) => [t.id, i] as const))(
    '%s: mean 5–6, extremes rare, values in 1–10',
    (_id, i) => {
      let sum = 0;
      let extremes = 0;
      for (const h of hommis) {
        const v = h.traits[i]!;
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(10);
        sum += v;
        if (v < 2.5 || v >= 8.5) extremes++; // rounds to 1–2 or 9–10
      }
      expect(sum / hommis.length).toBeGreaterThan(5);
      expect(sum / hommis.length).toBeLessThan(6);
      expect(extremes / hommis.length).toBeLessThan(0.15);
    },
  );

  it('derived maxima follow spec 4.2', () => {
    const h = hommis[0]!;
    const e = h.traits[traitIndex('endurance')]!;
    const s = h.traits[traitIndex('sociality')]!;
    expect(h.needMax[needIndex('stamina')]).toBeCloseTo(50 + 2 * e);
    expect(h.needMax[needIndex('health')]).toBeCloseTo(50 + 2 * e);
    expect(h.needMax[needIndex('social')]).toBeCloseTo(80 + 3 * s);
    expect(h.needMax[needIndex('satiety')]).toBe(100);
  });

  it('starting age: within 15–50, mean 28–32', () => {
    const years = hommis.map((h) => h.ageTicks / (24 * 365));
    const mean = years.reduce((a, b) => a + b, 0) / years.length;
    expect(Math.min(...years)).toBeGreaterThanOrEqual(15);
    expect(Math.max(...years)).toBeLessThanOrEqual(50);
    expect(mean).toBeGreaterThan(28);
    expect(mean).toBeLessThan(32);
  });

  it('fresh start state: sleepiness 0, satiety 100, social 0, stamina and health at max', () => {
    for (const h of hommis.slice(0, 100)) {
      expect(h.needs[needIndex('sleepiness')]).toBe(0);
      expect(h.needs[needIndex('satiety')]).toBe(100);
      expect(h.needs[needIndex('social')]).toBe(0);
      expect(h.needs[needIndex('stamina')]).toBe(h.needMax[needIndex('stamina')]);
      expect(h.needs[needIndex('health')]).toBe(h.needMax[needIndex('health')]);
      expect(h.action).toBe(-1);
      expect(h.actionDone).toBe(true);
    }
  });
});

describe('creation', () => {
  it('same seed and params → same hommi', () => {
    const a = worldInfoOf(createWorld(42, params(30, 'scattered'))).hommi;
    const b = worldInfoOf(createWorld(42, params(30, 'scattered'))).hommi;
    const c = worldInfoOf(createWorld(43, params(30, 'scattered'))).hommi;
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    const la = snapshotOf(createWorld(42, params(30, 'scattered'))).hommi.map((h) => h.location);
    const lb = snapshotOf(createWorld(42, params(30, 'scattered'))).hommi.map((h) => h.location);
    expect(la).toEqual(lb);
  });

  it('hommi parameters do not change the map of a seed', () => {
    const a = worldInfoOf(createWorld(7, params(1))).locations;
    const b = worldInfoOf(createWorld(7, params(100, 'scattered'))).locations;
    expect(a).toEqual(b);
  });

  it('names are unique within a world (200 seeds × 100 hommi) and look like names', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const names = makeHommiNames(new Rng(seed), 100);
      expect(new Set(names).size).toBe(100);
      for (const n of names) expect(n).toMatch(/^[А-ЯЁ][а-яё]{2,}$/);
    }
  });

  it('hommi count is clamped to 1–100', () => {
    expect(createWorld(1, params(0)).hommis).toHaveLength(HOMMI_CONFIG.count.min);
    expect(createWorld(1, params(500)).hommis).toHaveLength(HOMMI_CONFIG.count.max);
    expect(createWorld(1, { locationCount: 20, abundance: 'normal' }).hommis).toHaveLength(10);
  });

  it('spawn "together" puts everyone in one location, "scattered" spreads them', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const together = new Set(createWorld(seed, params(50)).hommis.map((h) => h.location));
      expect(together.size).toBe(1);
      const scattered = new Set(
        createWorld(seed, params(50, 'scattered')).hommis.map((h) => h.location),
      );
      expect(scattered.size).toBeGreaterThan(5);
    }
  });
});

describe('sleep and rest', () => {
  it('the world starts at 06:00 with everyone awake', () => {
    const w = createWorld(5, params(10));
    expect(hourOfTick(0)).toBe(SIM_CONFIG.startHour);
    step(w);
    for (const h of snapshotOf(w).hommi) expect(h.action).toBe('rest');
  });

  it('sleep onset chance grows with sleepiness and is higher at night', () => {
    expect(sleepOnsetChance(5, 12)).toBeLessThan(0.01);
    expect(sleepOnsetChance(16, 12)).toBeLessThan(sleepOnsetChance(16, 23));
    expect(sleepOnsetChance(12, 23)).toBeLessThan(sleepOnsetChance(18, 23));
    expect(sleepOnsetChance(40, 23)).toBe(1);
  });

  it('sleep lasts until sleepiness reaches 0 and restores stamina', () => {
    const [h] = createHommis(new Rng(3), 1, 1, 'together');
    const hommi = h!;
    const st = needIndex('stamina');
    const sl = needIndex('sleepiness');
    hommi.needs[st] = 10;
    hommi.needs[sl] = 20;
    hommi.action = ACTIONS.findIndex((a) => a.id === 'sleep');
    hommi.actionDone = false;
    let ticks = 0;
    while (!hommi.actionDone && ticks < 100) {
      stepHommi(hommi, new Rng(ticks), 2);
      ticks++;
    }
    expect(ticks).toBe(10);
    expect(hommi.needs[sl]).toBe(0);
    expect(hommi.needs[st]).toBe(hommi.needMax[st]); // 10 + 10×10 capped at max
  });

  it('rest is one tick and adds 5 stamina', () => {
    const [h] = createHommis(new Rng(4), 1, 1, 'together');
    const hommi = h!;
    const st = needIndex('stamina');
    hommi.needs[st] = 10;
    hommi.action = ACTIONS.findIndex((a) => a.id === 'rest');
    hommi.actionDone = false;
    stepHommi(hommi, new Rng(1), 12);
    expect(hommi.needs[st]).toBe(15);
    expect(hommi.actionDone).toBe(true);
  });

  it('100 hommi × 30 days: 7–9 hours of sleep per day, ≥ 70% of it at 21:00–07:00', () => {
    const w = createWorld(2024, params(100, 'scattered'));
    const days = 30;
    let sleepHours = 0;
    let nightSleepHours = 0;
    for (let t = 0; t < days * 24; t++) {
      const hour = hourOfTick(w.tick);
      step(w);
      // After a step, `action` is the action done during that tick.
      for (const h of w.hommis) {
        if (!ACTIONS[h.action]!.sleeping) continue;
        sleepHours++;
        if (hour >= 21 || hour < 7) nightSleepHours++;
      }
    }
    const perDay = sleepHours / (100 * days);
    expect(perDay).toBeGreaterThan(7);
    expect(perDay).toBeLessThan(9);
    expect(nightSleepHours / sleepHours).toBeGreaterThanOrEqual(0.7);
  });
});

describe('bounds', () => {
  it('100 hommi × 1 year: no NaN, every need within [0, max]', () => {
    const w = createWorld(77, params(100, 'scattered'));
    const bad: string[] = [];
    for (let t = 0; t < 24 * 365; t++) {
      step(w);
      for (const h of w.hommis) {
        for (let i = 0; i < NEEDS.length; i++) {
          const v = h.needs[i]!;
          if (!(v >= 0 && v <= h.needMax[i]!)) bad.push(`tick ${t} ${h.name} ${NEEDS[i]!.id}=${v}`);
        }
        if (!Number.isFinite(h.ageTicks)) bad.push(`tick ${t} ${h.name} age`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 30_000);
});

describe('registries drive the engine', () => {
  it('state arrays follow the registries, not hard-coded lists', () => {
    const w = createWorld(9, params(5));
    const info = worldInfoOf(w);
    for (const h of info.hommi) {
      expect(h.traits).toHaveLength(TRAITS.length);
      expect(h.needMax).toHaveLength(NEEDS.length);
    }
    for (const h of snapshotOf(w).hommi) expect(h.needs).toHaveLength(NEEDS.length);
  });

  it('every action has a known category and only known needs in effects', () => {
    const categories = new Set(ACTION_CATEGORIES.map((c) => c.id));
    const needs = new Set(NEEDS.map((n) => n.id));
    for (const a of ACTIONS) {
      expect(categories.has(a.category)).toBe(true);
      for (const id of Object.keys(a.effects)) expect(needs.has(id)).toBe(true);
    }
  });
});
