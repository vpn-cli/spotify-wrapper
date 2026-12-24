/* eslint-disable @next/next/no-img-element */
import React from 'react';
import { useSeason } from '@/lib/season';
import {
  SEASON_STICKERS,
  SNOOPY_STICKERS_ENABLED,
  SNOOPY_STICKER_MAP,
  StickerSlot,
} from './stickerConfig';
import { ClockIcon, FlowerIcon, HeartIcon } from './icons';

export interface StickerIconProps {
  name: StickerSlot;
  size?: number;
  scale?: number;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}

export const StickerIcon = React.memo(function StickerIcon({
  name,
  size,
  scale,
  className = '',
  style,
  fallback,
}: StickerIconProps) {
  const season = useSeason();
  const combinedStyle: React.CSSProperties = {
    ...(size ? { width: size, height: size } : {}),
    ...(scale !== undefined
      ? ({ '--icon-scale': scale, transform: 'scale(var(--icon-scale, 1))' } as React.CSSProperties)
      : {}),
    ...style,
  };

  if (!SNOOPY_STICKERS_ENABLED) {
    if (fallback !== undefined) {
      return <>{fallback}</>;
    }

    switch (name) {
      case 'header':
        return (
          <img
            src="/images/hello-kitty-header.png"
            alt=""
            aria-hidden="true"
            width={size || 28}
            height={size || 28}
            className={className || 'w-7 h-7 object-contain hidden sm:block ml-2'}
            style={combinedStyle}
          />
        );
      case 'kawaiiCard':
        return (
          <img
            src="/hampter/hello_kitty_pin.png"
            alt=""
            aria-hidden="true"
            width={size || 64}
            height={size || 64}
            className={className || 'w-16 h-16 object-contain'}
            style={combinedStyle}
          />
        );
      case 'continueListening':
        return (
          <span
            aria-hidden="true"
            className={className || 'text-[var(--color-vibrant)] inline-flex items-center'}
            style={combinedStyle}
          >
            <HeartIcon size={14} />
          </span>
        );
      case 'recentlyPlayed':
        return (
          <span
            aria-hidden="true"
            className={className || 'text-[var(--color-vibrant)] inline-flex items-center'}
            style={combinedStyle}
          >
            <ClockIcon size={14} />
          </span>
        );
      case 'queueTab':
        return (
          <span
            aria-hidden="true"
            className={className || 'px-2 select-none inline-flex items-center text-[var(--color-vibrant)]'}
            title="Hello Kitty"
            style={combinedStyle}
          >
            <FlowerIcon size={16} />
          </span>
        );
      case 'queueModal':
        return (
          <span aria-hidden="true" className={className || 'inline-flex items-center text-[var(--color-vibrant)]'} style={combinedStyle}>
            <FlowerIcon size={16} />
          </span>
        );
      case 'progressThumb':
        return (
          <img
            src="/hampter/hello_kitty_pin.png"
            alt="Kitty Pin"
            aria-hidden="true"
            width={40}
            height={40}
            className={className}
            style={{
              ...(scale !== undefined
                ? ({ '--icon-scale': scale, transform: 'scale(var(--icon-scale, 1))' } as React.CSSProperties)
                : {}),
              ...style,
              width: 40,
              height: 40,
            }}
          />
        );
    }
  }

  if (name === 'header') {
    const kitty = (
      <img
        src="/images/hello-kitty-header.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className={`object-contain ${className}`}
        style={combinedStyle}
      />
    );
    if (season !== 'christmas') return kitty;
    // A Santa hat over her left ear; the bow stays in view.
    return (
      <span className="relative block shrink-0">
        {kitty}
        <svg aria-hidden="true" className="absolute -left-[16%] -top-[19%] w-[62%] h-[62%] pointer-events-none -rotate-[20deg]" viewBox="0 0 24 24">
          <path d="M4 17C5 9 9 3.500 15 3.500c4 0 6 3 7 7-3-2-4-1.500-3.500 6.500z" fill="var(--color-vibrant)" stroke="var(--color-dark)" strokeWidth="1.600" strokeLinejoin="round" />
          <rect x="1.500" y="15.500" width="19" height="5.500" rx="2.750" fill="var(--color-paper)" stroke="var(--color-dark)" strokeWidth="1.600" />
          <circle cx="21" cy="11.500" r="2.600" fill="var(--color-paper)" stroke="var(--color-dark)" strokeWidth="1.500" />
        </svg>
      </span>
    );
  }

  const seasonFile = season && SEASON_STICKERS[season][name];

  return (
    <img
      src={seasonFile ? `/stickers/snoopy-winter/${seasonFile}.webp` : `/stickers/snoopy-v1/${SNOOPY_STICKER_MAP[name]}.png`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`object-contain ${name === 'progressThumb' ? '' : 'kitty-sticker-wiggle '}${className}`}
      style={combinedStyle}
    />
  );
});
