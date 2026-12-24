import { useEffect, useRef } from 'react';

/** The finger goes this far down before the player follows it. A shorter move is still a tap. */
const START_PX = 10;
/** These have a finger move of their own. */
const OWN_GESTURE = '[role="slider"], [role="menu"], input, [data-own-gesture]';

/**
 * A swipe down that starts anywhere on the player, also on the record and on the buttons (Vipin, 25 Dec 2026).
 * `onStart` gets the pointer event where the swipe became clear, so the player does not jump. After a swipe, the
 * button under the finger gets no click. On a screen too low for the whole player the finger still scrolls it: the
 * swipe starts only when the player is at its top.
 */
export function useSwipeDown(ref: React.RefObject<HTMLElement | null>, enabled: boolean, onStart: (event: PointerEvent) => void) {
  const onStartRef = useRef(onStart);
  useEffect(() => {
    onStartRef.current = onStart;
  });

  useEffect(() => {
    const area = ref.current;
    if (!area || !enabled) return;
    const scroller = area.closest<HTMLElement>('.mw-now-playing-panel');
    let from: { id: number; x: number; y: number; isMouse: boolean } | null = null;
    let hasSwiped = false;

    const onDown = (e: PointerEvent) => {
      hasSwiped = false;
      const isOwn = (e.target as Element | null)?.closest(OWN_GESTURE);
      const isAtTop = (scroller?.scrollTop ?? 0) <= 0;
      from =
        e.isPrimary && e.button <= 0 && !isOwn && isAtTop
          ? { id: e.pointerId, x: e.clientX, y: e.clientY, isMouse: e.pointerType === 'mouse' }
          : null;
    };
    const onMove = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const across = Math.abs(e.clientX - from.x);
      const down = e.clientY - from.y;
      if (Math.max(across, Math.abs(down)) < START_PX) return;
      from = null; // The direction is clear now: down, or something else.
      if (down <= across * 1.2) return;
      hasSwiped = true;
      onStartRef.current(e);
    };
    const onEnd = () => {
      from = null;
      // The click of a mouse comes directly after this, in the same task.
      if (hasSwiped) window.setTimeout(() => (hasSwiped = false), 0);
    };
    // The browser asks here if it may scroll. Not for this move: it would send pointercancel and end the swipe.
    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const isGoingDown = from !== null && touch.clientY - from.y > Math.abs(touch.clientX - from.x) * 1.2;
      if (hasSwiped || isGoingDown) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (!hasSwiped) return;
      hasSwiped = false;
      e.preventDefault();
      e.stopPropagation();
    };
    // A picture or selected text must not start the browser's own drag: then no more pointer events come (PR-37).
    const onNativeDrag = (e: DragEvent) => e.preventDefault();
    const onSelectStart = (e: Event) => {
      if (hasSwiped || from?.isMouse) e.preventDefault();
    };

    area.addEventListener('pointerdown', onDown);
    area.addEventListener('touchmove', onTouchMove, { passive: false });
    area.addEventListener('click', onClick, true);
    area.addEventListener('dragstart', onNativeDrag);
    area.addEventListener('selectstart', onSelectStart);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      area.removeEventListener('pointerdown', onDown);
      area.removeEventListener('touchmove', onTouchMove);
      area.removeEventListener('click', onClick, true);
      area.removeEventListener('dragstart', onNativeDrag);
      area.removeEventListener('selectstart', onSelectStart);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [ref, enabled]);
}
