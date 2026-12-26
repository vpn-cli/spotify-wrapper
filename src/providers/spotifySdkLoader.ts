import { isSpotifyMockMode } from '@/mocks/spotify/config';

/**
 * Loads the Spotify Web Playback SDK.
 * In mock mode: do NOT load the SDK script from sdk.scdn.co.
 * Instead, injects the stub player that simulates playback.
 */
export function loadSpotifySDK(onReady: () => void): void {
  if (typeof window === 'undefined') return;

  if (window.Spotify) {
    onReady();
    return;
  }

  if (isSpotifyMockMode()) {
    import('@/mocks/spotify/stubPlayer').then(({ MockSpotifyPlayer }) => {
      window.Spotify = { Player: MockSpotifyPlayer };
      onReady();
    });
    return;
  }

  window.onSpotifyWebPlaybackSDKReady = onReady;
  addScript(0);
}

/** Brings the script early, while the page still asks which account this is. It creates no player. */
export function preloadSpotifySDK(): void {
  if (window.Spotify || isSpotifyMockMode()) return;
  window.onSpotifyWebPlaybackSDKReady ??= () => {}; // The script calls it as soon as it is there.
  addScript(0);
}

const SDK_URL = 'https://sdk.scdn.co/spotify-player.js';
/** The waits before a new try. The last one repeats, and a network that comes back ends the wait. */
const RETRY_WAITS_MS = [2_000, 5_000, 15_000, 60_000];

/** Without a new try, one lost request would mean no player until the person reloads the page. */
function addScript(failures: number): void {
  if (window.Spotify || document.querySelector(`script[src="${SDK_URL}"]`)) return;
  const script = document.createElement('script');
  script.src = SDK_URL;
  script.async = true;
  script.onerror = () => {
    script.remove();
    const wait = RETRY_WAITS_MS[Math.min(failures, RETRY_WAITS_MS.length - 1)];
    console.warn(`[Spotify SDK] The player script did not load. Next try in ${wait / 1000} s, or when the network is back.`);
    const tryAgain = () => {
      clearTimeout(timer);
      window.removeEventListener('online', tryAgain);
      addScript(failures + 1);
    };
    const timer = setTimeout(tryAgain, wait);
    window.addEventListener('online', tryAgain);
  };
  document.body.appendChild(script);
}

/**
 * True for Safari, and for every browser on an iPhone or iPad. There the lock screen follows the page part
 * that holds the sound, and that is Spotify's frame, not this page (WebKit, MediaElementSession::mediaSession).
 */
export function ownsNoLockScreen(userAgent: string): boolean {
  return /AppleWebKit\//.test(userAgent) && !/Chrome\/|Chromium\/|Android/.test(userAgent);
}
