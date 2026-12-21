import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rampSpinRate, setSpinRate } from '../vinylSpin';

describe('vinylSpin', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets the speed with updatePlaybackRate when the browser has it', () => {
    const spin = { playbackRate: 1, updatePlaybackRate: vi.fn() };
    setSpinRate(spin, 0.4);
    expect(spin.updatePlaybackRate).toHaveBeenCalledWith(0.4);
    expect(spin.playbackRate).toBe(1);
  });

  it('sets playbackRate when the browser has no updatePlaybackRate', () => {
    const spin = { playbackRate: 1 };
    setSpinRate(spin, 0.4);
    expect(spin.playbackRate).toBe(0.4);
  });

  it('slows the spin to a stop, never speeds up on the way, and reports the end one time', () => {
    const spin = { playbackRate: 1 };
    const rates: number[] = [];
    const onDone = vi.fn();
    rampSpinRate(spin, 1, 0, 1100, { onRate: (rate) => rates.push(rate), onDone });

    vi.advanceTimersByTime(500);
    expect(onDone).not.toHaveBeenCalled();
    expect(spin.playbackRate).toBeGreaterThan(0);
    expect(spin.playbackRate).toBeLessThan(1);

    vi.advanceTimersByTime(700);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(spin.playbackRate).toBe(0);
    expect(rates.length).toBeGreaterThan(10);
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i]).toBeLessThanOrEqual(rates[i - 1]);
    }

    vi.advanceTimersByTime(500);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('brings the spin up to full speed', () => {
    const spin = { playbackRate: 0.05 };
    const onDone = vi.fn();
    rampSpinRate(spin, 0.05, 1, 700, { onDone });
    vi.advanceTimersByTime(800);
    expect(spin.playbackRate).toBe(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('stops changing the speed when the returned function is called', () => {
    const spin = { playbackRate: 1 };
    const onDone = vi.fn();
    const stop = rampSpinRate(spin, 1, 0, 1100, { onDone });
    vi.advanceTimersByTime(300);
    const rateAtStop = spin.playbackRate;
    stop();
    vi.advanceTimersByTime(2000);
    expect(spin.playbackRate).toBe(rateAtStop);
    expect(onDone).not.toHaveBeenCalled();
  });
});
