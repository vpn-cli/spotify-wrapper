import { getContrastRatio, mixColors } from '@/lib/contrast';
import type { DerivedPalette } from '@/lib/palette';

/**
 * The app's record player as pictures, for the card and for the page of a shared song. The renderer of
 * the card has no stylesheets and no conic gradients, so the parts of now-playing.css are drawn here
 * again. All sizes are in the pixels of the card.
 */
export const PLATTER = 556;
export const DISC = 500;
/** The arm: its box, where that box lies on the platter, the point it turns around, and its angle. */
export const ARM = { width: 200, height: 290, left: 366, top: 6, pivotX: 165, pivotY: 51.5, onRecord: 24 } as const;

/** The album color for the artist's name, darker until it is easy to read on the card. */
export function artistColor({ vibrant, light, dark }: DerivedPalette): string {
  for (let part = 1; part > 0; part -= 0.1) {
    const color = mixColors(vibrant, dark, part);
    if (getContrastRatio(color, light) >= 4.5) return color;
  }
  return dark;
}

const svg = (width: number, body: string, height = width) =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
  ).toString('base64')}`;

/** The plate under the record, with the dots on its rim (.vinyl-platter). */
export function platterArt({ vibrant, muted }: DerivedPalette) {
  const c = PLATTER / 2;
  return svg(
    PLATTER,
    `<circle cx="${c}" cy="${c}" r="${c - 1}" fill="#fff" fill-opacity="0.72" stroke="${muted}" stroke-width="2"/>
     <circle cx="${c}" cy="${c}" r="${c - 14}" fill="none" stroke="${mixColors(vibrant, '#ffffff', 0.45)}" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 15.1"/>`,
  );
}

/** The grooves, the shine and the label with its small face (.vinyl-grooves and .vinyl-label). */
export function recordArt({ vibrant, dark, muted }: DerivedPalette) {
  const c = DISC / 2;
  const ring = (r: number, width: number, opacity: number) =>
    `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#fff" stroke-opacity="${opacity}" stroke-width="${width}"/>`;
  const grooves = Array.from({ length: 21 }, (_, i) => ring(86 + i * 7.6, 2.4, 0.09)).join('');
  const gaps = ring(118, 2.6, 0.34) + ring(160, 2.6, 0.28) + ring(204, 2.6, 0.24);
  const shine = (from: number, to: number, opacity: number) => {
    const at = (deg: number) => `${c + 244 * Math.sin((deg * Math.PI) / 180)} ${c - 244 * Math.cos((deg * Math.PI) / 180)}`;
    return `<path d="M${c} ${c}L${at(from)}A244 244 0 0 1 ${at(to)}Z" fill="#fff" fill-opacity="${opacity}" filter="url(#soft)"/>`;
  };
  return svg(
    DISC,
    `<defs>
       <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter>
       <clipPath id="disc"><circle cx="${c}" cy="${c}" r="${c - 9}"/></clipPath>
     </defs>
     <g clip-path="url(#disc)">${shine(22, 62, 0.34)}${shine(204, 240, 0.24)}${grooves}${gaps}</g>
     <circle cx="${c}" cy="${c}" r="${c - 9}" fill="none" stroke="#000" stroke-opacity="0.1" stroke-width="2"/>
     <circle cx="${c}" cy="${c + 3}" r="76" fill="#000" fill-opacity="0.12"/>
     <circle cx="${c}" cy="${c}" r="75" fill="#fff" stroke="${muted}" stroke-width="2"/>
     <circle cx="${c}" cy="${c}" r="62" fill="none" stroke="${mixColors(vibrant, '#ffffff', 0.24)}" stroke-width="14"/>
     <circle cx="${c}" cy="${c}" r="55" fill="#fff"/>
     <g transform="translate(${c - 52} ${c - 54}) scale(3.25)">
       <ellipse cx="7.6" cy="19.4" rx="2.7" ry="1.6" fill="${mixColors(vibrant, '#ffffff', 0.48)}"/>
       <ellipse cx="24.4" cy="19.4" rx="2.7" ry="1.6" fill="${mixColors(vibrant, '#ffffff', 0.48)}"/>
       <circle cx="11" cy="15" r="1.9" fill="${dark}"/><circle cx="21" cy="15" r="1.9" fill="${dark}"/>
       <path d="M13.4 19.3q2.6 2.6 5.2 0" fill="none" stroke="${dark}" stroke-width="1.7" stroke-linecap="round"/>
     </g>`,
  );
}

/** The arm turns around its base, so it is a picture of its own. Both pictures have the same box. */
const armPicture = (body: string) => svg(ARM.width, `<g transform="translate(118 8) scale(2.35)">${body}</g>`, ARM.height);

/** The plate that holds the arm (.vinyl-tonearm-base). */
export function armBaseArt({ vibrant, muted }: DerivedPalette) {
  return armPicture(
    `<circle cx="20" cy="20" r="14.5" fill="#000" fill-opacity="0.1"/>
     <circle cx="20" cy="18.5" r="14" fill="#fff" stroke="${muted}" stroke-width="0.9"/>
     <circle cx="20" cy="18.5" r="8.4" fill="${mixColors(vibrant, '#ffffff', 0.16)}"/>`,
  );
}

/** The arm itself, straight down (.vinyl-tonearm-arm). */
export function armArt({ vibrant, dark, muted }: DerivedPalette) {
  return armPicture(
    `<rect x="13" y="0.8" width="14" height="12" rx="5" fill="${dark}" stroke="#fff" stroke-width="1.4"/>
     <path d="M20 18V66L15.5 82" fill="none" stroke="${dark}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
     <path d="M20 18V66L15.5 82" fill="none" stroke="${mixColors(vibrant, '#ffffff', 0.3)}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
     <g transform="rotate(15.7 13.3 89.7)">
       <rect x="6" y="79" width="14.6" height="21.6" rx="5.6" fill="#fff" stroke="${muted}" stroke-width="0.9"/>
       <rect x="8.3" y="81.2" width="10" height="17" rx="3.8" fill="${vibrant}"/>
       <rect x="10" y="83.2" width="2.2" height="6.5" rx="1.1" fill="#fff" fill-opacity="0.7"/>
     </g>
     <circle cx="20" cy="18.5" r="4.6" fill="${vibrant}"/>`,
  );
}

/** A strip of washi tape (.mw-tape). */
export function tapeArt({ vibrant }: DerivedPalette, width: number, height: number) {
  const zigzag = (x: number, inset: number) =>
    Array.from({ length: 7 }, (_, i) => `${i % 2 ? x + inset : x} ${((i / 6) * height).toFixed(1)}`);
  const outline = [...zigzag(0, 6), ...zigzag(width, -6).reverse()];
  return svg(
    width,
    `<defs><pattern id="stripes" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
       <rect width="10" height="20" fill="#fff" fill-opacity="0.4"/></pattern></defs>
     <path id="tape" d="M${outline.join('L')}Z" fill="${mixColors(vibrant, '#ffffff', 0.3)}"/>
     <path d="M${outline.join('L')}Z" fill="url(#stripes)"/>`,
    height,
  );
}
