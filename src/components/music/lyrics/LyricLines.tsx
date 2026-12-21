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

export function LyricLines({
  lines,
  activeLyricIndex,
  isManualBrowsing,
  isReducedMotion,
  lyricsLinesRef,
  onLineClick,
}: LyricLinesProps) {
  return (
    // overflow-x-clip: the active line scales from its left edge, so its box can pass the right side.
    // Clipped, it can't make the Lyrics box scroll sideways (the text itself stays inside).
    <div className="flex flex-col gap-4 w-full py-8 overflow-x-clip">
      {lines.map((line, i) => {
        const prevLine = lines[i - 1];
        const isLongGap = i > 0 && prevLine && line.timeMs - prevLine.timeMs > 8000;
        const isActive = i === activeLyricIndex;
        const distance = activeLyricIndex === -1 ? 0 : Math.abs(i - activeLyricIndex);
        // Every line is visible, so the lines that move with a transition must cover the screen.
        const isNearby = distance <= 12;
        const scale = isActive && !isReducedMotion ? 1.06 : 1;

        let delayMs = 0;
        if (!isReducedMotion && !isManualBrowsing && activeLyricIndex !== -1 && isNearby) {
          if (i >= activeLyricIndex) {
            const step = Math.min(i - activeLyricIndex, 8);
            delayMs = step * 40;
          }
        }

        const durationMs = isReducedMotion || isManualBrowsing ? 0 : 600;

        return (
          <React.Fragment key={i}>
            {isLongGap && (
              <div
                className="flex justify-start items-center gap-3 py-6 select-none w-full max-w-[640px] mx-auto"
                style={{
                  transform: 'translateY(var(--lyrics-y, 0px))',
                  transitionProperty: isNearby ? 'transform' : 'none',
                  transitionDuration: isNearby ? `${durationMs}ms` : '0ms',
                  transitionTimingFunction: 'var(--ease-soft)',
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
              className={`relative w-full max-w-[640px] mx-auto pr-[6%] font-pixel font-bold text-left leading-tight origin-left cursor-pointer select-none ${
                isActive ? 'lyric-line-active' : 'text-[var(--color-text-muted)]'
              }`}
              style={{
                fontSize: 'clamp(1.5rem, 2.2vw, 2.25rem)',
                transform: `translateY(var(--lyrics-y, 0px)) ${scale !== 1 ? `scale(${scale})` : ''}`,
                transitionProperty: isNearby ? 'transform' : 'none',
                transitionDuration: isNearby ? `${durationMs}ms` : '0ms',
                transitionTimingFunction: isNearby ? 'var(--ease-soft)' : undefined,
                transitionDelay: isNearby ? `${delayMs}ms` : undefined,
                willChange: isNearby ? 'transform' : undefined,
              }}
            >
              {line.words && line.words.length > 0 ? (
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
