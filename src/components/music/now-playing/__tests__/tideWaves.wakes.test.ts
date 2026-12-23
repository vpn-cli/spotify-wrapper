import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTideWaves } from '../tideWaves';

const SIZE = 300;

function makeCanvas() {
  /** For each picture: how many characters it holds. */
  const sizes: number[] = [];
  const ctx = { setTransform() {}, clearRect: () => void sizes.push(0), fillText: () => void (sizes[sizes.length - 1] += 1) };
  const canvas = document.createElement('canvas');
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  canvas.getBoundingClientRect = () => ({ width: SIZE, height: SIZE }) as DOMRect;
  return { canvas, sizes, count: () => sizes.length };
}

/** What a second of waves costs a battery: each frame that the page asks for wakes the page thread. */
describe('tideWaves: how often the page wakes', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('asks for one frame for each picture, not for each frame of the screen', () => {
    const { canvas, count } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(500);

    const frames = vi.spyOn(globalThis, 'requestAnimationFrame');
    const before = count();
    vi.advanceTimersByTime(3000);
    const pictures = count() - before;
    expect(pictures).toBeGreaterThanOrEqual(80);
    expect(frames.mock.calls.length).toBeLessThanOrEqual(pictures + 1);
    waves.destroy();
  });

  it('leaves no timer and no frame behind when it stops', () => {
    const { canvas, count } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(510);
    waves.set({ still: true });
    const atStop = count();
    expect(vi.getTimerCount()).toBe(0);

    // A second start is one loop, not two.
    waves.set({ still: false });
    waves.set({ level: 0.5 });
    waves.pulse();
    vi.advanceTimersByTime(1000);
    expect(count() - atStop).toBeLessThanOrEqual(33);
    waves.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rests while Lyrics covers it, and goes on as it was: no slow start', () => {
    const { canvas, count, sizes } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(3000);
    const before = count();
    const marks = sizes.at(-1)!;

    waves.set({ covered: true });
    waves.pulse();
    vi.advanceTimersByTime(20_000);
    expect(count()).toBe(before);
    expect(vi.getTimerCount()).toBe(0);

    waves.set({ covered: undefined });
    vi.advanceTimersByTime(1000);
    expect(count() - before).toBeGreaterThanOrEqual(28);
    // The water is as high as before, so the pictures hold about as many characters from the first one on.
    expect(Math.abs(sizes[before] - marks)).toBeLessThan(marks * 0.1);
    waves.destroy();
  });
});
