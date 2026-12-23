"use client";

import React from "react";
import { PlaylistCover } from "../PlaylistCover";
import { CushionCover } from "../CushionShape";
import { formatCount } from "@/lib/plural";
import { LogoutIcon, PlusIcon } from "../icons";
import "./frame-motion.css";

/** The number of songs in a playlist, from whichever field the Spotify answer has. */
export function songCountOf(p: any): number {
  return (
    p.items?.total ??
    p.tracks?.total ??
    p.total_tracks ??
    (Array.isArray(p.items)
      ? p.items.length
      : Array.isArray(p.tracks?.items)
      ? p.tracks.items.length
      : Array.isArray(p.tracks)
      ? p.tracks.length
      : 0)
  );
}

export interface PlaylistShelfProps {
  playlists: any[];
  onCreate: () => void;
  onOpen: (id: string) => void;
  onLogout: () => void;
  /** "sheet": the phone More sheet, a row that scrolls sideways. "sidebar": the desktop sidebar, a grid of three. */
  place: "sheet" | "sidebar";
  /** What lies between the shelf and Logout: the settings of the phone's More sheet. */
  children?: React.ReactNode;
}

/* The sticker cards use the Home card hover: the cover lifts, the box is not drawn, and .mw-card keeps
   the press. In the More sheet that is .mw-sticker-card (PR-3 checks it). The desktop sidebar has the
   same rules under .mw-shelf-card (globals.css): the Home checks PR-41 and PR-42 take the first
   .mw-sticker-card on the page, and the sidebar comes before Home.
   No transition utility on them (it would replace the .mw-card list). */
const stickerCardClass = (isSheet: boolean) =>
  `mw-card mw-frame-card ${isSheet ? "mw-sticker-card" : "mw-shelf-card"} bg-transparent border-0 overflow-visible text-left shrink-0`;

/* In the sheet, every line height is a whole pixel (22, 18, 15). The More sheet sits on the bottom edge, so
   a shelf of 206.5px put the four PR-keep tiles above it on a half pixel and blurred their edges. */
const SHEET_TITLE_LEADING = "leading-[22px]";
const SHEET_NAME_LEADING = "leading-[18px]";

/**
 * "Your playlists" as a shelf of sticker covers, then Logout as a small ink pill
 * (round 3, More option B, Vipin 23 Dec 2026). The four More tiles above stay as they are.
 */
export function PlaylistShelf({ playlists, onCreate, onOpen, onLogout, place, children }: PlaylistShelfProps) {
  const isSheet = place === "sheet";
  const cardStyle = isSheet ? { width: 104 } : undefined;
  const titleId = `playlist-shelf-title-${place}`;

  return (
    <>
      <section aria-labelledby={titleId} className={isSheet ? "flex flex-col gap-2" : "flex flex-col flex-1 min-h-0 gap-2"}>
        <h3
          id={titleId}
          className={`font-pixel font-bold text-[var(--color-dark)] ${
            isSheet ? `pl-1 text-[length:var(--text-mobile-lg)] ${SHEET_TITLE_LEADING}` : "px-4 pt-1 text-body leading-tight"
          }`}
        >
          {isSheet ? "Your playlists" : <span className="mw-tape inline-block">Your playlists</span>}
        </h3>
        <div
          className={
            isSheet
              ? "-mx-4 px-4 pt-1 pb-2 flex items-start gap-3 overflow-x-auto snap-x scroll-px-4 overscroll-x-contain [scrollbar-width:none]"
              : "flex-1 min-h-0 overflow-y-auto px-4 pt-1 pb-3 custom-scrollbar grid grid-cols-3 gap-x-2.5 gap-y-3 content-start items-start"
          }
        >
          <button
            type="button"
            onClick={onCreate}
            aria-label="New playlist"
            className={`${stickerCardClass(isSheet)} ${isSheet ? "snap-start" : ""}`}
            style={cardStyle}
          >
            <div className="mw-sticker-card-cover relative aspect-square w-full">
              <CushionCover sticker className="bg-[var(--color-light)] flex items-center justify-center">
                <span className="mw-frame-plus w-11 h-11 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center shadow-xs">
                  <PlusIcon size={18} />
                </span>
              </CushionCover>
            </div>
            <div
              className={`pt-2 px-0.5 font-pixel font-semibold text-[var(--color-dark)] ${
                isSheet ? `text-[length:var(--text-mobile-sm)] ${SHEET_NAME_LEADING}` : "text-caption leading-tight"
              }`}
            >
              {isSheet ? "New playlist" : "New"}
            </div>
          </button>

          {playlists.slice(0, isSheet ? 10 : 15).map((p: any, idx: number) => (
            <button
              key={`${p.id || "playlist"}-${idx}`}
              type="button"
              data-testid={isSheet ? "more-playlist-tile" : undefined}
              onClick={() => onOpen(p.id)}
              className={`${stickerCardClass(isSheet)} ${isSheet ? "snap-start" : ""}`}
              style={cardStyle}
            >
              <div className="mw-sticker-card-cover relative aspect-square w-full">
                <CushionCover sticker className="bg-[var(--color-light)]">
                  <PlaylistCover images={p.images} playlistId={p.id} size={isSheet ? 104 : 72} className="w-full h-full" />
                </CushionCover>
              </div>
              <div className="pt-2 px-0.5">
                <div
                  className={`font-pixel font-semibold text-[var(--color-dark)] ${
                    isSheet ? `line-clamp-2 text-[length:var(--text-mobile-sm)] ${SHEET_NAME_LEADING}` : "truncate text-caption leading-tight"
                  }`}
                >
                  {p.name}
                </div>
                <div
                  className={`mt-0.5 font-pixel text-[var(--color-text-muted)] leading-tight ${
                    isSheet ? "text-[length:var(--text-mobile-xs)]" : "text-[11px]"
                  }`}
                >
                  {formatCount(songCountOf(p), "song")}
                </div>
              </div>
            </button>
          ))}
        </div>
        {playlists.length === 0 && (
          <p className={`font-pixel text-caption text-[var(--color-text-muted)] ${isSheet ? "pl-1" : "px-4"}`}>
            No playlists loaded yet
          </p>
        )}
      </section>

      {children}

      <div className={isSheet ? "flex justify-center" : "p-3 mt-auto border-t border-[var(--color-light)] flex justify-center"}>
        <button
          type="button"
          onClick={onLogout}
          className={`mw-btn-secondary mw-frame-press inline-flex items-center justify-center gap-2 rounded-full font-pixel text-caption font-bold text-[var(--color-dark)] ${
            isSheet ? "border border-[var(--color-muted)] bg-[var(--color-surface)] min-h-[44px] px-5" : "mw-paper-btn min-h-[36px] px-4"
          }`}
        >
          <span className="mw-frame-door" aria-hidden="true"><LogoutIcon size={16} /></span> Logout
        </button>
      </div>
    </>
  );
}
