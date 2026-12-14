import React, { useEffect, useRef, useState } from 'react';
import { usePlaylists } from '@/hooks/useSpotify';
import { usePlaylistMutations } from '@/hooks/usePlaylistMutations';
import { useRetainedValue } from '@/hooks/useRetainedValue';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { PlusIcon, MusicNoteIcon } from './icons';

interface AddToPlaylistModalProps {
  trackUri: string | null;
  onClose: () => void;
  finalFocus?: React.RefObject<HTMLElement | null>;
}

export function AddToPlaylistModal({ trackUri, onClose, finalFocus }: AddToPlaylistModalProps) {
  const { data: playlists = [], isLoading } = usePlaylists();
  const { addItems } = usePlaylistMutations();
  const { open, value: activeTrackUri, onOpenChangeComplete } = useRetainedValue(trackUri);
  const [isCreating, setIsCreating] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const createBtnRef = useRef<HTMLButtonElement>(null);
  const prevIsCreatingRef = useRef(false);

  useEffect(() => {
    if (!open) {
      prevIsCreatingRef.current = false;
      return;
    }
    const wasCreating = prevIsCreatingRef.current;
    prevIsCreatingRef.current = isCreating;

    if (!wasCreating && isCreating) {
      requestAnimationFrame(() => {
        nameInputRef.current?.focus();
      });
    } else if (wasCreating && !isCreating) {
      requestAnimationFrame(() => {
        createBtnRef.current?.focus();
      });
    }
  }, [open, isCreating]);

  const handleSelectPlaylist = (playlistId: string) => {
    if (!activeTrackUri) return;
    addItems.mutate({ playlistId, uris: [activeTrackUri] });
    onClose();
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        onOpenChangeComplete(nextOpen);
        if (!nextOpen) {
          setIsCreating(false);
          setIsPending(false);
        }
      }}
      title={isCreating ? 'CREATE PLAYLIST' : 'ADD TO PLAYLIST'}
      finalFocus={finalFocus}
      dismissible={!isPending}
      virtualKeyboard={isCreating}
      popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
      headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
      bodyClassName={isCreating ? 'p-4' : 'p-2 max-h-60'}
    >
      {isCreating ? (
        <CreatePlaylistForm
          trackUriToAdd={activeTrackUri ?? undefined}
          onCancel={() => setIsCreating(false)}
          onSuccessComplete={onClose}
          nameInputRef={nameInputRef}
          onPendingChange={setIsPending}
        />
      ) : (
        <>
          <button
            ref={createBtnRef}
            type="button"
            onClick={() => setIsCreating(true)}
            className="w-full p-3 flex items-center gap-3 hover:bg-white rounded-xl transition-colors font-pixel text-[var(--color-dark)] text-body font-bold border border-transparent hover:border-[var(--color-muted)] mb-2"
          >
            <div className="w-8 h-8 rounded bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
              <PlusIcon size={16} />
            </div>
            Create New Playlist
          </button>

          {isLoading ? (
            <div className="p-4 text-center font-pixel text-caption text-[var(--color-dark)] animate-pulse">Loading playlists...</div>
          ) : (
            playlists.map((playlist: any) => (
              <button
                key={playlist.id}
                type="button"
                onClick={() => handleSelectPlaylist(playlist.id)}
                className="w-full p-2 flex items-center gap-3 hover:bg-white rounded-xl transition-colors text-left border border-transparent hover:border-[var(--color-muted)]"
              >
                {playlist.images?.[0] ? (
                  <img src={playlist.images[0].url} className="w-8 h-8 rounded object-cover" alt="" />
                ) : (
                  <div className="w-8 h-8 rounded bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
                    <MusicNoteIcon size={14} />
                  </div>
                )}
                <div className="flex-1 truncate font-pixel text-body font-bold text-[var(--color-dark)]">
                  {playlist.name}
                </div>
              </button>
            ))
          )}
        </>
      )}
    </ResponsiveSheet>
  );
}

export interface CreatePlaylistFormProps {
  playlistToEdit?: any;
  trackUriToAdd?: string;
  onCancel: () => void;
  onSuccessComplete: () => void;
  nameInputRef?: React.RefObject<HTMLInputElement | null>;
  onPendingChange?: (isPending: boolean) => void;
}

