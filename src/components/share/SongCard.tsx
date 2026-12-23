import type { DerivedPalette } from '@/lib/palette';
import { mixColors } from '@/lib/contrast';
import type { CardText } from './cardText';
import { ARM, armArt, armBaseArt, artistColor, DISC, PLATTER, platterArt, recordArt, tapeArt } from './recordArt';

export const CARD = { width: 1200, height: 630 } as const;
/** The space for the words, to the right of the record. */
export const WORDS_WIDTH = 548;

/** From the top edge to the head of the sticker. */
export const WORDS_HEIGHT = 414;

export interface SongCardProps {
  palette: DerivedPalette;
  /** A picture as a data address, or null: then the record is a plain one in the color of the card. */
  cover: string | null;
  sticker: string | null;
  title: CardText;
  detail: CardText | null;
  artists: CardText | null;
}

function Words({ text, color, weight, lineHeight }: { text: CardText; color: string; weight: 500 | 700; lineHeight: number }) {
  if (text.kind === 'picture') {
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return <img src={text.src} width={text.width} height={text.height} />;
  }
  return (
    <div
      style={{
        display: 'block',
        maxWidth: WORDS_WIDTH,
        color,
        fontSize: text.size,
        fontWeight: weight,
        lineHeight,
        lineClamp: text.maxLines,
        wordBreak: text.keepWords ? 'break-word' : 'normal',
        fontFamily: ['Fredoka', ...text.fonts.map((font) => font.name)].join(', '),
      }}
    >
      {text.text}
    </div>
  );
}

/**
 * The preview picture of a shared song: the app's own record player with the song on it. It is made to be
 * read at 300 px wide, where most chats show it. next/og draws it, so only flex boxes and inline styles.
 */
export function SongCard({ palette, cover, sticker, title, detail, artists }: SongCardProps) {
  const { bg, light, muted, dark, vibrant, textMuted } = palette;
  const recordLeft = 44;
  const recordTop = (CARD.height - PLATTER) / 2;
  const discInset = (PLATTER - DISC) / 2;
  const armLeft = recordLeft + ARM.left;
  const armTop = recordTop + ARM.top;
  /* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        width: '100%',
        height: '100%',
        fontFamily: 'Fredoka',
        backgroundColor: bg,
        backgroundImage: `linear-gradient(115deg, ${muted} 0%, ${light} 46%, ${bg} 100%)`,
      }}
    >
      <img src={platterArt(palette)} width={PLATTER} height={PLATTER} style={{ position: 'absolute', left: recordLeft, top: recordTop }} />
      <div
        style={{
          position: 'absolute',
          display: 'flex',
          left: recordLeft + discInset,
          top: recordTop + discInset,
          width: DISC,
          height: DISC,
          borderRadius: DISC,
          border: '9px solid #ffffff',
          backgroundColor: vibrant,
          boxShadow: `0 26px 44px -10px ${mixColors(vibrant, '#000000', 0.7)}66, 0 0 0 2px ${muted}`,
          overflow: 'hidden',
        }}
      >
        {cover && <img src={cover} width={DISC - 18} height={DISC - 18} style={{ borderRadius: DISC }} />}
      </div>
      <img
        src={recordArt(palette)}
        width={DISC}
        height={DISC}
        style={{ position: 'absolute', left: recordLeft + discInset, top: recordTop + discInset }}
      />
      <img src={armBaseArt(palette)} width={ARM.width} height={ARM.height} style={{ position: 'absolute', left: armLeft, top: armTop }} />
      <img
        src={armArt(palette)}
        width={ARM.width}
        height={ARM.height}
        style={{
          position: 'absolute',
          left: armLeft,
          top: armTop,
          transform: `rotate(${ARM.onRecord}deg)`,
          transformOrigin: `${ARM.pivotX}px ${ARM.pivotY}px`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: 634,
          top: 34,
          width: WORDS_WIDTH,
          height: WORDS_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <Words text={title} color={dark} weight={700} lineHeight={1.04} />
        {detail && (
          <div style={{ display: 'flex', marginTop: 12 }}>
            <Words text={detail} color={textMuted} weight={500} lineHeight={1.2} />
          </div>
        )}
        {artists && (
          <div style={{ display: 'flex', marginTop: 20 }}>
            <Words text={artists} color={artistColor(palette)} weight={700} lineHeight={1.16} />
          </div>
        )}
      </div>

      <div style={{ position: 'absolute', left: 628, bottom: 40, display: 'flex', transform: 'rotate(-2deg)' }}>
        <img src={tapeArt(palette, 268, 66)} width={268} height={66} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 268,
            height: 66,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 44,
            fontWeight: 700,
            color: dark,
          }}
        >
          punkrose
        </div>
      </div>
      {sticker && <img src={sticker} width={134} height={170} style={{ position: 'absolute', right: 40, bottom: 26 }} />}
    </div>
  );
}
