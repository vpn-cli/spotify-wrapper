// Tide waves behind the record: characters on a canvas, in the app's rounded font and the album color.
// The canvas draws only while a song plays and the panel shows. It stops when the song stops.
// Reduced motion, a hidden page and a closed panel get one still picture.

import { tide as timing } from '@/lib/motion/presets';

export interface TideWaveInput {
  /** 0 to 1: the wave height. It follows the volume while a song plays and is low when it does not. */
  level: number;
  /** A song plays and the panel shows. */
  playing: boolean;
  /** No motion: reduced motion, a hidden page or a closed panel. The canvas shows one still picture. */
  still: boolean;
  /** Something covers the panel for a while. The waves stop as they are, and go on at the same speed and height after it. */
  covered?: boolean;
}

export interface TideWaves {
  set(next: Partial<TideWaveInput>): void;
  /** A like: one tall wave runs from the left to the right. */
  pulse(): void;
  destroy(): void;
}

const TAU = Math.PI * 2;
/** Cells inside this share of the shorter side of the stage are behind the record and are not drawn. */
const RECORD_RADIUS = 0.405;
const CELL = 9.8; // px for one character
const GAP = 5.6; // rows from one wave to the next: the air between two waves stays open
const RISE = 0.62; // rows a second: the waves climb the stage
const DRIFT = 0.9; // cells a second: the shapes of a wave move sideways
/** The loop sleeps this much less than the time to the next picture, so a late timer still gets the right frame. */
const WAKE_EARLY_MS = 13;

/** Three shapes of wave come in turn. Each list is the top line of one shape, from low in the cell to high. */
const TOPS = [
  ['_', '.', '-', '~', '^'], // a smooth swell
  ['.', 'o', 'o', 'O', '*'], // foam: a bubble grows, then it is a flower
  ['u', 'u', '~', 'n', 'n'], // scallops
];
/** The place in the cell that each character of a top line stands for (0 = bottom, 1 = top). The same character twice is one longer step. */
const MIDS = [
  [0.1, 0.31, 0.52, 0.73, 0.92],
  [0.1, 0.41, 0.41, 0.73, 0.92],
  [0.21, 0.21, 0.52, 0.81, 0.81],
];
/** Shapes that ride in the air over a wave. */
const AIR = ['*', '*', '+', 'o', '.', "'"];

// What one cell shows. These are written by tideCell and read by the draw loop.
/** The character of the top line in this cell. lift: how high the line is in the cell. mid: the place that the character stands for. */
const line = { ch: ' ', alpha: 0, on: false, lift: 0, mid: 0 };
/** The sliding shapes that the cell holds: at most two. dx and dy are in cells, from the cell. */
const shapeCh = ['', ''];
const shapeAlpha = [0, 0];
const shapeDx = [0, 0];
const shapeDy = [0, 0];
let shapeCount = 0;
/** One water row or air shape: likedShape writes it. */
const shape = { ch: ' ', alpha: 0 };

const mod = (n: number, by: number) => ((n % by) + by) % by;

