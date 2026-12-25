import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createTideWaves } from '../tideWaves';

interface Mark {
  ch: string;
  x: number;
  y: number;
  alpha: number;
}

const SIZE = 300; // px: the stage is a square

/** A canvas that records each picture: every character, its place and its opacity. */
function makeCanvas() {
  const pictures: Mark[][] = [];
  let current: Mark[] | null = null;
  const ctx = {
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    fillStyle: '',
    setTransform() {},
    clearRect() {
      current = [];
      pictures.push(current);
    },
    fillText(this: { globalAlpha: number }, ch: string, x: number, y: number) {
      current?.push({ ch, x, y, alpha: this.globalAlpha });
    },
  };
  const canvas = document.createElement('canvas');
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  canvas.getBoundingClientRect = () => ({ width: SIZE, height: SIZE, top: 0, left: 0, right: SIZE, bottom: SIZE, x: 0, y: 0, toJSON: () => ({}) });
  return { canvas, pictures };
}

/** The part of the stage that the user sees: not behind the record or its plate, and not at the very edge. */
const shows = (m: Mark) => Math.hypot(m.x - SIZE / 2, m.y - SIZE / 2) > 0.45 * SIZE && m.x > 8 && m.x < SIZE - 8 && m.y > 14 && m.y < SIZE - 6;

/**
 * How the motion looks from one picture to the next. A clear character (opacity 0.3 or more) must have the
 * same character near it (5 px) in the other picture, at about the same opacity. If not, that is a hard cut:
 * a shape that appears, vanishes or jumps.
 */
function motionOf(pictures: Mark[][]) {
  const CLEAR = 0.3;
  const NEAR = 5;
  const HARD = 0.45;
  let hardCuts = 0;
  let largestMove = 0;
  const match = (list: Mark[], m: Mark) => {
    let best = Infinity;
    let alpha = 0;
    for (const other of list) {
      if (other.ch !== m.ch) continue;
      const d = Math.hypot(other.x - m.x, other.y - m.y);
      if (d < best) {
        best = d;
        alpha = other.alpha;
      }
    }
    return best <= NEAR ? { d: best, alpha } : null;
  };
  for (let n = 1; n < pictures.length; n++) {
    const before = pictures[n - 1];
    const after = pictures[n];
    for (const m of after) {
      if (m.alpha < CLEAR || !shows(m)) continue;
      const found = match(before, m);
      if (m.alpha - (found ? found.alpha : 0) > HARD) hardCuts += 1;
      if (found && found.d > largestMove) largestMove = found.d;
    }
    for (const m of before) {
      if (m.alpha < CLEAR || !shows(m)) continue;
      const found = match(after, m);
      if (m.alpha - (found ? found.alpha : 0) > HARD) hardCuts += 1;
    }
  }
  return { hardCuts, largestMove };
}

describe('tideWaves', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('draws about 30 pictures a second while a song plays', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    expect(pictures.length).toBe(0);
    expect(canvas.dataset.state).toBe('still');

    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(1000);

    expect(canvas.dataset.state).toBe('running');
    expect(pictures.length).toBeGreaterThanOrEqual(26);
    expect(pictures.length).toBeLessThanOrEqual(33);
    waves.destroy();
  });

  it('shows the three wave shapes and the shapes in the air', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(12000);

    const seen = new Set(pictures.flatMap((picture) => picture.map((m) => m.ch)));
    // the swell, the foam, the scallops, and a star and a plus in the air
    for (const ch of ['_', '-', '~', '^', 'o', 'O', '*', 'u', 'n', '.', '+']) expect(seen.has(ch), `the character ${ch}`).toBe(true);
    waves.destroy();
  });

  it('moves with no hard cut: no shape appears, vanishes or jumps from one picture to the next', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(6000);

    const motion = motionOf(pictures);
    expect(pictures.length).toBeGreaterThan(150);
    expect(motion.hardCuts).toBe(0);
    expect(motion.largestMove).toBeLessThan(3);
    waves.destroy();
  });

  it('comes to rest with no hard cut when the song stops, and then draws nothing', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(2000);
    const whenPaused = pictures.length;

    waves.set({ level: 0.15, playing: false, still: false });
    vi.advanceTimersByTime(3000);
    expect(canvas.dataset.state).toBe('still');
    // it went on for a moment: the water slows down, it does not freeze
    expect(pictures.length).toBeGreaterThan(whenPaused + 5);
    expect(motionOf(pictures.slice(whenPaused - 1)).hardCuts).toBe(0);

    const atRest = pictures.length;
    vi.advanceTimersByTime(2000);
    expect(pictures.length).toBe(atRest);

    // and it starts again softly
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(1500);
    expect(canvas.dataset.state).toBe('running');
    expect(pictures.length).toBeGreaterThan(atRest + 30);
    expect(motionOf(pictures.slice(atRest - 1)).hardCuts).toBe(0);
    waves.destroy();
  });

  it('shows one still picture for reduced motion, a hidden page or a closed panel', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.15, playing: false, still: true });
    expect(pictures.length).toBe(1);
    expect(pictures[0].length).toBeGreaterThan(10);

    vi.advanceTimersByTime(2000);
    waves.pulse();
    vi.advanceTimersByTime(2000);
    expect(pictures.length).toBe(1);
    expect(canvas.dataset.state).toBe('still');
    waves.destroy();
  });

  it('goes from running to one still picture at once when the page hides', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(1000);

    waves.set({ level: 0.15, playing: false, still: true });
    const count = pictures.length;
    expect(canvas.dataset.state).toBe('still');
    vi.advanceTimersByTime(2000);
    expect(pictures.length).toBe(count);
    waves.destroy();
  });

  it('draws nothing at the moment that the player starts to close, and the resting picture after it', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(1000);
    const count = pictures.length;

    waves.set({ level: 0.15, playing: false, still: true, covered: true });
    vi.advanceTimersByTime(500);
    expect(pictures.length).toBe(count);
    expect(canvas.dataset.state).toBe('still');

    waves.set({ level: 0.15, playing: false, still: true, covered: undefined });
    expect(pictures.length).toBe(count + 1);
    waves.destroy();
  });

  it('runs one tall wave for a like while the song is paused, then rests again', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.15, playing: false, still: false });
    vi.advanceTimersByTime(3000);
    expect(canvas.dataset.state).toBe('still');
    const atRest = pictures.length;

    waves.pulse();
    vi.advanceTimersByTime(400);
    expect(canvas.dataset.state).toBe('running');
    vi.advanceTimersByTime(2600);
    expect(canvas.dataset.state).toBe('still');
    expect(pictures.length).toBeGreaterThan(atRest + 15);
    waves.destroy();
  });

  it('draws nothing behind the record', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(3000);

    const nearest = Math.min(...pictures.flatMap((picture) => picture.map((m) => Math.hypot(m.x - SIZE / 2, m.y - SIZE / 2))));
    expect(nearest).toBeGreaterThan(0.28 * SIZE);
    waves.destroy();
  });

  it('draws nothing more after destroy', () => {
    const { canvas, pictures } = makeCanvas();
    const waves = createTideWaves(canvas);
    waves.set({ level: 0.87, playing: true, still: false });
    vi.advanceTimersByTime(500);
    waves.destroy();
    const count = pictures.length;
    vi.advanceTimersByTime(2000);
    expect(pictures.length).toBe(count);
  });
});
