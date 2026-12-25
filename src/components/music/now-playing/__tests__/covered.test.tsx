import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VinylRecord } from '../VinylRecord';
import { MobileMiniPlayer } from '../MobileMiniPlayer';
import { NowPlayingLyricLine } from '../NowPlayingLyricLine';
import { setCachedLyrics } from '../../lyrics/useLyrics';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const overlay = vi.hoisted(() => ({ chromeInert: false }));
vi.mock('@/context/OverlayStackContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/context/OverlayStackContext')>()),
  useIsChromeInert: () => overlay.chromeInert,
}));
vi.mock('../../SongLikeButton', () => ({ SongLikeButton: () => null }));
vi.mock('@/lib/memoriesClient', () => ({ memoriesFetch: vi.fn().mockResolvedValue({ ok: true, json: async () => [] }) }));

const SONG = { id: 's1', uri: 'spotify:track:s1', name: 'Song', artists: [{ name: 'Artist' }], album: { images: [] } };
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

/** A stand-in for the browser's spin animation. */
function makeSpin() {
  const spin = {
    animationName: 'vinyl-spin', playState: 'running', playbackRate: 1,
    play: vi.fn(() => void (spin.playState = 'running')),
    pause: vi.fn(() => void (spin.playState = 'paused')),
    updatePlaybackRate: (rate: number) => void (spin.playbackRate = rate),
  };
  return spin;
}

describe('what rests while nobody can see it', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    overlay.chromeInert = false;
    useSpotifyPlayerStore.setState({ currentTrack: SONG as never, isPaused: false, duration: 100_000, accountTier: 'premium' });
  });
  afterEach(() => {
    setHidden(false);
    delete (HTMLImageElement.prototype as { getAnimations?: unknown }).getAnimations;
    vi.useRealTimers();
  });

  describe('the record under Lyrics', () => {
    const arm = () => document.querySelector<HTMLElement>('.vinyl-tonearm')!.dataset.state;

    it('stops, and turns at full speed at once when Lyrics starts to go', async () => {
      const spin = makeSpin();
      Object.assign(HTMLImageElement.prototype, { getAnimations: () => [spin] });
      const { rerender } = render(<VinylRecord currentTrack={SONG} isPaused={false} />);
      rerender(<VinylRecord currentTrack={SONG} isPaused={false} isCovered />);
      expect(spin.playState).toBe('paused');
      // The arm stays on the record: it must not move when the panel shows again.
      expect(arm()).toBe('playing');

      rerender(<VinylRecord currentTrack={SONG} isPaused={false} />);
      expect(spin.playState).toBe('running');
      expect(spin.playbackRate).toBe(1);
    });

    it('stays still if the song was paused in Lyrics', async () => {
      const spin = makeSpin();
      Object.assign(HTMLImageElement.prototype, { getAnimations: () => [spin] });
      const { rerender } = render(<VinylRecord currentTrack={SONG} isPaused={false} />);
      rerender(<VinylRecord currentTrack={SONG} isPaused={false} isCovered />);
      rerender(<VinylRecord currentTrack={SONG} isPaused isCovered />);
      rerender(<VinylRecord currentTrack={SONG} isPaused />);
      await wait(2_000);
      expect(spin.playState).toBe('paused');
      expect(arm()).toBe('parked');

      rerender(<VinylRecord currentTrack={SONG} isPaused={false} />);
      await wait(3_000);
      expect(spin.playState).toBe('running');
      expect(spin.playbackRate).toBe(1);
    });
  });

  describe('the line on the mini player', () => {
    let position = 0;
    let reads = 0;
    const read = () => {
      reads += 1;
      return position;
    };
    const mini = () => (
      <MobileMiniPlayer onOpen={() => {}} togglePlay={async () => {}} isSaved={false} toggleSaveTrack={async () => {}} getPositionMs={read} coverRef={{ current: null }} />
    );
    const line = () => document.querySelector<HTMLElement>('.origin-left')!.style;

    it('steps once a second, without a glide', async () => {
      position = 10_000;
      render(mini());
      expect(line().transform).toBe('scaleX(0.1)');
      position = 11_000;
      await wait(1_000);
      expect(line().transform).toBe('scaleX(0.11)');
      expect(line().transition).toBe('');
    });

    it('rests on a hidden page, and is right at once when the page comes back', async () => {
      position = 10_000;
      render(mini());
      setHidden(true);
      reads = 0;
      await wait(20_000);
      expect(reads).toBe(0);
      position = 30_000;
      setHidden(false);
      expect(line().transform).toBe('scaleX(0.3)');
    });

    it('rests under Now Playing, and is right at once when Now Playing starts to go', async () => {
      overlay.chromeInert = true;
      const view = render(<div>{mini()}</div>);
      reads = 0;
      await wait(20_000);
      expect(reads).toBe(0);
      overlay.chromeInert = false;
      position = 50_000;
      view.rerender(<section>{mini()}</section>);
      expect(line().transform).toBe('scaleX(0.5)');
    });
  });

  it('the lyric line does not wake on a hidden page, and is right at once when the page comes back', async () => {
    const lines = Array.from({ length: 30 }, (_, i) => ({ timeMs: i * 1_000, text: `line ${i}` }));
    setCachedLyrics('s1', { synced: lines, plain: null } as never);
    const start = Date.now();
    let reads = 0;
    const read = () => {
      reads += 1;
      return Date.now() - start;
    };
    const { getByTestId } = render(
      <NowPlayingLyricLine trackId="s1" getPositionMs={read} isPaused={false} isActive reducedMotion onOpenLyrics={() => {}} />
    );
    setHidden(true);
    reads = 0;
    await wait(10_500);
    expect(reads).toBe(0);
    setHidden(false);
    expect(getByTestId('np-lyric-line').textContent).toBe('line 10');
    await wait(600);
    expect(getByTestId('np-lyric-line').textContent).toBe('line 11');
  });
});