/** A cheap fixed noise from three whole numbers: 0 to 1. */
function noise(a: number, b: number, c: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** The bend of the top lines at the place u (0 to 1 across the stage), in rows. The bend travels: that is the wave. */
function bendAt(u: number, t: number, roll: number, pulse: number): number {
  let bend = roll * (1.55 * Math.sin(TAU * (u / 0.56 - t * 0.2)) + 0.6 * Math.sin(TAU * (u / 0.24 + t * 0.29) + 1.1));
  if (pulse > 0) {
    // A like: one tall wave runs from the left to the right.
    const near = 1 - Math.min(1, Math.abs(u - (pulse * 1.3 - 0.15)) / 0.2);
    bend += 1.7 * near * near * Math.sin(Math.PI * pulse);
  }
  return bend;
}

/** The water rows and the air shapes of one wave. depth: 1 and 2 are water, 3 and 4 are air. */
function shapeAt(kind: number, wave: number, side: number, depth: number, strong: number, t: number, amp: number) {
  const evenCell = mod(side + depth, 2) === 0;
  shape.alpha = 0;
  if (depth === 1) {
    if (kind === 0) {
      shape.ch = '~';
      shape.alpha = 0.5 * strong;
    } else if (kind === 1) {
      const n = noise(side, wave, 1);
      if (n > 0.6) {
        shape.ch = n > 0.88 ? 'O' : 'o';
        shape.alpha = 0.46 * strong;
      } else if (evenCell) {
        shape.ch = '.';
        shape.alpha = 0.3 * strong;
      }
    } else if (evenCell) {
      shape.ch = '~';
      shape.alpha = 0.5 * strong;
    }
    return;
  }
  if (depth === 2) {
    // The soft edge of the water.
    if (kind === 0 ? evenCell : noise(side, wave, 2) > (kind === 1 ? 0.7 : 0.62)) {
      shape.ch = '.';
      shape.alpha = 0.32 * strong;
    }
    return;
  }
  // The air over the next wave: a few shapes ride with this wave while the water moves.
  const fade = Math.max(0, Math.min(1, (amp - 0.2) / 0.2));
  if (fade <= 0) return;
  const n = noise(side, wave, depth);
  if (n > 0.885) {
    shape.ch = AIR[Math.floor(noise(side, wave, depth + 9) * AIR.length) % AIR.length];
    shape.alpha = 0.82 * strong * fade * (0.72 + 0.28 * Math.sin(t * 2.6 + n * 90));
  }
}

/**
 * What the cell at column c shows at time t. x and y are the middle of the cell in px.
 * 1. The water rows and the air shapes slide with their wave, up and down and sideways. They do not jump from cell to cell.
 * 2. The top line stays on the grid. Its character climbs in the cell while the wave rises (_ . - ~ ^).
 */
function tideCell(x: number, y: number, c: number, W: number, H: number, cellW: number, cellH: number, t: number, amp: number, pulse: number) {
  const edge = y / cellH + 0.5; // the bottom edge of this cell, in rows from the top
  const roll = Math.pow(amp, 0.8);
  const rise = edge + t * RISE;
  const low = Math.max(0, Math.min(1, edge / (H / cellH)));
  const strong = (0.4 + 0.6 * low) * (0.6 + 0.4 * roll); // lower rows are stronger: the water is at the bottom
  const drift = t * DRIFT;
  const hop = Math.floor(drift);
  const part = drift - hop;
  // The sliding shapes. The shapes of even waves go one way and the shapes of odd waves go the other way.
  // Each shape takes its height from the water at the place where it is now, not from the middle of the cell.
  shapeCount = 0;
  for (let way = 1; way >= -1; way -= 2) {
    const dx = -part * way;
    const place = (rise + bendAt((x + dx * cellW) / W, t, roll, pulse)) / GAP;
    const wave = Math.floor(place);
    if ((wave % 2 === 0 ? 1 : -1) !== way) continue;
    const under = (place - wave) * GAP; // rows from the top line of this wave down to the bottom edge of this cell
    const depth = Math.floor(under);
    // 0 is the top line. The last part of the air stays open, so no shape touches the next wave.
    if (depth < 1 || depth > 4) continue;
    shapeAt(mod(wave, 3), wave, c + hop * way, depth, strong, t, amp);
    if (shape.alpha < 0.03) continue;
    shapeCh[shapeCount] = shape.ch;
    shapeAlpha[shapeCount] = shape.alpha;
    shapeDx[shapeCount] = dx;
    shapeDy[shapeCount] = 0.5 - (under - depth);
    shapeCount += 1;
  }
  // The top line.
  const place = (rise + bendAt(x / W, t, roll, pulse)) / GAP;
  const wave = Math.floor(place);
  const under = (place - wave) * GAP;
  line.alpha = 0;
  line.on = false;
  // A character that fades out goes on with the line: up if the line went up, down if it went back down.
  line.lift = under < GAP / 2 ? under : under - GAP;
  if (under < 1) {
    const kind = mod(wave, 3);
    const step = under < 0.2 ? 0 : under < 0.42 ? 1 : under < 0.62 ? 2 : under < 0.84 ? 3 : 4;
    line.ch = TOPS[kind][step];
    line.mid = MIDS[kind][step];
    line.alpha = 0.92 * strong;
    line.on = true;
  }
}

export function createTideWaves(canvas: HTMLCanvasElement): TideWaves {
  const ctx = canvas.getContext('2d');
  const input: TideWaveInput = { level: 0.15, playing: false, still: false };
  let raf = 0;
  let sleep: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let last = 0;
  let t = 0;
  let amp = 0.15;
  let speed = 0; // 0 to 1: how fast the time runs. It eases in when the song starts and out when it stops.
  let W = 0;
  let H = 0;
  let dpr = 1;
  let cols = 0;
  let rows = 0;
  let cellW = CELL;
  let cellH = CELL * 1.58;
  let font = '';
  let color = '';
  let colorReadAt = -1e9;
  let pulseAt = -1e9;
  // Two layers for each cell of the top line: the character that comes and the character that goes.
  let span = 0;
  let nowCh: string[] = [];
  let oldCh: string[] = [];
  let nowAlpha = new Float32Array(0);
  let oldAlpha = new Float32Array(0);
  let nowMid = new Float32Array(0);
  let oldMid = new Float32Array(0);

  const measure = () => {
    const box = canvas.getBoundingClientRect();
    W = box.width;
    H = box.height;
    if (!W || !H) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    cols = Math.max(12, Math.round(W / CELL));
    cellW = W / cols;
    cellH = cellW * 1.58;
    rows = Math.ceil(H / cellH);
    // A sliding shape can be one cell from its grid place, so there is one more cell on each side.
    span = cols + 2;
    const cells = span * (rows + 2);
    nowCh = new Array<string>(cells).fill('');
    oldCh = new Array<string>(cells).fill('');
    nowAlpha = new Float32Array(cells);
    oldAlpha = new Float32Array(cells);
    nowMid = new Float32Array(cells);
    oldMid = new Float32Array(cells);
    font = `600 ${Math.round(cellW * 1.5 * 10) / 10}px Fredoka, Quicksand, system-ui, sans-serif`;
  };

  /** dt: seconds from the last picture. Below 0 means one still picture, with no fade. */
  const draw = (now: number, dt = -1) => {
    if (!ctx || !W || !H) return;
    if (now - colorReadAt > 400) {
      color = getComputedStyle(canvas).color;
      colorReadAt = now;
    }
    const pulse = now - pulseAt < timing.pulseMs ? (now - pulseAt) / timing.pulseMs : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    // The record hides the middle. Sliding shapes go a little more under its edge.
    const edge = RECORD_RADIUS * Math.min(W, H) - 1.1 * cellW;
    const hidden = edge * edge;
    const melt = dt < 0 ? 1 : 1 - Math.exp((-dt * 1000) / timing.fadeMs);
    for (let r = -1; r <= rows; r++) {
      const y = (r + 0.5) * cellH;
      const dy = y - H / 2;
      for (let c = -1; c <= cols; c++) {
        const x = (c + 0.5) * cellW;
        const dx = x - W / 2;
        if (dx * dx + dy * dy < hidden) continue;
        tideCell(x, y, c, W, H, cellW, cellH, t, amp, pulse);
        // The top line: the new character fades in while the old one fades out.
        const i = (r + 1) * span + c + 1;
        if (line.on && line.ch !== nowCh[i]) {
          if (line.ch === oldCh[i] && oldAlpha[i] >= 0.03) {
            // The water turned back: the character that was going comes back. The two layers change places.
            const ch = nowCh[i];
            const alpha = nowAlpha[i];
            const mid = nowMid[i];
            nowCh[i] = oldCh[i];
            nowAlpha[i] = oldAlpha[i];
            nowMid[i] = oldMid[i];
            oldCh[i] = ch;
            oldAlpha[i] = alpha;
            oldMid[i] = mid;
          } else if (oldAlpha[i] < 0.1) {
            // A new character starts only when the one before is almost gone. Until then the
            // character that shows goes on rising with the water, so fast water has no hard cut.
            oldCh[i] = nowCh[i];
            oldAlpha[i] = nowAlpha[i];
            oldMid[i] = nowMid[i];
            nowCh[i] = line.ch;
            nowAlpha[i] = 0;
            nowMid[i] = line.mid;
          }
        }
        nowAlpha[i] += ((line.on ? line.alpha : 0) - nowAlpha[i]) * melt;
        oldAlpha[i] -= oldAlpha[i] * melt;
        // Each character rises with the water while it shows: at most 0.7 of a cell from its place.
        if (nowAlpha[i] >= 0.03) {
          ctx.globalAlpha = nowAlpha[i];
          ctx.fillText(nowCh[i], x, y + cellH * (0.3 - Math.max(-0.7, Math.min(0.7, line.lift - nowMid[i]))));
        }
        if (oldAlpha[i] >= 0.03) {
          ctx.globalAlpha = oldAlpha[i];
          ctx.fillText(oldCh[i], x, y + cellH * (0.3 - Math.max(-0.7, Math.min(0.7, line.lift - oldMid[i]))));
        }
        for (let k = 0; k < shapeCount; k++) {
          ctx.globalAlpha = shapeAlpha[k];
          ctx.fillText(shapeCh[k], x + shapeDx[k] * cellW, y + cellH * (0.3 + shapeDy[k]));
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  /** The next frame of the screen, but not before a picture is almost due: the page sleeps through the frames between. */
  const wait = () => {
    const ms = last + timing.frameMs - WAKE_EARLY_MS - performance.now();
    if (ms < 1) raf = requestAnimationFrame(tick);
    else sleep = setTimeout(() => (raf = requestAnimationFrame(tick)), ms);
  };

  const tick = (now: number) => {
    if (now - last >= timing.frameMs - 6) {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const settled = Math.abs(input.level - amp) < 0.004;
      amp += (input.level - amp) * (1 - Math.exp(-dt * timing.levelRate));
      // The time eases in and out: the water starts softly and comes to rest softly.
      speed += ((input.playing ? 1 : 0) - speed) * (1 - Math.exp(-dt * timing.speedRate));
      const pulsing = now - pulseAt < timing.pulseMs;
      t += dt * speed;
      draw(now, dt);
      if (!input.playing && settled && speed < 0.02 && !pulsing) {
        speed = 0;
        running = false;
        canvas.dataset.state = 'still';
        return;
      }
    }
    wait();
  };

  const start = () => {
    if (running || input.still || input.covered) return;
    running = true;
    canvas.dataset.state = 'running';
    last = performance.now() - timing.frameMs;
    raf = requestAnimationFrame(tick);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    clearTimeout(sleep);
    running = false;
    canvas.dataset.state = 'still';
  };

  const observer =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          measure();
          draw(performance.now());
        })
      : null;
  observer?.observe(canvas);
  measure();
  canvas.dataset.state = 'still';
  // The first picture can come before the font. Draw one more time when the font is ready.
  document.fonts
    ?.load?.(font || '600 14px Fredoka')
    .then(() => {
      if (!running) draw(performance.now());
    })
    .catch(() => {});

  return {
    set(next) {
      Object.assign(input, next);
      if (input.still) {
        stop();
        amp = input.level;
        speed = 0;
        // Covered, or on its way out: the last picture stays. The still one is drawn when the way is free.
        if (!input.covered) draw(performance.now());
        return;
      }
      if (input.covered) stop();
      else start();
    },
    pulse() {
      if (input.still || input.covered) return;
      pulseAt = performance.now();
      start();
    },
    destroy() {
      stop();
      observer?.disconnect();
    },
  };
}
