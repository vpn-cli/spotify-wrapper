import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { redirectToSpotifyAuth, logoutSpotify } from '../spotifyAuth';

describe('spotifyAuth utils', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    // Mock window.location
    delete (window as any).location;
    window.location = {
      ...originalLocation,
      href: '',
    } as any;
  });

  afterEach(() => {
    window.location = originalLocation as any;
  });

  it('redirectToSpotifyAuth should set location.href to /api/spotify/login', () => {
    redirectToSpotifyAuth();
    expect(window.location.href).toBe('/api/spotify/login');
  });

  it('logoutSpotify should set location.href to /', async () => {
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
    
    await logoutSpotify();
    expect(window.location.href).toBe('/');
    
    global.fetch = originalFetch;
  });
});
