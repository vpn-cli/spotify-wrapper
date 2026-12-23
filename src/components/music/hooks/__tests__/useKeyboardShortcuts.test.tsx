import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts';

const actions = { togglePlay: vi.fn(), nextTrack: vi.fn(), prevTrack: vi.fn(), seekBy: vi.fn(), focusSearch: vi.fn() };

function Page() {
  useKeyboardShortcuts(actions);
  return (
    <>
      <input aria-label="Search" />
      <button>A song</button>
      <div role="radiogroup"><button role="radio" aria-checked>4 weeks</button></div>
      <div role="dialog"><button>In a window</button></div>
    </>
  );
}

describe('keyboard shortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    render(<Page />);
  });

  it('Space plays and pauses, once for a held key', () => {
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    expect(actions.togglePlay).toHaveBeenCalledTimes(1);
  });

  it('arrows move 5 seconds, with Shift they change the song', () => {
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(actions.seekBy.mock.calls).toEqual([[5000], [-5000]]);
    fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(document.body, { key: 'ArrowLeft', shiftKey: true });
    expect(actions.nextTrack).toHaveBeenCalledTimes(1);
    expect(actions.prevTrack).toHaveBeenCalledTimes(1);
  });

  it('Ctrl or Cmd with K goes to the search field', () => {
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    expect(actions.focusSearch).toHaveBeenCalledTimes(2);
  });

  it('leaves the keys to text fields, windows and controls that use them', () => {
    fireEvent.keyDown(screen.getByRole('textbox'), { key: ' ' });
    fireEvent.keyDown(screen.getByText('In a window'), { key: ' ' });
    fireEvent.keyDown(screen.getByRole('radio'), { key: 'ArrowRight' });
    expect(actions.togglePlay).not.toHaveBeenCalled();
    expect(actions.seekBy).not.toHaveBeenCalled();
  });

  it('Space on a button: the button after Tab, the music after a click', () => {
    const song = screen.getByText('A song');
    fireEvent.keyDown(document.body, { key: 'Tab' });
    fireEvent.keyDown(song, { key: ' ' });
    expect(actions.togglePlay).not.toHaveBeenCalled();
    fireEvent.pointerDown(song);
    fireEvent.keyDown(song, { key: ' ' });
    expect(actions.togglePlay).toHaveBeenCalledTimes(1);
  });
});
