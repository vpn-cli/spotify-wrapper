import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePlaylists, useSpotifyMutations } from '@/hooks/useSpotify';
import { useLikedTracks } from '@/hooks/useLikedTracks';
import { usePlaylistMutations } from '@/hooks/usePlaylistMutations';
import { useRetainedValue } from '@/hooks/useRetainedValue';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { PlusIcon, CheckIcon, MusicNoteIcon, WarningIcon } from './icons';
import { LoadError } from './LoadError';
import { PlaylistCover } from './PlaylistCover';
import { CushionCover } from './CushionShape';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { useConfettiStore } from '@/store/confettiStore';
import { haptic } from '@/lib/haptics';
import { plainText } from '@/lib/plainText';
import { useReplay } from './pageMotion';

function showLikeError(wasLiked: boolean) {
  useToastStore.getState().showToast({
    message: wasLiked ? "Couldn't remove from Liked Songs" : "Couldn't save to Liked Songs",
  });
}

interface AddToPlaylistModalProps {
  trackUri: string | null;
  onClose: () => void;
  finalFocus?: React.RefObject<HTMLElement | null>;
}

export function AddToPlaylistModal({ trackUri, onClose, finalFocus }: AddToPlaylistModalProps) {
  const { data: allPlaylists = [], isLoading, isError, refetch } = usePlaylists();
  // Spotify lets you add songs only to your own playlists and to shared ones.
  const playlists = allPlaylists.filter((p: any) => p.canEdit !== false);
  const { data: likedData } = useLikedTracks(0, 50, { enabled: Boolean(trackUri) });
  const { addItems, removeItems } = usePlaylistMutations();
  const { toggleSave } = useSpotifyMutations();
  const { open, value: activeTrackUri, onOpenChangeComplete } = useRetainedValue(trackUri);
  const [isCreating, setIsCreating] = useState(false);
  // The way between the list and the form: the form comes from the right, the list from the left. Empty
  // when the sheet opens, because the sheet itself comes in then.
  const [step, setStep] = useState<'' | 'form' | 'list'>('');
  const [isPending, setIsPending] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const createBtnRef = useRef<HTMLButtonElement>(null);
  const prevIsCreatingRef = useRef(false);

  const activeTrackId = activeTrackUri?.startsWith('spotify:track:')
    ? activeTrackUri.split(':')[2]
    : activeTrackUri || '';
  const isLiked = Boolean(
    activeTrackUri &&
      (likedData?.tracks || []).some(
        (t: any) => t?.uri === activeTrackUri || (activeTrackId && t?.id === activeTrackId)
      )
  );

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

  const handleSelectPlaylist = (playlist: any) => {
    if (!activeTrackUri) return;
    // The message comes when Spotify has the song. A failure has its own message (usePlaylistMutations).
    addItems
      .mutateAsync({ playlistId: playlist.id, uris: [activeTrackUri] })
      .then(() => {
        haptic('success');
        useToastStore.getState().showToast({
          message: `Added to ${playlist.name}`,
          onUndo: () => {
            removeItems.mutate({ playlistId: playlist.id, uri: activeTrackUri });
          },
        });
      })
      .catch(() => haptic('warning'));
    onClose();
  };

  const handleToggleLiked = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!activeTrackId) return;
    const wasLiked = isLiked;
    if (!wasLiked) {
      haptic('like');
      const rect = e.currentTarget.getBoundingClientRect();
      useConfettiStore.getState().triggerConfetti({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
    onClose();
    try {
      await toggleSave.mutateAsync({ trackId: activeTrackId, isSaved: wasLiked });
      useToastStore.getState().showToast({
        message: wasLiked ? 'Removed from Liked Songs' : 'Saved to Liked Songs',
        onUndo: () => {
          toggleSave.mutateAsync({ trackId: activeTrackId, isSaved: !wasLiked }).catch(() => showLikeError(!wasLiked));
        },
      });
    } catch {
      showLikeError(wasLiked);
    }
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
          setStep('');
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
        <div key="form" className="pg-step">
          <CreatePlaylistForm
            trackUriToAdd={activeTrackUri ?? undefined}
            onCancel={() => {
              setStep('list');
              setIsCreating(false);
            }}
            onSuccessComplete={onClose}
            nameInputRef={nameInputRef}
            onPendingChange={setIsPending}
          />
        </div>
      ) : (
        <div key="list" className={step === 'list' ? 'pg-step' : undefined} style={{ '--pg-dx': '-24px' } as React.CSSProperties}>
          <button
            ref={createBtnRef}
            type="button"
            onClick={() => {
              setStep('form');
              setIsCreating(true);
            }}
            className="w-full p-3 flex items-center gap-3 hover:bg-white active:bg-white active:scale-[0.98] rounded-xl transition-[background-color,border-color,scale] font-pixel text-[var(--color-dark)] text-body font-bold border border-transparent hover:border-[var(--color-muted)] mb-2"
          >
            <div className="w-8 h-8 rounded bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
              <PlusIcon size={16} />
            </div>
            Create New Playlist
          </button>

          <button
            type="button"
            onClick={handleToggleLiked}
            className="w-full p-2.5 min-h-[48px] flex items-center gap-3 hover:bg-white active:bg-white active:scale-[0.98] rounded-xl transition-[background-color,border-color,scale] text-left border border-transparent hover:border-[var(--color-muted)]"
          >
            <div className="w-10 h-10 rounded-[var(--radius-thumb)] bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" width={18} height={18} fill="currentColor" aria-hidden="true">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </div>
            <div className="flex-1 truncate font-pixel text-body font-semibold text-[var(--color-dark)]">
              Liked Songs
            </div>
            {isLiked && (
              <span aria-label="Saved" className="text-[var(--color-vibrant)] px-1 flex items-center">
                <CheckIcon size={18} />
              </span>
            )}
          </button>

          {isError && playlists.length === 0 ? (
            <LoadError what="your playlists" onRetry={() => void refetch()} />
          ) : isLoading ? (
            <div className="p-4 text-center font-pixel text-caption text-[var(--color-dark)] animate-pulse">Loading playlists…</div>
          ) : (
            playlists.map((playlist: any) => (
              <button
                key={playlist.id}
                type="button"
                // The feeling comes with the answer of Spotify, together with the message.
                data-haptic="none"
                onClick={() => handleSelectPlaylist(playlist)}
                className="w-full p-2 min-h-[48px] flex items-center gap-3 hover:bg-white active:bg-white active:scale-[0.98] rounded-xl transition-[background-color,border-color,scale] text-left border border-transparent hover:border-[var(--color-muted)]"
              >
                <div className="w-10 h-10 rounded-[var(--radius-thumb)] overflow-hidden shrink-0">
                  <PlaylistCover images={playlist.images} playlistId={playlist.id} size={40} />
                </div>
                <div className="flex-1 truncate font-pixel text-body font-semibold text-[var(--color-dark)]">
                  {playlist.name}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}

const SONGS_PER_REQUEST = 100;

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
  const [description, setDescription] = useState(plainText(playlistToEdit?.description));
  const [isPublic, setIsPublic] = useState(playlistToEdit?.public ?? true);
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const refusalRun = useReplay(refusals);
  const ownNameInputRef = useRef<HTMLInputElement>(null);
  const nameRef = nameInputRef ?? ownNameInputRef;

  const isPending = Boolean(create?.isPending || update?.isPending || addItems?.isPending);

  // Keep what plays now as a playlist: a mix, a radio or an order made by hand.
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueUris = useMemo(
    () => queue.map((item) => item.track?.uri).filter((uri): uri is string => Boolean(uri?.startsWith('spotify:track:'))),
    [queue]
  );
  const canUseQueue = !playlistToEdit && !trackUriToAdd && queueUris.length > 1;
  const [withQueue, setWithQueue] = useState(false);

  useEffect(() => {
    onPendingChange?.(isPending);
  }, [isPending, onPendingChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setIsNameMissing(true);
      setRefusals((n) => n + 1);
      haptic('warning');
      nameRef.current?.focus();
      return;
    }

    if (playlistToEdit) {
      update.mutate(
        { playlistId: playlistToEdit.id, data: { name, description, public: isPublic } },
        {
          onSuccess: () => {
            haptic('success');
            onSuccessComplete();
          },
        }
      );
    } else {
      create.mutate(
        { name, description, public: isPublic },
        {
          onSuccess: async (data: any) => {
            const uris = trackUriToAdd ? [trackUriToAdd] : withQueue ? queueUris : [];
            if (data?.id) {
              try {
                // Spotify takes 100 songs at a time. One after the other, so the order stays.
                for (let i = 0; i < uris.length; i += SONGS_PER_REQUEST) {
                  await addItems.mutateAsync({ playlistId: data.id, uris: uris.slice(i, i + SONGS_PER_REQUEST) });
                }
              } catch {
                // The mutation shows the message. With one song, the form stays open for a second try.
                if (trackUriToAdd) return;
              }
            }
            haptic('success');
            onSuccessComplete();
          },
        }
      );
    }
  };

  // Round 4: a sticker monogram of the name beside the field. Decoration only (aria-hidden): an edited
  // playlist shows its own cover; a new one shows the first letter, or a note until a name is typed.
  // By code point, so an emoji at the start stays whole (charAt(0) would split it in two).
  const firstCodePoint = name.trim().codePointAt(0);
  const monogram = firstCodePoint === undefined ? '' : String.fromCodePoint(firstCodePoint).toLocaleUpperCase();
  const monogramRun = useReplay(monogram);
  const editCoverImages = playlistToEdit?.images?.length ? playlistToEdit.images : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div className="flex items-start gap-3.5">
        <div aria-hidden="true" className="relative w-[76px] h-[76px] shrink-0 mt-1 -rotate-3">
          <CushionCover sticker className="bg-[var(--color-light)] flex items-center justify-center">
            {editCoverImages ? (
              <PlaylistCover images={editCoverImages} playlistId={playlistToEdit?.id} size={68} className="w-full h-full" />
            ) : monogram ? (
              <span className={`inline-block font-pixel text-heading leading-none font-bold text-[var(--color-vibrant)] ${monogramRun && `pg-pop-${monogramRun}`}`}>{monogram}</span>
            ) : (
              <MusicNoteIcon size={26} className="text-[var(--color-text-muted)]" />
            )}
          </CushionCover>
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className={refusalRun && `pg-shake-${refusalRun}`}>
            <label
              htmlFor="playlist-name"
              className="block font-pixel text-meta font-bold text-[var(--color-dark)] mb-1"
            >
              Name
            </label>
            <input
              id="playlist-name"
              name="playlist-name"
              ref={nameRef}
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsNameMissing(false);
              }}
              maxLength={100}
              aria-invalid={isNameMissing || undefined}
              aria-describedby={isNameMissing ? 'playlist-name-error' : undefined}
              className="mw-paper-field w-full rounded-2xl px-3.5 py-2 min-h-[44px] font-pixel text-[length:var(--text-mobile-lg)] lg:text-title font-bold text-[var(--color-dark)] outline-none"
              disabled={isPending}
              required
            />
            {isNameMissing && (
              <p
                id="playlist-name-error"
                role="alert"
                className="pg-message mt-1.5 flex items-center gap-1.5 font-pixel text-caption font-bold text-[var(--color-dark)]"
              >
                <WarningIcon size={14} className="shrink-0" />
                Give the playlist a name.
              </p>
            )}
          </div>
          <label htmlFor="isPublic" className="flex items-center gap-2.5 cursor-pointer min-h-[44px] select-none">
            <input
              type="checkbox"
              role="switch"
              id="isPublic"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              disabled={isPending}
              className="mw-switch"
            />
            <span className="font-pixel text-meta font-bold text-[var(--color-dark)]">Public Playlist</span>
          </label>
          {canUseQueue && (
            <label htmlFor="playlist-from-queue" className="flex items-center gap-2.5 cursor-pointer min-h-[44px] select-none">
              <input
                type="checkbox"
                role="switch"
                id="playlist-from-queue"
                checked={withQueue}
                onChange={(e) => setWithQueue(e.target.checked)}
                disabled={isPending}
                className="mw-switch"
              />
              <span className="font-pixel text-meta font-bold text-[var(--color-dark)]">
                Add the {queueUris.length} songs in the queue
              </span>
            </label>
          )}
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <label
            htmlFor="playlist-description"
            className="block font-pixel text-meta font-bold text-[var(--color-dark)]"
          >
            Description
          </label>
          <span id="playlist-description-count" className="font-pixel text-caption text-[var(--color-text-muted)] tabular-nums">
            <span aria-hidden="true">{description.length}/300</span>
            <span className="sr-only">{description.length} of 300 characters</span>
          </span>
        </div>
        <textarea
          id="playlist-description"
          name="playlist-description"
          autoComplete="off"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          aria-describedby="playlist-description-count"
          className="mw-paper-field mw-ruled w-full rounded-2xl px-3.5 py-2.5 font-pixel text-body text-[var(--color-dark)] outline-none resize-none h-[106px]"
          disabled={isPending}
        />
      </div>
      <div className="flex gap-2.5 mt-1">
        <button
          type="button"
          onClick={onCancel}
          className="mw-btn mw-btn-secondary flex-1 min-h-[44px] rounded-full font-pixel text-meta font-bold"
          disabled={isPending}
        >
          Cancel
        </button>
        <button
          type="submit"
          // Saved or refused: the form says which, with one feeling.
          data-haptic="none"
          className="mw-deck-play kitty-pill-bounce flex-1 min-h-[44px] rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-pixel text-meta font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          disabled={isPending}
        >
          {isPending ? 'Saving…' : 'Save'}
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
        <p role="alert" className="pg-message font-pixel text-caption font-bold text-[var(--color-dark)]">
          Failed to remove. {((removePlaylist.error as any)?.status === 403) ? 'Not authorized.' : ''}
        </p>
      )}
      <div className="flex gap-2 w-full mt-2">
        <button
          ref={cancelRef}
          type="button"
          onClick={onClose}
          className="flex-1 bg-white border border-[var(--color-muted)] text-[var(--color-dark)] hover:text-[var(--color-dark)] rounded-xl py-2.5 font-pixel text-meta font-bold hover:bg-[var(--color-light)] active:scale-95 transition-[background-color,scale]"
          disabled={isPending}
        >
          Cancel
        </button>
        <button
          type="button"
          data-haptic="warning"
          onClick={handleRemove}
          className="flex-1 bg-[var(--color-dark)] hover:bg-red-800 text-white rounded-xl py-2.5 font-pixel text-meta font-bold active:scale-95 transition-[background-color,opacity,scale] disabled:opacity-50 shadow-xs"
          disabled={isPending}
        >
          {isPending ? 'Removing…' : 'Remove'}
        </button>
      </div>
    </ResponsiveSheet>
  );
}
