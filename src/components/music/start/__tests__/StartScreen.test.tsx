import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StartScreen } from '../StartScreen';

const show = (props: Partial<React.ComponentProps<typeof StartScreen>> = {}) => {
  const onLogin = vi.fn();
  const view = render(<StartScreen screen="start" loginNote={null} onLogin={onLogin} {...props} />);
  return { onLogin, ...view };
};
const player = () => document.querySelector('.mw-start-player') as HTMLElement;

describe('StartScreen', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('leaves for Spotify at the first press, and only once', () => {
    const { onLogin } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Spotify' }));
    expect(onLogin).toHaveBeenCalledTimes(1);

    const busy = screen.getByRole('button', { name: 'Opening Spotify…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(player().dataset.playing).toBe('true');
    fireEvent.click(busy);
    expect(onLogin).toHaveBeenCalledTimes(1);
  });

  it('gives the button back when the browser did not leave, or came back', () => {
    const { onLogin } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Spotify' }));
    act(() => { vi.advanceTimersByTime(12_000); });
    fireEvent.click(screen.getByRole('button', { name: 'Connect Spotify' }));
    expect(onLogin).toHaveBeenCalledTimes(2);

    act(() => { window.dispatchEvent(new Event('pageshow')); });
    expect(screen.getByRole('button', { name: 'Connect Spotify' }).hasAttribute('aria-disabled')).toBe(false);
  });

  it('offers the login first to the keyboard, before the record', () => {
    show();
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(names[0]).toBe('Connect Spotify');
    expect(names.at(-1)).toBe('Spin the record');
  });

  it('says that the login ran out, with its own guest and no reset button', () => {
    show({ screen: 'expired' });
    expect(screen.getByRole('dialog', { name: 'SESSION EXPIRED' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Log in again' })).toBeDefined();
    expect(player().dataset.guest).toBe('snoopy');
    expect(screen.queryByText('Reset local session')).toBeNull();
  });

  it('keeps the way back and the localhost reset', () => {
    const onGoHome = vi.fn();
    const onResetSession = vi.fn();
    show({ onGoHome, onResetSession });
    fireEvent.click(screen.getByRole('button', { name: 'Back to World Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset local session' }));
    expect(onGoHome).toHaveBeenCalledTimes(1);
    expect(onResetSession).toHaveBeenCalledTimes(1);
  });
});
