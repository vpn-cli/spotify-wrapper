/*
 * A stand-in for the widgets' store (Upstash: Redis over HTTP), so that a load test costs nothing and can break things.
 * `store.network` says how it behaves: 'good', 'slow', 'flaky' (3 of 10 calls lose their connection) or 'cut'
 * (it takes the call and never answers, as in a network partition).
 */
import { createServer } from 'node:http';

const ANSWER_MS = 8; // Upstash in the same region
const SLOW_MS = 500;

export async function startStore(port) {
  const data = new Map();
  const expires = new Map(); // key -> time in ms when it ends
  const calls = new Map(); // of the limiter: name -> times
  const store = { data, network: 'good', hasLimits: true, asked: 0, open: 0 };

  function isAlive(key) {
    if (!data.has(key)) { expires.delete(key); return false; }
    const endsAt = expires.get(key);
    if (endsAt !== undefined && endsAt <= Date.now()) {
      data.delete(key);
      expires.delete(key);
      return false;
    }
    return true;
  }

  /** The limiter's Lua script (SPOTIFY_RATE_LIMIT_LUA), in JavaScript. */
  function limit([, , userKey, appKey, now, windowMs, userBudget, appBudget]) {
    if (!store.hasLimits) return [1, 0, 1, 1, ''];
    const recent = [userKey, appKey].map((name) => (calls.get(name) ?? []).filter((at) => at > now - windowMs));
    for (const [i, budget] of [userBudget, appBudget].entries()) {
      if (recent[i].length >= Number(budget)) return [0, Math.max(1, Math.ceil((recent[i][0] + Number(windowMs) - now) / 1000)), recent[1].length, recent[0].length, i ? 'app' : 'user'];
    }
    [userKey, appKey].forEach((name, i) => calls.set(name, [...recent[i], Number(now)]));
    return [1, 0, recent[1].length + 1, recent[0].length + 1, ''];
  }
  /** The widget login's unlock script (UNLOCK_LUA): delete the lock only if the caller owns it. */
  function unlock([, , key, owner]) {
    if (!isAlive(key) || owner === undefined || data.get(key) !== String(owner)) return 0;
    data.delete(key);
    expires.delete(key);
    return 1;
  }
  /** The widget's song script (KEEP_NEWEST_SONG_LUA): a song that was heard earlier does not replace a later one. */
  function keepNewestSong([, , key, song, heardAt, ttlSec]) {
    const keptAt = isAlive(key) ? /"heardAt":"([^"]+)"/.exec(data.get(key))?.[1] : undefined;
    if (keptAt && keptAt > heardAt) return 0;
    data.set(key, song);
    expires.set(key, Date.now() + Number(ttlSec) * 1000);
    return 1;
  }
  function set([key, value, ...opts]) {
    let onlyIfMissing = false;
    let ttlMs = null;
    for (let i = 0; i < opts.length; i++) {
      const opt = String(opts[i]).toUpperCase();
      if (opt === 'NX') onlyIfMissing = true;
      else if (opt === 'EX' || opt === 'PX') {
        const amount = Number(opts[++i]);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error(`Bad ${opt} value`);
        ttlMs = opt === 'EX' ? amount * 1000 : amount;
      } else {
        throw new Error(`The store does not know SET option ${opts[i]}`);
      }
    }
    if (onlyIfMissing && isAlive(key)) return null;
    data.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    if (ttlMs !== null) expires.set(key, Date.now() + ttlMs);
    else expires.delete(key);
    return 'OK';
  }
  function run([name, ...args]) {
    store.asked++;
    switch (String(name).toLowerCase()) {
      case 'get': return isAlive(args[0]) ? data.get(args[0]) : null;
      case 'set': return set(args);
      case 'del': return args.filter((key) => {
        const existed = isAlive(key);
        data.delete(key);
        expires.delete(key);
        return existed;
      }).length;
      case 'expire': {
        if (!isAlive(args[0])) return 0;
        const sec = Number(args[1]);
        if (!Number.isFinite(sec)) return 0;
        if (sec <= 0) { data.delete(args[0]); expires.delete(args[0]); }
        else expires.set(args[0], Date.now() + sec * 1000);
        return 1;
      }
      case 'ttl': {
        if (!isAlive(args[0])) return -2;
        const endsAt = expires.get(args[0]);
        return endsAt === undefined ? 100 : Math.max(1, Math.ceil((endsAt - Date.now()) / 1000));
      }
      case 'eval': {
        const keyCount = Number(args[1]);
        if (keyCount === 1 && String(args[0]).includes("redis.call('del', KEYS[1])")) return unlock(args);
        if (keyCount === 1 && String(args[0]).includes('"heardAt"')) return keepNewestSong(args);
        if (keyCount === 2) return limit(args);
        throw new Error(`The store does not know eval with ${keyCount} keys`);
      }
      default: throw new Error(`The store does not know ${name}`);
    }
  }
  const coded = (value) => (typeof value === 'string' && value !== 'OK' ? Buffer.from(value).toString('base64') : Array.isArray(value) ? value.map(coded) : value);

  const server = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    if (store.network === 'cut') return void (store.open++, request.socket.on('close', () => store.open--));
    if (store.network === 'flaky' && Math.random() < 0.3) return void request.socket.destroy();
    await new Promise((ready) => setTimeout(ready, store.network === 'slow' ? SLOW_MS : ANSWER_MS));
    const inCode = request.headers['upstash-encoding'] === 'base64' ? coded : (value) => value;
    const given = JSON.parse(body);
    const one = (command) => { try { return { result: inCode(run(command)) }; } catch (error) { console.error(error.message); return { error: error.message }; } };
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(Array.isArray(given[0]) ? given.map(one) : one(given)));
  });
  server.keepAliveTimeout = 60_000;
  await new Promise((ready) => server.listen(port, '127.0.0.1', ready));
  store.forgetLimits = () => calls.clear();
  /** The network is back: the calls that hang end now, as they do when a route returns. */
  store.heal = () => { store.network = 'good'; server.closeAllConnections(); };
  store.stop = () => { server.closeAllConnections(); server.close(); };
  return store;
}
