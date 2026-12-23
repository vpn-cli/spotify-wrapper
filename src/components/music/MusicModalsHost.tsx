/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useRef, useState } from "react";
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
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";
import { useSleepTimerStore } from "@/store/sleepTimerStore";
import { preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import {
  SheetLoadingContext,
  SheetLoadingShell,
  type SheetLoadingSlotState,
} from "@/components/ui/SheetLoadingShell";

interface MusicModalsHostProps {
  onPlayTrack: (uri: string, contextUri?: string, track?: any) => void;
  playQueueItem: (index: number) => Promise<void> | void;
  onPlaylistRemoved: (playlistId: string) => void;
  onOpenArtist: (artistId: string) => void;
  onOpenAlbum: (albumId: string) => void;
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
    queuePreloadPromise = Promise.all([
      import("./QueueModal"),
      preloadResponsiveSheet(),
    ]).then(([mod]) => {
      loadedQueueModal = mod.QueueModal;
    });
  }
  return queuePreloadPromise;
}

function loadMemoryEditorModal() {
  if (!memoryPreloadPromise) {
    memoryPreloadPromise = Promise.all([
      import("./MemoryEditorModal"),
      preloadResponsiveSheet(),
    ]).then(([mod]) => {
      loadedMemoryEditorModal = mod.MemoryEditorModal;
    });
  }
  return memoryPreloadPromise;
}

function loadPlaylistModals() {
  if (!playlistPreloadPromise) {
    playlistPreloadPromise = Promise.all([
      import("./PlaylistModals"),
      preloadResponsiveSheet(),
    ]).then(([mod]) => {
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
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isQueueModalOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!isQueueModalOpen && !loadedQueueModal) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
  }
  if (!hasOpened) return null;

  if (loadedQueueModal) {
    const Comp = loadedQueueModal;
    return (
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp
          isOpen={isQueueModalOpen}
          onClose={closeQueueModal}
          initialTab={queueModalTab}
          onPlayTrack={onPlayTrack}
          canAddToPlaylist
          playQueueItem={playQueueItem}
        />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isQueueModalOpen}
            onClose={closeQueueModal}
            title="Queue"
            closeButtonAriaLabel="Close queue modal"
            fullHeight
            backdropClassName="bg-black/50 backdrop-blur-sm"
            popupClassName="bg-[var(--color-bg)] border-[3px] border-[var(--color-muted)] sm:rounded-3xl sm:max-w-4xl shadow-[0_24px_64px_rgba(255,79,154,0.35)]"
            headerClassName="px-4 sm:px-6 pt-2.5 sm:py-3 pb-3 border-b-2 border-[var(--color-muted)] bg-white/70 backdrop-blur-md"
          />
        }
      >
        <LazyQueueModal
          isOpen={isQueueModalOpen}
          onClose={closeQueueModal}
          initialTab={queueModalTab}
          onPlayTrack={onPlayTrack}
          canAddToPlaylist
          playQueueItem={playQueueItem}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}

function MemoryEditorSlot() {
  const memoryEditorEntity = useMusicModalsStore((s) => s.memoryEditorEntity);
  const memoryEditorType = useMusicModalsStore((s) => s.memoryEditorType);
  const memoryEditorMemoryId = useMusicModalsStore((s) => s.memoryEditorMemoryId);
  const closeMemoryEditor = useMusicModalsStore((s) => s.closeMemoryEditor);
  const isOpen = Boolean(memoryEditorEntity) || Boolean(memoryEditorMemoryId);
  const [hasOpened, setHasOpened] = useState(isOpen);
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!isOpen && !loadedMemoryEditorModal) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
  }
  if (!hasOpened) return null;

  if (loadedMemoryEditorModal) {
    const Comp = loadedMemoryEditorModal;
    return (
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp
          isOpen={isOpen}
          onClose={closeMemoryEditor}
          entity={memoryEditorEntity}
          entityType={memoryEditorType}
          memoryId={memoryEditorMemoryId}
        />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isOpen}
            onClose={closeMemoryEditor}
            title={memoryEditorMemoryId ? "EDIT MEMORY" : "ADD MEMORY"}
            backdropClassName="bg-[var(--color-light)]/80 backdrop-blur-sm"
            popupClassName="bg-white border-4 border-[var(--color-muted)] sm:rounded-3xl sm:max-w-sm shadow-[0_10px_40px_rgba(255,105,180,0.4)]"
            headerClassName="px-5 sm:px-6 pt-3 pb-2 border-b-2 border-[var(--color-light)]"
          />
        }
      >
        <LazyMemoryEditorModal
          isOpen={isOpen}
          onClose={closeMemoryEditor}
          entity={memoryEditorEntity}
          entityType={memoryEditorType}
          memoryId={memoryEditorMemoryId}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}

