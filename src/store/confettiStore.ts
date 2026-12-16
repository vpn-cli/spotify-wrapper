import { create } from 'zustand';

export interface ConfettiBurst {
  id: number;
  x: number;
  y: number;
}

interface ConfettiState {
  burst: ConfettiBurst | null;
  triggerConfetti: (origin: { x: number; y: number }) => void;
  clearConfetti: (id?: number) => void;
}

let nextBurstId = 1;

export const useConfettiStore = create<ConfettiState>((set, get) => ({
  burst: null,
  triggerConfetti: ({ x, y }) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = nextBurstId++;
    set({ burst: { id, x, y } });
  },
  clearConfetti: (id) => {
    if (id === undefined || get().burst?.id === id) {
      set({ burst: null });
    }
  },
}));
