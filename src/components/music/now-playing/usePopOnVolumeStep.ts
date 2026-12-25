import { useRef } from 'react';
import { pop } from '../motion/play';
import { useOnChange } from '../motion/useOnChange';

/** The speaker pops when its picture changes: muted, low or loud. Not for each step of the slider. */
export function usePopOnVolumeStep(volume: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const step = volume === 0 ? 'muted' : volume < 0.5 ? 'low' : 'loud';
  useOnChange(step, () => pop(ref.current));
  return ref;
}
