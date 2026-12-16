import { create } from 'zustand';

export interface MobileTrackActionPayload {
  track: any;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onRemoveFromPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
}

interface MobileTrackActionsState {
  payload: MobileTrackActionPayload | null;
  openTrackActions: (payload: MobileTrackActionPayload) => void;
  closeTrackActions: () => void;
}

export const useMobileTrackActionsStore = create<MobileTrackActionsState>((set) => ({
  payload: null,
  openTrackActions: (payload) => set({ payload }),
  closeTrackActions: () => set({ payload: null }),
}));
