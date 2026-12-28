import { askWithLogin } from '@/lib/askWithLogin';
import { useToastStore } from '@/store/toastStore';

interface SharedSong {
  id?: string | null;
  uri?: string | null;
  name?: string;
  artists?: { name: string }[];
}

/**
 * How long a tap on Share waits for the link of this site. A phone opens its share sheet, and Safari
 * copies, only shortly after a tap, so a late link is worth less than the Spotify link now.
 */
const LINK_WAIT_MS = 1_500;
const LINK_REQUEST_MS = 10_000;
/** A share sheet that never answers must not block the next try. */
const SAME_TAP_MS = 3_000;

/** The song's id on Spotify, or null for a song without an address, such as a local file. */
function trackIdOf(song: SharedSong | null | undefined): string | null {
  if (song?.uri) return song.uri.startsWith('spotify:track:') ? song.uri.split(':')[2] || null : null;
  return song?.id || null;
}

/** The song's page on Spotify, or null for a song without an address. */
export function songLink(song: SharedSong | null | undefined): string | null {
  const id = trackIdOf(song);
  return id ? `https://open.spotify.com/track/${id}` : null;
}

/** The links of this site by track id. A failed request is taken out, so the next tap tries again. */
const links = new Map<string, { url: string | null; request: Promise<string | null> }>();

async function requestLink(trackId: string): Promise<string | null> {
  const signal = AbortSignal.timeout(LINK_REQUEST_MS);
  const response = await askWithLogin(() =>
    fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId }),
      signal,
    }),
  );
  if (!response.ok) return null;
  const { path } = await response.json();
  return typeof path === 'string' && /^\/s\/\w+$/.test(path) ? new URL(path, window.location.origin).href : null;
}

function siteLink(trackId: string) {
  const known = links.get(trackId);
  if (known) return known;
  const link = { url: null as string | null, request: Promise.resolve<string | null>(null) };
  link.request = requestLink(trackId)
    .catch(() => null)
    .then((url) => {
      link.url = url;
      if (!url) links.delete(trackId);
      return url;
    });
  links.set(trackId, link);
  return link;
}

/**
 * Asks for the song's link before anybody taps Share. Call it when a menu with a Share button opens:
 * then the link is there at the tap, and the share sheet opens at once.
 */
export function prepareSongLink(song: SharedSong | null | undefined): void {
  const trackId = trackIdOf(song);
  if (trackId) siteLink(trackId);
}

async function linkInTime(trackId: string, spotifyUrl: string): Promise<string> {
  const link = siteLink(trackId);
  if (link.url) return link.url;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LINK_WAIT_MS);
  });
  const url = await Promise.race([link.request, late]);
  clearTimeout(timer);
  return url ?? spotifyUrl;
}

/**
 * Safari copies only while it handles the tap, unless it gets the text as a promise. So a link that is
 * still on its way goes to the clipboard as a promise, where the browser can do that.
 */
async function copyLink(url: Promise<string>, isReady: boolean): Promise<void> {
  if (!isReady && typeof ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function') {
    try {
      const text = url.then((value) => new Blob([value], { type: 'text/plain' }));
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
      return;
    } catch {
      // An older browser: it wants the text itself.
    }
  }
  await navigator.clipboard.writeText(await url);
}

/**
 * WhatsApp on a computer may show no preview when the picture of the link comes late. So the server draws it
 * when the link is copied, before anybody pastes it. The next one who asks gets the ready picture.
 */
async function drawPreviewEarly(url: string): Promise<void> {
  if (new URL(url).origin !== window.location.origin) return;
  try {
    const page = await (await fetch(url)).text();
    const picture = /<meta property="og:image" content="([^"]+)"/.exec(page)?.[1];
    if (picture) await (await fetch(picture)).arrayBuffer();
  } catch {
    // The link works without this.
  }
}

const sharing = new Set<string>();

/**
 * Shares the song's page on this site, whose preview shows the song's own card. When that link does not
 * come in time, it shares the Spotify link. Phones open their own share sheet. Computers copy the link,
 * with a message.
 */
export async function shareSong(song: SharedSong): Promise<void> {
  const trackId = trackIdOf(song);
  const spotifyUrl = songLink(song);
  if (!trackId || !spotifyUrl || sharing.has(trackId)) return;

  sharing.add(trackId);
  const release = () => sharing.delete(trackId);
  const timer = setTimeout(release, SAME_TAP_MS);
  try {
    await share(song, trackId, spotifyUrl);
  } finally {
    clearTimeout(timer);
    release();
  }
}

async function share(song: SharedSong, trackId: string, spotifyUrl: string): Promise<void> {
  const { showToast } = useToastStore.getState();
  const isReady = Boolean(links.get(trackId)?.url);
  const url = linkInTime(trackId, spotifyUrl);

  if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    const by = song.artists?.map((a) => a.name).join(', ');
    try {
      await navigator.share({ title: by ? `${song.name} by ${by}` : song.name, url: await url });
      return;
    } catch (e) {
      // The person closed the share sheet: nothing went wrong.
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  try {
    await copyLink(url, isReady);
    showToast({ message: 'Link copied' });
    void drawPreviewEarly(await url);
  } catch {
    showToast({ message: "Couldn't copy the link" });
  }
}
