import { describe, expect, it, vi } from 'vitest';

// A second food type, as F-014 will add: only a registry entry, no engine change.
vi.mock('../content/food', async (importOriginal) => {
  const real = await importOriginal<typeof import('../content/food')>();
  const roots = {
    ...real.FOOD_TYPES[0]!,
    id: 'roots',
    label: 'Корешки',
    restores: { need: 'satiety', amount: 18 },
  };
  const FOOD_TYPES = [...real.FOOD_TYPES, roots];
  return {
    ...real,
    FOOD_TYPES,
    foodIndex: (id: string) => FOOD_TYPES.findIndex((f) => f.id === id),
  };
});

const { FOOD_TYPES } = await import('../content/food');
const { createWorld, snapshotOf, step, worldInfoOf } = await import('./world');

describe('a new food type is a registry entry', () => {
  it('locations, inventories, foraging, eating and the protocol handle two food types', () => {
    expect(FOOD_TYPES).toHaveLength(2);
    const w = createWorld(3, { locationCount: 10, abundance: 'normal', hommiCount: 10 });
    for (const l of w.locations) {
      expect(l.food).toHaveLength(2);
      expect(l.capacity[1]).toBeGreaterThan(0);
    }
    const found = [0, 0];
    let ate = 0;
    for (let t = 0; t < 24 * 10; t++) {
      const before = w.hommis.map((h) => Array.from(h.inventory));
      step(w);
      w.hommis.forEach((h, i) => {
        for (let k = 0; k < 2; k++) if (h.inventory[k]! > before[i]![k]!) found[k]!++;
        if (h.inventory.some((n, k) => n < before[i]![k]!)) ate++;
      });
    }
    expect(found[0]).toBeGreaterThan(0);
    expect(found[1]).toBeGreaterThan(0);
    expect(ate).toBeGreaterThan(0);
    expect(worldInfoOf(w).locations[0]!.capacity).toHaveLength(2);
    const snap = snapshotOf(w);
    expect(snap.food[0]).toHaveLength(2);
    expect(snap.hommi[0]!.carried).toHaveLength(2);
  });
});
