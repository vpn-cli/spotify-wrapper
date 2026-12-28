import { expect, test, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

/**
 * Spotify's player gives up on a weak network, and the music stops. Here a stand-in of the player does the same as
 * the real one: sign-ins that fail, no "ready", no sound. The page must connect it again and go on with the song.
 */

const cover = '/soundscape_ref/finalui.png';
const track = (id: string, name: string) => ({
  id, name, uri: `spotify:track:${id}`, duration_ms: 200_000,
  artists: [{ id: 'x', name: 'Singer', uri: 'spotify:artist:x' }],
  album: { id: 'y', name: 'Record', uri: 'spotify:album:y', images: [{ url: cover, width: 640, height: 640 }] },
});
const first = track('first', 'First song');
const second = track('second', 'Second song');

interface Lab {
  connects: number;
  answers: boolean;
  say(name: string, event: unknown): void;
  report(change: object): void;
}
type LabWindow = Window & { lab: Lab };

async function open(page: Page, queue = [first, second]) {
  await setupMockE2ERoutes(page);
  await page.clock.install();
  await page.addInitScript(([first, second, queue]) => {
    type Listener = (event: unknown) => void;
    const lab = {
      on: {} as Record<string, Listener[]>, connects: 0, answers: true,
      say(name: string, event: unknown) { this.on[name]?.forEach((listener) => listener(event)); },
      report(change: object) {
        this.say('player_state_changed', {
          position: 0, duration: 200_000, paused: false, shuffle: false, repeat_mode: 0,
          track_window: { current_track: first, previous_tracks: [], next_tracks: [second] }, ...change,
        });
      },
    };
    Object.assign(window, {
      lab,
      Spotify: { Player: class {
        addListener(name: string, listener: Listener) { (lab.on[name] ??= []).push(listener); return true; }
        removeListener() {}
        async connect() {
          lab.connects += 1;
          if (lab.answers) setTimeout(() => lab.say('ready', { device_id: 'this page' }), 20);
          return true;
        }
        disconnect() {}
        async getCurrentState() { return null; }
        async setVolume() {}
        async activateElement() {}
      } },
    });
    localStorage.setItem('kawaii_spotify_player_cache', JSON.stringify({
      state: { currentTrack: first, duration: 200_000, repeatMode: 'off', isShuffle: false, queue: queue.map((track) => ({ track })), queueIndex: 0, queueContextUri: null },
      version: 0,
    }));
  }, [first, second, queue] as const);
  const starts: { uris?: string[]; offset?: { position: number }; position_ms?: number }[] = [];
  await page.route(/\/api\/spotify\/proxy\/me\/player\?/, (route) => route.fulfill({ status: 204 }));
  await page.route(/\/api\/spotify\/proxy\/me\/player\/play/, async (route) => {
    starts.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect.poll(async () => {
    await page.clock.runFor(200);
    return page.evaluate(() => (window as unknown as LabWindow).lab.connects);
  }, { timeout: 60_000 }).toBeGreaterThan(0);
  await page.clock.runFor(500);
  return starts;
}

/** Sound, as the real player tells about it: twice a second. */
const hear = async (page: Page, fromMs: number, seconds: number) => {
  for (let i = 0; i < seconds * 2; i++) {
    await page.evaluate((position) => (window as unknown as LabWindow).lab.say('progress', { position }), fromMs + i * 500);
    await page.clock.runFor(500);
  }
};
const lab = (page: Page, change: string, event: object) =>
  page.evaluate(([change, event]) => {
    const it = (window as unknown as LabWindow).lab;
    if (change === 'report') it.report(event);
    else it.say(change, event);
  }, [change, event] as const);

test('a weak network stops the music: the page connects the player again, and the song goes on', async ({ page }, testInfo) => {
  sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
  const starts = await open(page);
  await lab(page, 'report', { position: 60_000 });
  await hear(page, 60_000, 5);

  await page.evaluate(() => { (window as unknown as LabWindow).lab.answers = false; (window as unknown as LabWindow).lab.connects = 0; });
  await lab(page, 'authentication_error', { message: 'Authentication failed' });
  await hear(page, 65_000, 5); // The song plays on from what is loaded. Then it is silent.
  await page.clock.runFor(35_000);
  expect(await page.evaluate(() => (window as unknown as LabWindow).lab.connects)).toBeGreaterThanOrEqual(2);
  expect(starts).toHaveLength(0);

  await page.evaluate(() => { (window as unknown as LabWindow).lab.answers = true; });
  await page.clock.runFor(60_000);
  await expect.poll(() => starts.length).toBeGreaterThan(0);
  expect(starts[0].uris?.[starts[0].offset!.position]).toBe(first.uri);
  expect(starts[0].position_ms).toBe(69_500);

  await page.goto('/stops');
  await expect(page.getByText('punkrose started the song again.').first()).toBeVisible();
  await expect(page.getByText('The connection to Spotify is back.').first()).toBeVisible();
});

test('a call pauses the music: the page leaves it paused', async ({ page }, testInfo) => {
  sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
  const starts = await open(page);
  await lab(page, 'report', { position: 60_000 });
  await hear(page, 60_000, 5);
  await lab(page, 'report', { position: 65_000, paused: true });
  await lab(page, 'authentication_error', { message: 'Authentication failed' });
  await page.clock.runFor(120_000);
  expect(starts).toHaveLength(0);

  await page.goto('/stops');
  await expect(page.getByText(/^Paused, but not with the button here/)).toBeVisible();
});

test('a single song ends, and the player tells nothing near its end: more music follows', async ({ page }, testInfo) => {
  sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
  const starts = await open(page, [first]);
  let searches = 0;
  await page.route(/\/api\/spotify\/proxy\/search/, (route) => {
    searches += 1;
    // The network is away for the first look at songs that follow.
    if (searches <= 2) return route.abort();
    return route.fulfill({ json: { tracks: { items: ['a', 'b', 'c'].map((id) => track(id, `Similar song ${id}`)) } } });
  });
  // Short, so that the sound runs from the start to the end without a jump, as in the real player.
  const only = { duration: 15_000, track_window: { current_track: first, previous_tracks: [], next_tracks: [] } };
  await lab(page, 'report', { position: 0, ...only });
  await hear(page, 0, 15);
  await lab(page, 'report', { position: 0, paused: true, ...only });
  await expect.poll(async () => {
    await page.clock.runFor(1_000);
    return starts.length;
  }, { intervals: [50], timeout: 15_000 }).toBeGreaterThan(0);
  expect(searches).toBeGreaterThan(2);
  expect(starts[0].uris).toEqual(['a', 'b', 'c'].map((id) => track(id, '').uri));
});
