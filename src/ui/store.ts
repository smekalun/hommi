import { create } from 'zustand';
import type { WorldInfo, WorldSnapshot } from '../shared/protocol';

interface SimState {
  world: WorldInfo | null;
  snapshot: WorldSnapshot | null;
  running: boolean;
  speed: number;
  /** Selected location id, or null. At most one of location / hommi is selected. */
  selectedLocation: number | null;
  /** Selected hommi id, or null. */
  selectedHommi: number | null;
  setWorld: (world: WorldInfo) => void;
  setFromWorker: (snapshot: WorldSnapshot, running: boolean, speed: number) => void;
  selectLocation: (id: number | null) => void;
  selectHommi: (id: number | null) => void;
}

export const useSimStore = create<SimState>((set) => ({
  world: null,
  snapshot: null,
  running: false,
  speed: 1,
  selectedLocation: null,
  selectedHommi: null,
  setWorld: (world) => set({ world, snapshot: null, selectedLocation: null, selectedHommi: null }),
  setFromWorker: (snapshot, running, speed) => set({ snapshot, running, speed }),
  selectLocation: (id) => set({ selectedLocation: id, selectedHommi: null }),
  selectHommi: (id) => set({ selectedHommi: id, selectedLocation: null }),
}));
