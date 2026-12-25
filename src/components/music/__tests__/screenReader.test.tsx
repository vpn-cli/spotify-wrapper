import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { PlayerOverlays } from '../layout/PlayerOverlays';
import { SongAnnouncer } from '../SongAnnouncer';

vi.mock('@/lib/audio', () => ({ sfx: { select: vi.fn() } }));

const song = (n: number) => ({ uri: `spotify:track:${n}`, id: `${n}`, name: `Song ${n}`, artists: [{ name: 'A' }, { name: 'B' }] });
const play = (n: number, change = {}) => act(() => useSpotifyPlayerStore.setState({ currentTrack: { ...song(n), ...change } as any }));

describe('a new song', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSpotifyPlayerStore.setState({ currentTrack: song(1) as any });
  });
  afterEach(() => vi.useRealTimers());

  it('is said once, and the song from before the app opened is not', () => {
    render(<SongAnnouncer />);
    const said = screen.getByTestId('song-announcer');
    expect(said.getAttribute('aria-live')).toBe('polite');
    expect(said.textContent).toBe('');

    play(2);
    expect(said.textContent).toBe('Now playing: Song 2 by A, B');
    act(() => vi.advanceTimersByTime(3000));
    expect(said.textContent).toBe('');

    play(2, { popularity: 3 });
    expect(said.textContent).toBe('');
  });
});

describe('the login card', () => {
  const show = (isSessionExpired: boolean) =>
    render(
      <PlayerOverlays
        isReconnecting={false} recoveryError={null} onDismissRecoveryError={vi.fn()} onGoHome={vi.fn()}
        isSessionExpired={isSessionExpired} token={null}
      />
    );

  it.each([
    [false, /.+/],
    [true, 'SESSION EXPIRED'],
  ])('is a dialog with a name, and takes the focus (session expired: %s)', (expired, name) => {
    show(expired);
    const dialog = screen.getByRole('dialog', { name });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(dialog);
  });

  it('keeps the Tab key inside', () => {
    show(false);
    const dialog = screen.getByRole('dialog');
    const buttons = [...dialog.querySelectorAll('button')];
    const last = buttons[buttons.length - 1];

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(buttons[0], { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    dialog.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});
