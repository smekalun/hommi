import { create } from 'zustand';
import type { WorldSnapshot } from '../shared/protocol';

interface SimState {
  snapshot: WorldSnapshot | null;
  running: boolean;
  speed: number;
  setFromWorker: (snapshot: WorldSnapshot, running: boolean, speed: number) => void;
}

export const useSimStore = create<SimState>((set) => ({
  snapshot: null,
  running: false,
  speed: 1,
  setFromWorker: (snapshot, running, speed) => set({ snapshot, running, speed }),
}));
