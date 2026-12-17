import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { HydrationMarker } from '../HydrationMarker';

describe('HydrationMarker', () => {
  afterEach(() => {
    delete document.documentElement.dataset.hydrated;
  });

  it('marks <html> as hydrated after mount and renders nothing', () => {
    expect(document.documentElement.dataset.hydrated).toBeUndefined();
    const { container } = render(<HydrationMarker />);
    expect(document.documentElement.dataset.hydrated).toBe('true');
    expect(container.innerHTML).toBe('');
  });
});
