import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hasHeardTheEnd,
  isMusicWanted,
  isRepairWaiting,
  noteFault,
  noteHeard,
  noteOwnStartLost,
  noteOwnPause,
  noteTakenAway,
  resetKeepPlaying,
  setGoOn,
  setLineCheck,
} from '../keepPlaying';
import { useOtherDevice } from '../otherDevice';
import { pausedByPerson } from '../playbackHelpers';
import { takePlayTicket } from '../queueOrder';
import { readStops } from '../stopLog';

const SONG = { uri: 'spotify:track:a', durationMs: 200_000 };
const goOn = vi.fn(async () => {});
let isCut = false;
let isOnline = true;

/** Music that sounds for this long, up to this place in the song. */
async function hear(ms: number, endsAt = 90_000) {
  for (let left = ms; left > 0; left -= 500) {
    noteHeard({ ...SONG, positionMs: endsAt - left + 500 });
    await vi.advanceTimersByTimeAsync(500);
  }
}
const kinds = () => readStops().map((note) => note.kind);

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  localStorage.clear();
  resetKeepPlaying();
  goOn.mockReset().mockResolvedValue(undefined);
  setGoOn(goOn);
  isCut = false;
  isOnline = true;
  setLineCheck(() => isCut);
  pausedByPerson.current = false;
  useOtherDevice.setState({ device: null });
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => isOnline);
});
afterEach(() => {
  resetKeepPlaying();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('music that a lost network stopped', () => {
  it('goes on from the same place when the line is back', async () => {
    await hear(10_000);
    isCut = true;
    noteFault();
    await hear(20_000, 110_000); // The song plays on from what is loaded.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goOn).not.toHaveBeenCalled();
    isCut = false;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(goOn).toHaveBeenCalledTimes(1);
    expect(goOn).toHaveBeenCalledWith({ ...SONG, positionMs: 110_000 });
    expect(kinds()).toEqual(['silent', 'goes on']);
  });

  it('waits for its repair while the music is silent or the line is away', async () => {
    await hear(5_000);
    expect(isRepairWaiting()).toBe(false);
    noteFault();
    // A small fault, and the song plays on with a line: nothing waits, and another start is no loss.
    await hear(3_000, 93_000);
    expect(isRepairWaiting()).toBe(false);
    // The line is away, and the song only plays on from what is loaded: another start would fail.
    isCut = true;
    expect(isRepairWaiting()).toBe(true);
    isCut = false;
    isOnline = false;
    expect(isRepairWaiting()).toBe(true);
    isOnline = true;
    expect(isRepairWaiting()).toBe(false);
    // Silent.
    await vi.advanceTimersByTimeAsync(3_000);
    expect(isRepairWaiting()).toBe(true);
    // The music is back by itself.
    await hear(1_000, 94_000);
    expect(isRepairWaiting()).toBe(false);
  });

  it('still brings the music back after a start by the app itself that did not play', async () => {
    await hear(10_000);
    isCut = true;
    noteFault();
    // The app starts a song by itself (the song of the New Year dance). It fails, or it is taken back.
    noteOwnStartLost(takePlayTicket());
    await hear(20_000, 110_000);
    await vi.advanceTimersByTimeAsync(60_000);
    isCut = false;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(goOn).toHaveBeenCalledTimes(1);
    expect(goOn).toHaveBeenCalledWith({ ...SONG, positionMs: 110_000 });
  });

  it('gives the repair up when a person has started a song, also when a start by the app follows', async () => {
    await hear(10_000);
    isCut = true;
    noteFault();
    takePlayTicket(); // A tap on a song.
    noteOwnStartLost(takePlayTicket());
    await hear(20_000, 110_000);
    await vi.advanceTimersByTimeAsync(60_000);
    isCut = false;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('is left alone when the player repairs itself', async () => {
    await hear(5_000);
    noteFault(true);
    await vi.advanceTimersByTimeAsync(5_000);
    await hear(120_000, 180_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('is tried four times, and then stays silent', async () => {
    await hear(5_000);
    noteFault(true);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(goOn).toHaveBeenCalledTimes(4);
  });

  it('does not start out of nothing after five minutes', async () => {
    await hear(5_000);
    isOnline = false;
    noteFault();
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    isOnline = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(goOn).not.toHaveBeenCalled();
  });
});

describe('music that somebody stopped', () => {
  it('a pause without a fault stays a pause (a call, another app, Pause on another device)', async () => {
    await hear(10_000);
    noteOwnPause();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
    expect(kinds()).toEqual(['paused']);
  });

  it('a network fault in the middle of the call does not start it', async () => {
    await hear(10_000);
    noteOwnPause();
    await vi.advanceTimersByTimeAsync(20_000);
    noteFault();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('a call after a repaired fault stays a call', async () => {
    await hear(10_000);
    noteFault();
    await hear(10_000, 100_000);
    noteOwnPause();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('Pause by the person here is not a stop to write down', async () => {
    await hear(10_000);
    pausedByPerson.current = true;
    noteOwnPause();
    expect(kinds()).toEqual([]);
    expect(isMusicWanted()).toBe(false);
  });

  it('Pause by the person in the silence ends the repair', async () => {
    await hear(10_000);
    noteFault(true);
    await vi.advanceTimersByTimeAsync(3_000);
    pausedByPerson.current = true;
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('a song that the person starts wins', async () => {
    await hear(10_000);
    isCut = true;
    noteFault();
    await vi.advanceTimersByTimeAsync(20_000);
    takePlayTicket();
    isCut = false;
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
  });

  it('the Spotify app took the song: it stays there', async () => {
    await hear(10_000);
    noteFault();
    noteTakenAway();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
    expect(kinds()).toEqual(['other device']);
  });
});

describe('the end of a song', () => {
  it('is known from the sound, also without a report near the end', async () => {
    await hear(5_000, 199_600);
    expect(hasHeardTheEnd(SONG.uri)).toBe(true);
    expect(hasHeardTheEnd('spotify:track:b')).toBe(false);
  });

  it('a next song that does not start is tried again', async () => {
    await hear(5_000, 199_600);
    noteOwnPause(); // Spotify says "paused" at the end of the last song.
    noteFault(); // The request for the next one failed.
    await vi.advanceTimersByTimeAsync(12_000);
    expect(goOn).toHaveBeenCalledWith({ ...SONG, positionMs: 199_600 });
  });

  it('a list that is simply over stays over', async () => {
    await hear(5_000, 199_600);
    noteOwnPause();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(goOn).not.toHaveBeenCalled();
    expect(kinds()).toEqual([]);
  });
});
