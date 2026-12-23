import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export interface CardFont {
  name: string;
  data: Buffer;
  weight: 500 | 700;
  style: 'normal';
}

const FONT_TIMEOUT_MS = 4_000;
/** Google sends one plain TrueType file to a browser this old. The renderer cannot read WOFF2. */
const OLD_BROWSER =
  'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1';

let own: Promise<CardFont[]> | undefined;

/**
 * Fredoka from public/fonts, as two plain TrueType files, because the renderer reads neither WOFF2 nor
 * variable fonts. They were made once from the latin and latin-ext files, at the weights 500 and 700, with
 * fontTools (instancer, then merge). License: public/fonts/OFL-fredoka.txt.
 */
export function fredoka(): Promise<CardFont[]> {
  own ??= Promise.all([
    readFile(path.join(process.cwd(), 'src/components/share/fonts/Fredoka-Medium.ttf')),
    readFile(path.join(process.cwd(), 'src/components/share/fonts/Fredoka-Bold.ttf')),
  ]).then(([medium, bold]) => [
    { name: 'Fredoka', data: medium, weight: 500, style: 'normal' },
    { name: 'Fredoka', data: bold, weight: 700, style: 'normal' },
  ]);
  return own;
}

/**
 * A font for a script that Fredoka does not have, as the image renderer of Next gets its own fallbacks:
 * from Google Fonts, while the card is made. `text` asks for these letters only. Null when Google does
 * not answer in time.
 */
export async function googleFont(family: string, text?: string): Promise<Buffer | null> {
  const signal = AbortSignal.timeout(FONT_TIMEOUT_MS);
  try {
    const query = `family=${family}${text ? `&text=${encodeURIComponent(text)}` : ''}`;
    const css = await fetch(`https://fonts.googleapis.com/css2?${query}`, {
      headers: { 'User-Agent': OLD_BROWSER },
      cache: 'force-cache',
      signal,
    });
    const file = (await css.text()).match(/src: url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\) format\('(?:truetype|opentype)'\)/);
    if (!css.ok || !file) return null;
    const font = await fetch(file[1], { cache: 'force-cache', signal });
    return font.ok ? Buffer.from(await font.arrayBuffer()) : null;
  } catch (error) {
    console.warn(`[Share] No font ${family}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

const files = new Map<string, Promise<string | null>>();

/** The whole font as a file on disk, for the text engine of sharp, which reads only files. */
export function googleFontFile(family: string): Promise<string | null> {
  const known = files.get(family);
  if (known) return known;
  const file = googleFont(family).then(async (font) => {
    if (!font) return null;
    const name = `punkrose-card-${createHash('sha256').update(font).digest('hex').slice(0, 16)}.ttf`;
    const target = path.join(os.tmpdir(), name);
    await writeFile(target, font);
    return target;
  }).catch(() => null).then((target) => {
    if (!target) files.delete(family);
    return target;
  });
  files.set(family, file);
  return file;
}
