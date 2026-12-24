import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CursorParticles, spawnCursorParticle } from '../CursorParticles';

const cancel = vi.fn();
const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel }) as unknown as Animation);
const note = (x: number, type: 'note_single' | 'heart' = 'note_single') =>
  spawnCursorParticle({ x, y: 50, type, color: 'rgb(255, 117, 151)', rotation: 10 });

describe('CursorParticles', () => {
  const original = Element.prototype.animate;
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.animate = animate as unknown as typeof original;
  });
  afterEach(() => {
    Element.prototype.animate = original;
  });

  it('uses the same few notes again, however long the trail is', () => {
    const { container } = render(<CursorParticles />);
    for (let i = 0; i < 100; i++) note(i * 20);
    expect(animate).toHaveBeenCalledTimes(100);
    expect(container.firstElementChild!.children).toHaveLength(20);
    expect(cancel).toHaveBeenCalledTimes(80); // a note that is used again stops its old flight first
  });

  it('flies with transform and opacity only, and ends invisible', () => {
    const { container } = render(<CursorParticles />);
    note(106);
    const [frames, options] = animate.mock.calls[0];
    expect(new Set(frames.flatMap((frame) => Object.keys(frame)))).toEqual(new Set(['transform', 'opacity', 'offset']));
    expect(frames[0].transform).toContain('translate3d(100px, 44px, 0)');
    expect(frames.at(-1)!.opacity).toBe(0);
    expect(options.duration).toBe(700);
    const [one] = Array.from(container.firstElementChild!.children) as HTMLElement[];
    expect(one.className).toContain('opacity-0');
    expect(one.style.color).toBe('rgb(255, 117, 151)');
    expect(one.querySelectorAll('svg')).toHaveLength(1);
  });

  it('stops listening when it goes', () => {
    render(<CursorParticles />).unmount();
    note(1);
    expect(animate).not.toHaveBeenCalled();
  });
});
