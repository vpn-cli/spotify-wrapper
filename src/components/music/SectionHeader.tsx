"use client";

import React from 'react';
import { StickerIcon } from './StickerIcon';
import { StickerSlot } from './stickerConfig';

export interface SectionHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  sticker?: StickerSlot | React.ReactNode;
  stickerSize?: number;
  actions?: React.ReactNode;
  className?: string;
  titleClassName?: string;
  /** Weight classes. PR-keep headers pass the weight they render today. */
  titleWeightClass?: string;
  subtitleWeightClass?: string;
  headingTag?: 'h1' | 'h2' | 'h3';
  /** The title sits on a strip of washi tape (.mw-tape). */
  tape?: boolean;
}

export const SectionHeader = React.memo(function SectionHeader({
  title,
  subtitle,
  sticker,
  stickerSize = 40,
  actions,
  className = '',
  titleClassName = 'text-title sm:text-heading',
  titleWeightClass = 'font-bold',
  subtitleWeightClass = 'font-medium',
  headingTag: HeadingTag = 'h2',
  tape = false,
}: SectionHeaderProps) {
  const renderedSticker = React.useMemo(() => {
    if (!sticker) return null;
    if (typeof sticker === 'string') {
      return (
        <StickerIcon
          name={sticker as StickerSlot}
          size={stickerSize}
          className="inline-block object-contain shrink-0"
        />
      );
    }
    return sticker;
  }, [sticker, stickerSize]);

  // Desktop: when the title and the buttons don't fit on one line, the buttons go to a second line.
  // A long subtitle asks for 260px, not for its whole line, so it wraps before the buttons move.
  return (
    <header className={`flex ${subtitle ? 'flex-col sm:flex-row sm:items-center' : 'flex-row flex-wrap sm:flex-nowrap items-center'} lg:flex-wrap justify-between gap-2 sm:gap-3 mb-[var(--mobile-section-header-gap)] lg:mb-4 shrink-0 ${className}`}>
      <div className={`flex items-center gap-2 min-w-0 ${subtitle && actions ? 'lg:flex-[1_1_260px]' : ''}`}>
        {renderedSticker}
        <div className="flex flex-col min-w-0">
          {tape ? (
            <div className="mw-tape self-start">
              <HeadingTag className={`font-pixel ${titleClassName} lg:max-xl:text-title ${titleWeightClass} text-[var(--color-dark)] tracking-wide truncate`}>
                {title}
              </HeadingTag>
            </div>
          ) : (
            <HeadingTag className={`font-pixel ${titleClassName} lg:max-xl:text-title ${titleWeightClass} text-[var(--color-dark)] tracking-wide truncate`}>
              {title}
            </HeadingTag>
          )}
          {subtitle && (
            <div className={`font-pixel text-caption text-[var(--color-text-muted)] mt-1 ${subtitleWeightClass} leading-relaxed`}>
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 lg:max-xl:shrink flex-wrap">
          {actions}
        </div>
      )}
    </header>
  );
});
