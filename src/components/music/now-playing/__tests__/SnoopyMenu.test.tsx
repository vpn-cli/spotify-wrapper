import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SnoopyMenu } from '../SnoopyMenu';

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
