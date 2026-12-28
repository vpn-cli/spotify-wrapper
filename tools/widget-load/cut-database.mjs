/* Loaded into the site by load.mjs: the database never answers, and Spotify calls go to the stand-in in LOAD_SPOTIFY. */
const real = globalThis.fetch;
globalThis.fetch = (address, options) => {
  const url = String(address?.url ?? address);
  if (url.startsWith('https://api.load.invalid/')) {
    console.log('[Load] A question for the database');
    return new Promise((_, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal.reason)));
  }
  const standIn = process.env.LOAD_SPOTIFY;
  if (standIn && (url.startsWith('https://api.spotify.com/') || url.startsWith('https://accounts.spotify.com/'))) {
    const { pathname, search } = new URL(url);
    const target = `${standIn.replace(/\/$/, '')}${pathname}${search}`;
    return real(address instanceof Request ? new Request(target, address) : target, options);
  }
  return real(address, options);
};
