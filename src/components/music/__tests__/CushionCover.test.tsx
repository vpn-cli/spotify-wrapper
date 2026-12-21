import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CushionCover } from '../CushionShape';

/** PR-24 measures the ring as the gap between [data-cushion-frame] and [data-cushion] in one parent. */
function ringAndCover(container: HTMLElement) {
  const frame = container.querySelector('[data-cushion-frame]');
  const cover = container.querySelector('[data-cushion]');
  return { frame, cover };
}

describe('CushionCover', () => {
  it('frames the cover with a 1px ring', () => {
    const { container } = render(<CushionCover>cover</CushionCover>);
    const { frame, cover } = ringAndCover(container);
    expect(frame?.className).toContain('mw-cushion-ring');
    expect(cover?.className).toContain('inset-px');
    expect(cover?.parentElement).toBe(frame?.parentElement);
    expect(container.querySelector('.mw-cushion-paper')).toBeNull();
  });

  it('sticker mode adds the paper edge and the lip around the same ring and cover', () => {
    const { container } = render(<CushionCover sticker className="bg-test">cover</CushionCover>);
    const { frame, cover } = ringAndCover(container);
    // The ring keeps its 1px relation to the cover (PR-24), 4px inside the paper edge.
    expect(frame?.className).toContain('mw-cushion-ring');
    expect(cover?.className).toContain('inset-px');
    expect(cover?.className).toContain('bg-test');
    expect(cover?.parentElement).toBe(frame?.parentElement);
    expect(frame?.parentElement?.className).toContain('inset-1');
    expect(container.querySelectorAll('.mw-cushion-paper')).toHaveLength(1);
    expect(container.querySelectorAll('.mw-cushion-lip')).toHaveLength(1);
    expect(container.querySelectorAll('[data-cushion-frame]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-cushion]')).toHaveLength(1);
  });
});
