/* eslint-disable @next/next/no-img-element */
import React, { type CSSProperties } from 'react';
import { FRIEND_STICKER } from './newYearFriend';

/**
 * The sticker of the friend. Its picture holds the 24 poses of her dance in a grid, each with its own face.
 * The CSS shows one pose at a time and moves her. Without motion she stands and looks at you.
 * `isResting`: she stands in the last pose of her dance, the kiss. `isHidden`: her place is kept, and she is not seen.
 */
export function FriendSticker({ height, className = '', isResting = false, isHidden = false }: { height: number; className?: string; isResting?: boolean; isHidden?: boolean }) {
  return (
    <span className={`mw-pal ${className}`} data-rest={isResting ? '' : undefined} data-hidden={isHidden ? '' : undefined} style={{ '--pal-h': `${height}px` } as CSSProperties} aria-hidden="true">
      <span className="mw-pal-move">
        <span className="mw-pal-frame">
          <img src={FRIEND_STICKER} alt="" draggable={false} className="mw-pal-poses" />
        </span>
      </span>
    </span>
  );
}
