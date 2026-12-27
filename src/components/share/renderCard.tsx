import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { loadCover } from '@/app/api/share/cover';
import type { SharedSong } from '@/app/api/share/sharedSong';
import { generatePalette } from '@/lib/palette';
import { CARD, cardBackdrop } from './cardBackdrop';
import { fredoka } from './cardFonts';
import {
  artistLine, layOutText, loadSharp, splitTitle, withoutEmoji, type CardText, type TextBox,
} from './cardText';
import { artistColor } from './recordArt';
import { SongCard, WORDS_WIDTH, type SongCardProps } from './SongCard';

const COVER_PX = 640;
const RENDER_TIMEOUT_MS = 4_000;

export interface RenderedCard {
  body: Uint8Array<ArrayBuffer>;
  type: 'image/jpeg' | 'image/png';
  /** False when a part did not load in time (the cover, a font), so this card must not live long. */
  isComplete: boolean;
}

const readSticker = () =>
  readFile(path.join(process.cwd(), 'public/stickers/snoopy-v1/r4c3.png')).then(
    (file) => `data:image/png;base64,${file.toString('base64')}`,
    () => null,
  );

/** A square JPEG that the renderer can read, whatever the cover was. */
async function squareCover(cover: Buffer): Promise<string | null> {
  const sharp = await loadSharp();
  try {
    if (sharp) {
      const square = await sharp(cover).resize(COVER_PX, COVER_PX, { fit: 'cover' }).jpeg({ quality: 90 }).toBuffer();
      return `data:image/jpeg;base64,${square.toString('base64')}`;
    }
  } catch {
    return null;
  }
  const isJpeg = cover[0] === 0xff && cover[1] === 0xd8;
  return isJpeg ? `data:image/jpeg;base64,${cover.toString('base64')}` : null;
}

async function drawWords(props: SongCardProps): Promise<Uint8Array<ArrayBuffer>> {
  const extra = [props.title, props.detail, props.artists].flatMap((text) => (text?.kind === 'text' ? text.fonts : []));
  const image = new ImageResponse(<SongCard {...props} />, { ...CARD, fonts: [...(await fredoka()), ...extra] });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The card took too long')), RENDER_TIMEOUT_MS);
  });
  return Promise.race([image.arrayBuffer(), late]).then((bytes) => new Uint8Array(bytes)).finally(() => clearTimeout(timer));
}

/**
 * Chat apps on a computer wait only a moment for the picture. next/og needs seconds for the record and its
 * shadow, and sharp a tenth of one, so next/og draws the words alone.
 */
async function draw(backdrop: string, words: SongCardProps): Promise<RenderedCard> {
  const sharp = await loadSharp();
  if (!sharp) {
    // next/og leaves out the pictures inside this drawing: the cover, the arm, Snoopy.
    const src = `data:image/svg+xml;base64,${Buffer.from(backdrop).toString('base64')}`;
    return { body: await drawWords({ ...words, backdrop: src }), type: 'image/png', isComplete: false };
  }
  const jpeg = await sharp(Buffer.from(backdrop))
    .composite([{ input: Buffer.from(await drawWords(words)) }])
    .jpeg({ quality: 86, chromaSubsampling: '4:4:4' })
    .toBuffer();
  return { body: new Uint8Array(jpeg), type: 'image/jpeg', isComplete: true };
}

const NO_TITLE: CardText = { kind: 'text', text: 'A song for you', size: 84, maxLines: 2, keepWords: true, fonts: [] };

function textWithoutEmoji<T extends CardText | null>(text: T): T | null {
  if (text?.kind !== 'text') return text;
  const rest = withoutEmoji(text.text);
  return rest ? { ...text, text: rest } : null;
}

/** The preview picture of a song. A part that cannot be drawn well is left out; the rest still comes. */
export async function renderCard(song: SharedSong): Promise<RenderedCard> {
  const palette = generatePalette(song.color ?? undefined);
  const { name, detail: afterName } = splitTitle(song.title);
  const by = artistLine(song.artists);
  const layOut = (text: string, box: Omit<TextBox, 'width'>) => layOutText(text, { width: WORDS_WIDTH, ...box });

  const [cover, sticker, title, detail, artists] = await Promise.all([
    loadCover(song.cover).then((file) => file && squareCover(file)),
    readSticker(),
    layOut(name, {
      id: 'title',
      sizes: [142, 126, 112, 98, 84, 72, 62, 54, 46],
      maxHeight: afterName ? 204 : 256,
      lineHeight: 1.04,
      weight: 700,
      color: palette.dark,
    }),
    afterName
      ? layOut(afterName, {
          id: 'detail', sizes: [36, 32], maxHeight: 78, lineHeight: 1.2, weight: 500, color: palette.textMuted,
        })
      : null,
    by
      ? layOut(by, {
          id: 'artists', sizes: [46, 40, 36], maxHeight: 94, lineHeight: 1.16, weight: 700, color: artistColor(palette),
        })
      : null,
  ]);

  const backdrop = cardBackdrop({ palette, cover, sticker });
  const words: SongCardProps = { palette, title: title ?? NO_TITLE, detail, artists };
  const hasAllParts =
    title !== null && (cover !== null) === (song.cover !== null) && (detail !== null) === (afterName !== null) &&
    (artists !== null) === (by !== '');
  try {
    const card = await draw(backdrop, words);
    return { ...card, isComplete: card.isComplete && hasAllParts };
  } catch (error) {
    // The renderer gets the pictures of emoji from another server. This card needs no other server.
    console.warn('[Share] The full card failed:', error instanceof Error ? error.message : error);
    const plain = {
      palette,
      title: textWithoutEmoji(words.title) ?? NO_TITLE,
      detail: textWithoutEmoji(detail),
      artists: textWithoutEmoji(artists),
    };
    return { ...(await draw(backdrop, plain)), isComplete: false };
  }
}
