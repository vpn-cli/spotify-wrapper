import { describe, it, expect } from 'vitest';
import { applyLyricsOffset } from '../useLyrics';
import { attachEstimatedWordTimings } from '@/lib/lyrics';

describe('applyLyricsOffset helper', () => {
  it('shifts line timeMs and word startMs/endMs by positive offsetMs', () => {
    const baseLines = attachEstimatedWordTimings([
      { timeMs: 1000, text: 'Hello world' },
    ]);
    const initialWordStart = baseLines[0].words![0].startMs;
    const initialWordEnd = baseLines[0].words![0].endMs;

    const shifted = applyLyricsOffset(baseLines, 250);
    expect(shifted).not.toBeNull();
    expect(shifted![0].timeMs).toBe(1250);
    expect(shifted![0].words![0].startMs).toBe(initialWordStart + 250);
    expect(shifted![0].words![0].endMs).toBe(initialWordEnd + 250);
  });

  it('shifts line timeMs and word timings by negative offsetMs', () => {
    const baseLines = attachEstimatedWordTimings([
      { timeMs: 2000, text: 'Early line' },
    ]);
    const initialWordStart = baseLines[0].words![0].startMs;

    const shifted = applyLyricsOffset(baseLines, -300);
    expect(shifted).not.toBeNull();
    expect(shifted![0].timeMs).toBe(1700);
    expect(shifted![0].words![0].startMs).toBe(initialWordStart - 300);
  });

  it('returns original array when offset is 0 or lines are null', () => {
    const baseLines = attachEstimatedWordTimings([
      { timeMs: 1000, text: 'Unchanged' },
    ]);
    expect(applyLyricsOffset(baseLines, 0)).toBe(baseLines);
    expect(applyLyricsOffset(null, 500)).toBeNull();
  });
});
