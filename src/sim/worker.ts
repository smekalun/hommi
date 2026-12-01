import type { UiToWorker, WorkerToUi } from '../shared/protocol';
import { SIM_CONFIG } from './config';
import { SimHost } from './host';

// Thin Web Worker wrapper: all logic lives in SimHost.
const host = new SimHost((msg: WorkerToUi) => self.postMessage(msg));

self.onmessage = (e: MessageEvent<UiToWorker>) => host.handle(e.data);

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  host.frame(now - last);
  last = now;
}, SIM_CONFIG.frameIntervalMs);
