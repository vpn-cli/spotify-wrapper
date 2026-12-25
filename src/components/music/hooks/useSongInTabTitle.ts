import { useEffect, useRef } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

/** Shows the song in the browser tab while it plays. When it stops, the app's own title comes back. */
export function useSongInTabTitle(): void {
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const title = useSpotifyPlayerStore((s) => {
    const by = s.currentTrack?.artists?.map((a: { name: string }) => a.name).join(', ');
    return s.currentTrack?.name ? `${s.currentTrack.name}${by ? ` by ${by}` : ''}` : null;
  });
  const appTitleRef = useRef<string | null>(null);

  useEffect(() => {
    appTitleRef.current ??= document.title;
    document.title = !isPaused && title ? title : appTitleRef.current;
  }, [isPaused, title]);

  useEffect(
    () => () => {
      if (appTitleRef.current !== null) document.title = appTitleRef.current;
    },
    []
  );
}
