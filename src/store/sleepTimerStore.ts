import { create } from 'zustand';

/** `song`: the music stops at the end of the song that plays. */
export type SleepTimer = { kind: 'time'; endsAt: number } | { kind: 'song' };

interface SleepTimerState {
  timer: SleepTimer | null;
  isSheetOpen: boolean;
  setTimer: (timer: SleepTimer | null) => void;
  openSheet: () => void;
  closeSheet: () => void;
}

export const useSleepTimerStore = create<SleepTimerState>((set) => ({
  timer: null,
  isSheetOpen: false,
  setTimer: (timer) => set({ timer }),
  openSheet: () => set({ isSheetOpen: true }),
  closeSheet: () => set({ isSheetOpen: false }),
}));
