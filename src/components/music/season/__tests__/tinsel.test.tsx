import fs from 'node:fs';
import path from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
import { OverlayStackProvider } from '@/context/OverlayStackContext';
import { PlayerHeader } from '../../layout/PlayerHeader';
import { MobileMiniPlayer } from '../../now-playing/MobileMiniPlayer';
import { SeasonLayer } from '../SeasonLayer';
import { useSeasonStore } from '../seasonStore';
import { hangTinsel, Tinsel } from '../Tinsel';

const at = (time: Date) => {
  vi.setSystemTime(time);
  _resetSeasonForTesting();
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const kinds = () => [...document.querySelectorAll<HTMLElement>('.mw-tinsel-drop')].map((drop) => drop.dataset.kind);

beforeEach(() => {
  vi.useFakeTimers();
  // The other tests run without a holiday look; here the date decides.
  vi.stubEnv('NEXT_PUBLIC_SEASON', '');
  localStorage.clear();
  useSeasonStore.setState({ show: 0 });
  // The server of her name does not answer here.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  _resetSeasonForTesting();
});

describe('the tinsel of the New Year', () => {
  it('hangs stars and baubles by turns, on a phone over its whole width', () => {
    const phone = hangTinsel({ width: 393, from: 0, to: 393 });
    expect(phone.ornaments.map((o) => o.isStar)).toEqual([true, false, true, false]);
    expect(phone.ornaments[0].x).toBeGreaterThan(40);
    expect(phone.ornaments.at(-1)!.x).toBeLessThan(353);
    // Drawn again, it has the same shape: it does not jump when the album changes.
    expect(hangTinsel({ width: 393, from: 0, to: 393 })).toEqual(phone);
  });

  it('keeps the ornaments on a computer over the middle column, away from the buttons of the player', () => {
    const pc = hangTinsel({ width: 1440, from: 296, to: 1020 });
    expect(pc.ornaments.map((o) => o.isStar)).toEqual([true, false, true, false, true, false]);
    for (const { x } of pc.ornaments) {
      expect(x).toBeGreaterThan(296);
      expect(x).toBeLessThan(1020);
    }
  });

  it('has its stars and baubles only on Home, and nobody hears or taps it', () => {
    const { rerender } = render(<Tinsel hasOrnaments />);
    expect(kinds().length).toBeGreaterThan(1);
    expect(screen.getByTestId('tinsel').getAttribute('aria-hidden')).toBe('true');
    rerender(<Tinsel hasOrnaments={false} />);
    expect(kinds()).toEqual([]);
    expect(document.querySelector('.mw-tinsel-string')).not.toBeNull();
    const css = fs.readFileSync(path.join(__dirname, '../season.css'), 'utf8');
    for (const name of ['mw-tinsel', 'mw-party-hat']) expect(css).toMatch(new RegExp(`\\n\\.${name} \\{[^}]*pointer-events: none`));
  });
});

describe('the New Year look in the app', () => {
  const app = (isLyricsOpen = false) => (
    <OverlayStackProvider>
      <PlayerHeader searchQuery="" onSearchChange={() => {}} onClearSearch={() => {}} isOnHome isLyricsOpen={isLyricsOpen} />
      <MobileMiniPlayer onOpen={() => {}} togglePlay={async () => {}} isSaved={false} toggleSaveTrack={async () => {}} getPositionMs={() => 0} />
    </OverlayStackProvider>
  );

  it('is there all January, and gone in February and at Christmas', async () => {
    // Its code comes in a file of its own, so only the date is made up here.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const day of [new Date(2027, 0, 1, 10), new Date(2027, 0, 31, 22)]) {
      at(day);
      const { unmount } = render(app());
      expect(await screen.findByTestId('tinsel')).toBeTruthy();
      expect(await screen.findByTestId('party-hat')).toBeTruthy();
      unmount();
    }
    for (const day of [new Date(2027, 1, 1, 10), new Date(2027, 11, 25, 10)]) {
      at(day);
      const { unmount } = render(app());
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(screen.queryByTestId('tinsel')).toBeNull();
      expect(screen.queryByTestId('party-hat')).toBeNull();
      unmount();
    }
  });

  it('hangs over Lyrics on a computer, without an ornament on its title', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    at(new Date(2027, 0, 5, 10));
    const { rerender } = render(app());
    await screen.findByTestId('tinsel');
    const header = document.querySelector('.mw-player-header')!;
    expect(header.className).not.toContain('--z-player-sheet');
    expect(kinds().length).toBeGreaterThan(1);
    rerender(app(true));
    expect(header.className).toContain('lg:z-[calc(var(--z-player-sheet)+1)]');
    expect(kinds()).toEqual([]);
  });

  it('lets the foil fall once, and only when no show covers the app', async () => {
    at(new Date(2027, 0, 5, 10));
    render(<SeasonLayer season="newyear" />);
    // The fireworks of the first opening: nobody would see the foil behind them.
    await pass(5_000);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    expect(screen.queryByTestId('foil-fall')).toBeNull();
    await pass(11_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    await pass(500);
    const foil = screen.getByTestId('foil-fall');
    // A show that the button starts later does not make it fall again.
    act(() => useSeasonStore.getState().startShow());
    await pass(16_000);
    expect(screen.getByTestId('foil-fall')).toBe(foil);
  });

  it('has no foil at Christmas, and the snow stays there', async () => {
    at(new Date(2027, 11, 25, 10));
    render(<SeasonLayer season="christmas" />);
    await pass(2_000);
    expect(screen.queryByTestId('foil-fall')).toBeNull();
    expect(screen.getByTestId('season-snow')).toBeTruthy();
  });
});
