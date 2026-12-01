import { describe, expect, it } from 'vitest';
import { TickScheduler } from './scheduler';

function runFrames(s: TickScheduler, frames: number, frameMs: number): number {
  let ticks = 0;
  for (let i = 0; i < frames; i++) ticks += s.advance(frameMs);
  return ticks;
}

describe('TickScheduler', () => {
  it.each([1, 5, 10])('runs %i ticks per real second in 100 ms frames', (speed) => {
    const s = new TickScheduler(speed, 1000);
    expect(runFrames(s, 10, 100)).toBe(speed);
    expect(runFrames(s, 100, 100)).toBe(speed * 10);
  });

  it('keeps the fractional remainder with uneven frames', () => {
    const s = new TickScheduler(5, 1000);
    expect(runFrames(s, 30, 33.4)).toBe(5); // ≈ 1002 ms
  });

  it('caps a huge elapsed time (suspended tab)', () => {
    const s = new TickScheduler(10, 1000);
    expect(s.advance(60_000)).toBe(10);
  });

  it('ignores negative elapsed time', () => {
    const s = new TickScheduler(10, 1000);
    expect(s.advance(-500)).toBe(0);
  });
});
