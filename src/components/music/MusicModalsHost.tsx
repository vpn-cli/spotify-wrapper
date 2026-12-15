/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useState } from "react";
import type { QueueModal as QueueModalType } from "./QueueModal";
import type { MemoryEditorModal as MemoryEditorModalType } from "./MemoryEditorModal";
import type {
  AddToPlaylistModal as AddToPlaylistModalType,
  CreatePlaylistModal as CreatePlaylistModalType,
  RemovePlaylistModal as RemovePlaylistModalType,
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

let loadedQueueModal: typeof QueueModalType | null = null;
let loadedMemoryEditorModal: typeof MemoryEditorModalType | null = null;
let loadedPlaylistModals: {
  AddToPlaylistModal: typeof AddToPlaylistModalType;
  CreatePlaylistModal: typeof CreatePlaylistModalType;
  RemovePlaylistModal: typeof RemovePlaylistModalType;
} | null = null;

let queuePreloadPromise: Promise<void> | null = null;
let memoryPreloadPromise: Promise<void> | null = null;
let playlistPreloadPromise: Promise<void> | null = null;

function loadQueueModal() {
  if (!queuePreloadPromise) {
    queuePreloadPromise = import("./QueueModal").then((mod) => {
      loadedQueueModal = mod.QueueModal;
    });
  }
  return queuePreloadPromise;
}

function loadMemoryEditorModal() {
  if (!memoryPreloadPromise) {
    memoryPreloadPromise = import("./MemoryEditorModal").then((mod) => {
      loadedMemoryEditorModal = mod.MemoryEditorModal;
    });
  }
  return memoryPreloadPromise;
}

function loadPlaylistModals() {
  if (!playlistPreloadPromise) {
    playlistPreloadPromise = import("./PlaylistModals").then((mod) => {
      loadedPlaylistModals = {
        AddToPlaylistModal: mod.AddToPlaylistModal,
        CreatePlaylistModal: mod.CreatePlaylistModal,
        RemovePlaylistModal: mod.RemovePlaylistModal,
      };
    });
  }
  return playlistPreloadPromise;
}

/**
 * Preloads the modal chunks after initial paint so first modal open has no
 * network latency while keeping modal code out of the `/` initial bundle.
 */
export function preloadMusicModals(): Promise<void> {
  return Promise.all([
    loadQueueModal(),
    loadMemoryEditorModal(),
    loadPlaylistModals(),
  ]).then(() => undefined);
}

const LazyQueueModal = React.lazy(() =>
  loadQueueModal().then(() => ({ default: loadedQueueModal! }))
);
const LazyMemoryEditorModal = React.lazy(() =>
  loadMemoryEditorModal().then(() => ({ default: loadedMemoryEditorModal! }))
);
const LazyAddToPlaylistModal = React.lazy(() =>
  loadPlaylistModals().then(() => ({
    default: loadedPlaylistModals!.AddToPlaylistModal,
  }))
);
const LazyCreatePlaylistModal = React.lazy(() =>
  loadPlaylistModals().then(() => ({
    default: loadedPlaylistModals!.CreatePlaylistModal,
  }))
);
const LazyRemovePlaylistModal = React.lazy(() =>
  loadPlaylistModals().then(() => ({
    default: loadedPlaylistModals!.RemovePlaylistModal,
  }))
);

function QueueModalSlot({
  onPlayTrack,
  playQueueItem,
}: {
  onPlayTrack: (uri: string, contextUri?: string, track?: any) => void;
  playQueueItem: (index: number) => Promise<void> | void;
}) {
  const isQueueModalOpen = useMusicModalsStore((s) => s.isQueueModalOpen);
  const queueModalTab = useMusicModalsStore((s) => s.queueModalTab);
  const closeQueueModal = useMusicModalsStore((s) => s.closeQueueModal);
  const [hasOpened, setHasOpened] = useState(isQueueModalOpen);

  if (isQueueModalOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  if (loadedQueueModal) {
    const Comp = loadedQueueModal;
    return (
      <Comp
        isOpen={isQueueModalOpen}
        onClose={closeQueueModal}
        initialTab={queueModalTab}
        onPlayTrack={onPlayTrack}
        canAddToPlaylist
        playQueueItem={playQueueItem}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <LazyQueueModal
        isOpen={isQueueModalOpen}
        onClose={closeQueueModal}
        initialTab={queueModalTab}
        onPlayTrack={onPlayTrack}
        canAddToPlaylist
        playQueueItem={playQueueItem}
      />
    </Suspense>
  );
}

function MemoryEditorSlot() {
  const memoryEditorEntity = useMusicModalsStore((s) => s.memoryEditorEntity);
  const memoryEditorType = useMusicModalsStore((s) => s.memoryEditorType);
  const memoryEditorMemoryId = useMusicModalsStore((s) => s.memoryEditorMemoryId);
  const closeMemoryEditor = useMusicModalsStore((s) => s.closeMemoryEditor);
  const isOpen = Boolean(memoryEditorEntity) || Boolean(memoryEditorMemoryId);
  const [hasOpened, setHasOpened] = useState(isOpen);

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  if (loadedMemoryEditorModal) {
    const Comp = loadedMemoryEditorModal;
    return (
      <Comp
        isOpen={isOpen}
        onClose={closeMemoryEditor}
        entity={memoryEditorEntity}
        entityType={memoryEditorType}
        memoryId={memoryEditorMemoryId}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <LazyMemoryEditorModal
        isOpen={isOpen}
        onClose={closeMemoryEditor}
        entity={memoryEditorEntity}
        entityType={memoryEditorType}
        memoryId={memoryEditorMemoryId}
      />
    </Suspense>
  );
}

function AddToPlaylistSlot() {
  const addingTrackUri = useMusicModalsStore((s) => s.addingTrackUri);
  const closeAddToPlaylist = useMusicModalsStore((s) => s.closeAddToPlaylist);
  const isOpen = Boolean(addingTrackUri);
  const [hasOpened, setHasOpened] = useState(isOpen);

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.AddToPlaylistModal;
    return (
      <Comp
        trackUri={addingTrackUri}
        onClose={closeAddToPlaylist}
        finalFocus={addToPlaylistReturnFocusRef}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <LazyAddToPlaylistModal
        trackUri={addingTrackUri}
        onClose={closeAddToPlaylist}
        finalFocus={addToPlaylistReturnFocusRef}
      />
    </Suspense>
  );
}

function CreatePlaylistSlot() {
  const isCreatingPlaylist = useMusicModalsStore((s) => s.isCreatingPlaylist);
  const closeCreatePlaylist = useMusicModalsStore((s) => s.closeCreatePlaylist);
  const [hasOpened, setHasOpened] = useState(isCreatingPlaylist);

  if (isCreatingPlaylist && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.CreatePlaylistModal;
    return <Comp isOpen={isCreatingPlaylist} onClose={closeCreatePlaylist} />;
  }

  return (
    <Suspense fallback={null}>
      <LazyCreatePlaylistModal
        isOpen={isCreatingPlaylist}
        onClose={closeCreatePlaylist}
      />
    </Suspense>
  );
}

function EditPlaylistSlot() {
  const editingPlaylist = useMusicModalsStore((s) => s.editingPlaylist);
  const closeEditPlaylist = useMusicModalsStore((s) => s.closeEditPlaylist);
  const isOpen = Boolean(editingPlaylist);
  const [hasOpened, setHasOpened] = useState(isOpen);

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.CreatePlaylistModal;
    return (
      <Comp
        isOpen={isOpen}
        onClose={closeEditPlaylist}
        playlistToEdit={editingPlaylist}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <LazyCreatePlaylistModal
        isOpen={isOpen}
        onClose={closeEditPlaylist}
        playlistToEdit={editingPlaylist}
      />
    </Suspense>
  );
}

function RemovePlaylistSlot({
  onPlaylistRemoved,
}: {
  onPlaylistRemoved: (playlistId: string) => void;
}) {
  const removingPlaylist = useMusicModalsStore((s) => s.removingPlaylist);
  const closeRemovePlaylist = useMusicModalsStore((s) => s.closeRemovePlaylist);
  const isOpen = Boolean(removingPlaylist);
  const [hasOpened, setHasOpened] = useState(isOpen);

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!hasOpened) return null;

  const handleComplete = () => {
    if (removingPlaylist) {
      onPlaylistRemoved(removingPlaylist.id);
    }
  };

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.RemovePlaylistModal;
    return (
      <Comp
        playlist={removingPlaylist}
        onClose={closeRemovePlaylist}
        onComplete={handleComplete}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <LazyRemovePlaylistModal
        playlist={removingPlaylist}
        onClose={closeRemovePlaylist}
        onComplete={handleComplete}
      />
    </Suspense>
  );
}

/**
 * Isolated host subscribing to modal/sheet open states via independent per-modal slots
 * so opening or closing any modal does not re-render SpotifyPlayerUIInner, HomeTab,
 * NowPlayingPanel, or sibling modal slots, and keeps modal chunks out of `/`.
 */
export const MusicModalsHost = React.memo(function MusicModalsHost({
  onPlayTrack,
  playQueueItem,
  onPlaylistRemoved,
}: MusicModalsHostProps) {
  return (
    <>
      <QueueModalSlot onPlayTrack={onPlayTrack} playQueueItem={playQueueItem} />
      <MemoryEditorSlot />
      <AddToPlaylistSlot />
      <CreatePlaylistSlot />
      <EditPlaylistSlot />
      <RemovePlaylistSlot onPlaylistRemoved={onPlaylistRemoved} />
    </>
  );
});
