"use client";

import React from "react";
import { useTrackSavedStatus } from "@/hooks/useSpotify";
import { LikeButton, type LikeButtonProps } from "./LikeButton";

export interface SongLikeButtonProps extends LikeButtonProps {
  trackId?: string;
}

function StoredLikeButton({ trackId, ...rest }: SongLikeButtonProps) {
  const { data: isSaved = false } = useTrackSavedStatus(trackId);
  return <LikeButton key={trackId} {...rest} isSaved={isSaved} />;
}

/**
 * The star of one song. It reads the song's state itself, so a like draws only the star again and not
 * the screen around it. A view that already knows the state gives `isSaved`.
 */
export function SongLikeButton({ trackId, isSaved, ...rest }: SongLikeButtonProps) {
  if (isSaved !== undefined) return <LikeButton key={trackId} {...rest} isSaved={isSaved} />;
  return <StoredLikeButton trackId={trackId} {...rest} />;
}
