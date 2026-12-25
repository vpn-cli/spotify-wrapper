import { seasonAt } from '@/lib/season';
import { SEASON_TRACK_CHANGE, trackChange, winterTrackChange } from './stickerConfig';

/** The stickers for a song change on this day. */
export function songChangeStickers(now: Date): readonly string[] {
  const season = seasonAt(now);
  if (season) return SEASON_TRACK_CHANGE[season];
  const isWinter = [11, 0, 1].includes(now.getMonth());
  return isWinter ? [...winterTrackChange, ...trackChange] : trackChange;
}
