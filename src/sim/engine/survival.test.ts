import { describe, expect, it } from 'vitest';
import { ACTIONS, type ActionContext } from '../content/actions';
import { FOOD_TYPES } from '../content/food';
import { eat, forage, forageChance } from '../content/foraging';
import { NEEDS, needIndex, needMaxima } from '../content/needs';
import { TRAITS, traitIndex } from '../content/traits';
import { Rng } from './rng';
import { createWorld, step, type World } from './world';

const SATIETY = needIndex('satiety');
const SLEEPINESS = needIndex('sleepiness');
const HEALTH = needIndex('health');
const ENDURANCE = traitIndex('endurance');
const FRUIT = 0;

type Spawn = 'together' | 'scattered';
const world = (seed: number, hommiCount: number, spawnMode: Spawn, scarce = false) =>
  createWorld(seed, {
    locationCount: 20,
    abundance: scarce ? 'scarce' : 'normal',
    hommiCount,
    spawnMode,
  });

/** A world where no food exists and none grows. */
function starvingWorld(seed: number, hommiCount: number): World {
  const w = world(seed, hommiCount, 'scattered');
  for (const l of w.locations) {
    l.food.fill(0);
    l.capacity.fill(0);
  }
  return w;
}

/** A single hommi-like context in a location with the given stock of fruit. */
function context(opts: { skill?: number; stock?: number; capacity?: number; satiety?: number }) {
  const traits = new Float64Array(TRAITS.length).fill(5.5);
  traits[traitIndex('foraging')] = opts.skill ?? 5.5;
  const needMax = needMaxima(traits);
  const needs = new Float64Array(NEEDS.length);
  NEEDS.forEach((d, i) => (needs[i] = d.start === 'max' ? needMax[i]! : 0));
  if (opts.satiety !== undefined) needs[SATIETY] = opts.satiety;
  const capacity = new Float64Array(FOOD_TYPES.length).fill(opts.capacity ?? 30);
  const food = new Float64Array(FOOD_TYPES.length).fill(opts.stock ?? 30);
  return {
    hommi: { needs, needMax, traits, inventory: new Float64Array(FOOD_TYPES.length), carryMax: 61 },
    here: { food, capacity, neighbors: [] },
    rng: new Rng(77),
  } satisfies ActionContext;
}

describe('normal life', () => {
  it('a hommi alone in a location of capacity ≥ 15 lives 30 days, mostly fed', () => {
    let n = 0;
    let alive = 0;
    let satiety = 0;
    let satietyHours = 0;
    let zeroHours = 0;
    let hours = 0;
    for (let seed = 1; seed <= 100 && n < 60; seed++) {
      const w = world(400 + seed, 1, 'scattered');
      const h = w.hommis[0]!;
      if (w.locations[h.location]!.capacity[FRUIT]! < 15) continue;
      n++;
      for (let t = 0; t < 24 * 30; t++) {
        step(w);
        if (!h.alive) continue;
        hours++;
        if (h.needs[SATIETY] === 0) zeroHours++;
        if (t >= 24 * 20) {
          satiety += h.needs[SATIETY]!;
          satietyHours++;
        }
      }
      if (h.alive) alive++;
    }
    expect(n).toBeGreaterThanOrEqual(50);
    expect(alive / n).toBeGreaterThanOrEqual(0.9);
    expect(satiety / satietyHours).toBeGreaterThanOrEqual(50);
    expect(zeroHours / hours).toBeLessThan(0.1);
  }, 30_000);

  it('hommi forage, eat, rest, sleep and travel; food leaves the location for the inventory', () => {
    const w = world(11, 10, 'scattered');
    const seen = new Set<string>();
    for (let t = 0; t < 24 * 5; t++) {
      step(w);
      for (const h of w.hommis) seen.add(ACTIONS[h.action]!.id);
    }
    expect(seen).toEqual(new Set(['sleep', 'rest', 'forage', 'eat', 'travel']));
  });
});

