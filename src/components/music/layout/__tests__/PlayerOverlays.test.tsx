import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { PlayerOverlays } from '../PlayerOverlays';
import { useSpotifyLockStore } from '@/store/spotifyLockStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

vi.mock('@/lib/audio', () => ({
  sfx: { select: vi.fn() },
}));

describe('PlayerOverlays', () => {
  it('renders SESSION EXPIRED when session is expired', () => {
    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError={null}
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={true}
        token="test-token"
      />
    );

    expect(screen.getByText('SESSION EXPIRED')).toBeDefined();
    expect(screen.getByText(/Your music is still playing! But the controls need a fresh login/i)).toBeDefined();
  });

  it('does not render Connect Spotify or SESSION EXPIRED while session check is pending', () => {
    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError={null}
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        isSessionPending={true}
        token={null}
      />
    );

    expect(screen.queryByText('Connect Spotify')).toBeNull();
    expect(screen.queryByText('SESSION EXPIRED')).toBeNull();
  });

  it('renders Connect Spotify when unauthenticated and not expired', () => {
    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError={null}
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        token={null}
      />
    );

    expect(screen.getByText('Connect Spotify')).toBeDefined();
  });

  describe('after a Spotify login that did not finish', () => {
    const renderCard = (props: { isSessionExpired?: boolean; token?: string | null } = {}) =>
      render(
        <PlayerOverlays
          isReconnecting={false}
          recoveryError={null}
          onDismissRecoveryError={vi.fn()}
          isSessionExpired={props.isSessionExpired ?? false}
          token={props.token ?? null}
        />
      );

    afterEach(() => window.history.replaceState(null, '', '/'));

    it('says that the login was cancelled, and takes the note out of the address', () => {
      window.history.replaceState({ mwNavSeq: 3 }, '', '/?spotify_auth=cancelled&view=widget');
      renderCard();

      expect(screen.getByRole('status').textContent).toMatch(/cancelled the Spotify login/i);
      expect(window.location.search).toBe('?view=widget');
      expect(window.history.state).toEqual({ mwNavSeq: 3 });
    });

    it('says that the login did not work, also on the SESSION EXPIRED card', () => {
      window.history.replaceState(null, '', '/?spotify_auth=error');
      renderCard({ isSessionExpired: true });

      expect(screen.getByRole('status').textContent).toMatch(/login didn.t work/i);
    });

    it('says nothing after a login that worked, or when the listener is still logged in', () => {
      window.history.replaceState(null, '', '/?spotify_auth=success');
      const { unmount } = renderCard();
      expect(screen.queryByRole('status')).toBeNull();
      expect(window.location.search).toBe('?spotify_auth=success');
      unmount();

      window.history.replaceState(null, '', '/?spotify_auth=cancelled');
      renderCard({ token: 'test-token' });
      expect(screen.queryByRole('status')).toBeNull();
    });
  });

  it('renders reconnecting and recovery error banners', () => {
    const { rerender } = render(
      <PlayerOverlays
        isReconnecting={true}
        recoveryError={null}
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        token="test-token"
      />
    );

    expect(screen.getByText(/Reconnecting to Spotify…/i)).toBeDefined();

    rerender(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError="Device connection failed"
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        token="test-token"
      />
    );

    expect(screen.getByText('Device connection failed')).toBeDefined();
  });

  it('renders SpotifyRestingBanner and FreeTierNotice when locked and free tier', () => {
    useSpotifyLockStore.setState({ isLocked: true, unlockAt: Date.now() + 60000 });
    useSpotifyPlayerStore.setState({ accountTier: 'free' });

    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError={null}
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        token="test-token"
      />
    );

    expect(screen.getByText(/Spotify is resting/i)).toBeDefined();
    expect(screen.getByTestId('free-tier-notice')).toBeDefined();
  });

  // The banner is centered with left-1/2 and no width, so it could only use the right half of the
  // screen: "Not Implemented" wrapped onto 2 lines on a 390px phone (Vipin's screenshot).
  it('sizes the error banner to its text, up to the screen width', () => {
    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError="Not Implemented"
        onDismissRecoveryError={vi.fn()}
        isSessionExpired={false}
        token="test-token"
      />
    );

    const wrapper = screen.getByText('Not Implemented').closest('.left-1\\/2') as HTMLElement;
    expect(wrapper).not.toBeNull();
    const classes = wrapper.className.split(/\s+/);
    expect(classes).toContain('w-max');
    expect(classes).toContain('max-w-[calc(100vw-2rem)]');
  });
});

// Vipin, 21 Dec: on phones the error banner covered "Back to Playlists" and stayed until closed.
// It now sits above the mini player, like the free-tier notice, and hides itself after 6s.
describe('PlayerOverlays error banner placement', () => {
  const origMatchMedia = window.matchMedia;
  const setLayout = (phone: boolean) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(min-width: 1024px)' ? !phone : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  };
  afterEach(() => {
    window.matchMedia = origMatchMedia;
    vi.useRealTimers();
  });

  const renderError = (onDismiss = vi.fn()) => {
    render(
      <PlayerOverlays
        isReconnecting={false}
        recoveryError="Not Implemented"
        onDismissRecoveryError={onDismiss}
        isSessionExpired={false}
        token="test-token"
      />
    );
    return (screen.getByText('Not Implemented').closest('.left-1\\/2') as HTMLElement).className.split(/\s+/);
  };

  it('sits above the mini player on phones and keeps its top place on desktop', () => {
    setLayout(true);
    const classes = renderError();
    expect(classes).toContain('fixed');
    expect(classes).toContain('bottom-[calc(var(--mobile-bottom-offset,140px)+0.5rem)]');
    expect(classes).toContain('lg:absolute');
    expect(classes).toContain('lg:top-[calc(4rem+env(safe-area-inset-top))]');
    expect(classes).toContain('lg:bottom-auto');
  });

  it('hides itself after 6s on phones', () => {
    setLayout(true);
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    renderError(onDismiss);
    act(() => { vi.advanceTimersByTime(5_999); });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('stays until closed on desktop', () => {
    setLayout(false);
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    renderError(onDismiss);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