function AddToPlaylistSlot() {
  const addingTrackUri = useMusicModalsStore((s) => s.addingTrackUri);
  const closeAddToPlaylist = useMusicModalsStore((s) => s.closeAddToPlaylist);
  const isOpen = Boolean(addingTrackUri);
  const [hasOpened, setHasOpened] = useState(isOpen);
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!isOpen && !loadedPlaylistModals) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.AddToPlaylistModal;
    return (
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp
          trackUri={addingTrackUri}
          onClose={closeAddToPlaylist}
          finalFocus={addToPlaylistReturnFocusRef}
        />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isOpen}
            onClose={closeAddToPlaylist}
            title="ADD TO PLAYLIST"
            popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
            headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
          />
        }
      >
        <LazyAddToPlaylistModal
          trackUri={addingTrackUri}
          onClose={closeAddToPlaylist}
          finalFocus={addToPlaylistReturnFocusRef}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}

function CreatePlaylistSlot() {
  const isCreatingPlaylist = useMusicModalsStore((s) => s.isCreatingPlaylist);
  const closeCreatePlaylist = useMusicModalsStore((s) => s.closeCreatePlaylist);
  const [hasOpened, setHasOpened] = useState(isCreatingPlaylist);
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isCreatingPlaylist && !hasOpened) {
    setHasOpened(true);
  }
  if (!isCreatingPlaylist && !loadedPlaylistModals) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.CreatePlaylistModal;
    return (
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp isOpen={isCreatingPlaylist} onClose={closeCreatePlaylist} />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isCreatingPlaylist}
            onClose={closeCreatePlaylist}
            title="CREATE PLAYLIST"
            popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
            headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
          />
        }
      >
        <LazyCreatePlaylistModal
          isOpen={isCreatingPlaylist}
          onClose={closeCreatePlaylist}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}

function EditPlaylistSlot() {
  const editingPlaylist = useMusicModalsStore((s) => s.editingPlaylist);
  const closeEditPlaylist = useMusicModalsStore((s) => s.closeEditPlaylist);
  const isOpen = Boolean(editingPlaylist);
  const [hasOpened, setHasOpened] = useState(isOpen);
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!isOpen && !loadedPlaylistModals) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
  }
  if (!hasOpened) return null;

  if (loadedPlaylistModals) {
    const Comp = loadedPlaylistModals.CreatePlaylistModal;
    return (
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp
          isOpen={isOpen}
          onClose={closeEditPlaylist}
          playlistToEdit={editingPlaylist}
        />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isOpen}
            onClose={closeEditPlaylist}
            title="EDIT PLAYLIST"
            popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
            headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
          />
        }
      >
        <LazyCreatePlaylistModal
          isOpen={isOpen}
          onClose={closeEditPlaylist}
          playlistToEdit={editingPlaylist}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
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
  const slotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });

  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }
  if (!isOpen && !loadedPlaylistModals) {
    slotRef.current.wasShown = false;
    slotRef.current.wasSettled = false;
    return null;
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
      <SheetLoadingContext.Provider value={slotRef.current}>
        <Comp
          playlist={removingPlaylist}
          onClose={closeRemovePlaylist}
          onComplete={handleComplete}
        />
      </SheetLoadingContext.Provider>
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotRef.current}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={isOpen}
            onClose={closeRemovePlaylist}
            title="REMOVE PLAYLIST?"
            popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
            headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
          />
        }
      >
        <LazyRemovePlaylistModal
          playlist={removingPlaylist}
          onClose={closeRemovePlaylist}
          onComplete={handleComplete}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}

const LazyTrackActionsSheet = React.lazy(() =>
  import("./TrackActionsSheet").then((m) => ({ default: m.TrackActionsSheet }))
);

const LazySleepTimerSheet = React.lazy(() =>
  import("./SleepTimerSheet").then((m) => ({ default: m.SleepTimerSheet }))
);

function SleepTimerSlot() {
  const isOpen = useSleepTimerStore((s) => s.isSheetOpen);
  const [mounted, setMounted] = useState(false);
  if (isOpen && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <LazySleepTimerSheet />
    </Suspense>
  );
}

function TrackActionsSlot({ onOpenArtist, onOpenAlbum }: Pick<MusicModalsHostProps, "onOpenArtist" | "onOpenAlbum">) {
  const hasPayload = useMobileTrackActionsStore((s) => Boolean(s.payload));
  const [mounted, setMounted] = useState(false);
  if (hasPayload && !mounted) {
    setMounted(true);
  }
  if (!mounted && !hasPayload) return null;
  return (
    <Suspense fallback={null}>
      <LazyTrackActionsSheet onOpenArtist={onOpenArtist} onOpenAlbum={onOpenAlbum} />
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
  onOpenArtist,
  onOpenAlbum,
}: MusicModalsHostProps) {
  return (
    <>
      <QueueModalSlot onPlayTrack={onPlayTrack} playQueueItem={playQueueItem} />
      <MemoryEditorSlot />
      <AddToPlaylistSlot />
      <CreatePlaylistSlot />
      <EditPlaylistSlot />
      <RemovePlaylistSlot onPlaylistRemoved={onPlaylistRemoved} />
      <TrackActionsSlot onOpenArtist={onOpenArtist} onOpenAlbum={onOpenAlbum} />
      <SleepTimerSlot />
    </>
  );
});
