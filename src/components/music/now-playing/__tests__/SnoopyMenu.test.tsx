import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SnoopyMenu, itemAt } from '../SnoopyMenu';

function setup(props: Partial<React.ComponentProps<typeof SnoopyMenu>> = {}) {
  const onChoose = vi.fn();
  const utils = render(<SnoopyMenu onChoose={onChoose} reducedMotion {...props} />);
  const trigger = screen.getByTestId('snoopy-menu-button');
  return { onChoose, trigger, ...utils };
}

describe('SnoopyMenu (PR-11)', () => {
  it('is a closed menu button at rest', () => {
    const { trigger } = setup();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });

  it('opens with exactly two items, Queue first, and moves the focus to it', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Queue', 'Recent']);
    expect(document.activeElement).toBe(items[0]);
  });

  it('opens the right tab and closes after a choice', () => {
    const { trigger, onChoose } = setup();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Recent' }));
    expect(onChoose).toHaveBeenCalledWith('recent');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Queue' }));
    expect(onChoose).toHaveBeenLastCalledWith('queue');
  });

  it('closes on Escape and gives the focus back to Snoopy', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on a tap on Snoopy and on an outside tap', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('moves between the two items with the arrow keys', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    const [queue, recent] = screen.getAllByRole('menuitem');
    fireEvent.keyDown(queue, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(recent);
    fireEvent.keyDown(recent, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(queue);
  });

  it('closes itself when Now Playing closes', () => {
    const { trigger, rerender, onChoose } = setup();
    fireEvent.click(trigger);
    rerender(<SnoopyMenu onChoose={onChoose} reducedMotion disabled />);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('SnoopyMenu: hold and slide (Vipin, 24 Dec 2026)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // jsdom gives every box as 0,0, so Snoopy's middle is at 0,0.
  const at = (clientX: number, clientY: number) => ({ pointerId: 1, button: 0, clientX, clientY });
  const hold = (trigger: HTMLElement) => {
    fireEvent.pointerDown(trigger, at(0, 0));
    act(() => void vi.advanceTimersByTime(300));
  };

  it('knows the item from the direction of the finger', () => {
    expect(itemAt(-78, -30)).toBe('queue');
    expect(itemAt(-14, -84)).toBe('recent');
    expect(itemAt(-10, -10), 'still on Snoopy').toBeNull();
    expect(itemAt(60, 60), 'the other way').toBeNull();
    expect(itemAt(-300, -100), 'too far away').toBeNull();
  });

  it('opens while the finger is down, lights the item under it, and opens that tab on release', () => {
    const { trigger, onChoose } = setup();
    hold(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const [queue, recent] = screen.getAllByRole('menuitem');

    fireEvent.pointerMove(trigger, at(-70, -28));
    expect(queue.hasAttribute('data-aimed')).toBe(true);
    fireEvent.pointerMove(trigger, at(-12, -80));
    expect(queue.hasAttribute('data-aimed')).toBe(false);
    expect(recent.hasAttribute('data-aimed')).toBe(true);

    fireEvent.pointerUp(trigger, at(-12, -80));
    fireEvent.click(trigger);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('recent');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('stays open when the finger lets go on Snoopy, and closes when it lets go beside the items', () => {
    const { trigger, onChoose } = setup();
    hold(trigger);
    fireEvent.pointerUp(trigger, at(2, 2));
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    hold(trigger);
    fireEvent.pointerUp(trigger, at(80, 60));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('a short press is still a tap', () => {
    const { trigger, onChoose } = setup();
    fireEvent.pointerDown(trigger, at(0, 0));
    act(() => void vi.advanceTimersByTime(120));
    fireEvent.pointerUp(trigger, at(0, 0));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    act(() => void vi.advanceTimersByTime(500));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(onChoose).not.toHaveBeenCalled();
  });
});
