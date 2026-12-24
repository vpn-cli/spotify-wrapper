/** Spotify's own picture servers. The widget loads a cover from nowhere else. */
export function spotifyPicture(address: unknown): string | null {
  if (typeof address !== 'string' || address.length > 300) return null;
  try {
    const { protocol, hostname, href } = new URL(address);
    return protocol === 'https:' && (hostname === 'i.scdn.co' || hostname.endsWith('.scdn.co') || hostname.endsWith('.spotifycdn.com')) ? href : null;
  } catch {
    return null;
  }
}
