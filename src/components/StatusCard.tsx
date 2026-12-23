import React from 'react';
import { MomentSticker } from '@/components/music/MomentSticker';

const ACTION_BASE = 'w-full font-pixel font-bold rounded-full cursor-pointer text-center';

export const statusCardPrimaryAction = `${ACTION_BASE} mt-2 bg-[var(--color-vibrant)] text-[var(--on-vibrant)] text-title py-3 px-6 shadow-[0_8px_22px_var(--color-vibrant)] transition-transform hover:scale-105 active:scale-95`;
export const statusCardSecondaryAction = `${ACTION_BASE} bg-white/80 hover:bg-white text-[var(--color-dark)] border-2 border-[var(--color-muted)] hover:border-[var(--color-vibrant)] transition-colors text-caption min-h-[44px] py-2.5 px-4`;

/** A whole page with one message, in the style of the login card: the not-found page and the error pages. */
export function StatusCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="bg-white/95 rounded-3xl border-2 border-[var(--color-muted)] shadow-[0_18px_45px_var(--color-muted)] p-8 flex flex-col items-center gap-4 max-w-sm text-center w-full">
        <MomentSticker moment="notFound" size={96} />
        <h1 className="font-pixel text-heading font-bold text-[var(--color-dark)] leading-snug">{title}</h1>
        <p className="font-pixel text-body text-[var(--color-dark)] leading-relaxed font-medium text-balance">{text}</p>
        {children}
      </div>
    </main>
  );
}
