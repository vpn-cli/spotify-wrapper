import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useMusicNavigation } from '../useMusicNavigation';

describe('useMusicNavigation', () => {
  it('initializes with default states', () => {
    const { result } = renderHook(() => useMusicNavigation());

    expect(result.current.activeTab).toBe('home');
    expect(result.current.highlightedTab).toBe('home');
    expect(result.current.selectedPlaylistId).toBeNull();
    expect(result.current.selectedAlbumId).toBeNull();
    expect(result.current.selectedArtistId).toBeNull();
    expect(result.current.selectedVibeId).toBeNull();
    expect(result.current.globalSearch).toBe('');
    expect(result.current.canGoBack).toBe(false);
  });

  it('notifies onNavigate on view transitions and updates state', () => {
    const onNavigate = vi.fn();
    const { result } = renderHook(() => useMusicNavigation({ onNavigate }));

    act(() => {
      result.current.navigate('mix');
    });
    expect(result.current.activeTab).toBe('mix');
    expect(result.current.highlightedTab).toBe('mix');
    expect(onNavigate).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.openPlaylist('pl-123');
    });
    expect(result.current.selectedPlaylistId).toBe('pl-123');
    expect(result.current.activeTab).toBe('playlists');
    expect(result.current.highlightedTab).toBe('mix');
    expect(onNavigate).toHaveBeenCalledTimes(2);

    act(() => {
      result.current.openAlbum('alb-456');
    });
    expect(result.current.selectedAlbumId).toBe('alb-456');
    expect(result.current.activeTab).toBe('album');
    expect(onNavigate).toHaveBeenCalledTimes(3);

    act(() => {
      result.current.openArtist('art-789');
    });
    expect(result.current.selectedArtistId).toBe('art-789');
    expect(result.current.activeTab).toBe('artist');
    expect(onNavigate).toHaveBeenCalledTimes(4);

    act(() => {
      result.current.handleSearchChange('lofi');
    });
    expect(result.current.globalSearch).toBe('lofi');
    expect(result.current.activeTab).toBe('search');
    expect(result.current.highlightedTab).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(5);
  });

  it('does NOT notify onNavigate on handleClearSearch', () => {
    const onNavigate = vi.fn();
    const { result } = renderHook(() => useMusicNavigation({ onNavigate }));

    act(() => {
      result.current.handleSearchChange('ambient');
    });
    expect(onNavigate).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handleClearSearch();
    });
    expect(result.current.globalSearch).toBe('');
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('opening a view and going back restores the previous view and its scroll position', () => {
    const scrollEl = document.createElement('div');
    scrollEl.scrollTop = 340;
    const scrollContainerRef = { current: scrollEl };
    const cardEl = document.createElement('button');

    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: false })
    );

    act(() => {
      result.current.openPlaylist('pl-1', cardEl);
    });
    expect(result.current.activeTab).toBe('playlists');
    expect(result.current.selectedPlaylistId).toBe('pl-1');
    expect(result.current.highlightedTab).toBe('home');
    expect(result.current.currentSourceElement).toBe(cardEl);
    expect(scrollEl.scrollTop).toBe(0);

    // Scroll inside playlist detail, then go back
    scrollEl.scrollTop = 180;
    act(() => {
      result.current.handleBackFromPlaylist();
    });
    expect(result.current.activeTab).toBe('home');
    expect(result.current.selectedPlaylistId).toBeNull();
    expect(scrollEl.scrollTop).toBe(340);
  });

  it('supports skipTransition option for navigations started inside overlays', () => {
    const { result } = renderHook(() => useMusicNavigation({ enableHistory: false }));

    act(() => {
      result.current.openArtist('art-overlay', null, { skipTransition: true });
    });
    expect(result.current.activeTab).toBe('artist');
    expect(result.current.selectedArtistId).toBe('art-overlay');
    expect(result.current.skipTransition).toBe(true);

    act(() => {
      result.current.openAlbum('alb-overlay', null, { skipTransition: true });
    });
    expect(result.current.activeTab).toBe('album');
    expect(result.current.selectedAlbumId).toBe('alb-overlay');
    expect(result.current.skipTransition).toBe(true);
  });

  it('switching tabs keeps each tab state and scroll position', () => {
    const scrollEl = document.createElement('div');
    const scrollContainerRef = { current: scrollEl };

    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: false })
    );

    scrollEl.scrollTop = 210;
    act(() => {
      result.current.openPlaylist('pl-home');
    });
    scrollEl.scrollTop = 95;

    act(() => {
      result.current.navigate('mix');
    });
    expect(result.current.activeTab).toBe('mix');
    expect(result.current.highlightedTab).toBe('mix');
    expect(scrollEl.scrollTop).toBe(0);

    scrollEl.scrollTop = 420;
    act(() => {
      result.current.navigate('home');
    });
    expect(result.current.activeTab).toBe('playlists');
    expect(result.current.selectedPlaylistId).toBe('pl-home');
    expect(result.current.highlightedTab).toBe('home');
    expect(scrollEl.scrollTop).toBe(95);

    act(() => {
      result.current.navigate('mix');
    });
    expect(result.current.activeTab).toBe('mix');
    expect(scrollEl.scrollTop).toBe(420);
  });

  it('tapping the active tab again resets it to its root view scrolled to the top', () => {
    const scrollEl = document.createElement('div');
    const scrollContainerRef = { current: scrollEl };

    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: false })
    );

    scrollEl.scrollTop = 150;
    act(() => {
      result.current.openPlaylist('pl-from-home');
    });
    scrollEl.scrollTop = 260;

    expect(result.current.activeTab).toBe('playlists');
    expect(result.current.highlightedTab).toBe('home');

    // Tapping 'home' again while already in home's stack resets to home root at scrollTop 0
    act(() => {
      result.current.navigate('home');
    });
    expect(result.current.activeTab).toBe('home');
    expect(result.current.selectedPlaylistId).toBeNull();
    expect(result.current.highlightedTab).toBe('home');
    expect(result.current.canGoBack).toBe(false);
    expect(scrollEl.scrollTop).toBe(0);
  });

  it('back from an artist opened in Mix returns to Mix', () => {
    const scrollEl = document.createElement('div');
    const scrollContainerRef = { current: scrollEl };

    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: false })
    );

    act(() => {
      result.current.navigate('mix');
    });
    scrollEl.scrollTop = 512;

    act(() => {
      result.current.openArtist('art-mix');
    });
    expect(result.current.activeTab).toBe('artist');
    expect(result.current.selectedArtistId).toBe('art-mix');
    expect(result.current.highlightedTab).toBe('mix');
    expect(scrollEl.scrollTop).toBe(0);

    // Drill deeper into an album from that artist
    scrollEl.scrollTop = 128;
    act(() => {
      result.current.openAlbum('alb-mix');
    });
    expect(result.current.activeTab).toBe('album');
    expect(result.current.highlightedTab).toBe('mix');
    expect(scrollEl.scrollTop).toBe(0);

    act(() => {
      result.current.handleBackFromAlbum();
    });
    expect(result.current.activeTab).toBe('artist');
    expect(result.current.selectedArtistId).toBe('art-mix');
    expect(scrollEl.scrollTop).toBe(128);

    act(() => {
      result.current.handleBackFromArtist();
    });
    expect(result.current.activeTab).toBe('mix');
    expect(result.current.selectedArtistId).toBeNull();
    expect(result.current.highlightedTab).toBe('mix');
    expect(scrollEl.scrollTop).toBe(512);
  });

  it('manages vibe detail on the same stack and highlights nothing during search', () => {
    const scrollEl = document.createElement('div');
    const scrollContainerRef = { current: scrollEl };
    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: false })
    );

    act(() => {
      result.current.navigate('vibes');
    });
    scrollEl.scrollTop = 90;
    act(() => {
      result.current.openVibe('indie rock');
    });
    expect(result.current.activeTab).toBe('vibes');
    expect(result.current.selectedVibeId).toBe('indie rock');
    expect(result.current.highlightedTab).toBe('vibes');
    expect(scrollEl.scrollTop).toBe(0);

    act(() => {
      result.current.handleBackFromVibe();
    });
    expect(result.current.selectedVibeId).toBeNull();
    expect(scrollEl.scrollTop).toBe(90);

    act(() => {
      result.current.handleSearchChange('radiohead');
    });
    expect(result.current.activeTab).toBe('search');
    expect(result.current.highlightedTab).toBeNull();

    act(() => {
      result.current.openAlbum('alb-search');
    });
    expect(result.current.highlightedTab).toBeNull();

    act(() => {
      result.current.handleBackFromAlbum();
    });
    expect(result.current.activeTab).toBe('search');
    expect(result.current.highlightedTab).toBeNull();
  });

  it('maintains stable callback references even when onNavigate changes', () => {
    let cb = vi.fn();
    const { result, rerender } = renderHook(
      ({ onNav }) => useMusicNavigation({ onNavigate: onNav }),
      { initialProps: { onNav: cb } }
    );

    const firstNavigate = result.current.navigate;
    const firstOpenPlaylist = result.current.openPlaylist;
    const firstHandleBack = result.current.handleBackFromPlaylist;

    cb = vi.fn();
    rerender({ onNav: cb });

    expect(result.current.navigate).toBe(firstNavigate);
    expect(result.current.openPlaylist).toBe(firstOpenPlaylist);
    expect(result.current.handleBackFromPlaylist).toBe(firstHandleBack);

    act(() => {
      result.current.navigate('vibes');
    });
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('syncs forward navigation with browser history and pops on popstate / history.back()', () => {
    const scrollEl = document.createElement('div');
    scrollEl.scrollTop = 275;
    const scrollContainerRef = { current: scrollEl };

    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: { mwNavSeq: 0 } }));
    });

    const { result } = renderHook(() =>
      useMusicNavigation({ scrollContainerRef, enableHistory: true })
    );

    act(() => {
      result.current.openArtist('art-1');
    });
    expect(pushStateSpy).toHaveBeenCalledTimes(1);
    expect(result.current.activeTab).toBe('artist');
    expect(scrollEl.scrollTop).toBe(0);

    act(() => {
      result.current.handleBackFromArtist();
    });
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(result.current.activeTab).toBe('home');
    expect(scrollEl.scrollTop).toBe(275);
    expect(result.current.skipTransition).toBe(false);

    pushStateSpy.mockRestore();
    backSpy.mockRestore();
  });

  it('goes back after a page refresh, when the browser still holds the old history number', () => {
    // A refresh keeps history.state but starts the app from the beginning.
    window.history.replaceState({ mwNavSeq: 7, mwNavRoot: 'home' }, '');
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const { result } = renderHook(() => useMusicNavigation());

    act(() => {
      result.current.openAlbum('alb-after-refresh');
    });
    expect(result.current.activeTab).toBe('album');
    expect((pushSpy.mock.calls[0][0] as { mwNavSeq: number }).mwNavSeq).toBe(8);

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: { mwNavSeq: 7, mwNavRoot: 'home' } }));
    });
    expect(result.current.activeTab).toBe('home');

    pushSpy.mockRestore();
    window.history.replaceState(null, '');
  });

  it('sets skipTransition when popstate reports hasUAVisualTransition', () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const { result } = renderHook(() =>
      useMusicNavigation({ enableHistory: true })
    );

    act(() => {
      result.current.openAlbum('alb-ua');
    });
    expect(result.current.activeTab).toBe('album');

    act(() => {
      const ev = new PopStateEvent('popstate', { state: { mwNavSeq: 0 } }) as PopStateEvent & {
        hasUAVisualTransition?: boolean;
      };
      ev.hasUAVisualTransition = true;
      window.dispatchEvent(ev);
    });
    expect(result.current.activeTab).toBe('home');
    expect(result.current.skipTransition).toBe(true);

    act(() => {
      result.current.navigate('mix');
    });
    expect(result.current.skipTransition).toBe(true);

    act(() => {
      result.current.openAlbum('alb-next');
    });
    expect(result.current.skipTransition).toBe(false);

    pushStateSpy.mockRestore();
  });

  it('commits latest tab tap with skipTransition=true when a view transition is active', () => {
    const { result } = renderHook(() =>
      useMusicNavigation({ enableHistory: false })
    );

    Object.defineProperty(document, 'activeViewTransition', {
      configurable: true,
      value: {},
    });

    try {
      act(() => {
        result.current.navigate('memories');
        result.current.navigate('playlists');
        result.current.navigate('mix');
      });
      expect(result.current.activeTab).toBe('mix');
      expect(result.current.skipTransition).toBe(true);
    } finally {
      delete (document as Document & { activeViewTransition?: unknown }).activeViewTransition;
    }
  });

  it('records the tab switch direction for the tab slide, and 0 for every other move', () => {
    const { result } = renderHook(() => useMusicNavigation({ enableHistory: false }));
    expect(result.current.tabDirection).toBe(0);

    act(() => result.current.navigate('mix'));
    expect(result.current.tabDirection).toBe(1); // Home -> Mix: to the right

    act(() => result.current.navigate('playlists'));
    expect(result.current.tabDirection).toBe(-1); // Mix -> Playlists: to the left

    act(() => result.current.navigate('recent'));
    expect(result.current.tabDirection).toBe(1); // a More tile sits after Memories

    act(() => result.current.navigate('recent'));
    expect(result.current.tabDirection).toBe(0); // the same tab again

    act(() => result.current.navigate('home'));
    act(() => result.current.openPlaylist('pl-1'));
    expect(result.current.tabDirection).toBe(0); // a detail page uses the view transition, not the tab slide
  });

  describe('on a phone layout', () => {
    const phoneMatchMedia = (query: string) => ({
      matches: query === '(max-width: 1023.98px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });

    it('applies a popstate Back one task later, so React can run its view transition', () => {
      vi.useFakeTimers();
      const original = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation(phoneMatchMedia) as unknown as typeof window.matchMedia;
      const pushStateSpy = vi.spyOn(window.history, 'pushState');
      try {
        const { result } = renderHook(() => useMusicNavigation({ enableHistory: true }));
        act(() => result.current.openArtist('art-1'));
        expect(result.current.activeTab).toBe('artist');

        act(() => {
          window.dispatchEvent(new PopStateEvent('popstate', { state: { mwNavSeq: 0 } }));
        });
        // React would finish a transition inside the popstate event at once, without a view transition.
        expect(result.current.activeTab).toBe('artist');

        act(() => {
          vi.runAllTimers();
        });
        expect(result.current.activeTab).toBe('home');
        expect(result.current.skipTransition).toBe(false);
      } finally {
        pushStateSpy.mockRestore();
        window.matchMedia = original;
        vi.useRealTimers();
      }
    });

    it('still applies a Back with a browser swipe animation at once, without our transition', () => {
      const original = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation(phoneMatchMedia) as unknown as typeof window.matchMedia;
      const pushStateSpy = vi.spyOn(window.history, 'pushState');
      try {
        const { result } = renderHook(() => useMusicNavigation({ enableHistory: true }));
        act(() => result.current.openAlbum('alb-1'));
        act(() => {
          const ev = new PopStateEvent('popstate', { state: { mwNavSeq: 0 } }) as PopStateEvent & {
            hasUAVisualTransition?: boolean;
          };
          ev.hasUAVisualTransition = true;
          window.dispatchEvent(ev);
        });
        expect(result.current.activeTab).toBe('home');
        expect(result.current.skipTransition).toBe(true);
      } finally {
        pushStateSpy.mockRestore();
        window.matchMedia = original;
      }
    });
  });
});
