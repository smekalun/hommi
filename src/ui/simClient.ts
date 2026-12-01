import type { UiToWorker, WorkerToUi } from '../shared/protocol';
import { useSimStore } from './store';

/** The single connection to the simulation worker. */
const worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });

worker.onmessage = (e: MessageEvent<WorkerToUi>) => {
  const msg = e.data;
  if (msg.type === 'snapshot') {
    useSimStore.getState().setFromWorker(msg.snapshot, msg.running, msg.speed);
  }
};

export function send(msg: UiToWorker): void {
  worker.postMessage(msg);
}
