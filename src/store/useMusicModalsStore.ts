/* eslint-disable @typescript-eslint/no-explicit-any */
import { create } from "zustand";
import React from "react";

export type MemoryEditorEntityType = "track" | "artist" | "playlist" | null;
export type QueueModalTab = "queue" | "recent";

/**
 * Shared focus return target captured when opening AddToPlaylistModal from a track row or menu.
 * Kept as a stable RefObject so modal open transitions never trigger parent re-renders.
 */
export const addToPlaylistReturnFocusRef: React.RefObject<HTMLElement | null> = {
  current: null,
};

interface MusicModalsState {
  isCreatingPlaylist: boolean;
  editingPlaylist: any | null;
  removingPlaylist: any | null;
  addingTrackUri: string | null;
  memoryEditorEntity: any | null;
  memoryEditorType: MemoryEditorEntityType;
  memoryEditorMemoryId: string | null;
  isQueueModalOpen: boolean;
  queueModalTab: QueueModalTab;

  openQueueModal: (tab: QueueModalTab) => void;
  closeQueueModal: () => void;
  openCreatePlaylist: () => void;
  closeCreatePlaylist: () => void;
  openEditPlaylist: (playlist: any) => void;
  closeEditPlaylist: () => void;
  openRemovePlaylist: (playlist: any) => void;
  closeRemovePlaylist: () => void;
  openAddToPlaylist: (uri: string) => void;
  closeAddToPlaylist: () => void;
  openMemoryEditor: (
    entity: any,
    type: MemoryEditorEntityType,
    memoryId?: string | null
  ) => void;
  closeMemoryEditor: () => void;
}

export const useMusicModalsStore = create<MusicModalsState>((set) => ({
  isCreatingPlaylist: false,
  editingPlaylist: null,
  removingPlaylist: null,
  addingTrackUri: null,
  memoryEditorEntity: null,
  memoryEditorType: null,
  memoryEditorMemoryId: null,
  isQueueModalOpen: false,
  queueModalTab: "queue",

  openQueueModal: (tab) => set({ queueModalTab: tab, isQueueModalOpen: true }),
  closeQueueModal: () => set({ isQueueModalOpen: false }),

  openCreatePlaylist: () => set({ isCreatingPlaylist: true }),
  closeCreatePlaylist: () => set({ isCreatingPlaylist: false }),

  openEditPlaylist: (playlist) => set({ editingPlaylist: playlist }),
  closeEditPlaylist: () => set({ editingPlaylist: null }),

  openRemovePlaylist: (playlist) => set({ removingPlaylist: playlist }),
  closeRemovePlaylist: () => set({ removingPlaylist: null }),

  openAddToPlaylist: (uri) => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      addToPlaylistReturnFocusRef.current = document.activeElement;
    } else {
      addToPlaylistReturnFocusRef.current = null;
    }
    set({ addingTrackUri: uri });
  },
  closeAddToPlaylist: () => set({ addingTrackUri: null }),

  openMemoryEditor: (entity, type, memoryId = null) =>
    set({
      memoryEditorEntity: entity,
      memoryEditorType: type,
      memoryEditorMemoryId: memoryId,
    }),
  closeMemoryEditor: () =>
    set({
      memoryEditorEntity: null,
      memoryEditorType: null,
      memoryEditorMemoryId: null,
    }),
}));
