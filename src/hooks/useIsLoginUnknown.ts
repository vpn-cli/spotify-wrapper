import { getLastSessionFailureReason } from '@/lib/spotifyClient';
import { useSpotifySession } from './useSpotify';

/** No answer yet about the login, because of the network. That is not the same as logged out. */
export function useIsLoginUnknown(): boolean {
  // dataUpdatedAt: when "no network" becomes "logged out", data stays null, and only this field draws the page again.
  const { data, dataUpdatedAt, isError } = useSpotifySession();
  return !isError && data === null && dataUpdatedAt >= 0 && getLastSessionFailureReason() === 'unavailable';
}
