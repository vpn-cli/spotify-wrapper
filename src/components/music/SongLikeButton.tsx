"use client";

import React from "react";
import { useTrackSavedStatus } from "@/hooks/useSpotify";
import { LikeButton, type LikeButtonProps } from "./LikeButton";

export type SongLikeButtonProps = LikeButtonProps;

function StoredLikeButton({ trackId, ...rest }: SongLikeButtonProps) {
  const { data: isSaved = false } = useTrackSavedStatus(trackId);
  return <LikeButton {...rest} trackId={trackId} isSaved={isSaved} />;
}

/**
 * The star of one song. It reads the song's state itself, so a like draws only the star again and not
 * the screen around it. A view that already knows the state gives `isSaved`.
 */
export function SongLikeButton({ trackId, isSaved, ...rest }: SongLikeButtonProps) {
  if (isSaved !== undefined) return <LikeButton {...rest} trackId={trackId} isSaved={isSaved} />;
  return <StoredLikeButton trackId={trackId} {...rest} />;
}
