import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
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
  it('shows the last ten seconds, and a tap closes them for good', () => {
    at(2026, 11, 31, 23, 59, 40);
    render(<SeasonLayer season="eve" />);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    act(() => void vi.advanceTimersByTime(10_100));
    expect(screen.getByRole('status').textContent).toBe('10');
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status').textContent).toBe('7');
    fireEvent.click(screen.getByTestId('midnight-show'));
    act(() => void vi.advanceTimersByTime(3000));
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
