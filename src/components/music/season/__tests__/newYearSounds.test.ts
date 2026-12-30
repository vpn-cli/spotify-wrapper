import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as audio from '@/lib/audio';
import { _forgetNewYearSoundsForTesting, BANGS_FILE, COUNTDOWN_FILE, fireworkBang, readyNewYearSounds, shoutCount, unlockNewYearSounds } from '../newYearSounds';

/** A sound line that only writes down what it was asked to play. */
function soundLine(state: 'running' | 'suspended' | 'interrupted' = 'running') {
  const started: { offset?: number; length?: number; at?: number }[] = [];
  const node = () => ({ connect: (next: unknown) => next, gain: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, type: '' });
  const context = {
    state,
    currentTime: 5,
    sampleRate: 8_000,
    destination: {},
    createGain: node,
    createBiquadFilter: node,
    createOscillator: () => ({ ...node(), start: vi.fn(), stop: vi.fn() }),
    createBuffer: (_channels: number, length: number, sampleRate: number) => ({ sampleRate, length, getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({ ...node(), buffer: null, playbackRate: { value: 1 }, start: (at?: number, offset?: number, length?: number) => void started.push({ at, offset, length }) }),
  };
  return { context: context as unknown as AudioContext, started };
}

const SHOUTS = { duration: 10 };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
/** How often the page has asked for this file. */
const asked = (file: string) => vi.mocked(fetch).mock.calls.filter(([url]) => url === file).length;

beforeEach(() => {
  _forgetNewYearSoundsForTesting();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ArrayBuffer(8), { status: 200 })));
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => SHOUTS; });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the sounds of the New Year night', () => {
  it('stays silent for everybody else, and for her until she has tapped', async () => {
    const { context, started } = soundLine();
    const line = vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    // Not turned on: nothing loads, and a tap opens no sound line.
    unlockNewYearSounds();
    shoutCount(10);
    fireworkBang();
    expect(fetch).not.toHaveBeenCalled();
    expect(line).not.toHaveBeenCalled();

    readyNewYearSounds();
    await flush();
    expect(fetch).toHaveBeenCalledWith(COUNTDOWN_FILE);
    expect(fetch).toHaveBeenCalledWith(BANGS_FILE);
    // Loaded, but no tap yet: a phone would refuse, so nothing is tried.
    shoutCount(10);
    fireworkBang();
    expect(line).not.toHaveBeenCalled();
    expect(started).toEqual([]);
  });

  it('shouts each number from its own second of the file, after a tap', async () => {
    const { context, started } = soundLine();
    vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    readyNewYearSounds();
    await flush();
    unlockNewYearSounds();
    shoutCount(10);
    shoutCount(7);
    shoutCount(1);
    expect(started.map((s) => s.offset)).toEqual([0, 3, 9]);
    expect(started.every((s) => s.length! < 1)).toBe(true);
    // No number of the countdown: nothing.
    shoutCount(0);
    shoutCount(11);
    shoutCount(2.5);
    expect(started.length).toBe(3);
  });

  it('plays the recording of a real firework for each bang, never the same one twice in a row', async () => {
    const { context, started } = soundLine();
    vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    readyNewYearSounds();
    await flush();
    unlockNewYearSounds();
    for (let i = 0; i < 40; i++) fireworkBang();
    // One sound for each firework: one of the six recordings, each in its own 1.5 s of the file.
    expect(started.length).toBe(40);
    const slots = started.map((s) => s.offset! / 1.5);
    expect(slots.every((slot) => Number.isInteger(slot) && slot >= 0 && slot < 6)).toBe(true);
    expect(started.every((s) => s.length! < 1.5)).toBe(true);
    expect(new Set(slots).size).toBeGreaterThan(1);
    expect(slots.some((slot, i) => i > 0 && slot === slots[i - 1])).toBe(false);
  });

  it('makes a bang by itself while the recordings are not there, and never breaks the show when sound is refused', async () => {
    const { context, started } = soundLine();
    const line = vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    // A weak network: the file of the bangs never arrives.
    vi.mocked(fetch).mockImplementation(async (url) => (url === BANGS_FILE ? new Response(null, { status: 404 }) : new Response(new ArrayBuffer(8), { status: 200 })));
    readyNewYearSounds();
    await flush();
    unlockNewYearSounds();
    fireworkBang();
    // The bang now, and the sparks a moment later. And the file is asked for again.
    expect(started.map((s) => s.at)).toEqual([5, 5.12]);
    expect(asked(BANGS_FILE)).toBeGreaterThan(1);

    // The phone has put the sound line to sleep, there is none at all, or it throws.
    line.mockReturnValue(soundLine('suspended').context);
    expect(() => fireworkBang()).not.toThrow();
    line.mockReturnValue(null);
    expect(() => shoutCount(3)).not.toThrow();
    line.mockImplementation(() => {
      throw new Error('no sound here');
    });
    expect(() => fireworkBang()).not.toThrow();
    expect(() => shoutCount(3)).not.toThrow();
    expect(started.length).toBe(2);
  });

  it('asks for the file again when it did not load: at a tap, and at a number of the countdown', async () => {
    const { context, started } = soundLine();
    vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    // The file of the shouts fails two times: once the server has no file, once there is no network.
    let tries = 0;
    vi.mocked(fetch).mockImplementation(async (url) => {
      if (url !== COUNTDOWN_FILE) return new Response(new ArrayBuffer(8), { status: 200 });
      tries += 1;
      if (tries === 1) return new Response(null, { status: 404 });
      if (tries === 2) throw new Error('no network');
      return new Response(new ArrayBuffer(8), { status: 200 });
    });
    readyNewYearSounds();
    await flush();
    expect(asked(COUNTDOWN_FILE)).toBe(1);
    unlockNewYearSounds();
    await flush();
    expect(asked(COUNTDOWN_FILE)).toBe(2);
    // Still no file at "ten": it is silent, and the file is asked for once more. "Nine" is shouted.
    shoutCount(10);
    expect(started).toEqual([]);
    await flush();
    expect(asked(COUNTDOWN_FILE)).toBe(3);
    shoutCount(9);
    expect(started.map((s) => s.offset)).toEqual([1]);
    // Both files are there now: nothing asks again.
    unlockNewYearSounds();
    readyNewYearSounds();
    fireworkBang();
    await flush();
    expect(asked(COUNTDOWN_FILE)).toBe(3);
    expect(asked(BANGS_FILE)).toBe(1);
  });

  it('stops listening for taps when the look of the night is gone', async () => {
    const { context } = soundLine('suspended');
    const line = context as unknown as { resume: () => Promise<void> };
    line.resume = vi.fn(async () => {});
    vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    const end = readyNewYearSounds();
    // A second call while it listens adds nothing, and its answer ends nothing.
    readyNewYearSounds()();
    document.dispatchEvent(new Event('click'));
    expect(line.resume).toHaveBeenCalledTimes(1);
    end();
    document.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('touchend'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(line.resume).toHaveBeenCalledTimes(1);
  });

  it('wakes a sound line that the phone put to sleep, and plays only when that was quick', async () => {
    const { context, started } = soundLine('suspended');
    const line = context as unknown as { state: string; resume: () => Promise<void> };
    let wake = () => {};
    line.resume = vi.fn(() => new Promise<void>((resolve) => {
      wake = () => {
        line.state = 'running';
        resolve();
      };
    }));
    vi.spyOn(audio, 'getAudioContext').mockReturnValue(context);
    readyNewYearSounds();
    await flush();
    // Each tap in the app wakes the line, and so does a return to the app.
    document.dispatchEvent(new Event('click'));
    expect(line.resume).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(line.resume).toHaveBeenCalledTimes(2);

    // The phone was locked since her last tap. The number wakes the line, and is shouted when it is awake at once.
    shoutCount(5);
    expect(started).toEqual([]);
    wake();
    await flush();
    expect(started.map((s) => s.offset)).toEqual([5]);

    // An iPhone after a call: the line wakes too late for this bang. It stays silent, and the next one sounds.
    line.state = 'interrupted';
    const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(1_000).mockReturnValueOnce(1_900);
    fireworkBang();
    wake();
    await flush();
    expect(started.length).toBe(1);
    clock.mockRestore();
    fireworkBang();
    expect(started.length).toBe(2);
  });
});
