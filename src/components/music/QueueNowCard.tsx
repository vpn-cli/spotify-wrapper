"use client";

import React, { useState } from "react";
import { CushionCover } from "./CushionShape";
import { MusicNoteIcon } from "./icons";

type QueueNowCardProps = {
  title: string;
  /** "Artist · 3:08" on phones, the artists on desktop. */
  line2: string;
  coverUrl?: string | null;
  /** The three bars that move while the song plays (PR-38). */
  playingIcon: React.ReactNode;
  /** Desktop: a bigger cover and title, and room for `trailing`. */
  wide?: boolean;
  /** Desktop: the song length at the right edge. */
  trailing?: React.ReactNode;
};

/**
 * The song that plays, at the top of Up Next (round 3 Queue look, Vipin 23 Dec 2026).
 * A paper card: the cover is a die-cut sticker, a record peeks out of its sleeve, and
 * "Now playing" sits on washi tape. The record is still, so nothing runs while idle.
 * On phones the card is no taller than the old one, so 8 songs still fit at 390x844 (PR-5).
 */
export function QueueNowCard({ title, line2, coverUrl, playingIcon, wide = false, trailing }: QueueNowCardProps) {
  // The cover that failed to load, so a new song's cover gets its own try.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const size = wide ? 64 : 52;
  const showCover = !!coverUrl && coverUrl !== brokenUrl;

  return (
    <div
      data-testid="queue-now-card"
      className={`relative flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--color-muted)] bg-[var(--color-surface)] shadow-xs ${
        wide ? "p-3 pr-5 mb-3" : "p-2 pr-3 mb-2"
      }`}
    >
      <div className="relative shrink-0" style={{ width: size + 22, height: size }}>
        <div aria-hidden="true" className="mw-queue-record absolute top-[6%] bottom-[6%] right-0 aspect-square rounded-full" />
        <div className="absolute left-0 top-0" style={{ width: size, height: size }}>
          <CushionCover sticker className="bg-[var(--color-light)]">
            {showCover ? (
              <img src={coverUrl} alt="" onError={() => setBrokenUrl(coverUrl ?? null)} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                <MusicNoteIcon size={22} />
              </div>
            )}
          </CushionCover>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={`mw-tape font-pixel font-bold text-[var(--color-dark)] ${
              wide ? "text-caption" : "text-[length:var(--text-mobile-xs)] leading-[14px]"
            }`}
          >
            Now playing
          </span>
          {playingIcon}
        </div>
        <div
          className={`truncate font-pixel font-bold leading-tight text-[var(--color-dark)] ${
            wide ? "mt-1 text-title" : "mt-0.5 text-[length:var(--text-mobile-base)]"
          }`}
        >
          {title}
        </div>
        <div
          className={`truncate font-pixel leading-snug text-[var(--color-text-muted)] ${
            wide ? "text-meta font-medium" : "text-[length:var(--text-mobile-sm)]"
          }`}
        >
          {line2}
        </div>
      </div>
      {trailing}
    </div>
  );
}
