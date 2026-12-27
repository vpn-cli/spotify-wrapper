import type { DerivedPalette } from '@/lib/palette';
import { CARD, TAPE } from './cardBackdrop';
import type { CardText } from './cardText';
import { artistColor } from './recordArt';

/** The space for the words, to the right of the record. */
export const WORDS_WIDTH = 548;

/** From the top edge to the head of the sticker. */
export const WORDS_HEIGHT = 414;

export interface SongCardProps {
  palette: DerivedPalette;
  /** The rest of the card as a data address, only where sharp is missing. Else sharp puts it under the words. */
  backdrop?: string;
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
 * The words on the preview picture of a shared song: the app's own record player with the song on it (see
 * cardBackdrop.ts). It is made to be read at 300 px wide, where most chats show it. next/og draws the
 * words, so only flex boxes and inline styles.
 */
export function SongCard({ palette, backdrop, title, detail, artists }: SongCardProps) {
  const { dark, textMuted } = palette;
  return (
    <div style={{ position: 'relative', display: 'flex', width: '100%', height: '100%', fontFamily: 'Fredoka' }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      {backdrop && <img src={backdrop} width={CARD.width} height={CARD.height} style={{ position: 'absolute', left: 0, top: 0 }} />}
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

      <div
        style={{
          position: 'absolute',
          left: 628,
          bottom: 40,
          width: TAPE.width,
          height: TAPE.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 44,
          fontWeight: 700,
          color: dark,
          transform: `rotate(${TAPE.angle}deg)`,
        }}
      >
        punkrose
      </div>
    </div>
  );
}
