/*
 * A stand-in for Spotify (api.spotify.com and accounts.spotify.com), so that a load test costs nothing and can break it.
 * `spotify.network` says how it behaves: 'good' (60 ms), 'slow' (3000 ms), 'busy' (429 with Retry-After: 2) or 'cut'
 * (it takes the call and never answers).
 */
import { createServer } from 'node:http';

const GOOD_MS = 60;
const SLOW_MS = 3_000;
const TRACK_MS = 200_000;

const sleep = (ms) => new Promise((ready) => setTimeout(ready, ms));
const accessOwner = (header) => /^Bearer access-(.+)-(\d+)$/.exec(header ?? '')?.[1] ?? null;

export async function startSpotify(port) {
  const people = new Map(); // id -> { at, isPlaying, progressMs, presses: { next, back, play, pause } }
  const renewals = new Map(); // id -> count
  const usedRefresh = new Set();
  const tokenSeq = new Map(); // id -> last issued token number
  const busyPeople = new Set(); // ids pressed while busyAfterPress was true
  let busyAfterPress = false;

  const spotify = {
    network: 'good',
    get busyAfterPress() { return busyAfterPress; },
    set busyAfterPress(value) {
      busyAfterPress = Boolean(value);
      if (!busyAfterPress) busyPeople.clear();
    },
    people,
    renewals,
  };

  function send(response, status, body, headers = {}) {
    if (response.destroyed || response.writableEnded) return;
    const isEmpty = body === undefined || body === null;
    response.writeHead(status, isEmpty ? headers : { 'Content-Type': 'application/json', ...headers });
    response.end(isEmpty ? undefined : JSON.stringify(body));
  }

  function busy(response) {
    send(response, 429, { error: { status: 429, message: 'Rate limited' } }, { 'Retry-After': '2' });
  }

  function trackOf(id, person) {
    // Spotify track ids only allow letters, digits and _.
    const itemId = `${id.replace(/\W/g, '_')}_${String(person.at).replace('-', 'm')}`;
    return {
      is_playing: Boolean(person.isPlaying),
      progress_ms: person.progressMs,
      currently_playing_type: 'track',
      item: {
        id: itemId,
        type: 'track',
        name: `${id} song ${person.at}`,
        duration_ms: TRACK_MS,
        artists: [{ name: 'Lake Day' }],
        album: { images: [] },
      },
    };
  }

  function handleToken(body, response, delay) {
    const params = new URLSearchParams(body);
    if (params.get('grant_type') !== 'refresh_token') return send(response, 400, { error: 'unsupported_grant_type' });
    const token = params.get('refresh_token') ?? '';
    const match = /^refresh-(.+)-(\d+)$/.exec(token);
    const id = match?.[1];
    // Consume the token before waiting so two renewals at once hit invalid_grant.
    if (!id || !people.has(id) || usedRefresh.has(token)) return send(response, 400, { error: 'invalid_grant' });
    usedRefresh.add(token);
    const next = Math.max(tokenSeq.get(id) ?? 0, Number(match[2])) + 1;
    tokenSeq.set(id, next);
    renewals.set(id, (renewals.get(id) ?? 0) + 1);
    return sleep(delay).then(() => send(response, 200, {
      access_token: `access-${id}-${next}`,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: `refresh-${id}-${next}`,
    }));
  }

  const PRESS_ROUTES = {
    'POST /v1/me/player/next': (person) => { person.at += 1; person.progressMs = 0; person.presses.next += 1; },
    'POST /v1/me/player/previous': (person) => { person.at -= 1; person.progressMs = 0; person.presses.back += 1; },
    'PUT /v1/me/player/play': (person) => { person.isPlaying = true; person.presses.play += 1; },
    'PUT /v1/me/player/pause': (person) => { person.isPlaying = false; person.presses.pause += 1; },
  };

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1');
    const route = `${request.method} ${pathname}`;
    if (spotify.network === 'cut') return;
    let body = '';
    for await (const part of request) body += part;
    if (spotify.network === 'busy') return busy(response);
    const delay = spotify.network === 'slow' ? SLOW_MS : GOOD_MS;

    if (route === 'POST /api/token') return handleToken(body, response, delay);

    const id = accessOwner(request.headers.authorization);
    const person = id ? people.get(id) : null;
    if (route === 'GET /v1/me/player') {
      if (!person) return send(response, 401, { error: { status: 401, message: 'Invalid access token' } });
      if (busyAfterPress && busyPeople.has(id)) return busy(response);
      await sleep(delay);
      return send(response, 200, trackOf(id, person));
    }

    const applyPress = PRESS_ROUTES[route];
    if (applyPress) {
      if (!person) return send(response, 401, { error: { status: 401, message: 'Invalid access token' } });
      // Count the press before waiting, because a slow answer still ran on Spotify.
      applyPress(person);
      if (busyAfterPress) busyPeople.add(id);
      await sleep(delay);
      return send(response, 204);
    }

    send(response, 404, { error: { status: 404, message: 'Not found' } });
  });
  server.keepAliveTimeout = 60_000;
  await new Promise((ready) => server.listen(port, '127.0.0.1', ready));
  spotify.stop = () => { server.closeAllConnections(); server.close(); };
  return spotify;
}
