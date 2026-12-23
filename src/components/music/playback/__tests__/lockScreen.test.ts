import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { seekSharedClock, updateSharedPlaybackState } from '../playbackClock';
import { useMediaSession } from '../useMediaSession';

const TRACK = {
  id: 't1',
  name: 'Song',
  artists: [{ name: 'One' }, { name: 'Two' }],
  album: { name: 'Album', images: [{ url: 'big.jpg', width: 640, height: 640 }, { url: 'small.jpg', width: 64, height: 64 }] },
};

const original = navigator.mediaSession;
let session: { metadata: any; playbackState: string; setActionHandler: ReturnType<typeof vi.fn>; setPositionState: ReturnType<typeof vi.fn> };
let handlers: Record<string, ((details?: any) => void) | null>;
const props = { togglePlay: vi.fn(async () => {}), prevTrack: vi.fn(), nextTrack: vi.fn(), seek: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  handlers = {};
  session = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: vi.fn((action, handler) => {
      handlers[action] = handler;
    }),
    setPositionState: vi.fn(),
  };
  (navigator as any).mediaSession = session;
  useSpotifyPlayerStore.setState({ currentTrack: TRACK as any, isPaused: false, duration: 200_000 });
  updateSharedPlaybackState(30_000, false, 200_000);
});
afterEach(() => {
  vi.useRealTimers();
  (navigator as any).mediaSession = original;
});

const lastPosition = () => session.setPositionState.mock.lastCall?.[0];

describe('the lock screen', () => {
  it('shows how far the song is, also after a seek in the app', () => {
    renderHook(() => useMediaSession(props));
    expect(lastPosition()).toEqual({ duration: 200, position: 30, playbackRate: 1 });
    act(() => seekSharedClock(90_000));
    expect(lastPosition().position).toBe(90);
  });

  it('never gives a position after the end, which the browser refuses', () => {
    updateSharedPlaybackState(900_000, false, 1_000_000);
    renderHook(() => useMediaSession(props));
    expect(lastPosition().position).toBe(200);
  });

  it('moves the song when its bar is dragged', () => {
    renderHook(() => useMediaSession(props));
    handlers.seekto!({ action: 'seekto', seekTime: 42.5 });
    expect(props.seek).toHaveBeenCalledWith(42_500);
  });

  it('Play does nothing while the song plays, and Pause nothing while it is paused', () => {
    renderHook(() => useMediaSession(props));
    handlers.play!();
    expect(props.togglePlay).not.toHaveBeenCalled();
    handlers.pause!();
    expect(props.togglePlay).toHaveBeenCalledTimes(1);

    act(() => useSpotifyPlayerStore.setState({ isPaused: true }));
    handlers.pause!();
    expect(props.togglePlay).toHaveBeenCalledTimes(1);
    handlers.play!();
    expect(props.togglePlay).toHaveBeenCalledTimes(2);
  });

  it('gets the cover in every size, without a wrong file type', () => {
    renderHook(() => useMediaSession(props));
    expect(session.metadata.artwork).toEqual([
      { src: 'big.jpg', sizes: '640x640' },
      { src: 'small.jpg', sizes: '64x64' },
    ]);
    expect(session.metadata.artist).toBe('One, Two');
  });

  it('keeps the other buttons when the browser does not know one', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    session.setActionHandler.mockImplementation((action: string, handler: any) => {
      if (action === 'play') throw new TypeError('unknown');
      handlers[action] = handler;
    });
    renderHook(() => useMediaSession(props));
    expect(handlers.nexttrack).toBe(props.nextTrack);
    expect(handlers.seekto).toBeTypeOf('function');
  });
});
