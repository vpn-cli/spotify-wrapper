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
  const calls = new Map(); // of the limiter: name -> times
  const store = { data, network: 'good', hasLimits: true, asked: 0, open: 0 };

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
  function run([name, ...args]) {
    store.asked++;
    switch (String(name).toLowerCase()) {
      case 'get': return data.get(args[0]) ?? null;
      case 'set': data.set(args[0], typeof args[1] === 'string' ? args[1] : JSON.stringify(args[1])); return 'OK';
      case 'del': return args.filter((key) => data.delete(key)).length;
      case 'expire': return data.has(args[0]) ? 1 : 0;
      case 'ttl': return data.has(args[0]) ? 100 : -2;
      case 'eval': return limit(args);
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
