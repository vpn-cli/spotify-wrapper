import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorPage from '../error';
import NotFound from '../not-found';
import { onRequestError } from '@/instrumentation';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('error page', () => {
  it('offers a new try, and reports the crash once', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const retry = vi.fn();
    const error = new Error('boom');
    const { rerender } = render(<ErrorPage error={error} retry={retry} />);
    rerender(<ErrorPage error={error} retry={retry} />);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/crash');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ message: 'boom', path: '/' });

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('still shows when the report cannot be sent', () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('no network');
    });
    render(<ErrorPage error={'not an Error object'} retry={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeDefined();
  });
});

describe('not-found page', () => {
  it('leads back to the app', () => {
    render(<NotFound />);
    expect(screen.getByRole('link', { name: 'Back to the music' }).getAttribute('href')).toBe('/');
  });
});

describe('crash report from the server', () => {
  it('never writes cookies or the query of the address', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    onRequestError(
      Object.assign(new Error('route failed'), { digest: '42' }),
      { path: '/api/spotify/callback?code=secret-code', method: 'GET', headers: { cookie: 'spotify_access_token=secret-token' } },
      { routerKind: 'App Router', routePath: '/api/spotify/callback', routeType: 'route', renderSource: 'server-rendering', revalidateReason: undefined }
    );

    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({ event: 'crash', source: 'server', message: 'route failed', digest: '42', path: '/api/spotify/callback' });
    expect(line).not.toContain('secret');
  });
});
