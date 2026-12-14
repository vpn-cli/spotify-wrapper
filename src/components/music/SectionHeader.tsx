"use client";

import React from 'react';

export interface SectionHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  sticker?: React.ReactNode;
  stickerSize?: number;
  actions?: React.ReactNode;
  className?: string;
  headingTag?: 'h1' | 'h2' | 'h3';
}

export const SectionHeader = React.memo(function SectionHeader({
  title,
  subtitle,
  sticker,
  actions,
  className = '',
  headingTag: HeadingTag = 'h2',
}: SectionHeaderProps) {
  const renderedSticker = React.useMemo(() => {
    if (!sticker || typeof sticker === 'string') return null;
    return sticker;
  }, [sticker]);

  return (
    <header className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shrink-0 ${className}`}>
      <div className="flex items-start gap-2 min-w-0">
        {renderedSticker}
        <div className="flex flex-col min-w-0">
          <HeadingTag className="font-pixel text-heading font-bold text-[var(--color-dark)] tracking-wide truncate">
            {title}
          </HeadingTag>
          {subtitle && (
            <div className="font-pixel text-caption text-[var(--color-dark)] mt-1 font-medium opacity-80 leading-relaxed">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {actions}
        </div>
      )}
    </header>
  );
});
