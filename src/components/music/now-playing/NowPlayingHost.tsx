import React, { memo, useCallback, useEffect } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useKeepScreenOn } from '@/hooks/useKeepScreenOn';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { NowPlayingPanel, type NowPlayingPanelProps } from './NowPlayingPanel';

interface PlayerSheetState {
  /** The person opened the player on a phone. */
  isOpen: boolean;
  /** It has come in, so it covers the page. */
  isSettledOpen: boolean;
}

export type PlayerSheetStore = StoreApi<PlayerSheetState>;

/**
 * The open state of the phone player has its own small store. As state of SpotifyPlayerUI, each open and close
 * drew and measured the page behind the player again: about a third of the pause at the tap (25 Dec 2026).
 */
export const createPlayerSheetStore = (): PlayerSheetStore =>
  createStore<PlayerSheetState>(() => ({ isOpen: false, isSettledOpen: false }));

interface NowPlayingHostProps extends Omit<NowPlayingPanelProps, 'isMobileOpen' | 'onSheetSettledOpenChange'> {
  sheet: PlayerSheetStore;
  /** False until the app has started: the closed phone player waits for that. */
  isMounted: boolean;
  onAmbientPausedChange?: (paused: boolean) => void;
}

/** The right column of a computer, and the full-screen player of a phone. */
export const NowPlayingHost = memo(function NowPlayingHost({ sheet, isMounted, onAmbientPausedChange, ...panel }: NowPlayingHostProps) {
  const isMobile = useIsMobile();
  const isOpen = useStore(sheet, (s) => s.isOpen);
  const isSettledOpen = useStore(sheet, (s) => s.isSettledOpen);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const { showLyrics } = panel;

  useKeepScreenOn(!isPaused && (showLyrics || (isMobile && isOpen)));

  const shouldPauseAmbient = isMobile && (isSettledOpen || showLyrics);
  useEffect(() => {
    onAmbientPausedChange?.(shouldPauseAmbient);
  }, [shouldPauseAmbient, onAmbientPausedChange]);
  useEffect(() => () => onAmbientPausedChange?.(false), [onAmbientPausedChange]);

  const handleSettledOpenChange = useCallback((isSettled: boolean) => sheet.setState({ isSettledOpen: isSettled }), [sheet]);

  if (isMobile && !isMounted && !isOpen) return null;
  return <NowPlayingPanel {...panel} isMobileOpen={isOpen} onSheetSettledOpenChange={handleSettledOpenChange} />;
});
