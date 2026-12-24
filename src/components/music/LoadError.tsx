import React from 'react';
import { MomentSticker } from './MomentSticker';

/** A list that did not load. It says so, instead of looking like an empty list. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-6 px-4 text-center">
      <MomentSticker moment="error" size={64} />
      <p className="font-pixel text-body font-medium text-[var(--color-dark)]">Couldn&apos;t load {what}.</p>
      <button type="button" onClick={onRetry} className="mw-btn-secondary mw-paper-btn">
        Try again
      </button>
    </div>
  );
}
