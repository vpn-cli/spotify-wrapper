import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSpotifySession } from '@/hooks/useSpotify';
import { useRecoveryStatus } from '@/components/music/hooks/useRecoveryStatus';
import { PlayerOverlays } from '@/components/music/layout/PlayerOverlays';
import { onLoginRequired, onSessionRecovered } from '@/lib/spotifyClient';

vi.mock('@/lib/audio', () => ({
  sfx: { select: vi.fn() },
}));

vi.mock('@/providers/SpotifyPlayerProvider', () => ({
  useSpotifyPlayer: () => ({
    deviceIdRef: { current: null },
  }),
}));

function SessionOverlayHarness() {
  const { data: sessionData, isPending: isSessionPending, isError: sessionError } = useSpotifySession();
  const token = sessionData?.accessToken || null;
  const {
    isReconnecting,
    recoveryError,
    handleDismissRecoveryError,
    isSessionExpired,
  } = useRecoveryStatus({ sessionError: Boolean(sessionError) });

  return (
    <div>
      <div data-testid="app-shell">Music World Shell</div>
      <PlayerOverlays
        isReconnecting={isReconnecting}
        recoveryError={recoveryError}
        onDismissRecoveryError={handleDismissRecoveryError}
        isSessionExpired={isSessionExpired}
        isSessionPending={Boolean(isSessionPending)}
        token={token}
      />
    </div>
  );
}

function renderWithQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionOverlayHarness />
    </QueryClientProvider>
  );
}

describe('Session overlay states (checking, signed out, expired)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    onLoginRequired(null);
    onSessionRecovered(null);
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('checking: shows normal shell without Connect Spotify or SESSION EXPIRED while /api/spotify/session is pending', async () => {
    let resolveFetch!: (value: unknown) => void;
    const pendingFetch = new Promise((resolve) => {
      resolveFetch = resolve;
    });
    (global.fetch as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce(pendingFetch);

    renderWithQueryClient();

    expect(screen.getByTestId('app-shell')).toBeDefined();
    expect(screen.queryByText('Connect Spotify')).toBeNull();
    expect(screen.queryByText('SESSION EXPIRED')).toBeNull();

    // Clean up in-flight singleton promise before next test
    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({ accessToken: 'resolved-after-check', expiresAt: Date.now() + 60_000 }),
    });
    await waitFor(() => {
      expect(screen.queryByText('Connect Spotify')).toBeNull();
    });
  });

  it('signed out: shows Connect Spotify (not SESSION EXPIRED) when /api/spotify/session returns 401 "No active session"', async () => {
    (global.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: 'No active session' }),
    });

    renderWithQueryClient();

    await waitFor(() => {
      expect(screen.getByText('Connect Spotify')).toBeDefined();
    });
    expect(screen.queryByText('SESSION EXPIRED')).toBeNull();
  });

  it('expired: shows SESSION EXPIRED (not Connect Spotify) when /api/spotify/session returns 401 "Session expired"', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'Session expired' }),
    });

    renderWithQueryClient();

    await waitFor(
      () => {
        expect(screen.getByText('SESSION EXPIRED')).toBeDefined();
      },
      { timeout: 3000 }
    );
    expect(screen.queryByText('Connect Spotify')).toBeNull();
    errorSpy.mockRestore();
  });
});
