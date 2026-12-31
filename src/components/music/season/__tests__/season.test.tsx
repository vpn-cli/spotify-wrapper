import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting, NEAR_MIDNIGHT_MS, useSeason, waitBefore } from '@/lib/season';
import { SeasonCard } from '../SeasonCard';
import { SeasonLayer } from '../SeasonLayer';
import { useSeasonStore } from '../seasonStore';
import { StickerIcon } from '../../StickerIcon';

const at = (...d: [number, number, number, number?, number?, number?]) => {
  vi.setSystemTime(new Date(...d));
  _resetSeasonForTesting();
};

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SEASON', '');
  vi.useFakeTimers();
  localStorage.clear();
  useSeasonStore.setState({ flurry: 0, show: 0 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  _resetSeasonForTesting();
});

describe('SeasonCard', () => {
  it('says how many days are left, and starts the snow again', () => {
    at(2026, 11, 25, 12);
    render(<SeasonCard season="christmas" />);
    expect(screen.getByText('Merry Christmas')).toBeTruthy();
    expect(screen.getByText('New Year in 7 days')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Let it snow' }));
    expect(useSeasonStore.getState().flurry).toBe(1);
  });

  it('has no button that starts the show of the new year again: the show comes once', () => {
    at(2027, 0, 1, 12);
    render(<SeasonCard season="newyear" />);
    expect(screen.getByText('Happy New Year 2027')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(useSeasonStore.getState().show).toBe(0);
  });

  it('counts down on New Year’s Eve', () => {
    at(2026, 11, 31, 21, 58, 50);
    render(<SeasonCard season="eve" />);
    const clock = screen.getByRole('timer');
    expect(clock.textContent).toBe('02hours01min10sec');
    act(() => void vi.advanceTimersByTime(3010));
    expect(clock.textContent).toBe('02hours01min07sec');
  });
});

describe('SeasonLayer', () => {
  it('shows the last ten seconds, and no tap or key closes them', () => {
    at(2026, 11, 31, 23, 59, 40);
    render(<SeasonLayer season="eve" />);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    act(() => void vi.advanceTimersByTime(10_100));
    expect(screen.getByRole('status').textContent).toBe('10');
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status').textContent).toBe('7');
    fireEvent.click(screen.getByTestId('midnight-show'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('status').textContent).toBe('7');
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status').textContent).toBe('4');
  });

  it('brings Hello Kitty with each number, each second from another side, and not with the fireworks', () => {
    at(2026, 11, 31, 23, 59, 49);
    render(<SeasonLayer season="eve" />);
    act(() => void vi.advanceTimersByTime(1_100));
    const kitty = () => document.querySelector('.mw-midnight-kitty');
    const spots = new Set<string>();
    for (let count = 10; count >= 1; count--) {
      expect(screen.getByRole('status').textContent).toBe(String(count));
      expect(document.querySelectorAll('.mw-midnight-kitty').length).toBe(1);
      expect(kitty()!.getAttribute('data-spot')).toBe(String(count));
      // At an even number she looks over an edge of the screen, at an odd one her head pops up.
      expect(kitty()!.getAttribute('data-way')).toBe(count % 2 ? 'pop' : 'look');
      expect(kitty()!.querySelector('img')!.getAttribute('src')).toContain('hello-kitty');
      // She is a picture beside the number: a screen reader hears the number alone.
      expect(kitty()!.getAttribute('aria-hidden')).toBe('true');
      spots.add(kitty()!.getAttribute('data-spot')!);
      act(() => void vi.advanceTimersByTime(1_000));
    }
    expect(spots.size).toBe(10);
    // Midnight: the fireworks, without her.
    expect(screen.getByRole('status').textContent).toContain('Happy New Year');
    expect(kitty()).toBeNull();
  });

  it('goes from the last number to the fireworks, and no tap closes the first fireworks', () => {
    at(2026, 11, 31, 23, 59, 57);
    const view = render(<SeasonLayer season="eve" />);
    expect(screen.getByRole('status').textContent).toBe('3');
    fireEvent.click(screen.getByTestId('midnight-show'));
    const screenOfTheCountdown = screen.getByTestId('midnight-show');
    act(() => void vi.advanceTimersByTime(2990));
    expect(screen.getByRole('status').textContent).toBe('1');
    act(() => void vi.advanceTimersByTime(20));
    // Midnight: the fireworks come by the countdown's own clock, before the look of the day has changed.
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(screen.getByTestId('midnight-show'), 'the same screen, not a new one that fades in').toBe(screenOfTheCountdown);
    view.rerender(<SeasonLayer season="newyear" />);
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(screen.getByTestId('midnight-show')).toBe(screenOfTheCountdown);
    // A touch by accident must not cost the moment: the show ends by itself. Escape closes it.
    fireEvent.click(screen.getByTestId('midnight-show'));
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(screen.getByTestId('midnight-show').getAttribute('aria-label')).toBe('The New Year show');
    act(() => void vi.advanceTimersByTime(14_500));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('closes with Escape the first time, and with a tap when the button on Home starts the show again', () => {
    at(2027, 0, 1, 0, 0, 1);
    render(<SeasonLayer season="newyear" />);
    fireEvent.click(screen.getByTestId('midnight-show'));
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    act(() => useSeasonStore.getState().startShow());
    expect(screen.getByTestId('midnight-show').getAttribute('aria-label')).toBe('Close the New Year show');
    fireEvent.click(screen.getByTestId('midnight-show'));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('takes the last number away at midnight when the fireworks of this year were seen before', () => {
    localStorage.setItem('newyear-show-2027', '1');
    at(2026, 11, 31, 23, 59, 57);
    const view = render(<SeasonLayer season="eve" />);
    expect(screen.getByRole('status').textContent).toBe('3');
    act(() => void vi.advanceTimersByTime(3100));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    view.rerender(<SeasonLayer season="newyear" />);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('keeps the fireworks for the return when the app goes to the back during the countdown', () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    at(2026, 11, 31, 23, 59, 57);
    render(<SeasonLayer season="eve" />);
    hidden.mockReturnValue('hidden');
    act(() => void vi.advanceTimersByTime(60_000));
    expect(localStorage.getItem('newyear-show-2027')).toBeNull();
    hidden.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(localStorage.getItem('newyear-show-2027')).toBe('1');
    hidden.mockRestore();
  });

  it('takes the number away when the clock is set back in the last seconds', () => {
    at(2026, 11, 31, 23, 59, 55);
    render(<SeasonLayer season="eve" />);
    expect(screen.getByRole('status').textContent).toBe('5');
    vi.setSystemTime(new Date(2026, 11, 31, 22, 0, 0));
    act(() => void vi.advanceTimersByTime(1100));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('shows the fireworks once for each new year, and ends them by itself', () => {
    at(2027, 0, 1, 0, 0, 1);
    const first = render(<SeasonLayer season="newyear" />);
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    act(() => void vi.advanceTimersByTime(15_000));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    first.unmount();
    render(<SeasonLayer season="newyear" />);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    act(() => useSeasonStore.getState().startShow());
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
  });

  it('does not start the fireworks again at each return, when the phone cannot store that they were seen', () => {
    const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is blocked');
    });
    at(2027, 0, 1, 0, 0, 1);
    render(<SeasonLayer season="newyear" />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    refuse.mockRestore();
  });

  it('keeps the fireworks until somebody looks, when the app is not in front at midnight', () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    at(2027, 0, 1, 0, 0, 1);
    render(<SeasonLayer season="newyear" />);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(localStorage.getItem('newyear-show-2027')).toBeNull();
    hidden.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(localStorage.getItem('newyear-show-2027')).toBe('1');
    hidden.mockRestore();
  });

  it('counts the last ten seconds on time after the phone slept shortly before midnight', () => {
    at(2026, 11, 31, 23, 58, 15);
    render(<SeasonLayer season="eve" />);
    // The phone sleeps for a minute: the clock moves on, the waiting timer does not.
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 20));
    act(() => void vi.advanceTimersByTime(30_100));
    expect(screen.getByRole('status').textContent).toBe('10');
    act(() => void vi.advanceTimersByTime(9000));
    expect(screen.getByRole('status').textContent).toBe('1');
  });

  it('reads the clock again when the app comes back to the front', () => {
    at(2026, 11, 31, 23, 50, 0);
    render(<SeasonLayer season="eve" />);
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 54));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByRole('status').textContent).toBe('6');
  });
});

describe('the look of the day', () => {
  function Look() {
    return <output>{useSeason() ?? 'none'}</output>;
  }

  it('changes at midnight, also when the phone slept shortly before', () => {
    at(2026, 11, 31, 23, 58, 30);
    render(<Look />);
    expect(screen.getByRole('status').textContent).toBe('eve');
    // The phone sleeps: the clock moves on, the waiting timer does not.
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 45));
    act(() => void vi.advanceTimersByTime(16_000));
    expect(screen.getByRole('status').textContent).toBe('newyear');
  });

  it('is looked at again when the app comes back to the front, and the wait starts from the clock', () => {
    at(2026, 11, 31, 20, 0, 0);
    render(<Look />);
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 58));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByRole('status').textContent).toBe('eve');
    act(() => void vi.advanceTimersByTime(2100));
    expect(screen.getByRole('status').textContent).toBe('newyear');
  });

  it('does not wake each second on a night that changes nothing', () => {
    at(2026, 5, 14, 23, 58, 30);
    render(<Look />);
    expect(vi.getTimerCount()).toBe(1);
    const firstWait = vi.getTimerCount() && vi.getMockedSystemTime()!.getTime();
    act(() => void vi.advanceTimersToNextTimer());
    // One wait, to just after midnight: not ninety waits of a second.
    expect(vi.getMockedSystemTime()!.getTime() - firstWait).toBeGreaterThan(89_000);
  });
});

describe('the wait before the clock is read again', () => {
  it('is long when the moment is far, and at most a second in the last two minutes', () => {
    expect(waitBefore(3 * 60 * 60 * 1000, 60 * 60 * 1000)).toBe(60 * 60 * 1000);
    expect(waitBefore(NEAR_MIDNIGHT_MS + 5000, 60_000)).toBe(5000);
    expect(waitBefore(90_000, 60_000)).toBe(1000);
    expect(waitBefore(400, 60_000)).toBe(400);
    expect(waitBefore(-20, 60_000)).toBe(1);
  });
});

describe('StickerIcon', () => {
  const src = () => document.querySelector('img')!.getAttribute('src');
  it('puts Snoopy in his winter jacket at Christmas only', () => {
    at(2026, 11, 25);
    render(<StickerIcon name="queueTab" size={40} />);
    expect(src()).toBe('/stickers/snoopy-winter/pink-puffer-heart.webp');
    cleanup();
    at(2027, 1, 14);
    render(<StickerIcon name="queueTab" size={40} />);
    expect(src()).toBe('/stickers/snoopy-v1/r1c4.png');
  });
});
