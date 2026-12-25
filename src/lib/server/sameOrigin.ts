/**
 * True when the request can come from this app's own pages.
 *
 * Browsers add `Origin` to every write and `Sec-Fetch-Site` to every request, and a page cannot change
 * them. So another website is refused, and a tool without these headers (a script, a test) is not.
 */
export function isFromThisApp(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  // `none` is an address typed by the user, not a request that another page made.
  if (site && site !== 'same-origin' && site !== 'none') return false;

  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === (request.headers.get('host') || new URL(request.url).host);
  } catch {
    return false;
  }
}
