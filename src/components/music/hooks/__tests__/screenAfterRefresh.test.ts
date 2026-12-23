import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMusicNavigation } from '../useMusicNavigation';

let openedBy: 'navigate' | 'reload';

beforeEach(() => {
  vi.useFakeTimers();
  openedBy = 'navigate';
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(() => [{ type: openedBy } as unknown as PerformanceEntry]);
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const open = (address?: string) => {
  if (address) window.history.replaceState(null, '', address);
  return renderHook(() => useMusicNavigation());
};
const settle = () => act(() => vi.advanceTimersByTime(400));
const search = () => window.location.search;
/** The browser keeps the address, history.state and the tab's memory. Everything else starts again. */
const refresh = (app: ReturnType<typeof open>) => {
  settle();
  app.unmount();
  openedBy = 'reload';
  return renderHook(() => useMusicNavigation());
};

describe('the address names the screen', () => {
  it('for a tab, a detail screen and a search', () => {
    const app = open();
    act(() => app.result.current.navigate('mix'));
    settle();
    expect(search()).toBe('?screen=mix');
    act(() => app.result.current.openPlaylist('abc'));
    settle();
    expect(search()).toBe('?screen=mix&playlist=abc');
    act(() => app.result.current.handleSearchChange('karma police'));
    settle();
    expect(search()).toBe('?search=karma+police');
    act(() => app.result.current.navigate('home'));
    settle();
    expect(search()).toBe('');
  });

  it('and other parts of the address stay', () => {
    const app = open('/?view=widget');
    act(() => app.result.current.navigate('library'));
    settle();
    expect(search()).toBe('?view=widget&screen=library');
  });

  it.each([
    ['/?screen=memories', { activeTab: 'memories', highlightedTab: 'memories', canGoBack: false }],
    ['/?playlist=abc', { activeTab: 'playlists', highlightedTab: 'home', selectedPlaylistId: 'abc', canGoBack: true }],
    ['/?screen=vibes&vibe=late-night', { activeTab: 'vibes', selectedVibeId: 'late-night', canGoBack: true }],
    ['/?screen=recent&artist=x1', { activeTab: 'artist', highlightedTab: 'recent', selectedArtistId: 'x1' }],
    ['/?search=hello', { activeTab: 'search', globalSearch: 'hello' }],
    ['/?screen=nowhere', { activeTab: 'home', canGoBack: false }],
    ['/?playlist=..%2F..%2Fme', { activeTab: 'home', selectedPlaylistId: null }],
  ])('%s opens that screen', (address, screen) => {
    expect(open(address).result.current).toMatchObject(screen);
  });

  it('Back from a linked screen goes to its tab', () => {
    const app = open('/?screen=mix&album=a1');
    act(() => app.result.current.goBack());
    settle();
    expect(app.result.current).toMatchObject({ activeTab: 'mix', canGoBack: false });
    expect(search()).toBe('?screen=mix');
  });
});

describe('a refresh', () => {
  it('keeps the screen, and every step back from it', () => {
    let app = open();
    act(() => app.result.current.navigate('library'));
    act(() => app.result.current.openArtist('artist1'));
    act(() => app.result.current.openAlbum('album1'));
    const albumState = window.history.state;

    app = refresh(app);
    expect(app.result.current).toMatchObject({ activeTab: 'album', selectedAlbumId: 'album1', activeStackLength: 3 });

    const back = (seq: number) =>
      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate', { state: { mwNavSeq: seq } }));
        vi.advanceTimersByTime(10);
      });
    back(albumState.mwNavSeq - 1);
    expect(app.result.current).toMatchObject({ activeTab: 'artist', selectedArtistId: 'artist1' });
    back(0);
    expect(app.result.current).toMatchObject({ activeTab: 'library', canGoBack: false });
  });

  it('keeps the search text', () => {
    const app = open();
    act(() => app.result.current.handleSearchChange('radiohead'));
    expect(refresh(app).result.current).toMatchObject({ activeTab: 'search', globalSearch: 'radiohead' });
  });

  it('uses the address when the memory of the tab belongs to another history entry', () => {
    const app = open();
    act(() => app.result.current.openPlaylist('abc'));
    settle();
    app.unmount();
    window.history.replaceState(null, '', '/?screen=mix');
    openedBy = 'reload';
    expect(renderHook(() => useMusicNavigation()).result.current).toMatchObject({ activeTab: 'mix', canGoBack: false });
  });
});

it('a new visit to the plain address starts on Home, whatever the tab had open before', () => {
  const app = open();
  act(() => app.result.current.navigate('mix'));
  settle();
  app.unmount();
  expect(open('/').result.current.activeTab).toBe('home');
});
