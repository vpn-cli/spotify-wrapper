import { googleFont, googleFontFile, type CardFont } from './cardFonts';

export interface TextBox {
  /** Different for each text on a card: the renderer keeps one font for each font name. */
  id: string;
  width: number;
  /** Font sizes to try, the largest first. */
  sizes: number[];
  maxHeight: number;
  lineHeight: number;
  weight: 500 | 700;
  color: string;
}

/** A text that is ready for the card. The renderer writes plain scripts itself; the others are a picture. */
export type CardText =
  | { kind: 'text'; text: string; size: number; maxLines: number; keepWords: boolean; fonts: CardFont[] }
  | { kind: 'picture'; src: string; width: number; height: number };

/** The characters in the two Fredoka files (see cardFonts.ts). */
const IN_FREDOKA =
  /^[\u0020-\u007e\u00a0-\u00ff\u0131\u0141\u0142\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02c7\u02da\u02dc\u02dd\u0300\u0301\u0303\u0304\u0308\u2013\u2014\u2018-\u201a\u201c-\u201e\u2020\u2022\u2026\u2039\u203a\u2044\u20aa\u20ac\u2122\u2212]$/u;
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/u;

/**
 * Rounded fonts that go well with Fredoka.
 *
 * `shaped` scripts join, stack or reorder their letters. The renderer of next/og puts one glyph after the
 * other, so it writes Hindi wrong. The text engine of sharp (HarfBuzz) writes these as a picture.
 */
const SCRIPTS: { letters: RegExp; family: string; name: string; shaped?: true }[] = [
  { letters: /\p{Script=Devanagari}/u, family: 'Baloo+2:wght@700', name: 'Baloo 2', shaped: true },
  { letters: /\p{Script=Arabic}/u, family: 'Baloo+Bhaijaan+2:wght@700', name: 'Baloo Bhaijaan 2', shaped: true },
  { letters: /\p{Script=Bengali}/u, family: 'Baloo+Da+2:wght@700', name: 'Baloo Da 2', shaped: true },
  { letters: /\p{Script=Tamil}/u, family: 'Baloo+Thambi+2:wght@700', name: 'Baloo Thambi 2', shaped: true },
  { letters: /\p{Script=Telugu}/u, family: 'Baloo+Tammudu+2:wght@700', name: 'Baloo Tammudu 2', shaped: true },
  { letters: /\p{Script=Kannada}/u, family: 'Baloo+Tamma+2:wght@700', name: 'Baloo Tamma 2', shaped: true },
  { letters: /\p{Script=Malayalam}/u, family: 'Baloo+Chettan+2:wght@700', name: 'Baloo Chettan 2', shaped: true },
  { letters: /\p{Script=Gujarati}/u, family: 'Baloo+Bhai+2:wght@700', name: 'Baloo Bhai 2', shaped: true },
  { letters: /\p{Script=Gurmukhi}/u, family: 'Baloo+Paaji+2:wght@700', name: 'Baloo Paaji 2', shaped: true },
  { letters: /\p{Script=Hebrew}/u, family: 'Fredoka:wght@700', name: 'Fredoka', shaped: true },
  { letters: /\p{Script=Thai}/u, family: 'Mali:wght@700', name: 'Mali', shaped: true },
  { letters: /\p{Script=Hangul}/u, family: 'Jua', name: 'Jua' },
  { letters: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, family: 'M+PLUS+Rounded+1c:wght@800', name: 'M PLUS Rounded 1c' },
  { letters: /\p{Script=Han}/u, family: 'Noto+Sans+SC:wght@800', name: 'Noto Sans SC' },
  { letters: /[\p{Script=Cyrillic}\p{Script=Greek}]/u, family: 'M+PLUS+Rounded+1c:wght@800', name: 'M PLUS Rounded 1c' },
  { letters: /\p{Script=Latin}/u, family: 'Baloo+2:wght@700', name: 'Baloo 2' },
];
const SYMBOLS = { family: 'M+PLUS+Rounded+1c:wght@800', name: 'M PLUS Rounded 1c' };

