import type { UiToWorker, WorkerToUi } from '../shared/protocol';
import { SIM_CONFIG } from './config';
import { randomSeed } from './engine/rng';
import { TickScheduler } from './engine/scheduler';
import { allDead, createWorld, snapshotOf, step, worldInfoOf, type World } from './engine/world';

/**
 * Runs the world in response to UI commands. Independent of the Worker API so it can be tested:
 * the worker only forwards messages to `handle` and calls `frame` on a timer.
 */
export class SimHost {
  private world: World;
  private running = false;
  /** Hommi whose decision log goes into snapshots. */
  private selectedHommi: number | null = null;
  private readonly scheduler: TickScheduler;

  constructor(private readonly post: (msg: WorkerToUi) => void) {
    this.world = createWorld(randomSeed());
    this.scheduler = new TickScheduler(SIM_CONFIG.speeds[0], SIM_CONFIG.maxFrameElapsedMs);
  }

  handle(msg: UiToWorker): void {
    switch (msg.type) {
      case 'init':
        this.world = createWorld(msg.params.seed ?? randomSeed(), msg.params);
        this.running = false;
        this.selectedHommi = null;
        this.scheduler.reset();
        this.post({ type: 'world', world: worldInfoOf(this.world) });
        break;
      case 'start':
        // Nobody is left: the world is over, only «Новый мир» helps.
        this.running = !allDead(this.world);
        break;
      case 'pause':
        this.running = false;
        this.scheduler.reset();
        break;
      case 'setSpeed':
        if (msg.speed > 0 && Number.isFinite(msg.speed)) this.scheduler.speed = msg.speed;
        break;
      case 'select':
        this.selectedHommi = msg.hommi;
        break;
    }
    this.publish();
  }

  /** Called on every frame timer with the real time elapsed since the previous frame. */
  frame(elapsedMs: number): void {
    if (!this.running) return;
    const ticks = this.scheduler.advance(elapsedMs);
    if (ticks === 0) return;
    for (let i = 0; i < ticks; i++) {
      step(this.world);
      if (allDead(this.world)) {
        this.running = false;
        this.scheduler.reset();
        break;
      }
    }
    this.publish();
  }

  private publish(): void {
    this.post({
      type: 'snapshot',
      snapshot: snapshotOf(this.world, this.selectedHommi),
      running: this.running,
      speed: this.scheduler.speed,
    });
  }
}
