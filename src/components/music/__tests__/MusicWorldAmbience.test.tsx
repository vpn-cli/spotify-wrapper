import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MusicWorld from '../MusicWorld';
import { useMusicView } from '../hooks/useMusicView';

/** Ends the page's own entrance: the CSS animation `mw-world-in`. */
let arrive: () => void = () => {};
let reduced = false;

vi.mock('@/lib/audio', () => ({ sfx: { select: vi.fn() } }));
vi.mock('@/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: () => reduced }));
vi.mock('../SpotifyPlayerUI', () => ({ default: () => <div>Full Player</div> }));
vi.mock('../widget/WidgetPlayer', () => ({ WidgetPlayer: () => <div>Widget Player</div> }));
vi.mock('../hooks/useMusicWorldMemories', () => ({ useMusicWorldMemories: vi.fn() }));

const ambience = () => screen.getByTestId('music-world').querySelector('.mw-ambient')!;
const isCovered = () => ambience().classList.contains('mw-ambient-covered');

describe('MusicWorld: the notes and circles behind the page', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?world=music');
    reduced = false;
    // jsdom has no animations.
    Element.prototype.getAnimations = () => {
      const finished = new Promise<void>((resolve) => { arrive = resolve; });
      return [{ animationName: 'mw-world-in', finished }] as unknown as Animation[];
    };
  });
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).getAnimations;
  });

  it('show while the page comes in, and rest once it covers them', async () => {
    render(<MusicWorld />);
    expect(isCovered()).toBe(false);
    await act(async () => arrive());
    expect(isCovered()).toBe(true);
    // They stay in the page: only their drawing stops.
    expect(ambience().querySelectorAll('.animate-float').length).toBeGreaterThan(0);
  });

  it('rest at once when the page had come in before the app was ready (a slow phone)', async () => {
    Element.prototype.getAnimations = () => [];
    await act(async () => { render(<MusicWorld />); });
    expect(isCovered()).toBe(true);
  });

  it('show again when the page comes in again, after the small window view', async () => {
    let view: ReturnType<typeof useMusicView> | null = null;
    function Controls() {
      view = useMusicView();
      return null;
    }
    render(
      <>
        <Controls />
        <MusicWorld />
      </>
    );
    await act(async () => arrive());
    expect(isCovered()).toBe(true);
    act(() => view?.switchToWidget());
    act(() => view?.expandToFull());
    expect(isCovered()).toBe(false);
    await act(async () => arrive());
    expect(isCovered()).toBe(true);
  });

  it('rest from the start under reduced motion, where the page does not come in', () => {
    reduced = true;
    render(<MusicWorld />);
    expect(isCovered()).toBe(true);
  });
});