const WIDTHS: [RegExp, number][] = [
  [/[ ',.:;|!Iijl[\]]/, 0.26],
  [/[(){}"\-1frt]/, 0.4],
  [/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uff60]/u, 1],
  [/[Wm%M@]/, 0.95],
  [/[A-Z&#_w]/, 0.68],
];

const widthOf = (text: string) =>
  Array.from(text).reduce((sum, char) => sum + (WIDTHS.find(([kind]) => kind.test(char))?.[1] ?? 0.56), 0);

/** How many lines the text needs, from the usual widths of its letters. */
function countLines(text: string, lineWidth: number, keepWords: boolean): number {
  let lines = 1;
  let used = 0;
  const parts = keepWords ? text.split(/(?<= )/) : Array.from(text);
  for (const part of parts) {
    const width = widthOf(part);
    if (used + widthOf(part.trimEnd()) <= lineWidth) {
      used += width;
    } else if (width > lineWidth) {
      // One word that is longer than a line breaks inside.
      const total = used + width;
      lines += Math.floor(total / lineWidth);
      used = total % lineWidth;
    } else {
      lines += 1;
      used = width;
    }
  }
  return lines;
}

const linesAt = (size: number, box: TextBox) => Math.max(1, Math.floor(box.maxHeight / (size * box.lineHeight)));

function fitSize(text: string, box: TextBox, keepWords: boolean): number {
  const longestWord = Math.max(...text.split(' ').map(widthOf));
  const fits = (size: number) =>
    countLines(text, box.width / size, keepWords) <= linesAt(size, box) &&
    (!keepWords || longestWord <= box.width / size);
  // A script without spaces breaks anywhere, so a short title would leave one letter on the second line.
  const onOneLine = (size: number) => size >= box.sizes[0] * 0.6 && widthOf(text) <= box.width / size;
  return (keepWords ? undefined : box.sizes.find(onOneLine)) ?? box.sizes.find(fits) ?? box.sizes[box.sizes.length - 1];
}

/** Hindi, Arabic, Thai and others have marks above and below the letters, so their lines need more height. */
export const hasTallLetters = (text: string) => SCRIPTS.some((script) => script.shaped && script.letters.test(text));

export const withoutEmoji = (text: string) =>
  Array.from(text).filter((char) => IN_FREDOKA.test(char) || !EMOJI.test(char)).join('').replace(/\s+/g, ' ').trim();

const escapeMarkup = (text: string) =>
  text.replace(/[&<>'"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** The text as a picture. It gets smaller, and then shorter, until it fits. */
async function shapeText(text: string, font: { family: string; name: string }, box: TextBox): Promise<CardText | null> {
  const [sharp, fontfile] = await Promise.all([loadSharp(), googleFontFile(font.family)]);
  if (!sharp || !fontfile) return null;

  const draw = (words: string, size: number) =>
    sharp({
      text: {
        text: `<span foreground="${box.color}">${escapeMarkup(words)}</span>`,
        fontfile,
        font: `${font.name} Bold ${size}`,
        width: box.width,
        wrap: 'word-char',
        rgba: true,
        dpi: 72,
      },
    }).png().toBuffer({ resolveWithObject: true });

  const letters = Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
  const smallest = box.sizes[box.sizes.length - 1];
  let picture = await draw(text, box.sizes[0]);
  for (const size of box.sizes.slice(1)) {
    if (picture.info.height <= box.maxHeight) break;
    picture = await draw(text, size);
  }
  for (let keep = letters.length; picture.info.height > box.maxHeight && keep > 8; ) {
    keep = Math.floor(keep * 0.8);
    picture = await draw(`${letters.slice(0, keep).join('').trimEnd()}…`, smallest);
  }
  return {
    kind: 'picture',
    src: `data:image/png;base64,${picture.data.toString('base64')}`,
    width: picture.info.width,
    height: picture.info.height,
  };
}

/** sharp comes with Next. Without it a card still works: no shaped scripts, and a PNG in place of a JPEG. */
export const loadSharp = () => import('sharp').then((module) => module.default).catch(() => null);

/** Null when no font can write this text well. Then the card says something else. */
export async function layOutText(raw: string, box: TextBox): Promise<CardText | null> {
  const foreign = Array.from(raw).filter((char) => !IN_FREDOKA.test(char) && !EMOJI.test(char));
  const shaped = SCRIPTS.find((script) => script.shaped && script.letters.test(raw));
  if (shaped) {
    // Each of these fonts has its own script and Latin.
    if (foreign.some((char) => /\p{L}/u.test(char) && !shaped.letters.test(char) && !/\p{Script=Latin}/u.test(char))) return null;
    return shapeText(withoutEmoji(raw), shaped, box).catch((error) => {
      console.warn('[Share] The text engine failed:', error instanceof Error ? error.message : error);
      return null;
    });
  }

  const wanted = new Map<string, { name: string; letters: string }>();
  for (const char of foreign) {
    const script = SCRIPTS.find((candidate) => candidate.letters.test(char));
    if (!script && /\p{L}/u.test(char)) return null;
    const { family, name } = script ?? SYMBOLS;
    const entry = wanted.get(family) ?? { name, letters: '' };
    if (!entry.letters.includes(char)) entry.letters += char;
    wanted.set(family, entry);
  }
  const fonts = await Promise.all(
    Array.from(wanted, async ([family, { name, letters }]) => {
      const data = await googleFont(family, letters);
      return data && ({ name: `${name} ${box.id}`, data, weight: box.weight, style: 'normal' } satisfies CardFont);
    }),
  );
  if (fonts.some((font) => !font)) return null;

  // Korean breaks between words. Japanese and Chinese have no spaces, so they break anywhere.
  const keepWords = !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(raw);
  const size = fitSize(raw, box, keepWords);
  return { kind: 'text', text: raw, size, maxLines: linesAt(size, box), keepWords, fonts: fonts as CardFont[] };
}

/**
 * The name of the song, and what comes after it: "Karma Police - Remastered", "Fortnight (feat. Post
 * Malone)". The card writes the second part small, so that the name stays large.
 */
export function splitTitle(title: string): { name: string; detail: string | null } {
  const [, name, afterDash, inBrackets] =
    /^(.+?)\s+(?:[-–]\s+(.+)|[([]([^()[\]]+)[)\]])$/u.exec(title) ?? [];
  return name ? { name, detail: afterDash ?? inBrackets } : { name: title, detail: null };
}

/** The first artists, and how many more there are: a card has room for about three names. */
export function artistLine(artists: string[]): string {
  const shown = artists.length > 4 ? artists.slice(0, 3) : artists;
  const more = artists.length - shown.length;
  return `${shown.join(', ')}${more ? ` and ${more} more` : ''}`;
}
