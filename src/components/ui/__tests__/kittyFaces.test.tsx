import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CursorMode } from '../cursorUtils';
import { useKittyCursorPhysics } from '../useKittyCursorPhysics';

const setCursorMode = vi.fn();
vi.mock('@/context/CursorContext', () => ({
  useCursor: () => ({ cursorMode: 'default', setCursorMode, isFinePointer: true, prefersReducedMotion: false }),
}));

/** jsdom has no PointerEvent with coordinates. */
const send = (target: EventTarget, type: string, more: object = {}) =>
  act(() => void target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { clientX: 9, clientY: 9, button: 0, ...more })));
const over = (id: string, from: string | null = null) => {
  const [next, last] = [document.getElementById(id)!, from ? document.getElementById(from) : null];
  if (last) send(last, 'pointerout', { relatedTarget: next });
  send(next, 'pointerover', { relatedTarget: last });
};
const marks = () =>
  Array.from(document.querySelectorAll('[data-kitty-area], [data-kitty-face]')).map(
    (el) => `${el.id}:${el.getAttribute('data-kitty-area') ?? `${el.getAttribute('data-kitty-face')} alone`}`
  );

describe("Kitty's face goes only on what lies under the pointer", () => {
  let view: ReturnType<typeof start>;
  const start = () =>
    renderHook((props: { activeMode: CursorMode; isMusicPlaying: boolean }) =>
      useKittyCursorPhysics({ isMusicWorld: true, isWarping: false, ...props }), {
      initialProps: { activeMode: 'default', isMusicPlaying: false },
    });

  beforeEach(() => {
    vi.useFakeTimers();
    document.elementFromPoint = () => null; // jsdom has none
    document.body.innerHTML = `
      <div id="page"><p id="text">words</p>
        <button id="like"><span id="star">star</span></button>
        <div id="row" data-cursor="music"><i id="cover"></i></div>
        <button id="locked" disabled>no</button>
        <input id="field" />
      </div>`;
    view = start();
  });
  afterEach(() => {
    view.unmount();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('marks the whole button, and only that button, before React draws', () => {
    over('text');
    expect(marks()).toEqual([]);
    over('star', 'text');
    expect(marks()).toEqual(['like:hover']);
    over('cover', 'star');
    expect(marks()).toEqual(['row:music']);
    over('text', 'cover');
    expect(marks()).toEqual([]);
  });

  it('never changes the page itself while the face changes', () => {
    const root = document.documentElement;
    expect(root.getAttribute('data-kitty')).toBe('');
    const write = vi.spyOn(root, 'setAttribute');
    const remove = vi.spyOn(root, 'removeAttribute');
    over('star');
    send(window, 'pointerdown');
    send(window, 'pointerup');
    over('cover', 'star');
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('squeezes, is happy for a moment, and goes back, also outside a button', async () => {
    over('text');
    send(window, 'pointerdown');
    expect(marks()).toEqual(['text:squeeze alone']);
    send(window, 'pointerup');
    await act(() => vi.advanceTimersByTimeAsync(110));
    expect(marks()).toEqual(['text:happy alone']);
    await act(() => vi.advanceTimersByTimeAsync(170));
    expect(marks()).toEqual([]);
  });

  it('shows the lock on a disabled button, also when that button sends no event itself', () => {
    over('text');
    send(document.getElementById('text')!, 'pointerout', { relatedTarget: document.getElementById('locked') });
    expect(marks()).toEqual(['locked:locked']);
  });

  it('leaves a text field its own pointer', () => {
    over('field');
    expect(marks()).toEqual([]);
  });

  it('is happy on a song when the music starts', () => {
    over('cover');
    view.rerender({ activeMode: 'music', isMusicPlaying: false });
    expect(marks()).toEqual(['row:music']);
    view.rerender({ activeMode: 'music', isMusicPlaying: true });
    expect(marks()).toEqual(['row:happy']);
  });

  it('takes the face away when the pointer leaves the page, and everything when the cursor goes', () => {
    over('star');
    send(document.getElementById('star')!, 'pointerout', { relatedTarget: null });
    expect(marks()).toEqual([]);
    over('star');
    view.unmount();
    expect(marks()).toEqual([]);
    expect(document.documentElement.hasAttribute('data-kitty')).toBe(false);
    over('cover');
    expect(marks()).toEqual([]); // no listener left
  });

  it('moves its badge place only for sleep', async () => {
    const badge = document.createElement('div');
    view.result.current.kittyRef.current = badge;
    send(window, 'pointermove', { clientX: 105, clientY: 51 });
    expect(badge.style.transform).toBe('');
    await act(() => vi.advanceTimersByTimeAsync(8_100));
    expect(badge.style.transform).toBe('translate3d(100px, 50px, 0)');
  });
});
