import { create } from 'zustand';

/** `flurry` starts the snow again, `show` starts the fireworks. Each is a counter, so a second tap counts too. */
export const useSeasonStore = create<{ flurry: number; show: number; letItSnow: () => void; startShow: () => void }>((set) => ({
  flurry: 0,
  show: 0,
  letItSnow: () => set((s) => ({ flurry: s.flurry + 1 })),
  startShow: () => set((s) => ({ show: s.show + 1 })),
}));
