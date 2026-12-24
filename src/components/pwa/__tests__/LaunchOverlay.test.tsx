import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LaunchScript } from '../LaunchOverlay';

const root = document.documentElement;
const launch = () => root.getAttribute('data-launch');

/** Runs the inline script of <head>, as the browser does while it reads the page. */
function startApp({ installed = true, loaded = false } = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: installed && /standalone/.test(query), media: query }) as MediaQueryList);
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(loaded ? 'complete' : 'loading');
  const holder = document.createElement('div');
  holder.innerHTML = renderToStaticMarkup(<LaunchScript />);
  new Function(holder.querySelector('script')!.textContent!)();
}
/** HydrationMarker does this when the app's code runs. The script hears it one turn later. */
async function appIsReady() {
  root.setAttribute('data-hydrated', 'true');
  await vi.advanceTimersByTimeAsync(0);
}

describe('the loading screen of the installed app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    root.removeAttribute('data-hydrated');
    root.removeAttribute('data-launch');
  });
  afterEach(async () => {
    // Every start of this test leaves, so none of them still listens in the next test.
    await vi.advanceTimersByTimeAsync(1000);
    await appIsReady();
    await vi.advanceTimersByTimeAsync(6000);
    vi.useRealTimers();
    vi.restoreAllMocks();
    root.removeAttribute('data-hydrated');
    root.removeAttribute('data-launch');
  });

  it('does not show in a browser tab, and shows once for each start', () => {
    startApp({ installed: false });
    expect(launch()).toBeNull();
    startApp();
    expect(launch()).toBe('1');
    root.removeAttribute('data-launch');
    startApp();
    expect(launch()).toBeNull();
  });

  it('a fast app: it plays its 0.8 s, then leaves', async () => {
    startApp();
    await appIsReady();
    await vi.advanceTimersByTimeAsync(790);
    expect(launch()).toBe('1');
    await vi.advanceTimersByTimeAsync(20);
    expect(launch()).toBe('out');
    await vi.advanceTimersByTimeAsync(460);
    expect(launch()).toBeNull();
  });

  it('a slow app: it stays until the app is ready, so no empty page shows', async () => {
    startApp();
    await vi.advanceTimersByTimeAsync(3000);
    expect(launch()).toBe('1');
    await appIsReady();
    expect(launch()).toBe('out');
  });

  it('an app that never comes: it is gone 5 s after the page has loaded', async () => {
    startApp({ loaded: true });
    await vi.advanceTimersByTimeAsync(4400);
    expect(launch()).toBe('1');
    await vi.advanceTimersByTimeAsync(600);
    expect(launch()).toBeNull();
  });
});
