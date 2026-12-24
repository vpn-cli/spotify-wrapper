import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadSpotifySDK, ownsNoLockScreen } from '../spotifySdkLoader';

vi.mock('@/mocks/spotify/config', () => ({ isSpotifyMockMode: () => false }));

const scripts = () => document.querySelectorAll<HTMLScriptElement>('script[src*="sdk.scdn.co"]');

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  scripts().forEach((script) => script.remove());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('tries again when the player script does not load, without a reload of the page', () => {
  loadSpotifySDK(vi.fn());
  const first = scripts()[0];
  first.onerror!(new Event('error'));
  expect(scripts()).toHaveLength(0);
  vi.advanceTimersByTime(2_000);
  expect(scripts()).toHaveLength(1);
  expect(scripts()[0]).not.toBe(first);
});

it('tries at once, and one time, when the network is back', () => {
  loadSpotifySDK(vi.fn());
  scripts()[0].onerror!(new Event('error'));
  window.dispatchEvent(new Event('online'));
  expect(scripts()).toHaveLength(1);
  vi.advanceTimersByTime(60_000);
  expect(scripts()).toHaveLength(1);
});

it.each([
  ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1', true],
  ['iPhone, from the Home Screen', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', true],
  ['iPhone Chrome', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1', true],
  ['Android Chrome', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', false],
  ['Windows Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', false],
  ['Firefox', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', false],
])("%s: Spotify's frame has the lock screen: %s", (_name, userAgent, expected) => {
  expect(ownsNoLockScreen(userAgent)).toBe(expected);
});
