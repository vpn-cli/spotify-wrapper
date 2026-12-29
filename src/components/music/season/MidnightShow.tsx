/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { haptic } from '@/lib/haptics';
import { runFireworks } from './fireworks';
import { FriendDance } from './FriendDance';
import { FriendSticker } from './FriendSticker';
import { useOwnName } from './newYearFriend';

const SHOW_MS = 14_000;
/** For the friend the greeting is shorter: her dance comes after it. */
const GREETING_MS = 6_000;
const LEAVE_MS = 450;
/** Warm gold next to the album's own colors: it is the one color of the night that each album gets. */
const GOLD = '#ffd98a';

export interface MidnightShowProps {
  /** 10 to 1 before midnight; 0 is the new year. */
  count: number;
  year: number;
  /** False for the show that comes by itself: a touch by accident would cost the moment. True when she asked for it again. */
  canClose?: boolean;
  onClose: () => void;
}

/** The whole screen for the last ten seconds and the fireworks. The countdown cannot be closed: a touch by
    accident would cost the moment. The first fireworks of the year stay under a tap too (Vipin, 29 Dec 2026);
    Escape closes them, and a tap closes the show that the Fireworks button on Home starts again.
    Who is greeted by name gets a second part: the Snoopys wish first, then she dances alone on the whole screen. */
export function MidnightShow({ count, year, canClose = false, onClose }: MidnightShowProps) {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDancing, setIsDancing] = useState(false);
  const isParty = count === 0;
  const ownName = useOwnName();
  // The name can come after the fireworks have begun, so the end of the greeting reads it then.
  const hasDanceRef = useRef(false);
  useEffect(() => {
    hasDanceRef.current = Boolean(ownName) && !reducedMotion;
  }, [ownName, reducedMotion]);

  useEffect(() => {
    haptic('tap');
  }, [count]);

  useEffect(() => {
    if (!isParty) return;
    const css = getComputedStyle(canvasRef.current ?? document.body);
    const color = (name: string) => css.getPropertyValue(name).trim();
    // The canvas knows no color-mix(), so a hidden element works the colors out.
    const probe = document.createElement('i');
    document.body.appendChild(probe);
    const solid = (value: string) => {
      probe.style.color = value;
      return getComputedStyle(probe).color;
    };
    const colors = [GOLD, color('--color-muted') && solid('var(--color-muted)'), solid('var(--color-paper)'), solid('color-mix(in srgb, var(--color-vibrant) 72%, white)')].filter(Boolean) as string[];
    probe.remove();
    const stop = reducedMotion || !canvasRef.current ? () => {} : runFireworks(canvasRef.current, colors, SHOW_MS - 2500);
    const leave = setTimeout(() => setIsLeaving(true), SHOW_MS);
    const end = setTimeout(onClose, SHOW_MS + LEAVE_MS);
    // Her dance takes over: it closes the show itself when it is over.
    const dance = setTimeout(() => {
      if (!hasDanceRef.current) return;
      stop();
      clearTimeout(leave);
      clearTimeout(end);
      setIsDancing(true);
    }, GREETING_MS);
    return () => {
      stop();
      clearTimeout(leave);
      clearTimeout(end);
      clearTimeout(dance);
      setIsDancing(false);
    };
  }, [isParty, reducedMotion, onClose]);

  const leaveRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaveRef.current), []);
  const endDance = useCallback(() => {
    setIsLeaving(true);
    leaveRef.current = setTimeout(onClose, LEAVE_MS);
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isParty) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, isParty]);

  return (
    <button type="button" data-testid="midnight-show" className="mw-midnight font-pixel" data-leaving={isLeaving || undefined} data-counting={isParty ? undefined : ''} onClick={isParty && canClose ? onClose : undefined} aria-disabled={!(isParty && canClose) || undefined} aria-label={!isParty ? 'The last seconds of the year' : canClose ? 'Close the New Year show' : 'The New Year show'}>
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full" />
      {/* The name can come a moment after the show has begun. Then all the words pop up once more, and nothing jumps. */}
      <span key={isParty ? ownName : null} role="status" className="mw-midnight-words">
        {isParty ? (
          <>
            <span className="mw-midnight-hello">Happy New Year</span>
            {ownName && <span className="mw-midnight-name">{ownName}!</span>}
            <span className="mw-midnight-year">{year}</span>
            <span className="mw-midnight-friends" aria-hidden="true">
              <img src="/stickers/snoopy-winter/pompoms.webp" alt="" width={112} height={100} />
              {/* Her own dance comes after the greeting. Without motion there is no dance, so she stands here. */}
              {ownName && reducedMotion ? (
                <FriendSticker height={140} />
              ) : (
                <img src="/stickers/snoopy-winter/happy-dance.webp" alt="" width={74} height={121} />
              )}
              <img src="/stickers/snoopy-winter/birthday-cake.webp" alt="" width={99} height={120} />
            </span>
          </>
        ) : (
          <span key={count} className="mw-midnight-count">{count}</span>
        )}
      </span>
      {isDancing && <FriendDance onEnd={endDance} />}
    </button>
  );
}
