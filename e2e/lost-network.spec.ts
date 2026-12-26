import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

/**
 * Vipin, 25 Dec 2026, on his phone: the connection went away and came back, the new song played, and the screen
 * still showed the old song, paused. Spotify's player (1.10.0) reports no change while it signs in again, and
 * getCurrentState() then keeps the old song. Only `progress` follows the sound. This player does the same.
 */
async function openWithSilentPlayer(page: Page) {
  await setupMockE2ERoutes(page);
  await page.clock.install();
  await page.addInitScript(() => {
    const song = (n: number, name: string, duration_ms: number) => ({
      id: `track_mock_${n}`, name, uri: `spotify:track:track_mock_${n}`, duration_ms,
      artists: [{ name: 'Radiohead', uri: 'spotify:artist:artist_mock_1' }],
      album: { name: 'OK Computer', uri: 'spotify:album:album_mock_1', images: [{ url: '/soundscape_ref/finalui.png' }] },
    });
    const listeners: Record<string, ((data: unknown) => void)[]> = {};
    const emit = (event: string, data: unknown) => (listeners[event] ?? []).forEach((listener) => listener(data));
    let track = song(1, 'Karma Police', 261_000);
    let paused = false;
    let start = performance.now() - 100_000;
    let isSignedIn = true;
    const position = () => Math.round(performance.now() - start);
    const now = (at = position()) => ({
      paused, position: at, duration: track.duration_ms, shuffle: false, repeat_mode: 0,
      track_window: { current_track: track, previous_tracks: [], next_tracks: [] },
    });
    let reported = now();
    const report = (at?: number) => {
      if (!isSignedIn) return;
      reported = now(at);
      emit('player_state_changed', reported);
    };
    setInterval(() => !paused && emit('progress', { position: position() }), 500);

    const lostNetwork = {
      seeks: 0,
      goesAway() {
        paused = true;
        report(260_000);
      },
      comesBack() {
        isSignedIn = false;
        track = song(2, 'No Surprises', 228_000);
        paused = false;
        start = performance.now();
        setTimeout(() => {
          isSignedIn = true;
          emit('ready', { device_id: 'device' });
        }, 1200);
      },
    };
    class Player {
      addListener(event: string, listener: (data: unknown) => void) {
        (listeners[event] ??= []).push(listener);
        return true;
      }
      removeListener() { return true; }
      async connect() {
        setTimeout(() => { emit('ready', { device_id: 'device' }); report(); }, 50);
        return true;
      }
      disconnect() {}
      async getCurrentState() { return reported; }
      async getVolume() { return 1; }
      async setVolume() {}
      async activateElement() {}
      async seek() {
        lostNetwork.seeks += 1;
        report(0);
      }
    }
    Object.assign(window, { Spotify: { Player }, lostNetwork });
  });
  await page.goto('/');
  await expect(page.getByText('Recently Played').first()).toBeVisible({ timeout: 15_000 });
}

const network = (page: Page, change: 'goesAway' | 'comesBack') =>
  page.evaluate((name) => (window as unknown as { lostNetwork: Record<string, () => void> }).lostNetwork[name](), change);
const seeks = (page: Page) =>
  page.evaluate(() => (window as unknown as { lostNetwork: { seeks: number } }).lostNetwork.seeks);

test('PR-46 after a lost network the screen shows the song that plays @phone-review', async ({ page }, testInfo) => {
  sameElsewhere(testInfo, 'iphone-reduced');
  await openWithSilentPlayer(page);
  const player = testInfo.project.name === 'desktop'
    ? page.locator('.mw-now-playing-panel')
    : page.locator('[data-testid="mobile-mini-player"]');
  await expect(player).toContainText('Karma Police');
  await expect(player.getByRole('button', { name: 'Pause' }).first()).toBeVisible();

  await network(page, 'goesAway');
  await expect(player.getByRole('button', { name: 'Play', exact: true }).first()).toBeVisible();
  await network(page, 'comesBack');

  await expect(player, 'the song that plays').toContainText('No Surprises', { timeout: 6_000 });
  await expect(player.getByRole('button', { name: 'Pause' }).first(), 'and it is not paused').toBeVisible();
  // The new song then plays on without another seek: each one is a tiny jump in the sound.
  const count = await seeks(page);
  await page.clock.runFor(3_000);
  expect(await seeks(page)).toBe(count);
  expect(count).toBeLessThanOrEqual(2);
});
