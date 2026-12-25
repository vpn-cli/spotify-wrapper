import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKittyCursorPhysics } from '../useKittyCursorPhysics';

const setCursorMode = vi.fn();
vi.mock('@/context/CursorContext', () => ({
  useCursor: () => ({ cursorMode: 'default', setCursorMode, isFinePointer: true, prefersReducedMotion: false }),
}));
vi.mock('@/lib/audio', () => ({ sfx: {} }));

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** jsdom has no PointerEvent with coordinates. */
const move = (x: number, y: number) =>
  act(() => void window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: x, clientY: y })));

describe('useKittyCursorPhysics: a mouse that rests costs nothing', () => {
  let frames: ReturnType<typeof vi.spyOn>;
  const start = () =>
    renderHook(() =>
      useKittyCursorPhysics({ activeMode: 'default', isMusicWorld: true, isMusicPlaying: true, isWarping: false })
    );

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] });
    document.elementFromPoint = vi.fn(() => document.body);
    setCursorMode.mockClear();
    frames = vi.spyOn(globalThis, 'requestAnimationFrame');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('asks for no frames while the mouse rests, also while music plays', async () => {
    start();
    await wait(500);
    frames.mockClear();
    await wait(5_000);
    expect(frames).not.toHaveBeenCalled();
  });

  it('a move looks at what lies under the pointer, then it rests again', async () => {
    start();
    await wait(500);
    vi.mocked(document.elementFromPoint).mockClear();
    move(40, 60);
    move(80, 90);
    await wait(300);
    expect(document.elementFromPoint).toHaveBeenLastCalledWith(80, 90);
    frames.mockClear();
    await wait(3_000);
    expect(frames).not.toHaveBeenCalled();
  });

  it('sleeps 8 seconds after the last move, wakes on a move, and sleeps again', async () => {
    const { result } = start();
    await wait(5_000);
    move(10, 10);
    await wait(7_900);
    expect(result.current.isIdleSleep).toBe(false);
    await wait(200);
    expect(result.current.isIdleSleep).toBe(true);

    move(20, 20);
    expect(result.current.isIdleSleep).toBe(false);
    expect(result.current.isWaking).toBe(true);
    await wait(8_200);
    expect(result.current.isIdleSleep).toBe(true);
  });

  it('leaves no timer behind', async () => {
    const { unmount } = start();
    move(10, 10);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
