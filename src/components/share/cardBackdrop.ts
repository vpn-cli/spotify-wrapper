import { mixColors } from '@/lib/contrast';
import type { DerivedPalette } from '@/lib/palette';
import { ARM, armArt, armBaseArt, DISC, PLATTER, platterArt, recordArt, tapeArt } from './recordArt';

export const CARD = { width: 1200, height: 630 } as const;
/** The strip of tape under the words: its box, and its angle. The name of the app goes on it. */
export const TAPE = { width: 268, height: 66, left: 626, top: 528, angle: -2 } as const;

const PLATE = { left: 44, top: (CARD.height - PLATTER) / 2 };
const EDGE = 9;
const STICKER = { width: 134, height: 170, left: CARD.width - 40 - 134, top: CARD.height - 26 - 170 };

interface Backdrop {
  palette: DerivedPalette;
  /** Pictures as data addresses. Without a cover the record is a plain one in the color of the card. */
  cover: string | null;
  sticker: string | null;
}

/** Everything on the card but the words, as one drawing. */
export function cardBackdrop({ palette, cover, sticker }: Backdrop): string {
  const { bg, light, muted, vibrant } = palette;
  const x = PLATE.left + PLATTER / 2;
  const y = PLATE.top + PLATTER / 2;
  const r = DISC / 2;
  const arm = { left: PLATE.left + ARM.left, top: PLATE.top + ARM.top };
  const picture = (href: string, left: number, top: number, width: number, height: number, more = '') =>
    `<image href="${href}" x="${left}" y="${top}" width="${width}" height="${height}" ${more}/>`;

  // The line of a CSS gradient at 115 degrees: long enough that the corners get the first and the last color.
  const angle = (115 * Math.PI) / 180;
  const half = (CARD.width * Math.abs(Math.sin(angle)) + CARD.height * Math.abs(Math.cos(angle))) / 2;
  const [dx, dy] = [Math.sin(angle) * half, -Math.cos(angle) * half];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}">
    <defs>
      <linearGradient id="paper" gradientUnits="userSpaceOnUse" x1="${CARD.width / 2 - dx}" y1="${CARD.height / 2 - dy}" x2="${CARD.width / 2 + dx}" y2="${CARD.height / 2 + dy}">
        <stop offset="0" stop-color="${muted}"/><stop offset="0.46" stop-color="${light}"/><stop offset="1" stop-color="${bg}"/>
      </linearGradient>
      <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>
      <clipPath id="record"><circle cx="${x}" cy="${y}" r="${r - EDGE}"/></clipPath>
    </defs>
    <rect width="100%" height="100%" fill="url(#paper)"/>
    ${picture(platterArt(palette), PLATE.left, PLATE.top, PLATTER, PLATTER)}
    <circle cx="${x}" cy="${y + 26}" r="${r - 10}" fill="${mixColors(vibrant, '#000000', 0.7)}" fill-opacity="0.4" filter="url(#shadow)"/>
    <circle cx="${x}" cy="${y}" r="${r + 2}" fill="${muted}"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>
    <circle cx="${x}" cy="${y}" r="${r - EDGE}" fill="${vibrant}"/>
    ${cover ? picture(cover, x - r + EDGE, y - r + EDGE, DISC - 2 * EDGE, DISC - 2 * EDGE, 'clip-path="url(#record)"') : ''}
    ${picture(recordArt(palette), x - r, y - r, DISC, DISC)}
    ${picture(armBaseArt(palette), arm.left, arm.top, ARM.width, ARM.height)}
    ${picture(armArt(palette), arm.left, arm.top, ARM.width, ARM.height, `transform="rotate(${ARM.onRecord} ${arm.left + ARM.pivotX} ${arm.top + ARM.pivotY})"`)}
    ${picture(tapeArt(palette, TAPE.width, TAPE.height), TAPE.left, TAPE.top, TAPE.width, TAPE.height, `transform="rotate(${TAPE.angle} ${TAPE.left + TAPE.width / 2} ${TAPE.top + TAPE.height / 2})"`)}
    ${sticker ? picture(sticker, STICKER.left, STICKER.top, STICKER.width, STICKER.height) : ''}
  </svg>`;
}
