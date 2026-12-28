import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MediaSessionHost } from '../MediaSessionHost';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

vi.mock('@/components/pwa/useWidgetSong', () => ({ useWidgetSong: () => {} }));

const TRACK = { id: 'a', name: 'Song', uri: 'spotify:track:a', artists: [{ name: 'One' }], album: { name: 'Album', images: [] } };
const original = navigator.mediaSession;
let handlers: Record<string, ((details?: any) => void) | null>;
let isPlayerPaused: boolean;
const player = {
  getCurrentState: vi.fn(async () => ({ paused: isPlayerPaused, track_window: { current_track: TRACK } })),
  togglePlay: vi.fn(async () => { isPlayerPaused = !isPlayerPaused; }),
  pause: vi.fn(async () => { isPlayerPaused = true; }),
};

beforeEach(() => {
  vi.clearAllMocks();
  handlers = {};
  (navigator as any).mediaSession = { metadata: null, playbackState: 'none', setPositionState: vi.fn(), setActionHandler: (action: string, handler: any) => { handlers[action] = handler; } };
  useSpotifyPlayerStore.setState({ currentTrack: TRACK as any, isPaused: false, duration: 200_000, deviceId: 'here', isReady: true, accountTier: 'premium', player: player as any });
});
afterEach(() => {
  (navigator as any).mediaSession = original;
  useSpotifyPlayerStore.setState({ player: null, currentTrack: null });
});

describe('Pause from the keyboard, a headset or the widget of the PC', () => {
  // Chrome pauses the player in Spotify's frame by itself, and only then it tells this page. A toggle started the
  // music again, so Pause did nothing (seen on the live site, 28 Dec 2026).
  it('stays paused when the browser was faster', async () => {
    isPlayerPaused = true; // The report of the player is still on its way: the store says that the song plays.
    render(<MediaSessionHost />);
    handlers.pause!();
    await new Promise((done) => setTimeout(done, 50));
    expect(isPlayerPaused).toBe(true);
  });

  it('pauses a player that still plays', async () => {
    isPlayerPaused = false;
    render(<MediaSessionHost />);
    handlers.pause!();
    await vi.waitFor(() => expect(isPlayerPaused).toBe(true));
  });

  it('Play starts it again', async () => {
    isPlayerPaused = true;
    useSpotifyPlayerStore.setState({ isPaused: true });
    render(<MediaSessionHost />);
    handlers.play!();
    await vi.waitFor(() => expect(isPlayerPaused).toBe(false));
  });
});