export function CreatePlaylistForm({
  playlistToEdit,
  trackUriToAdd,
  onCancel,
  onSuccessComplete,
  nameInputRef,
  onPendingChange,
}: CreatePlaylistFormProps) {
  const { create, update, addItems } = usePlaylistMutations();
  const [name, setName] = useState(playlistToEdit?.name || '');
  const [description, setDescription] = useState(playlistToEdit?.description || '');
  const [isPublic, setIsPublic] = useState(playlistToEdit?.public ?? true);

  const isPending = Boolean(create?.isPending || update?.isPending || addItems?.isPending);

  useEffect(() => {
    onPendingChange?.(isPending);
  }, [isPending, onPendingChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (playlistToEdit) {
      update.mutate(
        { playlistId: playlistToEdit.id, data: { name, description, public: isPublic } },
        {
          onSuccess: () => {
            onSuccessComplete();
          },
        }
      );
    } else {
      create.mutate(
        { name, description, public: isPublic },
        {
          onSuccess: (data: any) => {
            if (trackUriToAdd && data?.id) {
              addItems.mutate(
                { playlistId: data.id, uris: [trackUriToAdd] },
                {
                  onSuccess: () => {
                    onSuccessComplete();
                  },
                }
              );
            } else {
              onSuccessComplete();
            }
          },
        }
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label
          htmlFor="playlist-name"
          className="block font-pixel text-caption font-bold text-[var(--color-dark)] uppercase tracking-wider mb-1"
        >
          Name
        </label>
        <input
          id="playlist-name"
          ref={nameInputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full bg-white border border-[var(--color-muted)] rounded-xl p-2.5 font-pixel text-body text-[var(--color-dark)] outline-none focus:ring-2 focus:ring-[var(--color-dark)]/30 transition-all"
          disabled={isPending}
          required
        />
      </div>
      <div>
        <label
          htmlFor="playlist-description"
          className="block font-pixel text-caption font-bold text-[var(--color-dark)] uppercase tracking-wider mb-1"
        >
          Description
        </label>
        <textarea
          id="playlist-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full bg-white border border-[var(--color-muted)] rounded-xl p-2.5 font-pixel text-body text-[var(--color-dark)] outline-none focus:ring-2 focus:ring-[var(--color-dark)]/30 resize-none h-20 transition-all"
          disabled={isPending}
        />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="isPublic" className="flex items-center gap-2 cursor-pointer min-h-[24px] select-none">
          <input
            type="checkbox"
            id="isPublic"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            disabled={isPending}
            className="accent-[var(--color-vibrant)] w-6 h-6 min-w-[24px] min-h-[24px] rounded cursor-pointer"
          />
          <span className="font-pixel text-meta font-bold text-[var(--color-dark)]">Public Playlist</span>
        </label>
      </div>
      <div className="flex gap-2 mt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 bg-white border border-[var(--color-muted)] text-[var(--color-dark)] hover:text-[var(--color-dark)] rounded-xl py-2.5 font-pixel text-meta font-bold transition-colors"
          disabled={isPending}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="flex-1 bg-[var(--color-vibrant)] hover:bg-[var(--color-vibrant)] text-[var(--on-vibrant)] rounded-xl py-2.5 font-pixel text-meta font-bold transition-colors disabled:opacity-50 shadow-xs"
          disabled={isPending || !name.trim()}
        >
          {isPending ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
}

interface CreatePlaylistModalProps {
  isOpen?: boolean;
  onClose: () => void;
  trackUriToAdd?: string;
  onComplete?: () => void;
  playlistToEdit?: any;
}

export function CreatePlaylistModal({
  isOpen,
  onClose,
  trackUriToAdd,
  onComplete,
  playlistToEdit,
}: CreatePlaylistModalProps) {
  const isEditMode = playlistToEdit !== undefined;
  const retainedEdit = useRetainedValue(isEditMode ? playlistToEdit : null);
  const open = isEditMode ? (isOpen ?? retainedEdit.open) : Boolean(isOpen);
  const activePlaylistToEdit = isEditMode ? retainedEdit.value : undefined;
  const [isPending, setIsPending] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={isEditMode ? retainedEdit.onOpenChangeComplete : undefined}
      title={activePlaylistToEdit ? 'EDIT PLAYLIST' : 'CREATE PLAYLIST'}
      initialFocusNonTouch={nameInputRef}
      dismissible={!isPending}
      virtualKeyboard
      popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
      headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
      bodyClassName="p-4"
    >
      <CreatePlaylistForm
        playlistToEdit={activePlaylistToEdit}
        trackUriToAdd={trackUriToAdd}
        onCancel={onClose}
        onSuccessComplete={() => {
          onClose();
          if (onComplete) onComplete();
        }}
        nameInputRef={nameInputRef}
        onPendingChange={setIsPending}
      />
    </ResponsiveSheet>
  );
}

interface RemovePlaylistModalProps {
  playlist: any;
  onClose: () => void;
  onComplete?: () => void;
}

export function RemovePlaylistModal({ playlist, onClose, onComplete }: RemovePlaylistModalProps) {
  const { removePlaylist } = usePlaylistMutations();
  const { open, value: activePlaylist, onOpenChangeComplete } = useRetainedValue(playlist);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const handleRemove = () => {
    if (!activePlaylist?.id) return;
    removePlaylist.mutate(activePlaylist.id, {
      onSuccess: () => {
        onClose();
        if (onComplete) onComplete();
      },
    });
  };

  const isPending = Boolean(removePlaylist?.isPending);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      title="REMOVE PLAYLIST?"
      initialFocus={cancelRef}
      dismissible={!isPending}
      popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
      headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
      bodyClassName="p-6 flex flex-col items-center text-center gap-4"
    >
      <p className="font-pixel text-body text-[var(--color-dark)] leading-relaxed">
        &quot;{activePlaylist?.name}&quot; will be removed<br />from your Spotify playlists.
      </p>
      {removePlaylist?.isError && (
        <p className="font-pixel text-caption font-bold text-[var(--color-dark)]">
          Failed to remove. {((removePlaylist.error as any)?.status === 403) ? 'Not authorized.' : ''}
        </p>
      )}
      <div className="flex gap-2 w-full mt-2">
        <button
          ref={cancelRef}
          type="button"
          onClick={onClose}
          className="flex-1 bg-white border border-[var(--color-muted)] text-[var(--color-dark)] hover:text-[var(--color-dark)] rounded-xl py-2.5 font-pixel text-meta font-bold hover:bg-[var(--color-light)] transition-colors"
          disabled={isPending}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleRemove}
          className="flex-1 bg-[var(--color-dark)] hover:bg-red-800 text-white rounded-xl py-2.5 font-pixel text-meta font-bold transition-colors disabled:opacity-50 shadow-xs"
          disabled={isPending}
        >
          {isPending ? 'Removing...' : 'Remove'}
        </button>
      </div>
    </ResponsiveSheet>
  );
}
