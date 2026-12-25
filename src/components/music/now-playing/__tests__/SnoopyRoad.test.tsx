import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from '../ProgressBar';
import { SnoopyRoad } from '../SnoopyRoad';

const noop = () => {};

describe('SnoopyRoad', () => {
  it('stands behind the progress bar and is hidden from screen readers', () => {
    render(<ProgressBar getPositionMs={() => 0} onSeek={noop} onDragSeek={noop} scenery={<SnoopyRoad />} />);
    const slider = screen.getByRole('slider', { name: 'Playback progress' });
    const road = screen.getByTestId('np-road');
    expect(road.parentElement).toBe(slider);
    expect(road.getAttribute('aria-hidden')).toBe('true');
    expect(road.compareDocumentPosition(slider.querySelector('.progress-track')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is not on the bar of the small player', () => {
    render(<ProgressBar getPositionMs={() => 0} onSeek={noop} onDragSeek={noop} />);
    expect(screen.queryByTestId('np-road')).toBeNull();
  });
});
