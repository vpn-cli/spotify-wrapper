import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { SharedSong } from '@/app/api/share/sharedSong';
import type { DerivedPalette } from '@/lib/palette';
import { hasTallLetters, splitTitle } from './cardText';
import { ARM, armArt, armBaseArt, artistColor, DISC, PLATTER, platterArt, recordArt } from './recordArt';
import './shared-song.css';

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;
const line = (index: number) => ({ '--ss-line': index }) as CSSProperties;

/** The page takes its colors from the song, as the app does. The root values are the app's own rose. */
const pageColors = (palette: DerivedPalette) =>
  ({
    '--color-bg': palette.bg,
    '--color-light': palette.light,
    '--color-muted': palette.muted,
    '--color-dark': palette.dark,
    '--color-vibrant': palette.vibrant,
    '--on-vibrant': palette.onVibrant,
    '--color-text-muted': palette.textMuted,
    '--color-surface': `color-mix(in srgb, ${palette.bg} 50%, #ffffff)`,
    '--ss-artist': artistColor(palette),
  }) as CSSProperties;

/* The pictures are small data addresses and covers from Spotify, so next/image has nothing to add. */
/* eslint-disable @next/next/no-img-element */
function RecordPlayer({ palette, cover }: { palette: DerivedPalette; cover: string | null }) {
  const arm: CSSProperties = {
    left: percent(ARM.left, PLATTER),
    top: percent(ARM.top, PLATTER),
    width: percent(ARM.width, PLATTER),
    transformOrigin: `${percent(ARM.pivotX, ARM.width)} ${percent(ARM.pivotY, ARM.height)}`,
  };
  return (
    <div className="ss-player" aria-hidden="true">
      <img className="ss-platter" src={platterArt(palette)} alt="" />
      <div className="ss-disc" style={{ inset: percent((PLATTER - DISC) / 2, PLATTER) }}>
        <div className="ss-disc-face">
          {cover && <img src={cover} alt="" width={640} height={640} fetchPriority="high" referrerPolicy="no-referrer" />}
        </div>
        <img className="ss-grooves" src={recordArt(palette)} alt="" />
      </div>
      <img className="ss-arm-base" src={armBaseArt(palette)} alt="" style={arm} />
      <img className="ss-arm" src={armArt(palette)} alt="" style={arm} />
      <img className="ss-sticker" src="/stickers/snoopy-v1/r4c3.png" alt="" width={126} height={160} />
    </div>
  );
}

/** What a friend sees who opens the link of a shared song. It needs no login. */
export function SharedSongPage({ song, palette }: { song: SharedSong; palette: DerivedPalette }) {
  const { name, detail } = splitTitle(song.title);
  return (
    <main className="ss-page font-pixel" style={pageColors(palette)}>
      <p className="ss-brand mw-tape">punkrose</p>
      <div className="ss-layout">
        <RecordPlayer palette={palette} cover={song.cover} />
        <div className="ss-words">
          <p className="ss-note" style={line(0)}>Someone picked this song for you</p>
          <h1
            className="ss-title"
            style={line(1)}
            dir="auto"
            data-long={name.length > 40 || undefined}
            data-tall={hasTallLetters(name) || undefined}
          >
            {name}
            {detail && <span className="ss-detail">{detail}</span>}
          </h1>
          {song.artists.length > 0 && (
            <p className="ss-artists" style={line(2)} dir="auto">{song.artists.join(', ')}</p>
          )}
          <div className="ss-actions" style={line(3)}>
            <a className="ss-listen mw-btn-primary" href={`https://open.spotify.com/track/${song.trackId}`}>
              Listen on Spotify
            </a>
            <Link className="ss-open mw-btn-secondary mw-paper-btn" href="/" prefetch={false}>
              Open punkrose
            </Link>
          </div>
          <p className="ss-about" style={line(4)}>punkrose is a cozy music player for your Spotify.</p>
        </div>
      </div>
    </main>
  );
}
