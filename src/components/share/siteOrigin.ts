import { headers } from 'next/headers';

const HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/i;
const LOOPBACK = /^(?:localhost|127\.0\.0\.1)(?::|$)/;

/**
 * The address of this site as the visitor uses it, for the full addresses that chat apps want. It comes
 * from the request, as in the Spotify login, so a new domain needs no setting. If the host is unusable,
 * it is the project's own address on Vercel.
 */
export async function siteOrigin(): Promise<URL> {
  const request = await headers();
  const host = request.get('host') ?? '';
  if (HOST.test(host)) {
    const sent = request.get('x-forwarded-proto')?.split(',')[0].trim();
    const protocol = sent === 'http' || sent === 'https' ? sent : LOOPBACK.test(host) ? 'http' : 'https';
    return new URL(`${protocol}://${host}`);
  }
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(vercel ? `https://${vercel}` : 'http://127.0.0.1:3000');
}
