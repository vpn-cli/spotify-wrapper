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

/** A shout that comes later than this is wrong: the next number is on the screen soon. */
const LATE_MS = 350;

let isOn = false;
let hasTapped = false;
/** Ends the listeners for taps and for the return to the app. */
let endListening: (() => void) | null = null;
let shouts: AudioBuffer | null = null;
let loading: Promise<void> | null = null;

/** Loads the shouts. A try that fails is forgotten, so the next call tries again. */
function loadShouts(): void {
  if (shouts || loading) return;
  loading = fetch(COUNTDOWN_FILE)
    .then((answer) => (answer.ok ? answer.arrayBuffer() : null))
    .then((file) => {
      if (!file || typeof OfflineAudioContext === 'undefined') return null;
      // A helper that never sounds reads the file, so no sound line opens before a tap.
      return new OfflineAudioContext(1, 1, 44_100).decodeAudioData(file);
    })
    .then((sound) => {
      shouts = sound;
    })
    .catch(() => {})
    .then(() => {
      loading = null;
    });
}

/** A phone puts the sound line to sleep when it is locked or another app is in front. This wakes it. */
function wake(): void {
  if (!isOn || !hasTapped) return;
  try {
    const context = getAudioContext();
    if (context && context.state !== 'running') void context.resume().catch(() => {});
  } catch {
    // No sound is not a fault.
  }
}

/**
 * Turns the sounds on for this person and loads the shouts, long before midnight. From now on every tap, and
 * every return to the app, keeps the sound line awake: so the countdown can shout, also when her last tap was
 * long before and the phone was locked in between. The answer ends that listening: call it when the look of
 * the night is gone.
 */
export function readyNewYearSounds(): () => void {
  isOn = true;
  loadShouts();
  if (endListening || typeof document === 'undefined') return () => {};
  const onReturn = () => {
    if (document.visibilityState === 'visible') wake();
  };
  // A finger counts when it leaves the screen, a mouse when it clicks.
  for (const name of TAPS) document.addEventListener(name, unlockNewYearSounds, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('online', loadShouts);
  const end = () => {
    if (endListening !== end) return;
    endListening = null;
    for (const name of TAPS) document.removeEventListener(name, unlockNewYearSounds, true);
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('online', loadShouts);
  };
  endListening = end;
  return end;
}
const TAPS = ['touchend', 'click'] as const;

/** A tap has come: from now on the sounds may play. Call it inside the tap. */
export function unlockNewYearSounds(): void {
  if (!isOn) return;
  hasTapped = true;
  loadShouts();
  wake();
}

/**
 * Plays on the sound line, when it may sound. A line that sleeps is woken first; the sound then comes only
 * when that was quick, because a late shout or bang would be at the wrong moment.
 */
function onLine(play: (context: AudioContext) => void): void {
  try {
    if (!isOn || !hasTapped) return;
    const context = getAudioContext();
    if (!context) return;
    if (context.state === 'running') return play(context);
    const asked = performance.now();
    void context
      .resume()
      .then(() => {
        if (context.state === 'running' && performance.now() - asked < LATE_MS) play(context);
      })
      .catch(() => {});
  } catch {
    // No sound is not a fault.
  }
}

/** Shouts one number of the countdown, 10 to 1. */
export function shoutCount(count: number): void {
  if (!isOn || !Number.isInteger(count) || count < 1 || count > 10) return;
  // The file did not load before: it may still be in time for the next number.
  if (!shouts) return loadShouts();
  const sound = shouts;
  onLine((context) => {
    const source = context.createBufferSource();
    source.buffer = sound;
    const level = context.createGain();
    level.gain.value = VOICE_LEVEL;
    source.connect(level).connect(context.destination);
    source.start(0, (10 - count) * SLOT_S, SLOT_S - 0.02);
  });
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
  onLine((context) => {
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
  });
}

export function _forgetNewYearSoundsForTesting() {
  endListening?.();
  isOn = false;
  hasTapped = false;
  shouts = null;
  loading = null;
}
