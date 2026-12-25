import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextResponse } from 'next/server';
import { isSpotifyMockMode } from '@/mocks/spotify/config';

const PROOF = 'spotify_login_proof';
export const LOGIN_COOKIES = ['spotify_access_token', 'spotify_token_expires_at', 'spotify_refresh_token', PROOF];
const THIRTY_DAYS_SEC = 60 * 60 * 24 * 30;

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

/** For a computer without a store: a key that lasts until the server stops. Then the page gets a new token by itself. */
const own = globalThis as { loginProofKey?: Buffer };
function proofKey(): string | Buffer {
  const secret = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (secret && secret !== 'todo') return secret;
  if (!own.loginProofKey && process.env.NODE_ENV === 'production') {
    console.error('[Login] UPSTASH_REDIS_REST_TOKEN is not set: each server has its own key, and people get new tokens too often');
  }
  return (own.loginProofKey ??= randomBytes(32));
}

/** The signature of this server on an access token. */
export const loginProofFor = (accessToken: string) =>
  createHmac('sha256', proofKey()).update(`login:${accessToken}`).digest('base64url');

/**
 * The person's access token, when this app's own login put it there. A cookie can hold any text, and Spotify
 * accepts tokens of every app: only the signature tells that the person logged in here.
 * Ask this first. A null means "answer 401"; the page then gets a new token from /api/spotify/session.
 */
export function ownAccessToken(cookies: CookieReader): string | null {
  const accessToken = cookies.get('spotify_access_token')?.value;
  if (!accessToken) return null;
  if (isSpotifyMockMode()) return accessToken;
  const given = Buffer.from(cookies.get(PROOF)?.value ?? '');
  const right = Buffer.from(loginProofFor(accessToken));
  return given.length === right.length && timingSafeEqual(given, right) ? accessToken : null;
}

/** Only for a token that Spotify has just given to this server. */
export function setLoginCookies(
  res: NextResponse,
  login: { accessToken: string; expiresInSec: number; expiresAt: number; refreshToken?: string },
): void {
  const set = (name: string, value: string, maxAge: number) =>
    res.cookies.set(name, value, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge,
    });
  set('spotify_access_token', login.accessToken, login.expiresInSec);
  set(PROOF, loginProofFor(login.accessToken), login.expiresInSec);
  set('spotify_token_expires_at', String(login.expiresAt), THIRTY_DAYS_SEC);
  if (login.refreshToken) set('spotify_refresh_token', login.refreshToken, THIRTY_DAYS_SEC);
}
