import { vi } from 'vitest';
import { loginProofFor } from '../loginCookies';

/** The cookies of a person who logged in here, for `cookies()` of next/headers. */
export const fakeLogin = (accessToken: string) =>
  ({
    get: vi.fn((name: string) =>
      name === 'spotify_access_token' ? { value: accessToken } : name === 'spotify_login_proof' ? { value: loginProofFor(accessToken) } : undefined,
    ),
  }) as any;