describe('starvation', () => {
  it('everybody in one scarce location without roads: more than half die, none before day 6', () => {
    let dead = 0;
    let total = 0;
    let first = Infinity;
    for (let seed = 1; seed <= 10; seed++) {
      const w = world(200 + seed, 10, 'together', true);
      // Nowhere to go (F-007): the location's own food is all there is.
      for (const l of w.locations) l.neighbors = [];
      for (let t = 0; t < 24 * 30; t++) step(w);
      for (const h of w.hommis) {
        total++;
        if (h.alive) continue;
        dead++;
        expect(h.deathCause).toBe('от голода');
        first = Math.min(first, h.diedAt / 24);
      }
    }
    expect(dead / total).toBeGreaterThan(0.5);
    expect(first).toBeGreaterThanOrEqual(6);
  }, 30_000);

  it('without food a hommi dies on day 6–7 from full satiety; the hardy live longer', () => {
    const days: { day: number; endurance: number }[] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const w = starvingWorld(300 + seed, 40);
      for (let t = 0; t < 24 * 10; t++) step(w);
      for (const h of w.hommis) {
        expect(h.alive).toBe(false);
        days.push({ day: h.diedAt / 24, endurance: h.traits[ENDURANCE]! });
      }
    }
    for (const d of days) {
      expect(d.day).toBeGreaterThanOrEqual(6);
      expect(d.day).toBeLessThanOrEqual(7);
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const weak = mean(days.filter((d) => d.endurance < 4.5).map((d) => d.day));
    const hardy = mean(days.filter((d) => d.endurance > 6.5).map((d) => d.day));
    expect(hardy).toBeGreaterThan(weak);
  }, 30_000);

  it('a starving hommi stays awake 30–48 hours before falling asleep, never longer', () => {
    // Sleepiness grows by 1 per waking hour, so at sleep onset it is the length of the waking spell.
    const spells: number[] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const w = starvingWorld(500 + seed, 40);
      const wasAsleep = w.hommis.map(() => false);
      for (let t = 0; t < 24 * 7; t++) {
        const before = w.hommis.map((h) => h.needs[SLEEPINESS]!);
        step(w);
        w.hommis.forEach((h, i) => {
          if (!h.alive) return;
          const asleep = ACTIONS[h.action]!.sleeping;
          if (asleep && !wasAsleep[i] && h.needs[SATIETY] === 0) spells.push(before[i]! + 1);
          wasAsleep[i] = asleep;
        });
      }
    }
    spells.sort((a, b) => a - b);
    expect(spells.length).toBeGreaterThan(100);
    const median = spells[Math.floor(spells.length / 2)]!;
    expect(median).toBeGreaterThanOrEqual(30);
    expect(median).toBeLessThanOrEqual(48);
    expect(spells[spells.length - 1]!).toBeLessThanOrEqual(48);
    const inRange = spells.filter((s) => s >= 30 && s <= 48).length;
    expect(inRange / spells.length).toBeGreaterThan(0.5);
  }, 30_000);

  it('health falls only at satiety 0 and recovers when fed; death stops the hommi', () => {
    const w = starvingWorld(9, 1);
    const h = w.hommis[0]!;
    h.needs[SATIETY] = 0;
    const startHealth = h.needs[HEALTH]!;
    step(w);
    expect(h.needs[HEALTH]).toBe(startHealth - 1);

    h.needs[SATIETY] = 60;
    h.needs[HEALTH] = 10;
    step(w);
    expect(h.needs[HEALTH]).toBeGreaterThan(10);

    h.needs[SATIETY] = 0;
    h.needs[HEALTH] = 1;
    step(w);
    expect(h.alive).toBe(false);
    const age = h.ageTicks;
    const tick = h.diedAt;
    step(w);
    expect(h.ageTicks).toBe(age);
    expect(h.diedAt).toBe(tick);
  });
});

describe('foraging and eating', () => {
  it('success: 60–80% in a full location, 5–15% at 10% stock (average gatherer)', () => {
    const rate = (stock: number) => {
      let found = 0;
      const trials = 10_000;
      for (let i = 0; i < trials; i++) {
        const ctx = context({ stock, capacity: 30 });
        ctx.rng = new Rng(i + 1);
        forage(ctx);
        if (ctx.hommi.inventory[FRUIT]! > 0) found++;
      }
      return found / trials;
    };
    const full = rate(30);
    expect(full).toBeGreaterThanOrEqual(0.6);
    expect(full).toBeLessThanOrEqual(0.8);
    const poor = rate(3);
    expect(poor).toBeGreaterThanOrEqual(0.05);
    expect(poor).toBeLessThanOrEqual(0.15);
  });

  it('skill 10 finds food 2–3 times as often as skill 1 (±10% per point)', () => {
    const p = (skill: number) => forageChance(context({ skill, stock: 15 }), FRUIT);
    expect(p(10) / p(1)).toBeGreaterThanOrEqual(2);
    expect(p(10) / p(1)).toBeLessThanOrEqual(3);
  });

  it('never takes more than the location has or the hommi can carry; stock stays ≥ 0', () => {
    for (let i = 0; i < 2000; i++) {
      const ctx = context({ stock: 1.7 });
      ctx.rng = new Rng(i + 1);
      ctx.hommi.inventory[FRUIT] = 11; // 55 of 61 by weight: room for one unit
      forage(ctx);
      expect(ctx.hommi.inventory[FRUIT]).toBeLessThanOrEqual(12);
      expect(ctx.here.food[FRUIT]).toBeGreaterThanOrEqual(0);
      expect(ctx.here.food[FRUIT]! + ctx.hommi.inventory[FRUIT]!).toBeCloseTo(12.7);
    }
  });

  it('eating fills satiety as close to the maximum as possible without passing it', () => {
    const ctx = context({ satiety: 35 });
    ctx.hommi.inventory[FRUIT] = 10;
    eat(ctx);
    expect(ctx.hommi.needs[SATIETY]).toBe(95);
    expect(ctx.hommi.inventory[FRUIT]).toBe(4);

    const short = context({ satiety: 10 });
    short.hommi.inventory[FRUIT] = 2;
    eat(short);
    expect(short.hommi.needs[SATIETY]).toBe(30);
    expect(short.hommi.inventory[FRUIT]).toBe(0);
  });
});

describe('bounds with food', () => {
  it('100 hommi × 1 year: no NaN, needs, inventory and stocks within limits', () => {
    const w = world(77, 100, 'scattered');
    const bad: string[] = [];
    for (let t = 0; t < 24 * 365; t++) {
      step(w);
      if (t % 24 !== 0) continue;
      for (const h of w.hommis) {
        for (let i = 0; i < NEEDS.length; i++) {
          const v = h.needs[i]!;
          if (!(v >= 0 && v <= h.needMax[i]!)) bad.push(`${t} ${h.name} ${NEEDS[i]!.id}=${v}`);
        }
        let weight = 0;
        FOOD_TYPES.forEach((f, k) => {
          const n = h.inventory[k]!;
          if (!(n >= 0 && Number.isInteger(n))) bad.push(`${t} ${h.name} inventory=${n}`);
          weight += n * f.weight;
        });
        if (weight > h.carryMax + 1e-9) bad.push(`${t} ${h.name} carries ${weight}`);
      }
      for (const l of w.locations) {
        FOOD_TYPES.forEach((_, k) => {
          const s = l.food[k]!;
          if (!(s >= 0 && s <= l.capacity[k]! + 1e-9)) bad.push(`${t} ${l.name} food=${s}`);
        });
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 60_000);
});
