import { describe, expect, it } from 'vitest';
import type { WorkerToUi, WorldParams } from '../shared/protocol';
import { SimHost } from './host';

type Snapshot = Extract<WorkerToUi, { type: 'snapshot' }>;

function setup() {
  const messages: WorkerToUi[] = [];
  const host = new SimHost((m) => messages.push(m));
  const snapshots = () => messages.filter((m): m is Snapshot => m.type === 'snapshot');
  const last = () => snapshots()[snapshots().length - 1]!;
  return { host, messages, last };
}

const params = (seed?: number): WorldParams => ({ seed, locationCount: 12, abundance: 'normal' });

function frames(host: SimHost, count: number, ms = 100) {
  for (let i = 0; i < count; i++) host.frame(ms);
}

describe('SimHost', () => {
  it('init sends the static world first, then a snapshot with tick 0', () => {
    const { host, messages, last } = setup();
    host.handle({ type: 'init', params: params(777) });
    expect(messages[0]?.type).toBe('world');
    const world = messages[0]!.type === 'world' ? messages[0]!.world : undefined;
    expect(world?.seed).toBe(777);
    expect(world?.locations).toHaveLength(12);
    expect(last().snapshot.tick).toBe(0);
    expect(last().snapshot.food).toHaveLength(12);
    expect(world?.hommi).toHaveLength(10);
    expect(last().snapshot.hommi).toHaveLength(10);
    expect(last().running).toBe(false);
  });

  it('init without a seed picks a random one each time', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: params() });
    const a = last().snapshot.seed;
    host.handle({ type: 'init', params: params() });
    const b = last().snapshot.seed;
    expect(Number.isInteger(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('ticks only while running', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: params(1) });
    frames(host, 10);
    expect(last().snapshot.tick).toBe(0);

    host.handle({ type: 'start' });
    frames(host, 10); // 1 s at x1
    expect(last().snapshot.tick).toBe(1);

    host.handle({ type: 'pause' });
    frames(host, 50);
    expect(last().snapshot.tick).toBe(1);
    expect(last().running).toBe(false);
  });

  it('new world stops a running simulation', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: params(1) });
    host.handle({ type: 'start' });
    host.handle({ type: 'init', params: params(2) });
    expect(last().running).toBe(false);
    expect(last().snapshot.tick).toBe(0);
  });

  it('speed changes the tick rate', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: params(1) });
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    frames(host, 10);
    expect(last().snapshot.tick).toBe(10);
    expect(last().speed).toBe(10);
  });

  it('sends at most one snapshot per frame', () => {
    const { host, messages } = setup();
    host.handle({ type: 'init', params: params(1) });
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    const before = messages.length;
    frames(host, 10);
    expect(messages.length - before).toBeLessThanOrEqual(10);
  });

  it('snapshots carry the decision log of the selected hommi only', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: params(1) });
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    frames(host, 10);
    expect(last().snapshot.journal).toBeUndefined();

    host.handle({ type: 'select', hommi: 3 });
    expect(last().snapshot.journal?.hommi).toBe(3);
    expect(last().snapshot.journal?.entries.length).toBeGreaterThan(0);
    frames(host, 1);
    expect(last().snapshot.journal?.hommi).toBe(3);

    host.handle({ type: 'select', hommi: null });
    expect(last().snapshot.journal).toBeUndefined();

    host.handle({ type: 'select', hommi: 3 });
    host.handle({ type: 'init', params: params(2) });
    expect(last().snapshot.journal).toBeUndefined();
  });

  it('when everybody is dead the simulation pauses and does not start again', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', params: { ...params(1), hommiCount: 2 } });
    // Reach into the world through the protocol-free path: starve everybody right now.
    const world = (host as unknown as { world: import('./engine/world').World }).world;
    for (const h of world.hommis) {
      h.needs.fill(0);
    }
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    frames(host, 10);
    expect(last().running).toBe(false);
    expect(last().snapshot.hommi.every((h) => h.dead !== null)).toBe(true);
    expect(last().snapshot.hommi[0]!.dead?.cause).toBe('от голода');
    const tick = last().snapshot.tick;
    host.handle({ type: 'start' });
    frames(host, 10);
    expect(last().running).toBe(false);
    expect(last().snapshot.tick).toBe(tick);
  });
});
