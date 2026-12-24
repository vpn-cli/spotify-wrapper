import { seasonAt, type Season } from '@/lib/season';

/**
 * Configuration and mappings for Snoopy stickers.
 *
 * Single on/off flag:
 * SNOOPY_STICKERS_ENABLED = true  -> Use Snoopy sticker icons
 * SNOOPY_STICKERS_ENABLED = false -> Restore previous/default icons
 */
export const SNOOPY_STICKERS_ENABLED = true;

/**
 * The second sheet of stickers (Vipin, 24 Dec 2026), named after what Snoopy does. The holiday looks use some of
 * them too: those files are in snoopy-winter, the others in snoopy-v2.
 */
const HOLIDAY_FILES = ['snowman', 'skating', 'blue-puffer', 'pink-puffer-heart', 'pink-puffer-woodstock', 'happy-dance', 'pompoms', 'birthday-cake'] as const;
export const MEMORY_STICKERS = ['flowers-bunch', 'red-flowers', 'red-flower-frame', 'hibiscus', 'woodstock-flower', 'love-letters', 'heart-frame', 'heart-box', 'heart-wings', 'star-frame', 'bow-strawberries', 'hug-bow'] as const;
export type NewSticker = (typeof HOLIDAY_FILES)[number] | (typeof MEMORY_STICKERS)[number]
  | 'guitar' | 'headphones-pink-record' | 'headphones-mauve-record' | 'headphones-black-record' | 'nightcap' | 'glasses-thumb' | 'pink-dino'
  | 'skateboard' | 'cookie' | 'cat-suit' | 'strawberries' | 'sunflower' | 'banana' | 'grumpy' | 'pink-blanket';

/** The address of a sticker: r2c3 is a cell of the first sheet, a name is from the second one. */
export function stickerSrc(file: string): string {
  if (/^r\dc\d$/.test(file)) return `/stickers/snoopy-v1/${file}.png`;
  return `/stickers/${(HOLIDAY_FILES as readonly string[]).includes(file) ? 'snoopy-winter' : 'snoopy-v2'}/${file}.webp`;
}

/** Who stands on the cover when the song changes, one after the other. */
export const trackChange = [
  'r2c3', 'guitar', 'r2c4', 'pink-dino', 'headphones-pink-record', 'r3c1', 'skateboard', 'cat-suit',
  'r5c2', 'happy-dance', 'strawberries', 'headphones-mauve-record', 'banana', 'pompoms', 'cookie', 'sunflower',
] as const;
/** They join from December to February. */
export const winterTrackChange = ['snowman', 'pink-puffer-heart', 'skating', 'blue-puffer', 'pink-puffer-woodstock'] as const;

export const moments = {
  queueEmpty: 'headphones-black-record',
  searchEmpty: 'glasses-thumb',
  lyricsMissing: 'r4c1',
  lyricsNap: 'r5c3',
  loading: 'skateboard',
  error: 'grumpy',
  notFound: 'r5c1',
  addedToQueue: 'r5c2',
  addedToPlaylist: 'happy-dance',
  nothingNext: 'pink-blanket',
  installed: 'pompoms',
  memorySaved: 'r3c4',
} as const;

export type MomentSlot = keyof typeof moments;

export const SNOOPY_STICKER_MAP = {
  header: 'r4c4',             // party hat and cake
  kawaiiCard: 'r4c2',         // strawberry costume
  continueListening: 'r2c4',  // dinosaur snoopy
  recentlyPlayed: 'r4c1',     // reading a book
  queueTab: 'r1c4',           // big bow
  queueModal: 'r1c4',         // big bow
  birthdayMix: 'birthday-cake',
  topTracks: 'headphones-pink-record',
  vibes: 'guitar',
  sleepTimer: 'nightcap',
  memories: 'r3c4',           // scrapbook / memory
  restingWave: 'r5c3',        // resting / sleeping
  progressThumb: 'r5c2',      // progress bar handle
  r1c1: 'r1c1',
  r1c2: 'r1c2',
  r1c3: 'r1c3',
  r1c4: 'r1c4',
  r2c1: 'r2c1',
  r2c2: 'r2c2',
  r2c3: 'r2c3',
  r2c4: 'r2c4',
  r3c1: 'r3c1',
  r3c2: 'r3c2',
  r3c3: 'r3c3',
  r3c4: 'r3c4',
  r4c1: 'r4c1',
  r4c2: 'r4c2',
  r4c3: 'r4c3',
  r4c4: 'r4c4',
  r5c1: 'r5c1',
  r5c2: 'r5c2',
  r5c3: 'r5c3',
} as const;

export type StickerSlot = keyof typeof SNOOPY_STICKER_MAP | NewSticker;

/** What Snoopy wears on the holidays (files in public/stickers/snoopy-winter). The other places keep their sticker. */
export const SEASON_STICKERS: Record<Season, Partial<Record<StickerSlot, NewSticker>>> = {
  christmas: { queueTab: 'pink-puffer-heart', queueModal: 'pink-puffer-heart', progressThumb: 'skating' },
  eve: { queueTab: 'pompoms', queueModal: 'pompoms', progressThumb: 'skating' },
  newyear: { queueTab: 'pompoms', queueModal: 'pompoms' },
};
/** Who stands on the cover when the song changes, on the holidays. */
export const SEASON_TRACK_CHANGE: Record<Season, readonly NewSticker[]> = {
  christmas: ['snowman', 'pink-puffer-woodstock', 'skating', 'blue-puffer'],
  eve: ['pompoms', 'happy-dance', 'birthday-cake'],
  newyear: ['pompoms', 'happy-dance', 'birthday-cake'],
};

/** The stickers for a song change on this day. */
export function songChangeStickers(now: Date): readonly string[] {
  const season = seasonAt(now);
  if (season) return SEASON_TRACK_CHANGE[season];
  const isWinter = [11, 0, 1].includes(now.getMonth());
  return isWinter ? [...winterTrackChange, ...trackChange] : trackChange;
}
