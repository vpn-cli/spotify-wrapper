import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTideWaves } from '../tideWaves';

const SIZE = 300;

function makeCanvas() {
  let pictures = 0;
  const ctx = { setTransform() {}, clearRect: () => void (pictures += 1), fillText() {} };
  const canvas = document.createElement('canvas');
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  canvas.getBoundingClientRect = () => ({ width: SIZE, height: SIZE }) as DOMRect;
  return { canvas, count: () => pictures };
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
});
