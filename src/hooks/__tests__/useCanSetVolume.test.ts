import { afterEach, describe, expect, it } from 'vitest';
import { detectCanSetVolume, resetCanSetVolumeCache } from '../useCanSetVolume';

describe('detectCanSetVolume (Phase 8d: Volume on iPhone)', () => {
  const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');

  afterEach(() => {
    resetCanSetVolumeCache();
    if (original) Object.defineProperty(HTMLMediaElement.prototype, 'volume', original);
  });

  it('is true when the browser keeps the volume that a script sets', () => {
    let value = 1;
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get: () => value,
      set: (next: number) => {
        value = next;
      },
    });
    expect(detectCanSetVolume()).toBe(true);
  });

  it('is false when the volume always reads back 1, as on iOS', () => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get: () => 1,
      set: () => {},
    });
    expect(detectCanSetVolume()).toBe(false);
  });
});
