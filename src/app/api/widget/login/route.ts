import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  buttonsAreOffered,
  keepWidgetLogin,
  WIDGET_LOGIN_COOKIE,
  WIDGET_LOGIN_SCOPE,
  WIDGET_STATE_PREFIX,
} from '@/lib/server/widgetLogin';
import { isSpotifyMockMode, MOCK_REFRESH_TOKEN } from '@/mocks/spotify/config';
import { personOfPage } from '../person';

/** Starts the smaller second Spotify login used only for widget buttons. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('host') || url.host;
  const protocol = request.headers.get('x-forwarded-proto')
    ? `${request.headers.get('x-forwarded-proto')}:`
    : url.protocol;

  const backToApp = (outcome: 'success' | 'error') => {
    const res = NextResponse.redirect(`${protocol}//${host}/?widget_login=${outcome}`);
    res.headers.set('Cache-Control', 'no-store');
    return res;
  };

  // A person taps a link here, so a refusal goes back to the page too.
  const person = await personOfPage(request, 'key');
  if ('refusal' in person) return backToApp('error');

  if (isSpotifyMockMode()) {
    try {
      await keepWidgetLogin(person.userId, MOCK_REFRESH_TOKEN);
      return backToApp('success');
    } catch (error) {
      console.error('[Widget] The mock widget login did not start:', error);
      return backToApp('error');
    }
  }

  const clientId = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || '';
  if (!buttonsAreOffered() || !clientId) return backToApp('error');

  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = `${WIDGET_STATE_PREFIX}${randomBytes(32).toString('base64url')}`;
  const redirectUri = `${protocol}//${host}/api/spotify/callback`;

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: WIDGET_LOGIN_SCOPE,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    redirect_uri: redirectUri,
    state,
    show_dialog: 'true',
  }).toString();

  const response = NextResponse.redirect(authUrl.toString());
  response.headers.set('Cache-Control', 'no-store');
  response.cookies.set(WIDGET_LOGIN_COOKIE, Buffer.from(JSON.stringify({ state, verifier }), 'utf8').toString('base64url'), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/spotify/callback',
    maxAge: 60 * 10,
  });
  return response;
}
