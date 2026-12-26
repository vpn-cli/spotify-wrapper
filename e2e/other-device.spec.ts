import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

/** A song that plays in the Spotify app, and not in punkrose. Spotify's web player then has no song at all. */

const isDesktop = (name: string) => name === 'desktop';

const song = (id: string, name: string, artist: string) => ({
  id, name, uri: `spotify:track:${id}`, duration_ms: 195_000, artists: [{ id: 'a', name: artist, uri: 'spotify:artist:a' }],
  album: { id: 'b', name: 'Album', uri: 'spotify:album:b', images: [{ url: '/soundscape_ref/finalui.png', width: 640, height: 640 }] },
});
const FIRST = song('there1', 'Song of the Spotify app', 'Somebody');
const SECOND = song('there2', 'The next song over there', 'Somebody else');

/** The Spotify app on the phone, as Spotify's server tells about it. */
function spotifyApp() {
  const app = { item: FIRST, isPlaying: true, startedAt: Date.now() - 60_000, stoppedAt: 60_000, presses: [] as string[] };
  const position = () => (app.isPlaying ? Date.now() - app.startedAt : app.stoppedAt);
  return {
    app,
    position,
    press(path: string) {
      app.presses.push(path);
      if (path === 'next') Object.assign(app, { item: SECOND, startedAt: Date.now(), isPlaying: true });
      if (path === 'pause') Object.assign(app, { stoppedAt: position(), isPlaying: false });
      if (path === 'play') Object.assign(app, { startedAt: Date.now() - app.stoppedAt, isPlaying: true });
    },
    state: () => ({
      device: { id: 'phone', name: 'My phone', is_active: true, type: 'Smartphone' },
      is_playing: app.isPlaying, progress_ms: position(), item: app.item, shuffle_state: false, repeat_state: 'off',
    }),
  };
}

async function openPunkrose(page: Page, there: ReturnType<typeof spotifyApp>) {
  await setupMockE2ERoutes(page);
  // The real web player says that it is ready, and has no song: the phone has it.
  await page.addInitScript(() => {
    class SilentPlayer {
      private on: Record<string, ((event: unknown) => void)[]> = {};
      addListener(name: string, listener: (event: unknown) => void) {
        (this.on[name] ??= []).push(listener);
        return true;
      }
      removeListener() { return true; }
      async connect() {
        setTimeout(() => this.on.ready?.forEach((listener) => listener({ device_id: 'this page' })), 50);
        return true;
      }
      disconnect() {}
      async getCurrentState() { return null; }
      async setVolume() {}
      async activateElement() {}
    }
    Object.assign(window, { Spotify: { Player: SilentPlayer } });
    localStorage.setItem('kawaii_spotify_player_cache', JSON.stringify({
      state: {
        currentTrack: {
          id: 'old', name: 'Yesterday in punkrose', uri: 'spotify:track:old', duration_ms: 180_000, artists: [{ name: 'Old' }],
          album: { name: 'Old', images: [{ url: '/soundscape_ref/finalui.png' }] },
        },
        duration: 180_000, repeatMode: 'off', isShuffle: false, queue: [], queueIndex: -1, queueContextUri: null,
      },
      version: 0,
    }));
  });
  await page.route(/\/api\/spotify\/proxy\/me\/player(\?|\/(next|previous|pause|play|seek))/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/me/player')[1].slice(1);
    if (request.method() === 'GET') return route.fulfill({ json: there.state() });
    there.press(path);
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/spotify/proxy/me/player/queue*', (route) =>
    route.fulfill({ json: { currently_playing: there.app.item, queue: there.app.item === FIRST ? [SECOND] : [] } }));
  await page.goto('/');
}

const player = (page: Page, desktop: boolean) =>
  desktop ? page.locator('.mw-now-playing-panel') : page.locator('[data-testid="mobile-mini-player"]');

test.describe('A song that plays in the Spotify app', () => {
  test('punkrose opens with that song, and its buttons work on it', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    const desktop = isDesktop(testInfo.project.name);
    const there = spotifyApp();
    await openPunkrose(page, there);
    const shown = player(page, desktop);
    await expect(shown.getByText(FIRST.name).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Yesterday in punkrose')).toHaveCount(0);

    await shown.getByRole('button', { name: 'Pause', exact: true }).first().click({ force: true }); // the button pulses while the song plays
    await expect(shown.getByRole('button', { name: /^(Play|Resume)$/ }).first()).toBeVisible();
    await expect.poll(() => there.app.presses).toEqual(['pause']);
    // The next looks at Spotify say the same.
    await page.waitForTimeout(1_500);
    await shown.getByRole('button', { name: /^(Play|Resume)$/ }).first().click({ force: true }); // the button pulses while the song plays
    await expect(shown.getByRole('button', { name: 'Pause', exact: true }).first()).toBeVisible();
    await expect.poll(() => there.app.presses).toEqual(['pause', 'play']);
  });

  test('a return from the Spotify app shows the song that was started there', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    const there = spotifyApp();
    await openPunkrose(page, there);
    const shown = player(page, isDesktop(testInfo.project.name));
    await expect(shown.getByText(FIRST.name).first()).toBeVisible({ timeout: 20_000 });
    there.press('next');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(shown.getByText(SECOND.name).first()).toBeVisible({ timeout: 5_000 });
  });
});
