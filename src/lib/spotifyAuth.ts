import { disconnectSpotifyPlayer } from '@/providers/SpotifyPlayerProvider';

export function redirectToSpotifyAuth() {
  window.localStorage.setItem('spotify_auth_return', 'true');
  window.location.href = '/api/spotify/login';
}

export async function logoutSpotify() {
  try {
    disconnectSpotifyPlayer();
  } catch (e) {
    console.warn('Error disconnecting player on logout:', e);
  }
  await fetch('/api/spotify/logout', { method: 'POST' });
  if (typeof window !== 'undefined') {
    window.location.href = '/';
  }
}
