/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React from "react";
import { QueueModal } from "./QueueModal";
import { MemoryEditorModal } from "./MemoryEditorModal";
import {
  AddToPlaylistModal,
  CreatePlaylistModal,
  RemovePlaylistModal,
} from "./PlaylistModals";
import {
  addToPlaylistReturnFocusRef,
  useMusicModalsStore,
} from "@/store/useMusicModalsStore";

interface MusicModalsHostProps {
  onPlayTrack: (uri: string, contextUri?: string, track?: any) => void;
  playQueueItem: (index: number) => Promise<void> | void;
  onPlaylistRemoved: (playlistId: string) => void;
}

/**
 * Isolated host subscribing to modal/sheet open states so opening or closing modals
 * does not re-render SpotifyPlayerUIInner, HomeTab, or NowPlayingPanel.
 */
export const MusicModalsHost = React.memo(function MusicModalsHost({
  onPlayTrack,
  playQueueItem,
  onPlaylistRemoved,
}: MusicModalsHostProps) {
  const isQueueModalOpen = useMusicModalsStore((s) => s.isQueueModalOpen);
  const queueModalTab = useMusicModalsStore((s) => s.queueModalTab);
  const closeQueueModal = useMusicModalsStore((s) => s.closeQueueModal);

  const memoryEditorEntity = useMusicModalsStore((s) => s.memoryEditorEntity);
  const memoryEditorType = useMusicModalsStore((s) => s.memoryEditorType);
  const memoryEditorMemoryId = useMusicModalsStore((s) => s.memoryEditorMemoryId);
  const closeMemoryEditor = useMusicModalsStore((s) => s.closeMemoryEditor);

  const addingTrackUri = useMusicModalsStore((s) => s.addingTrackUri);
  const closeAddToPlaylist = useMusicModalsStore((s) => s.closeAddToPlaylist);

  const isCreatingPlaylist = useMusicModalsStore((s) => s.isCreatingPlaylist);
  const closeCreatePlaylist = useMusicModalsStore((s) => s.closeCreatePlaylist);

  const editingPlaylist = useMusicModalsStore((s) => s.editingPlaylist);
  const closeEditPlaylist = useMusicModalsStore((s) => s.closeEditPlaylist);

  const removingPlaylist = useMusicModalsStore((s) => s.removingPlaylist);
  const closeRemovePlaylist = useMusicModalsStore((s) => s.closeRemovePlaylist);

  return (
    <>
      <QueueModal
        isOpen={isQueueModalOpen}
        onClose={closeQueueModal}
        initialTab={queueModalTab}
        onPlayTrack={onPlayTrack}
        canAddToPlaylist
        playQueueItem={playQueueItem}
      />

      <MemoryEditorModal
        isOpen={Boolean(memoryEditorEntity) || Boolean(memoryEditorMemoryId)}
        onClose={closeMemoryEditor}
        entity={memoryEditorEntity}
        entityType={memoryEditorType}
        memoryId={memoryEditorMemoryId}
      />

      <AddToPlaylistModal
        trackUri={addingTrackUri}
        onClose={closeAddToPlaylist}
        finalFocus={addToPlaylistReturnFocusRef}
      />
      <CreatePlaylistModal
        isOpen={isCreatingPlaylist}
        onClose={closeCreatePlaylist}
      />
      <CreatePlaylistModal
        isOpen={Boolean(editingPlaylist)}
        onClose={closeEditPlaylist}
        playlistToEdit={editingPlaylist}
      />
      <RemovePlaylistModal
        playlist={removingPlaylist}
        onClose={closeRemovePlaylist}
        onComplete={() => {
          if (removingPlaylist) {
            onPlaylistRemoved(removingPlaylist.id);
          }
        }}
      />
    </>
  );
});
