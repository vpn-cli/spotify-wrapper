import { getAudioContext } from '@/lib/audio';

/**
 * The sounds of the New Year night: the countdown shouted out loud, and the bangs of the fireworks.
 * They are only for the person who is greeted by name, and only after a tap: a phone lets a page make sound
 * only then. They go through the same sound line as the small sounds of the app, so a phone that is set to
 * silent stays silent. Nothing here can stop the show: without sound it runs as before.
 */

/** Ten shouts in one file, one a second, "ten" first. Made by `crowd.py` from the voices of a Windows PC. */
export const COUNTDOWN_FILE = '/sounds/newyear/countdown.mp3';
const SLOT_S = 1;
const VOICE_LEVEL = 0.9;
const BANG_LEVEL = 0.22;

let isOn = false;
let hasTapped = false;
let shouts: AudioBuffer | null = null;
let loading: Promise<void> | null = null;

/** Turns the sounds on for this person and loads the shouts, long before midnight. */
export function readyNewYearSounds(): void {
  isOn = true;
  loading ??= fetch(COUNTDOWN_FILE)
    .then((answer) => (answer.ok ? answer.arrayBuffer() : null))
    .then((file) => {
      if (!file || typeof OfflineAudioContext === 'undefined') return null;
      // A helper that never sounds reads the file, so no sound line opens before a tap.
      return new OfflineAudioContext(1, 1, 44_100).decodeAudioData(file);
    })
    .then((sound) => {
      shouts = sound;
      if (!sound) loading = null; // the next call tries again
    })
    .catch(() => {
      loading = null;
    });
}

/** A tap has come: from now on the sounds may play. Call it inside the tap. */
export function unlockNewYearSounds(): void {
  if (!isOn) return;
  hasTapped = true;
  getAudioContext();
}

/** The sound line, when it may sound now. */
function line(): AudioContext | null {
  if (!isOn || !hasTapped) return null;
  const context = getAudioContext();
  return context && context.state === 'running' ? context : null;
}

/** Shouts one number of the countdown, 10 to 1. */
export function shoutCount(count: number): void {
  try {
    const context = line();
    if (!context || !shouts || !Number.isInteger(count) || count < 1 || count > 10) return;
    const source = context.createBufferSource();
    source.buffer = shouts;
    const level = context.createGain();
    level.gain.value = VOICE_LEVEL;
    source.connect(level).connect(context.destination);
    source.start(0, (10 - count) * SLOT_S, SLOT_S - 0.02);
  } catch {
    // No sound is not a fault.
  }
}

let bang: AudioBuffer | null = null;
let crackle: AudioBuffer | null = null;
/** One bang and one crackle, made once: noise that dies away, and single sparks. */
function made(context: AudioContext): { bang: AudioBuffer; crackle: AudioBuffer } {
  if (!bang || !crackle || bang.sampleRate !== context.sampleRate) {
    const rate = context.sampleRate;
    bang = context.createBuffer(1, Math.round(rate * 1.1), rate);
    const b = bang.getChannelData(0);
    for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * Math.exp((-i / rate) * 5.5);
    crackle = context.createBuffer(1, Math.round(rate * 1.3), rate);
    const c = crackle.getChannelData(0);
    for (let i = 0; i < c.length; i++) c[i] = Math.random() < 0.004 ? (Math.random() * 2 - 1) * Math.exp((-i / rate) * 2.4) : 0;
  }
  return { bang, crackle };
}

/** One firework goes off: a dull bang, a thump under it, and sparks that crackle after it. */
export function fireworkBang(): void {
  try {
    const context = line();
    if (!context) return;
    const sounds = made(context);
    const now = context.currentTime;
    const size = 0.75 + Math.random() * 0.5;

    const out = context.createGain();
    out.gain.value = BANG_LEVEL * size;
    out.connect(context.destination);

    const noise = context.createBufferSource();
    noise.buffer = sounds.bang;
    noise.playbackRate.value = 0.7 + Math.random() * 0.5;
    const dull = context.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.setValueAtTime(1_400, now);
    dull.frequency.exponentialRampToValueAtTime(180, now + 0.7);
    noise.connect(dull).connect(out);
    noise.start(now);

    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(120, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.3);
    const thumpLevel = context.createGain();
    thumpLevel.gain.setValueAtTime(0.9, now);
    thumpLevel.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    thump.connect(thumpLevel).connect(out);
    thump.start(now);
    thump.stop(now + 0.42);

    const sparks = context.createBufferSource();
    sparks.buffer = sounds.crackle;
    sparks.playbackRate.value = 0.8 + Math.random() * 0.6;
    const bright = context.createBiquadFilter();
    bright.type = 'highpass';
    bright.frequency.value = 2_400;
    const sparksLevel = context.createGain();
    sparksLevel.gain.value = 0.55;
    sparks.connect(bright).connect(sparksLevel).connect(out);
    sparks.start(now + 0.12);
  } catch {
    // No sound is not a fault.
  }
}

export function _forgetNewYearSoundsForTesting() {
  isOn = false;
  hasTapped = false;
  shouts = null;
  loading = null;
}
