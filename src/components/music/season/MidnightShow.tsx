/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { haptic } from '@/lib/haptics';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { runFireworks } from './fireworks';
import { FriendDance } from './FriendDance';
import type { Box } from './FriendLanding';
import { FriendSticker } from './FriendSticker';
import { useOwnName } from './newYearFriend';
import { readySoundNow } from './newYearSong';
import { fireworkBang, shoutCount } from './newYearSounds';

const SHOW_MS = 14_000;
/** For the friend the fireworks go on while the greeting waits for her tap. Not for ever: the phone may lie there. */
const WAITING_SHOW_MS = 45_000;
/** Her button comes when the words have landed. */
const GO_AFTER_MS = 2_200;
/** It waits a little longer for Spotify's player, so that her tap can start the song. Not longer than this. */
const GO_LATEST_MS = 6_000;
const LEAVE_MS = 450;
/** Warm gold next to the album's own colors: it is the one color of the night that each album gets. */
const GOLD = '#ffd98a';
/**
 * Hello Kitty comes with each number of the countdown, each second from another side (Vipin, 30 Dec 2026: "Hello
 * Kitty stickers at every single countdown second"). At an even number she looks over an edge of the screen, at an
 * odd one her head pops up beside the number. The start screen shows both pictures, so a phone has them already.
 */
const KITTY_LOOKS = '/stickers/hello-kitty/hello-kitty-peeking.webp';
const KITTY_HEAD = '/images/hello-kitty-header.webp';
export const COUNTDOWN_KITTY = [KITTY_LOOKS, KITTY_HEAD];

export interface MidnightShowProps {
  /** 10 to 1 before midnight; 0 is the new year. */
  count: number;
  year: number;
  /** False for the show that comes by itself: a touch by accident would cost the moment. True when she asked for it again. */
  canClose?: boolean;
  onClose: () => void;
  /** Her dance has ended, and her last step is at this place on the screen: she can go from there into her sticker on a card. */
  onLand?: (lastStep: Box) => void;
  /** She has tapped the button for her surprise. */
  onGo?: () => void;
  /** She left the app in the middle of her dance, this long (ms) after her tap. */
  onCut?: (ranMs: number) => void;
}

/** The whole screen for the last ten seconds and the fireworks. The countdown cannot be closed: a touch by
    accident would cost the moment. The first fireworks of the year stay under a tap too (Vipin, 29 Dec 2026);
    Escape closes them, and a tap closes the show that the Fireworks button on Home starts again.
    Who is greeted by name gets a second part: the Snoopys wish first, with a button. Her tap on it starts her
    dance alone on the whole screen, and with the tap the phone lets the song of the dance sound. */
