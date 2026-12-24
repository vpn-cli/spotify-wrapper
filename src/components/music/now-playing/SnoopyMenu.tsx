"use client";

import React, { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import { m } from 'motion/react';
import { useOverlayActions, useOverlayLayer } from '@/context/OverlayStackContext';
import { haptic } from '@/lib/haptics';
import { spring, stagger } from '@/lib/motion/presets';
import { StickerIcon } from '../StickerIcon';
import { ClockIcon, CloseIcon, QueueIcon } from '../icons';

export type SnoopyMenuChoice = 'queue' | 'recent';

export interface SnoopyMenuProps {
  onChoose: (choice: SnoopyMenuChoice) => void;
  reducedMotion: boolean;
  /** Now Playing closed or covered: the menu closes itself. */
  disabled?: boolean;
}

// Where each item rests, in px from Snoopy's place: up and to the left (PR-11). Both rest inside a
// 360px screen. The first item gets the focus on open.
const ITEMS: Array<{ choice: SnoopyMenuChoice; label: string; x: number; y: number }> = [
  { choice: 'queue', label: 'Queue', x: -78, y: -30 },
  { choice: 'recent', label: 'Recent', x: -14, y: -84 },
];

/** A press this long opens the menu under the finger. A shorter one is a tap. */
const HOLD_MS = 280;
/** The finger has left Snoopy when it is this far from his middle, in px (his button is 56px wide). */
const LEAVE_PX = 34;
/** Further away than this the finger is not at the menu any more, so nothing is picked. */
const REACH_PX = 170;
/** The items lie up and to the left. A finger that goes more than this to the side of an item picks nothing. */
const AIM_DEG = 50;

/**
 * The item that the finger points at, seen from Snoopy's middle. The direction counts and not the exact place,
 * because the thumb covers the item.
 */
export function itemAt(dx: number, dy: number): SnoopyMenuChoice | null {
  const distance = Math.hypot(dx, dy);
  if (distance < LEAVE_PX || distance > REACH_PX) return null;
  const angle = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI;
  let best: SnoopyMenuChoice | null = null;
  let bestTurn = AIM_DEG;
  for (const item of ITEMS) {
    const turn = Math.abs(((angle(dx, dy) - angle(item.x, item.y) + 540) % 360) - 180);
    if (turn < bestTurn) {
      best = item.choice;
      bestTurn = turn;
    }
  }
  return best;
}

/**
 * The Snoopy button of Now Playing and its two-item menu (Phase 8d task 2): Queue and Recent fan out
 * with a spring; an outside tap, Escape, Android back and a choice close it. Transform and opacity only.
 * Press and hold Snoopy, slide to an item and let go: the same menu in one move (Vipin, 24 Dec 2026).
 */
export const SnoopyMenu = memo(function SnoopyMenu({ onChoose, reducedMotion, disabled = false }: SnoopyMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  /** The item under the finger that holds Snoopy. */
  const [aimed, setAimed] = useState<SnoopyMenuChoice | null>(null);
  const press = useRef<{ id: number; x: number; y: number; timer: number; isHeld: boolean; aimed: SnoopyMenuChoice | null } | null>(null);
  /** The click that the browser sends after a hold must not count as a tap. */
  const skipClickRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const restoreFocusRef = useRef(false);
  const menuId = useId();

  const close = useCallback((restoreFocus: boolean) => {
    restoreFocusRef.current = restoreFocus;
    setIsOpen(false);
  }, []);

  const { registerCloseWatcher } = useOverlayActions();
  const { isTopLayer } = useOverlayLayer('snoopy-menu', isOpen, {
    lockBackground: false,
    useCloseWatcher: isOpen,
    onClose: () => close(true),
  });

  useEffect(() => {
    if (disabled && isOpen) close(false);
  }, [disabled, isOpen, close]);

  // Focus goes into the menu on open and back to Snoopy on close.
  useEffect(() => {
    if (isOpen) {
      itemRefs.current[0]?.focus({ preventScroll: true });
      return;
    }
    if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && rootRef.current?.contains(target) && !target.closest('[data-testid="snoopy-menu-veil"]')) return;
      close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isTopLayer()) return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, isTopLayer, close]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const index = itemRefs.current.findIndex((el) => el === document.activeElement);
    let nextIndex: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nextIndex = (index + 1) % ITEMS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nextIndex = (index - 1 + ITEMS.length) % ITEMS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = ITEMS.length - 1;
    else if (e.key === 'Tab') {
      // A menu holds the focus: Tab leaves it by closing it.
      e.preventDefault();
      close(true);
      return;
    }
    if (nextIndex === null) return;
    e.preventDefault();
    itemRefs.current[nextIndex]?.focus({ preventScroll: true });
  };

  const handleChoose = (choice: SnoopyMenuChoice) => {
    haptic('tap');
    close(false);
    onChoose(choice);
  };

  const open = () => {
    // Inside the press, as for Now Playing: Android back then closes this menu alone.
    registerCloseWatcher('snoopy-menu', () => close(true));
    setIsOpen(true);
  };

  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setAimed(null);
  };

  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    skipClickRef.current = false;
    if (isOpen || disabled || e.button !== 0 || press.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.isHeld = true;
      skipClickRef.current = true;
      haptic('grip');
      open();
    }, HOLD_MS);
    press.current = { id: e.pointerId, x: box.x + box.width / 2, y: box.y + box.height / 2, timer, isHeld: false, aimed: null };
    // The moves keep coming to Snoopy when the finger leaves him.
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const now = press.current;
    if (!now?.isHeld || now.id !== e.pointerId) return;
    const next = itemAt(e.clientX - now.x, e.clientY - now.y);
    if (next === now.aimed) return;
    now.aimed = next;
    setAimed(next);
    if (next) haptic('select');
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const now = press.current;
    if (!now || now.id !== e.pointerId) return;
    const picked = now.isHeld ? itemAt(e.clientX - now.x, e.clientY - now.y) : null;
    const isOnSnoopy = Math.hypot(e.clientX - now.x, e.clientY - now.y) < LEAVE_PX;
    endPress();
    if (!now.isHeld) return;
    if (picked) handleChoose(picked);
    // Let go on Snoopy: the menu stays, for a tap. Let go beside the items: never mind.
    else if (!isOnSnoopy) close(false);
  };

  return (
    <div ref={rootRef} className="relative shrink-0" data-testid="snoopy-menu-root">
      {/* A soft veil over the rest of the sheet while the menu is open, so the two items read clearly
          over the playback controls. It takes the outside tap; the tap then reaches no control. */}
      <m.div
        aria-hidden="true"
        data-testid="snoopy-menu-veil"
        initial={false}
        animate={{ opacity: isOpen ? 1 : 0 }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.15, ease: 'linear' }}
        onPointerDown={() => close(false)}
        className={`fixed inset-0 z-(--z-overlay) bg-[var(--color-light)]/75 ${isOpen ? '' : 'pointer-events-none'}`}
      />
      <div
        id={menuId}
        role="menu"
        aria-label="Queue and history"
        aria-hidden={isOpen ? undefined : true}
        inert={isOpen ? undefined : true}
        onKeyDown={handleMenuKeyDown}
        className="absolute inset-0 z-(--z-popover)"
      >
        {ITEMS.map((item, index) => (
          <m.button
            key={item.choice}
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            type="button"
            role="menuitem"
            data-snoopy-item={item.choice}
            data-aimed={aimed === item.choice ? '' : undefined}
            onClick={() => handleChoose(item.choice)}
            initial={false}
            animate={
              isOpen
                ? {
                    opacity: aimed && aimed !== item.choice ? 0.6 : 1,
                    // The picked one moves out from under the thumb and grows.
                    x: item.x * (aimed === item.choice && !reducedMotion ? 1.14 : 1),
                    y: item.y * (aimed === item.choice && !reducedMotion ? 1.14 : 1),
                    scale: aimed === item.choice && !reducedMotion ? 1.18 : 1,
                  }
                : reducedMotion
                  ? { opacity: 0, x: item.x, y: item.y, scale: 1 }
                  : { opacity: 0, x: 0, y: 0, scale: 0.6 }
            }
            transition={
              reducedMotion
                ? { duration: 0 }
                : { ...spring.snappy, delay: isOpen && !aimed ? index * stagger.each : 0 }
            }
            className={`mw-snoopy-item absolute left-1/2 top-1/2 -ml-7 -mt-8 w-14 min-h-[64px] flex flex-col items-center justify-start gap-0.5 outline-none ${
              isOpen ? '' : 'pointer-events-none'
            }`}
          >
            <span className="mw-snoopy-item-disc w-12 h-12 rounded-full bg-white border border-[var(--color-muted)] shadow-[0_4px_12px_var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
              {item.choice === 'queue' ? <QueueIcon size={20} /> : <ClockIcon size={20} />}
            </span>
            <span className="mw-snoopy-item-label font-pixel text-caption font-bold leading-4 text-[var(--color-dark)] bg-[var(--color-light)] rounded-full px-1.5">
              {item.label}
            </span>
          </m.button>
        ))}
      </div>

      <button
        ref={triggerRef}
        type="button"
        data-testid="snoopy-menu-button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={isOpen ? 'Close the queue menu' : 'Queue menu'}
        title={isOpen ? 'Close' : 'Queue and history'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          const wasHeld = press.current?.isHeld;
          endPress();
          if (wasHeld) close(false);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (skipClickRef.current) {
            skipClickRef.current = false;
            return;
          }
          haptic('tap');
          if (isOpen) close(true);
          else open();
        }}
        // touch-none: the finger slides over the menu, it does not scroll the sheet.
        className="mw-btn relative touch-none select-none [-webkit-touch-callout:none] z-(--z-popover) w-14 h-14 min-w-[56px] min-h-[56px] rounded-full bg-white border border-[var(--color-muted)] shadow-xs flex items-center justify-center transition-transform duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2"
      >
        <StickerIcon name="queueTab" size={40} className="object-contain select-none pointer-events-none" />
        <m.span
          aria-hidden="true"
          data-testid="snoopy-menu-badge"
          initial={false}
          animate={{ opacity: isOpen ? 1 : 0, scale: isOpen || reducedMotion ? 1 : 0.4 }}
          transition={reducedMotion ? { duration: 0 } : spring.snappy}
          className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--color-dark)] text-[var(--color-light)] flex items-center justify-center pointer-events-none"
        >
          <CloseIcon size={10} />
        </m.span>
      </button>
    </div>
  );
});

SnoopyMenu.displayName = 'SnoopyMenu';
