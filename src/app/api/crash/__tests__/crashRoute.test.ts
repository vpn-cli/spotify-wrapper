// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

describe('POST /api/crash', () => {
  const log = vi.fn();
  let POST: typeof import('../route').POST;

  const report = (body: unknown, site = 'same-origin') =>
    POST(
      new NextRequest('http://127.0.0.1:3000/api/crash', {
        method: 'POST',
        headers: { 'sec-fetch-site': site },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      })
    );

  beforeEach(async () => {
    log.mockClear();
    vi.spyOn(console, 'error').mockImplementation(log);
    vi.resetModules();
    ({ POST } = await import('../route'));
  });

  afterEach(() => vi.restoreAllMocks());

  it('writes the crash to the log as one line, without the query of the address', async () => {
    const res = await report({ message: 'boom', stack: 'at x', path: '/page?code=secret' });

    expect(res.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
      event: 'crash',
      source: 'browser',
      message: 'boom',
      stack: 'at x',
      path: '/page',
    });
  });

  it.each([
    ['another website', { message: 'boom' }, 'cross-site', 403],
    ['a report without a message', { stack: 'x' }, 'same-origin', 400],
    ['something that is not JSON', 'boom', 'same-origin', 400],
    ['a report that is too long', { message: 'x'.repeat(10_001) }, 'same-origin', 413],
  ])('refuses %s', async (_case, body, site, status) => {
    expect((await report(body, site)).status).toBe(status);
    expect(log).not.toHaveBeenCalled();
  });

  it('stops after 30 reports in a minute', async () => {
    for (let i = 0; i < 30; i++) expect((await report({ message: 'boom' })).status).toBe(204);
    expect((await report({ message: 'boom' })).status).toBe(429);
    expect(log).toHaveBeenCalledTimes(30);
  });
});
