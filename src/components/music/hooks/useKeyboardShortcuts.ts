import { useEffect, useRef } from 'react';

interface KeyboardShortcuts {
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  /** Moves the song by this many milliseconds. */
  seekBy: (ms: number) => void;
  focusSearch: () => void;
}

const SEEK_STEP_MS = 5_000;
const TYPES_TEXT = 'input:not([type="checkbox"], [type="radio"], [type="range"]), textarea, select, [contenteditable="true"]';
const USES_SPACE = 'button, a[href], input, summary, [role="button"], [role="radio"], [role="tab"], [role="menuitem"], [role="slider"]';
const USES_ARROWS = 'input, [role="radiogroup"], [role="tablist"], [role="menu"], [role="slider"]';

/**
 * Keys for a computer: Space plays and pauses, the left and right arrows move 5 seconds, Shift with an
 * arrow goes to the previous or next song, Ctrl or Cmd with K goes to the search field.
 * No single letters: those get in the way of screen readers and voice control (WCAG 2.1.4).
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcuts): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    // A click leaves the focus on the clicked button. Space then means the music, not that button again.
    let focusCameFromKeys = false;
    const onPointerDown = () => {
      focusCameFromKeys = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') focusCameFromKeys = true;
      if (e.defaultPrevented || e.altKey) return;
      const target = e.target instanceof Element ? e.target : document.body;
      const run = (action: () => void) => {
        e.preventDefault();
        action();
      };
      if (target.closest('[role="dialog"], [role="alertdialog"]')) return;

      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'k' && !e.shiftKey) run(latest.current.focusSearch);
        return;
      }
      if (target.closest(TYPES_TEXT)) return;

      if (e.key === ' ' && !e.shiftKey) {
        if (e.repeat) e.preventDefault();
        else if (!focusCameFromKeys || !target.closest(USES_SPACE)) run(latest.current.togglePlay);
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !target.closest(USES_ARROWS)) {
        const forward = e.key === 'ArrowRight';
        if (!e.shiftKey) run(() => latest.current.seekBy(forward ? SEEK_STEP_MS : -SEEK_STEP_MS));
        else if (!e.repeat) run(forward ? latest.current.nextTrack : latest.current.prevTrack);
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
