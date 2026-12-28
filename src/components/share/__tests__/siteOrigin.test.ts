// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(request.headers) }));

import { siteOrigin } from '../siteOrigin';

describe('siteOrigin', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [{ host: 'punkrose.example', 'x-forwarded-proto': 'https' }, 'https://punkrose.example'],
    [{ host: 'punkrose.example' }, 'https://punkrose.example'],
    [{ host: 'punkrose.example', 'x-forwarded-proto': 'https,http' }, 'https://punkrose.example'],
    [{ host: '127.0.0.1:3200' }, 'http://127.0.0.1:3200'],
    [{ host: 'punkrose.example', 'x-forwarded-proto': 'javascript' }, 'https://punkrose.example'],
  ])('%j gives %s', async (headers, origin) => {
    request.headers = headers as unknown as Record<string, string>;
    expect((await siteOrigin()).origin).toBe(origin);
  });

  it('uses the address of the project on Vercel when the host is not a host name', async () => {
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'punkrose.example');
    request.headers = { host: 'evil.example/"><script>' };
    expect((await siteOrigin()).origin).toBe('https://punkrose.example');
  });
});
