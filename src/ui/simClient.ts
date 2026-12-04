import type { UiToWorker, WorkerToUi } from '../shared/protocol';
import { useSimStore } from './store';

/** The single connection to the simulation worker. */
const worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });

worker.onmessage = (e: MessageEvent<WorkerToUi>) => {
  const msg = e.data;
  const store = useSimStore.getState();
  if (msg.type === 'world') store.setWorld(msg.world);
  else store.setFromWorker(msg.snapshot, msg.running, msg.speed);
};

export function send(msg: UiToWorker): void {
  worker.postMessage(msg);
}

// The worker includes the decision log of the selected hommi in its snapshots.
useSimStore.subscribe((state, prev) => {
  if (state.selectedHommi !== prev.selectedHommi)
    send({ type: 'select', hommi: state.selectedHommi });
});
