import { seasonAt } from '@/lib/season';
import { SEASON_TRACK_CHANGE, trackChange, winterTrackChange } from './stickerConfig';

/** The New Year has its own, small set for a song change on its first days only. */
const NEW_YEAR_SET_DAYS = 2;

/**
 * The stickers for a song change on this day.
 *
 * The look of the New Year stays for all of January. Its set here has three stickers: for a whole month that would
 * be the same pictures again and again. So from 3 January on the winter Snoopys and the usual ones come back.
 */
export function songChangeStickers(now: Date): readonly string[] {
  const season = seasonAt(now);
  if (season && !(season === 'newyear' && now.getDate() > NEW_YEAR_SET_DAYS)) return SEASON_TRACK_CHANGE[season];
  const isWinter = [11, 0, 1].includes(now.getMonth());
  return isWinter ? [...winterTrackChange, ...trackChange] : trackChange;
}
