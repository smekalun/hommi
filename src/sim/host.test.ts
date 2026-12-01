import { describe, expect, it } from 'vitest';
import type { WorkerToUi } from '../shared/protocol';
import { SimHost } from './host';

function setup() {
  const messages: WorkerToUi[] = [];
  const host = new SimHost((m) => messages.push(m));
  const last = () => messages[messages.length - 1]!;
  return { host, messages, last };
}

function frames(host: SimHost, count: number, ms = 100) {
  for (let i = 0; i < count; i++) host.frame(ms);
}

describe('SimHost', () => {
  it('init with a seed reports that seed and tick 0', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', seed: 777 });
    expect(last().snapshot).toEqual({ seed: 777, tick: 0 });
    expect(last().running).toBe(false);
  });

  it('init without a seed picks a random one', () => {
    const { host, last } = setup();
    host.handle({ type: 'init' });
    const a = last().snapshot.seed;
    host.handle({ type: 'init' });
    const b = last().snapshot.seed;
    expect(Number.isInteger(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('ticks only while running', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', seed: 1 });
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

  it('speed changes the tick rate', () => {
    const { host, last } = setup();
    host.handle({ type: 'init', seed: 1 });
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    frames(host, 10);
    expect(last().snapshot.tick).toBe(10);
    expect(last().speed).toBe(10);
  });

  it('sends at most one snapshot per frame', () => {
    const { host, messages } = setup();
    host.handle({ type: 'init', seed: 1 });
    host.handle({ type: 'setSpeed', speed: 10 });
    host.handle({ type: 'start' });
    const before = messages.length;
    frames(host, 10);
    expect(messages.length - before).toBeLessThanOrEqual(10);
  });
});
