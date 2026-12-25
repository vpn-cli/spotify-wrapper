import React from 'react';
import { LyricLine } from '@/lib/lyrics';
import { MusicNoteIcon } from '../icons';

export interface LyricLinesProps {
  lines: LyricLine[];
  activeLyricIndex: number;
  isManualBrowsing: boolean;
  isReducedMotion: boolean;
  lyricsLinesRef: React.MutableRefObject<(HTMLDivElement | null)[]>;
  onLineClick: (timeMs: number) => void;
}

/**
 * Depth: the farther a line is from the current one, the smaller, softer and fainter it is.
 * The current line is drawn at its real size (scale 1), so its letters stay sharp.
 */
const DEPTH = [
  { scale: 1, opacity: 1, blur: 0 },
  { scale: 0.93, opacity: 1, blur: 0.6 },
  { scale: 0.91, opacity: 0.8, blur: 1.4 },
  { scale: 0.89, opacity: 0.6, blur: 2.2 },
  { scale: 0.87, opacity: 0.45, blur: 3 },
  { scale: 0.86, opacity: 0.32, blur: 3.8 },
];

const MOVE_MS = 700;
const SETTLE_MS = 280;

export function LyricLines({
  lines,
  activeLyricIndex,
  isManualBrowsing,
  isReducedMotion,
  lyricsLinesRef,
  onLineClick,
}: LyricLinesProps) {
  return (
    // overflow-x-clip: a blur paints past the line's box. Clipped, it can't make the Lyrics box scroll sideways.
    <div className="flex flex-col gap-4 lg:gap-5 w-full py-8 overflow-x-clip">
      {lines.map((line, i) => {
        const prevLine = lines[i - 1];
        const isLongGap = i > 0 && prevLine && line.timeMs - prevLine.timeMs > 8000;
        const isActive = i === activeLyricIndex;
        // Before the first line is sung, the first line is the nearest one.
        const distance = Math.abs(i - Math.max(activeLyricIndex, 0));
        // Every line is visible, so the lines that move with a transition must cover the screen.
        const isNearby = distance <= 12;
        const depth = DEPTH[Math.min(distance, DEPTH.length - 1)];
        // Browsing by hand is for reading: every line is sharp and in full strength.
        const isBlurred = !isManualBrowsing && depth.blur > 0;
        const hasWords = !!line.words && line.words.length > 0;
        // A line to come has the color of the words not sung yet, so nothing changes color when it
        // becomes the current line. A sung line keeps its full color and fades by opacity.
        const isUpcoming = !isActive && i > activeLyricIndex && hasWords;

        let delayMs = 0;
        if (!isReducedMotion && !isManualBrowsing && activeLyricIndex !== -1 && isNearby) {
          if (i >= activeLyricIndex) {
            const step = Math.min(i - activeLyricIndex, 8);
            delayMs = step * 40;
          }
        }

        const durationMs = isReducedMotion || isManualBrowsing ? 0 : MOVE_MS;
        // While browsing, the list follows the finger at once and only the depth settles.
        const depthMs = isReducedMotion ? 0 : isManualBrowsing ? SETTLE_MS : MOVE_MS;
        const tone = isActive
          ? 'lyric-line-active'
          : isUpcoming || isManualBrowsing
          ? 'lyric-line-upcoming'
          : 'lyric-line-sung';

        return (
          <React.Fragment key={i}>
            {isLongGap && (
              <div
                className="flex justify-center items-center gap-3 py-6 select-none w-full max-w-[640px] mx-auto"
                style={{
                  transform: 'translateY(var(--lyrics-y, 0px))',
                  transitionProperty: isNearby ? 'transform' : 'none',
                  transitionDuration: isNearby ? `${durationMs}ms` : '0ms',
                  transitionTimingFunction: 'var(--ease-sheet)',
                  transitionDelay: isNearby ? `${delayMs}ms` : '0ms',
                }}
              >
                <div
                  className={`w-2.5 h-2.5 rounded-full bg-[var(--color-dark)] ${
                    activeLyricIndex === i - 1
                      ? 'interlude-dot-1'
                      : activeLyricIndex < i - 1
                      ? 'opacity-25 scale-75'
                      : 'opacity-0 scale-0'
                  } transition-all duration-300`}
                />
                <div
                  className={`w-2.5 h-2.5 rounded-full bg-[var(--color-dark)] ${
                    activeLyricIndex === i - 1
                      ? 'interlude-dot-2'
                      : activeLyricIndex < i - 1
                      ? 'opacity-25 scale-75'
                      : 'opacity-0 scale-0'
                  } transition-all duration-300`}
                />
                <div
                  className={`w-2.5 h-2.5 rounded-full bg-[var(--color-dark)] ${
                    activeLyricIndex === i - 1
                      ? 'interlude-dot-3'
                      : activeLyricIndex < i - 1
                      ? 'opacity-25 scale-75'
                      : 'opacity-0 scale-0'
                  } transition-all duration-300`}
                />
              </div>
            )}
            <div
              ref={(el) => {
                lyricsLinesRef.current[i] = el;
              }}
              onClick={() => onLineClick(line.timeMs)}
              className={`lyric-line ${tone} relative w-full max-w-[640px] mx-auto font-pixel font-bold text-center leading-tight origin-center cursor-pointer select-none`}
              style={
                {
                  fontSize: 'clamp(1.625rem, 2.4vw, 2.375rem)',
                  // `translate`, not `transform`: the browser would shrink a transform's distance with the scale.
                  translate: '0 var(--lyrics-y, 0px)',
                  scale: isReducedMotion ? 1 : depth.scale,
                  '--line-opacity': isManualBrowsing ? 1 : depth.opacity,
                  '--line-filter': isBlurred ? `blur(${depth.blur}px)` : 'none',
                  transitionProperty: isNearby ? 'translate, scale, opacity, filter' : 'none',
                  transitionDuration: isNearby
                    ? `${durationMs}ms, ${depthMs}ms, ${depthMs}ms, ${depthMs}ms`
                    : '0ms',
                  transitionTimingFunction: isNearby ? 'var(--ease-sheet)' : undefined,
                  transitionDelay: isNearby ? `${delayMs}ms` : undefined,
                  willChange: isNearby ? 'translate, scale' : undefined,
                } as React.CSSProperties
              }
            >
              {hasWords && line.words ? (
                line.words.map((word, wIdx, arr) => {
                  const wordDurationMs = word.endMs - word.startMs;
                  const wordDelayMs = word.startMs - line.timeMs;

                  return (
                    <React.Fragment key={wIdx}>
                      <span
                        className={`lyric-word ${isActive ? 'lyric-word-active' : ''}`}
                        style={
                          isActive && !isReducedMotion
                            ? {
                                animationDuration: `${wordDurationMs}ms`,
                                animationDelay: `${wordDelayMs}ms`,
                              }
                            : undefined
                        }
                      >
                        {word.text}
                      </span>
                      {wIdx < arr.length - 1 ? ' ' : ''}
                    </React.Fragment>
                  );
                })
              ) : (
                line.text || <MusicNoteIcon size={18} className="inline-block opacity-70" />
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
