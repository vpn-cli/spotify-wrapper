"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { popoverIn, popoverOut, reducedFade } from '@/lib/motion/presets';
import { haptic } from '@/lib/haptics';
import { prepareSongLink, shareSong, songLink } from '@/lib/shareSong';
import { openInSpotify } from './playback/playbackHelpers';
import './motion/player-motion.css';

export interface TrackActionsMenuProps {
  track: any;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  onOpenArtist?: (artistId: string) => void;
  onOpenAlbum?: (albumId: string) => void;
  onOpenSleepTimer?: () => void;
  className?: string;
  buttonClassName?: string;
}

/** One menu item with its gap, and the menu's border, padding and distance from the button, in px. */
const ITEM_HEIGHT = 40;
const MENU_EDGES = 28;

export const TrackActionsMenu = React.memo(function TrackActionsMenu({
  track,
  onAddToQueue,
  onAddToPlaylist,
  onAddMemory,
  onOpenArtist,
  onOpenAlbum,
  onOpenSleepTimer,
  className = '',
  buttonClassName = '',
}: TrackActionsMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  /** On phones the button sits low in Now Playing, with no room for the menu under it. */
  const [opensUp, setOpensUp] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  // Return focus to trigger button when closed after being open
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      buttonRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Focus the first menu item when menu opens
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        const firstBtn = menuRef.current?.querySelector<HTMLButtonElement>('button[role="menuitem"]');
        firstBtn?.focus();
      });
    }
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Keyboard navigation within menu
  const handleMenuKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const buttons = menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not([disabled])');
      if (!buttons || buttons.length === 0) return;

      const btnArray = Array.from(buttons);
      const currentIndex = btnArray.indexOf(document.activeElement as HTMLButtonElement);
      let nextIndex = 0;

      if (e.key === 'ArrowDown') {
        nextIndex = currentIndex >= 0 && currentIndex < btnArray.length - 1 ? currentIndex + 1 : 0;
      } else if (e.key === 'ArrowUp') {
        nextIndex = currentIndex > 0 ? currentIndex - 1 : btnArray.length - 1;
      }

      btnArray[nextIndex]?.focus();
    }
  }, []);

  const toggleMenu = () => {
    const button = buttonRef.current?.getBoundingClientRect();
    if (button) setOpensUp(window.innerHeight - button.bottom < items.length * ITEM_HEIGHT + MENU_EDGES);
    setIsOpen((prev) => !prev);
  };

  const trackUri = track?.uri || (track?.id ? `spotify:track:${track.id}` : '');

  // The link of an opened menu is on its way before anybody taps Share.
  useEffect(() => {
    if (isOpen) prepareSongLink({ uri: trackUri });
  }, [isOpen, trackUri]);

  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === 'free';

  // Build list of valid actions for the given track
  const items: { id: string; label: string; action: () => void }[] = [];

  if (onAddToQueue && track && !isFree) {
    items.push({
      id: 'queue',
      label: 'Add to queue',
      action: () => {
        haptic('success');
        onAddToQueue(track);
      },
    });
  }

  if (onAddToPlaylist && trackUri) {
    items.push({
      id: 'playlist',
      label: 'Add to playlist',
      action: () => onAddToPlaylist(trackUri),
    });
  }

  if (onAddMemory && track) {
    items.push({
      id: 'memory',
      label: 'Add memory',
      action: () => onAddMemory(track, 'track'),
    });
  }

  const firstArtist = track?.artists?.[0];
  const artistId = firstArtist?.id || (
    typeof firstArtist?.uri === 'string' && firstArtist.uri.startsWith('spotify:artist:')
      ? firstArtist.uri.split(':')[2]
      : undefined
  );
  if (onOpenArtist && artistId) {
    items.push({
      id: 'artist',
      label: 'Go to artist',
      action: () => onOpenArtist(artistId),
    });
  }

  const album = track?.album;
  const albumId = album?.id || (
    typeof album?.uri === 'string' && album.uri.startsWith('spotify:album:')
      ? album.uri.split(':')[2]
      : undefined
  );
  if (onOpenAlbum && albumId) {
    items.push({
      id: 'album',
      label: 'Go to album',
      action: () => onOpenAlbum(albumId),
    });
  }

  if (songLink(track)) {
    items.push({ id: 'share', label: 'Share', action: () => void shareSong(track) });
  }

  if (onOpenSleepTimer && track && !isFree) {
    items.push({ id: 'sleep', label: 'Sleep timer', action: onOpenSleepTimer });
  }

  const hasSpotifyLink = Boolean(
    (track?.uri && track.uri.startsWith('spotify:')) ||
    track?.external_urls?.spotify ||
    track?.id
  );
  if (hasSpotifyLink) {
    items.push({
      id: 'spotify',
      label: 'Open in Spotify',
      action: () => {
        if (track?.uri && track.uri.startsWith('spotify:')) {
          openInSpotify(track.uri);
        } else if (track?.external_urls?.spotify) {
          window.open(track.external_urls.spotify, '_blank', 'noopener,noreferrer');
        } else if (track?.id) {
          openInSpotify(`spotify:track:${track.id}`);
        }
      },
    });
  }

  if (!track || items.length === 0) {
    return (
      <button
        disabled
        className={buttonClassName || "w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-title text-[var(--color-dark)] pb-1 font-bold opacity-40 cursor-not-allowed"}
        aria-label="Track options"
        title="No track options available"
      >
        ...
      </button>
    );
  }

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Track options"
        title="Track options"
        className={buttonClassName || "w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-title text-[var(--color-dark)] hover:text-[var(--color-vibrant)] pb-1 font-bold transition-transform hover:scale-110 active:scale-95"}
      >
        ...
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            key="track-actions-menu"
            ref={menuRef}
            role="menu"
            aria-label="Track options"
            onKeyDown={handleMenuKeyDown}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: reducedFade }
                : { opacity: 0, scale: 0.94, transition: popoverOut }
            }
            transition={prefersReducedMotion ? reducedFade : popoverIn}
            style={{ transformOrigin: opensUp ? 'bottom right' : 'top right' }}
            className={`absolute right-0 ${opensUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} z-(--z-popover) min-w-[180px] w-max max-w-[240px] bg-[var(--color-light)] border-2 border-[var(--color-muted)] rounded-xl shadow-lg p-1.5 flex flex-col gap-1`}
          >
            {items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  buttonRef.current?.focus();
                  item.action();
                  setIsOpen(false);
                }}
                style={
                  // The item next to the button comes first.
                  {
                    '--i': opensUp ? items.length - 1 - index : index,
                    '--from': opensUp ? '6px' : '-6px',
                  } as React.CSSProperties
                }
                className="mw-btn mw-item-in w-full text-left font-pixel text-caption font-bold text-[var(--color-dark)] hover:text-[var(--color-dark)] hover:bg-white px-3 py-1.5 min-h-[32px] rounded-lg transition-colors flex items-center justify-between"
              >
                <span>{item.label}</span>
              </button>
            ))}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

TrackActionsMenu.displayName = 'TrackActionsMenu';
