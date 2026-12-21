import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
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

    const wrapper = screen.getByText('Not Implemented').closest('.absolute') as HTMLElement;
    expect(wrapper).not.toBeNull();
    const classes = wrapper.className.split(/\s+/);
    expect(classes).toContain('w-max');
    expect(classes).toContain('max-w-[calc(100vw-2rem)]');
  });
});
