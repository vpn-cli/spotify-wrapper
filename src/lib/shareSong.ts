import { useToastStore } from '@/store/toastStore';

interface SharedSong {
  id?: string | null;
  uri?: string | null;
  name?: string;
  artists?: { name: string }[];
}

/** The song's page on Spotify, or null for a song without an address, such as a local file. */
export function songLink(song: SharedSong | null | undefined): string | null {
  const id = song?.uri?.startsWith('spotify:track:') ? song.uri.split(':')[2] : song?.uri ? null : song?.id;
  return id ? `https://open.spotify.com/track/${id}` : null;
}

/** Phones open their own share sheet. Computers copy the link, with a message. */
export async function shareSong(song: SharedSong): Promise<void> {
  const url = songLink(song);
  if (!url) return;
  const { showToast } = useToastStore.getState();

  if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    const by = song.artists?.map((a) => a.name).join(', ');
    try {
      await navigator.share({ title: by ? `${song.name} by ${by}` : song.name, url });
      return;
    } catch (e) {
      // The person closed the share sheet: nothing went wrong.
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast({ message: 'Link copied' });
  } catch {
    showToast({ message: "Couldn't copy the link" });
  }
}
