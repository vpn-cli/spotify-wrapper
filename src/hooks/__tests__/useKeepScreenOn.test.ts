// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useKeepScreenOn } from '../useKeepScreenOn';

describe('useKeepScreenOn', () => {
  it('holds the screen while active, asks again after the page was hidden, and lets go', async () => {
    const release = vi.fn();
    const request = vi.fn().mockImplementation(async () => ({ released: false, release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });

    const { rerender } = renderHook(({ on }) => useKeepScreenOn(on), { initialProps: { on: false } });
    expect(request).not.toHaveBeenCalled();
    await act(async () => rerender({ on: true }));
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(request).toHaveBeenCalledTimes(2);
    release.mockClear();
    await act(async () => rerender({ on: false }));
    expect(release).toHaveBeenCalledTimes(1);
  });
});
