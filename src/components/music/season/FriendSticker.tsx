/* eslint-disable @next/next/no-img-element */
import React, { type CSSProperties } from 'react';
import { FRIEND_STICKER } from './newYearFriend';

/**
 * The sticker of the friend. Its picture holds six poses of one jump, side by side, each with its own face:
 * rest, crouch with a wink, going up, top, falling, landing. The CSS shows one pose at a time and moves her.
 */
export function FriendSticker({ height, className = '' }: { height: number; className?: string }) {
  return (
    <span className={`mw-pal ${className}`} style={{ '--pal-h': `${height}px` } as CSSProperties} aria-hidden="true">
      <span className="mw-pal-jump">
        <span className="mw-pal-frame">
          <img src={FRIEND_STICKER} alt="" draggable={false} className="mw-pal-poses" />
        </span>
      </span>
    </span>
  );
}
