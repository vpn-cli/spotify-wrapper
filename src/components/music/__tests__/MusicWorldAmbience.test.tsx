import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MusicWorld from '../MusicWorld';
import { useMusicView } from '../hooks/useMusicView';

let arrive: (() => void) | undefined;
let reduced = false;

vi.mock('@/lib/audio', () => ({ sfx: { select: vi.fn() } }));
vi.mock('@/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: () => reduced }));
vi.mock('motion/react', () => ({
  m: {
    main: ({ children, onAnimationComplete }: { children: React.ReactNode; onAnimationComplete?: () => void }) => {
      arrive = onAnimationComplete;
      return <main>{children}</main>;
    },
  },
}));
vi.mock('../SpotifyPlayerUI', () => ({ default: () => <div>Full Player</div> }));
vi.mock('../widget/WidgetPlayer', () => ({ WidgetPlayer: () => <div>Widget Player</div> }));
vi.mock('../hooks/useMusicWorldMemories', () => ({ useMusicWorldMemories: vi.fn() }));

const ambience = () => screen.getByTestId('music-world').querySelector('.mw-ambient')!;
const isCovered = () => ambience().classList.contains('mw-ambient-covered');

describe('MusicWorld: the notes and circles behind the page', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?world=music');
    reduced = false;
    arrive = undefined;
  });

  it('show while the page comes in, and rest once it covers them', () => {
    render(<MusicWorld />);
    expect(isCovered()).toBe(false);
    act(() => arrive?.());
    expect(isCovered()).toBe(true);
    // They stay in the page: only their drawing stops.
    expect(ambience().querySelectorAll('.animate-float').length).toBeGreaterThan(0);
  });

  it('show again when the page comes in again, after the small window view', () => {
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
    act(() => arrive?.());
    act(() => view?.switchToWidget());
    act(() => view?.expandToFull());
    expect(isCovered()).toBe(false);
    act(() => arrive?.());
    expect(isCovered()).toBe(true);
  });

  it('rest from the start under reduced motion, where the page does not come in', () => {
    reduced = true;
    render(<MusicWorld />);
    expect(isCovered()).toBe(true);
  });
});
