import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CursorProvider } from '@/context/CursorContext';
import HelloKittyCursor from '../HelloKittyCursor';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('../HelloKittyCursorInner', () => {
  loaded();
  return { default: () => <i data-testid="kitty" /> };
});

const originalMatchMedia = window.matchMedia;
const withMouse = (hasMouse: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: hasMouse && query.includes('pointer: fine'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  return render(<CursorProvider><HelloKittyCursor /></CursorProvider>);
};

describe('HelloKittyCursor', () => {
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('does not load its code on a phone, and loads it on a computer with a mouse', async () => {
    const phone = withMouse(false);
    await new Promise((done) => setTimeout(done, 30));
    expect(loaded).not.toHaveBeenCalled();
    phone.unmount();

    const { getByTestId } = withMouse(true);
    await waitFor(() => expect(getByTestId('kitty')).toBeTruthy());
    expect(loaded).toHaveBeenCalledTimes(1);
  });
});