export function MidnightShow({ count, year, canClose = false, onClose, onLand, onGo, onCut }: MidnightShowProps) {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDancing, setIsDancing] = useState(false);
  const [isTimeToGo, setIsTimeToGo] = useState(false);
  const [isLatestToGo, setIsLatestToGo] = useState(false);
  const isParty = count === 0;
  const ownName = useOwnName();
  const hasPlayer = useSpotifyPlayerStore((s) => Boolean(s.deviceId));
  const hasDance = Boolean(ownName) && !reducedMotion;
  // The name can come after the fireworks have begun, so the timers read it when they fire.
  const hasDanceRef = useRef(hasDance);
  useEffect(() => {
    hasDanceRef.current = hasDance;
  }, [hasDance]);

  useEffect(() => {
    haptic('tap');
    if (count > 0) shoutCount(count);
  }, [count]);

  // The fireworks. With a dance to come they last longer, because the greeting waits for her tap. Her name can
  // come after they have begun (a first opening in the new year): then they begin again, with the longer time.
  const beganRef = useRef(0);
  useEffect(() => {
    if (!isParty || isDancing || reducedMotion || !canvasRef.current) return;
    const css = getComputedStyle(canvasRef.current);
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
    // The bangs sound as long as the fireworks of everybody last. After that she waits in a quiet sky.
    const bang = () => performance.now() - beganRef.current < SHOW_MS && fireworkBang();
    return runFireworks(canvasRef.current, colors, hasDance ? WAITING_SHOW_MS : SHOW_MS - 2500, bang);
  }, [isParty, isDancing, reducedMotion, hasDance]);

  useEffect(() => {
    if (!isParty) return;
    beganRef.current = performance.now();
    let end: ReturnType<typeof setTimeout> | undefined;
    // The show ends by itself. With a dance to come it waits for her tap on the button. This is decided once:
    // a show that has faded always closes.
    const leave = setTimeout(() => {
      if (hasDanceRef.current) return;
      setIsLeaving(true);
      end = setTimeout(onClose, LEAVE_MS);
    }, SHOW_MS);
    const go = setTimeout(() => setIsTimeToGo(true), GO_AFTER_MS);
    const latest = setTimeout(() => setIsLatestToGo(true), GO_LATEST_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(end);
      clearTimeout(go);
      clearTimeout(latest);
      setIsDancing(false);
      setIsTimeToGo(false);
      setIsLatestToGo(false);
    };
  }, [isParty, onClose]);

  /**
   * Her tap on the button. Inside it the phone is told that sound is wanted.
   *
   * One firework goes off with the tap. The song needs about 1.3 s from her tap until it sounds (0.9 to 1.8 s in
   * ten starts, 30 Dec 2026): 0.4 s for the request to Spotify, the rest for Spotify's player. Without the bang
   * her stage opened in silence for that time (Vipin: "there is a slight bit of delay in the start. Like a delay for
   * the audio specifically, not the video").
   */
  const startDance = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    haptic('tap');
    readySoundNow();
    fireworkBang();
    setIsDancing(true);
    onGo?.();
  }, [onGo]);

  const leaveRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaveRef.current), []);
  const endDance = useCallback((lastStep?: Box | null, wasCut?: boolean, ranMs = 0) => {
    // The stage fades away, and she goes on from her last step.
    if (lastStep) onLand?.(lastStep);
    setIsLeaving(true);
    leaveRef.current = setTimeout(onClose, LEAVE_MS);
    if (wasCut) onCut?.(ranMs);
  }, [onClose, onLand, onCut]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isParty) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, isParty]);

  // A tap closes only the show that was asked for again. Her own show has a button in it, so it is no button itself:
  // a tap beside that button closes it, as long as she does not dance yet. A phone has no Escape key.
  const isTapToClose = isParty && canClose && !isDancing;
  const closesOnTap = isTapToClose && !hasDance;
  const isGoShown = isParty && hasDance && !isDancing && isTimeToGo && (hasPlayer || isLatestToGo);

  return (
    <div
      data-testid="midnight-show"
      className="mw-midnight font-pixel"
      data-leaving={isLeaving || undefined}
      data-counting={isParty ? undefined : ''}
      data-still={closesOnTap ? undefined : ''}
      role={closesOnTap ? 'button' : 'group'}
      tabIndex={closesOnTap ? 0 : undefined}
      onClick={isTapToClose ? onClose : undefined}
      onKeyDown={closesOnTap ? (e) => (e.key === 'Enter' || e.key === ' ') && onClose() : undefined}
      aria-label={!isParty ? 'The last seconds of the year' : closesOnTap ? 'Close the New Year show' : 'The New Year show'}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full" />
      {/* She stands before the number in the page, so the number is drawn over her. */}
      {!isParty && (
        <span key={count} className="mw-midnight-kitty" data-spot={count} data-way={count % 2 ? 'pop' : 'look'} aria-hidden="true">
          {count % 2 ? (
            <img src={KITTY_HEAD} alt="" width={350} height={253} draggable={false} />
          ) : (
            <img src={KITTY_LOOKS} alt="" width={275} height={214} draggable={false} />
          )}
        </span>
      )}
      <span className="mw-midnight-stack">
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
        {/* Its place is kept from the first moment, so the words do not jump when it comes. */}
        {isParty && hasDance && !isDancing && (
          <button type="button" className="mw-btn mw-paper-btn mw-midnight-go" data-on={isGoShown ? '' : undefined} disabled={!isGoShown} onClick={startDance}>
            Tap for your surprise
          </button>
        )}
      </span>
      {isDancing && <FriendDance onEnd={endDance} />}
    </div>
  );
}
