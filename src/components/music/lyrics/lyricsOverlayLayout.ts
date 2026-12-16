/**
 * Breakpoint where LyricsView shifts from covering right player panel to center main content.
 */
export const LYRICS_OVERLAY_COVERS_CONTENT_MIN_WIDTH = 1024;

export const doesLyricsOverlayCoverContent = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= LYRICS_OVERLAY_COVERS_CONTENT_MIN_WIDTH;
};
