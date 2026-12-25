// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '@/store/toastStore';
import { shareSong, songLink } from '../shareSong';

const song = { id: 'abc', uri: 'spotify:track:abc', name: 'Yellow', artists: [{ name: 'Coldplay' }] };
const url = 'https://open.spotify.com/track/abc';
const writeText = vi.fn();
const share = vi.fn();
const setDevice = (isPhone: boolean) => {
  vi.stubGlobal('matchMedia', () => ({ matches: isPhone }));
  Object.assign(navigator, { share });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};

describe('shareSong', () => {
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    share.mockReset().mockResolvedValue(undefined);
    useToastStore.setState({ toast: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a phone opens its share sheet, and closing that sheet is not an error', async () => {
    setDevice(true);
    await shareSong(song);
    expect(share).toHaveBeenCalledWith({ title: 'Yellow by Coldplay', url });
    share.mockRejectedValue(new DOMException('closed', 'AbortError'));
    await shareSong(song);
    expect(writeText).not.toHaveBeenCalled();
    expect(useToastStore.getState().toast).toBeNull();
  });

  it('a computer copies the link and says so', async () => {
    setDevice(false);
    await shareSong(song);
    expect(writeText).toHaveBeenCalledWith(url);
    expect(useToastStore.getState().toast?.message).toBe('Link copied');
  });

  it('a local file has no link', () => {
    expect(songLink({ uri: 'spotify:local:a:b:c:1', id: 'x' })).toBeNull();
    expect(songLink(null)).toBeNull();
  });
});
