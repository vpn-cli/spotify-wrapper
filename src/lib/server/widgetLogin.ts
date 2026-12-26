import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { inTime, mockStore } from '@/app/api/widget/store';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { getSpotifyApiLock, hashToken, keyPrefix, redis, setSpotifyApiLock } from './redis';
import { refreshSpotifyToken } from './spotifyAuthServer';
import { getAuthenticatedSpotifyUserId } from './spotifyAuthUser';

export const WIDGET_LOGIN_COOKIE = 'widget_login';
export const WIDGET_LOGIN_SCOPE = 'user-read-playback-state user-modify-playback-state';
export const WIDGET_STATE_PREFIX = 'widget.';

const KEY_INFO = 'punkrose widget login';
const MIN_KEY_CHARS = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const LOGIN_LIFETIME_SEC = 180 * 24 * 60 * 60;
const ACCESS_MARGIN_MS = 90_000;
/** Longer than a renewal may take (10 s): two renewals at once would lose the login. */
const LOCK_MS = 15_000;
const WAIT_STEP_MS = 250;
const WAIT_STEPS = 12; // 3 seconds in total
const CALLBACK_AUTH_TIMEOUT_MS = 5_000;
const SPOTIFY_TIMEOUT_MS = 10_000;
const ME_TIMEOUT_MS = 5_000;

