import React from 'react';
import { MomentSticker } from '@/components/music/MomentSticker';

const ACTION_BASE = 'w-full font-pixel font-bold rounded-full cursor-pointer text-center';

export const statusCardPrimaryAction = `${ACTION_BASE} mt-2 bg-[var(--color-vibrant)] text-[var(--on-vibrant)] text-title py-3 px-6 mw-deck-play transition-transform hover:scale-[1.03] active:scale-95`;
export const statusCardSecondaryAction = `${ACTION_BASE} mw-btn mw-paper-btn text-[var(--color-dark)] text-caption min-h-[44px] py-2.5 px-4`;

/** A whole page with one message, in the style of the login card: the not-found page and the error pages. */
export function StatusCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="mw-paper-note rounded-3xl p-8 flex flex-col items-center gap-4 max-w-sm text-center w-full">
        <MomentSticker moment="notFound" size={96} />
        <h1 className="font-pixel text-heading font-bold text-[var(--color-dark)] leading-snug">{title}</h1>
        <p className="font-pixel text-body text-[var(--color-dark)] leading-relaxed font-medium text-balance">{text}</p>
        {children}
      </div>
    </main>
  );
}
