import React, { memo, useMemo } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { Snowflake } from './Snowflake';
import { useSeasonStore } from './seasonStore';

/** About how long one snowfall lasts. Then the last flakes land and nothing is drawn any more (battery). */
const SNOWFALL_S = 40;

interface Flake {
  left: number;
  size: number;
  fall: number;
  delay: number;
  sway: number;
  turns: number;
  isStar: boolean;
}

const makeFlakes = (count: number): Flake[] =>
  Array.from({ length: count }, (_, i) => {
    const isStar = i % 3 === 0;
    const near = Math.random();
    return {
      // One flake in each strip of the screen, so there are no holes and no heaps.
      left: ((i + Math.random()) / count) * 100,
      isStar,
      size: isStar ? 13 + near * 11 : 5 + near * 5,
      // The near (large) flakes fall faster.
      fall: 15 - near * 6 + Math.random() * 2,
      delay: Math.random() * 9,
      sway: 8 + Math.random() * 18,
      turns: Math.random() < 0.5 ? -1 : 1,
    };
  });

/** Snow over the whole app. It starts with the app, with each new song and with "Let it snow". */
export const SeasonSnow = memo(function SeasonSnow({ count }: { count: number }) {
  const flurry = useSeasonStore((s) => s.flurry);
  const trackId = useSpotifyPlayerStore((s) => s.currentTrack?.uri ?? '');
  const run = `${flurry}:${trackId}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new run gets new flakes
  const flakes = useMemo(() => makeFlakes(count), [count, run]);
  return (
    <div key={run} aria-hidden="true" data-testid="season-snow" className="mw-snow">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="mw-snow-fall"
          style={{ left: `${f.left}%`, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s`, animationIterationCount: Math.max(1, Math.round(SNOWFALL_S / f.fall)) }}
        >
          <span
            className="mw-snow-sway"
            style={{ '--sway': `${f.sway}px`, '--turn': `${f.turns * 90}deg`, animationDuration: `${f.fall / 3}s`, animationDelay: `${f.delay}s`, animationIterationCount: Math.max(1, Math.round(SNOWFALL_S / f.fall)) * 3 } as React.CSSProperties}
          >
            {f.isStar ? <Snowflake size={f.size} /> : <i className="mw-snow-dot" style={{ width: f.size, height: f.size }} />}
          </span>
        </span>
      ))}
    </div>
  );
});