const UNLOCK_LUA = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
`;

const refreshPath = (userId: string) => `${keyPrefix()}widget:login:refresh:${hashToken(userId)}`;
const accessPath = (userId: string) => `${keyPrefix()}widget:login:access:${hashToken(userId)}`;
const lockPath = (userId: string) => `${keyPrefix()}widget:login:lock:${hashToken(userId)}`;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function secretKey(): string | null {
  const value = process.env.WIDGET_LOGIN_KEY;
  return value && value.length >= MIN_KEY_CHARS ? value : null;
}

/** True when widget buttons can run here: in mock mode, or with Redis and a key of at least 32 characters. */
export function buttonsAreOffered(): boolean {
  return isSpotifyMockMode() || (redis !== null && secretKey() !== null);
}

function loginKey(): Buffer {
  const secret = secretKey();
  if (!secret) throw new Error('Widget login key is not set');
  return Buffer.from(hkdfSync('sha256', secret, '', KEY_INFO, 32));
}

function seal(plain: string, userId: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', loginKey(), iv);
  cipher.setAAD(Buffer.from(hashToken(userId), 'utf8'));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function open(sealed: unknown, userId: string): string | null {
  if (typeof sealed !== 'string' || !/^[A-Za-z0-9_-]+$/.test(sealed)) return null;
  const raw = Buffer.from(sealed, 'base64url');
  if (raw.length < IV_BYTES + TAG_BYTES || raw.toString('base64url') !== sealed) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', loginKey(), raw.subarray(0, IV_BYTES));
    decipher.setAAD(Buffer.from(hashToken(userId), 'utf8'));
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

async function writeRefreshToken(userId: string, refreshToken: string): Promise<void> {
  if (!redis) throw new Error('Widget login store is not set');
  await inTime(redis.set(refreshPath(userId), seal(refreshToken, userId), { ex: LOGIN_LIFETIME_SEC }));
}

async function writeAccessToken(userId: string, token: string, expiresAt: number): Promise<void> {
  if (!redis) return;
  const endsAt = expiresAt - ACCESS_MARGIN_MS;
  const ex = Math.floor((endsAt - Date.now()) / 1000);
  if (ex <= 0) return;
  await inTime(redis.set(accessPath(userId), seal(JSON.stringify({ token, endsAt }), userId), { ex }));
}

async function readRefreshToken(userId: string): Promise<string | null> {
  if (!redis) return null;
  const key = refreshPath(userId);
  const stored = await inTime(redis.get<unknown>(key));
  if (stored === null || stored === undefined) return null;
  const token = open(stored, userId);
  if (token) return token;
  // A record that does not open counts as no login and is removed.
  await inTime(redis.del(key, accessPath(userId))).catch(() => undefined);
  return null;
}

async function readAccessToken(userId: string): Promise<string | null> {
  if (!redis) return null;
  const key = accessPath(userId);
  const stored = await inTime(redis.get<unknown>(key));
  if (stored === null || stored === undefined) return null;
  const plain = open(stored, userId);
  if (!plain) {
    await inTime(redis.del(key)).catch(() => undefined);
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(plain);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Bad shape');
    const { token, endsAt } = parsed as Record<string, unknown>;
    if (typeof token !== 'string' || !token || typeof endsAt !== 'number' || !Number.isFinite(endsAt)) {
      throw new Error('Bad fields');
    }
    if (endsAt <= Date.now()) {
      await inTime(redis.del(key)).catch(() => undefined);
      return null;
    }
    return token;
  } catch {
    await inTime(redis.del(key)).catch(() => undefined);
    return null;
  }
}

/** Keeps the widget's refresh token locked in Redis and clears any older access token. */
export async function keepWidgetLogin(userId: string, refreshToken: string): Promise<void> {
  if (isSpotifyMockMode()) {
    mockStore().set(refreshPath(userId), 'mock-widget-login');
    return;
  }
  if (!buttonsAreOffered() || !redis) throw new Error('Widget login is not available');
  await writeRefreshToken(userId, refreshToken);
  await inTime(redis.del(accessPath(userId)));
}

/** True when the person has a usable widget login. */
export async function hasWidgetLogin(userId: string): Promise<boolean> {
  if (isSpotifyMockMode()) return mockStore().has(refreshPath(userId));
  if (!buttonsAreOffered()) return false;
  return (await readRefreshToken(userId)) !== null;
}

/** Removes the person's widget login and cached access token. */
export async function forgetWidgetLogin(userId: string): Promise<void> {
  if (isSpotifyMockMode()) {
    mockStore().delete(refreshPath(userId));
    mockStore().delete(accessPath(userId));
    return;
  }
  if (!redis) return;
  await inTime(redis.del(refreshPath(userId), accessPath(userId)));
}

/** Drops the cached access token. When `failedToken` is given, a newer token from another renewal stays. */
export async function forgetWidgetAccessToken(userId: string, failedToken?: string): Promise<void> {
  if (isSpotifyMockMode() || !redis) return;
  if (failedToken !== undefined) {
    const current = await readAccessToken(userId);
    if (!current || current !== failedToken) return;
  }
  await inTime(redis.del(accessPath(userId)));
}

async function releaseLock(key: string, owner: string): Promise<void> {
  if (!redis) return;
  await inTime(redis.eval<string[], number>(UNLOCK_LUA, [key], [owner])).catch(() => undefined);
}

/** Returns a usable access token for the widget login, renewing it under a Redis lock when needed. */
export async function accessTokenFor(userId: string): Promise<string | null> {
  if (isSpotifyMockMode()) return mockStore().has(refreshPath(userId)) ? 'mock_widget_access_token' : null;
  if (!buttonsAreOffered() || !redis) return null;

  const cached = await readAccessToken(userId);
  if (cached) return cached;
  if (!(await readRefreshToken(userId))) return null;

  const lockKey = lockPath(userId);
  const owner = randomBytes(16).toString('hex');
  const acquired = (await inTime(redis.set(lockKey, owner, { nx: true, px: LOCK_MS }))) === 'OK';

  if (!acquired) {
    for (let step = 0; step < WAIT_STEPS; step++) {
      await sleep(WAIT_STEP_MS);
      const token = await readAccessToken(userId);
      if (token) return token;
      if ((await inTime(redis.get<unknown>(refreshPath(userId)))) === null) return null;
    }
    throw new Error('Could not renew widget login in time');
  }

  try {
    const again = await readAccessToken(userId);
    if (again) return again;

    // Read again after taking the lock, so we use the newest rotated refresh token.
    const refreshToken = await readRefreshToken(userId);
    if (!refreshToken) return null;

    const result = await refreshSpotifyToken(refreshToken);
    if (!result.success) {
      if (result.isInvalidGrant) {
        await forgetWidgetLogin(userId);
        return null;
      }
      throw new Error(`Widget token refresh failed (${result.status})`);
    }
    if (typeof result.accessToken !== 'string' || !result.accessToken || typeof result.refreshToken !== 'string' || !result.refreshToken) {
      throw new Error('Widget token refresh returned no token');
    }

    // Do not write back a login that was forgotten while Spotify was answering.
    if ((await inTime(redis.get<unknown>(refreshPath(userId)))) === null) return null;

    // Keep the new refresh token first, so a failure afterwards does not lose the rotated token.
    await writeRefreshToken(userId, result.refreshToken);
    await writeAccessToken(userId, result.accessToken, result.expiresAt);
    return result.accessToken;
  } finally {
    await releaseLock(lockKey, owner);
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

function readLoginCookie(raw: string | undefined): { state: string; verifier: string } | null {
  if (!raw || raw.length > 1_000) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { state, verifier } = parsed as Record<string, unknown>;
    if (typeof state !== 'string' || !state.startsWith(WIDGET_STATE_PREFIX) || typeof verifier !== 'string' || !verifier) {
      return null;
    }
    return { state, verifier };
  } catch {
    return null;
  }
}

type WidgetLoginOutcome = 'success' | 'cancelled' | 'other-account' | 'error';

/** Finishes the second Spotify login without touching the normal login cookies. */
export async function finishWidgetLogin(request: NextRequest): Promise<NextResponse> {
  const url = new URL(request.url);
  const host = request.headers.get('host') || url.host;
  const protocol = request.headers.get('x-forwarded-proto')
    ? `${request.headers.get('x-forwarded-proto')}:`
    : url.protocol;
  const redirectUri = `${protocol}//${host}/api/spotify/callback`;

  const back = (outcome: WidgetLoginOutcome) => {
    const res = NextResponse.redirect(`${protocol}//${host}/?widget_login=${outcome}`);
    res.headers.set('Cache-Control', 'no-store');
    res.cookies.set(WIDGET_LOGIN_COOKIE, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/spotify/callback',
      maxAge: 0,
    });
    return res;
  };

  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  const spotifyError = url.searchParams.get('error');
  const cookie = readLoginCookie(request.cookies.get(WIDGET_LOGIN_COOKIE)?.value);

  if (!cookie || !sameText(state, cookie.state)) return back('error');
  if (spotifyError === 'access_denied') return back('cancelled');
  if (!code || !buttonsAreOffered()) return back('error');

  const clientId = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || '';
  if (!clientId) return back('error');

  try {
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: cookie.verifier,
      }),
      signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS),
    });
    if (!tokenRes.ok) return back('error');

    const tokenData: unknown = await tokenRes.json();
    if (!tokenData || typeof tokenData !== 'object') return back('error');
    const { access_token: accessToken, refresh_token: refreshToken } = tokenData as Record<string, unknown>;
    if (typeof accessToken !== 'string' || !accessToken || typeof refreshToken !== 'string' || !refreshToken) {
      return back('error');
    }

    const auth = await inTime(getAuthenticatedSpotifyUserId(), CALLBACK_AUTH_TIMEOUT_MS).catch(() => ({
      ok: false as const,
      reason: 'upstream' as const,
    }));
    if (!auth.ok) return back('error');

    if (await getSpotifyApiLock()) return back('error');

    const meRes = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(ME_TIMEOUT_MS),
    });
    if (meRes.status === 429) {
      const retryAfter = Number.parseInt(meRes.headers.get('Retry-After') ?? '', 10);
      await setSpotifyApiLock(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60);
      return back('error');
    }
    if (!meRes.ok) return back('error');

    const meData: unknown = await meRes.json();
    const spotifyId = meData && typeof meData === 'object' ? (meData as Record<string, unknown>).id : null;
    if (typeof spotifyId !== 'string' || !spotifyId) return back('error');
    if (spotifyId !== auth.userId) return back('other-account');

    await keepWidgetLogin(auth.userId, refreshToken);
    return back('success');
  } catch (error) {
    console.warn('[Widget] The widget login did not finish:', error instanceof Error ? error.message : 'error');
    return back('error');
  }
}
