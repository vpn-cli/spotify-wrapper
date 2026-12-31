import React, { useEffect, useState, type CSSProperties } from 'react';
import { FriendSticker } from './FriendSticker';

/** A place on the screen, in px. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the last pose of her sticker lies in the last picture of the film of her dance, in parts of that picture.
 * The dance ends in the last pose of the sticker, the kiss, in the same clothes: laid over the film at this place,
 * the sticker covers her (measured on 31 Dec 2026 with `dance-rose-6.mp4`: the sticker 2.78 times as large as its
 * picture, 87 px left of the film's edge and 438 px under its top; the film is 864 x 1872). A new film needs a new look at this.
 */
export const LAST_POSE_IN_FILM: Box = { left: -0.1007, top: 0.234, width: 1.1969, height: 0.6237 };

/**
 * She alone, cut out of the last picture of the film, at the place above. On her stage she is five times as large as
 * the sticker's picture of her, and that picture would be blurred there: this one is as sharp as the film.
 * A new film needs a new cut and a new name: the phone keeps this file for a day.
 */
export const LAST_STEP = '/stickers/friend/last-step-rose.webp';

/**
 * She holds her last step while the lights of her stage go down. A picture that moves at once leaves her shape in
 * the fading film behind it for a moment: a double outline.
 */
const HOLD_MS = 220;
/** How long she is on her way after that. */
const WAY_MS = 900;
/** She gives way a little when she has landed, and stands. */
const SETTLE_MS = 300;
/** From the end of her dance until the sticker of the card takes over. `season.css` has the same times. */
export const LAND_MS = HOLD_MS + WAY_MS + SETTLE_MS;

let picture: HTMLImageElement | null = null;
/** The picture of her last step is fetched while she dances, so that it is there when she goes. */
export function loadLastStep(): void {
  if (picture || typeof Image === 'undefined') return;
  picture = new Image();
  picture.decoding = 'async';
  picture.src = LAST_STEP;
}
const hasLastStep = () => Boolean(picture?.complete && picture.naturalWidth > 0);
export function _forgetLastStepForTesting(loaded?: boolean) {
  picture = loaded === undefined ? null : ({ complete: loaded, naturalWidth: loaded ? 1034 : 0 } as HTMLImageElement);
}

/**
 * Where the last pose is on the screen, for a film of this size that is shown at this place. `isWhole`: all of the
 * film is seen, in the middle of its place (a wide screen). Otherwise the film fills its place, and its edges are cut (a phone).
 */
export function lastStepOnScreen(place: Box, filmWidth: number, filmHeight: number, isWhole: boolean): Box | null {
  if (!(filmWidth > 0 && filmHeight > 0 && place.width > 0 && place.height > 0)) return null;
  const scale = (isWhole ? Math.min : Math.max)(place.width / filmWidth, place.height / filmHeight);
  const width = filmWidth * scale;
  const height = filmHeight * scale;
  return {
    left: place.left + (place.width - width) / 2 + LAST_POSE_IN_FILM.left * width,
    top: place.top + (place.height - height) / 2 + LAST_POSE_IN_FILM.top * height,
    width: LAST_POSE_IN_FILM.width * width,
    height: LAST_POSE_IN_FILM.height * height,
  };
}

/**
 * The place of her sticker on the card of the New Year on Home, when she can go there: the card is on the screen,
 * and nothing of the app lies over it (the player, a sheet, another tab). Null when she cannot.
 */
export function cardStickerPlace(): Box | null {
  const sticker = document.querySelector('[data-testid="season-card"] .mw-pal');
  if (!sticker) return null;
  const { left, top, width, height } = sticker.getBoundingClientRect();
  if (width < 8 || height < 8) return null;
  if (left < 0 || top < 0 || left + width > window.innerWidth || top + height > window.innerHeight) return null;
  // The show lies over everything. The first thing under it must be her card.
  const under = document.elementsFromPoint?.(left + width / 2, top + height / 2).find((it) => !it.closest('.mw-midnight, .mw-land'));
  if (under && !under.closest('[data-testid="season-card"]')) return null;
  return { left, top, width, height };
}

/**
 * She goes from her stage into her sticker on the card of the New Year (Vipin, 31 Dec 2026: "a very smooth
 * transition between the last dance step and the sticker in the New Year panel").
 *
 * Her last step on the stage is the last pose of the sticker. So a picture of that step lies over her, as large as
 * she is in the film, while the stage fades away under it. Then it gets smaller and moves to the place of the
 * sticker on the card. There the sticker of the card takes over, in the same pose at the same place.
 *
 * It is laid out large and made smaller: a small picture that is made larger would be drawn blurred.
 */
export function FriendLanding({ from, to, onDone }: { from: Box; to: Box; onDone: () => void }) {
  // Without the sharp picture (a weak network) the sticker itself goes, in its last pose.
  const [isSharp, setIsSharp] = useState(hasLastStep);
  useEffect(() => {
    const done = setTimeout(onDone, LAND_MS);
    return () => clearTimeout(done);
  }, [onDone]);
  const way = {
    left: from.left,
    top: from.top,
    width: from.width,
    height: from.height,
    '--land-x': `${to.left - from.left}px`,
    '--land-y': `${to.top - from.top}px`,
    '--land-s': to.height / from.height,
  } as CSSProperties;
  return (
    <span className="mw-land" data-testid="friend-landing" aria-hidden="true" style={way}>
      <span className="mw-land-in">
        {isSharp ? (
          // eslint-disable-next-line @next/next/no-img-element -- a sticker that is already in the phone; next/image would fetch it again in another size.
          <img className="mw-land-picture" src={LAST_STEP} alt="" draggable={false} onError={() => setIsSharp(false)} />
        ) : (
          <FriendSticker height={from.height} isResting />
        )}
      </span>
    </span>
  );
}
