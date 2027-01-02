import { create } from 'zustand';

interface SeasonStore {
  flurry: number;
  show: number;
  /** The foil strips have fallen since the app opened. */
  hasFoilFallen: boolean;
  /** True while the friend goes from her stage into her sticker on the card of the New Year: that sticker waits unseen. */
  isLanding: boolean;
  /** How often she has landed. A card that saw a landing keeps her sticker in its last pose. */
  landings: number;
  letItSnow: () => void;
  startShow: () => void;
  setLanding: (isLanding: boolean) => void;
}

/** `flurry` starts the snow again, `show` starts the fireworks. Each is a counter, so a second tap counts too. */
export const useSeasonStore = create<SeasonStore>((set) => ({
  flurry: 0,
  show: 0,
  hasFoilFallen: false,
  isLanding: false,
  landings: 0,
  letItSnow: () => set((s) => ({ flurry: s.flurry + 1 })),
  startShow: () => set((s) => ({ show: s.show + 1 })),
  setLanding: (isLanding) => set((s) => (s.isLanding === isLanding ? s : { isLanding, landings: s.landings + (isLanding ? 1 : 0) })),
}));
