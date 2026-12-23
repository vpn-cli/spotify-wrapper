import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressBar, type ProgressBarHandle } from '../ProgressBar';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { getSharedPositionMs, seekSharedClock, setSharedPaused, updateSharedPlaybackState } from '../../playback/playbackClock';

let looks = 0;
const getPositionMs = () => {
  looks += 1;
  return getSharedPositionMs();
};
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const label = () => document.querySelector('.mw-seek-time')!.textContent;
const fill = () => document.querySelector<HTMLElement>('.progress-fill')!;
/** Where the bar stands or glides to, in seconds of a 100 s song. */
const barAt = () => Math.round(Number(/scaleX\((.+)\)/.exec(fill().style.transform)?.[1]) * 1000) / 10;

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}
function setPaused(paused: boolean) {
  setSharedPaused(paused);
  act(() => useSpotifyPlayerStore.setState({ isPaused: paused }));
}
const bar = (props: Partial<React.ComponentProps<typeof ProgressBar>> = {}) => (
  <ProgressBar getPositionMs={getPositionMs} onSeek={seekSharedClock} onDragSeek={seekSharedClock} {...props} />
);

describe('ProgressBar: one look at the clock each second', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] });
    useSpotifyPlayerStore.setState({ player: { seek: vi.fn() } as never, duration: 100_000, isPaused: false });
    updateSharedPlaybackState(10_400, false, 100_000);
  });
  afterEach(() => {
    setHidden(false);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('asks for no frames, and the time changes on the full second', async () => {
    const frames = vi.spyOn(globalThis, 'requestAnimationFrame');
    render(bar());
    expect(label()).toBe('0:10');
    await wait(590);
    expect(label()).toBe('0:10');
    await wait(20);
    expect(label()).toBe('0:11');
    looks = 0;
    await wait(10_000);
    expect(label()).toBe('0:21');
    expect(looks).toBeLessThanOrEqual(11);
    expect(frames).not.toHaveBeenCalled();
  });

  it('looks once a second when the clock stands still at the end of the song', async () => {
    updateSharedPlaybackState(99_000, false, 99_999);
    render(bar());
    await wait(1_500);
    looks = 0;
    await wait(5_000);
    expect(looks).toBeLessThanOrEqual(6);
  });

  it('glides in a straight line to the next second', async () => {
    render(bar());
    expect(fill().style.transition).toBe('transform 400ms linear');
    expect(barAt()).toBe(11);
    await wait(605);
    expect(fill().style.transition).toMatch(/^transform (79\d|800)ms linear$/);
    expect(barAt()).toBe(12);
  });

  it('does nothing while the song is paused, and stands at the exact place', async () => {
    render(bar());
    await wait(100);
    setPaused(true);
    expect(fill().style.transition).toMatch(/^none/);
    expect(barAt()).toBe(10.5);
    looks = 0;
    await wait(20_000);
    expect(looks).toBe(0);

    setPaused(false);
    await wait(510);
    expect(label()).toBe('0:11');
  });

  it('does nothing while the page is hidden or the bar is covered, and is right at once after it', async () => {
    const { rerender } = render(bar());
    setHidden(true);
    looks = 0;
    await wait(20_000);
    expect(looks).toBe(0);
    setHidden(false);
    expect(label()).toBe('0:30');

    rerender(bar({ isActive: false }));
    looks = 0;
    await wait(20_000);
    expect(looks).toBe(0);
    rerender(bar({ isActive: true }));
    expect(label()).toBe('0:50');
    expect(barAt()).toBe(51);
  });

  it('a seek jumps, with no glide across the bar, and the clock goes on from there', async () => {
    const ref = React.createRef<ProgressBarHandle>();
    render(bar({ ref } as never));
    await wait(700);
    const seen: string[] = [];
    const style = fill().style;
    const set = style.setProperty.bind(style);
    vi.spyOn(style, 'transform', 'set').mockImplementation((v) => {
      seen.push(`${style.transition || 'none'} ${v}`);
      set('transform', v);
    });
    act(() => {
      seekSharedClock(70_000);
      ref.current?.showPosition(70_000);
    });
    expect(seen[0]).toMatch(/^none.* scaleX\(0\.7\)$/);
    expect(label()).toBe('1:10');
    await wait(1_010);
    expect(label()).toBe('1:11');
  });

  it('leaves the bar to the finger during a drag, and goes on after it', async () => {
    const { getByRole } = render(bar());
    const slider = getByRole('slider');
    slider.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    // jsdom has no PointerEvent with coordinates.
    const point = (type: string, clientX: number) => fireEvent(slider, Object.assign(new Event(type, { bubbles: true }), { clientX, pointerId: 1 }));
    point('pointerdown', 40);
    expect(label()).toBe('0:40');
    await wait(5_000);
    expect(label()).toBe('0:40');
    expect(barAt()).toBe(40);
    point('pointermove', 60);
    expect(label()).toBe('1:00');
    point('pointerup', 60);
    await wait(1_010);
    expect(label()).toBe('1:01');
  });
});
