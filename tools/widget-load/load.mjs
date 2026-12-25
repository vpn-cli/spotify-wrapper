/*
 * A crowd of widgets, and a store and a database that break: node tools/widget-load/load.mjs (about one minute)
 * It needs a production build: NEXT_DIST_DIR=.next-perf npx next build
 * It never touches the real site, the real store or Spotify: a flood there would lock friends out.
 */
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { Agent, request as call } from 'node:http';
import { startStore } from './store.mjs';

const PORT = Number(process.env.PORT || 3001), STORE_PORT = PORT + 9, PEOPLE = 600, PREFIX = 'load:', SECRET = 'load';
const hash = (text) => createHash('sha256').update(text).digest('hex');
const store = await startStore(STORE_PORT);
const site = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
  env: {
    ...process.env, NODE_ENV: 'production', NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || '.next-perf', SPOTIFY_LIVE: '1', REDIS_KEY_PREFIX: PREFIX,
    UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${STORE_PORT}`, UPSTASH_REDIS_REST_TOKEN: SECRET,
    DATABASE_URL: 'postgresql://u:p@db.load.invalid/none', NODE_OPTIONS: `--import ${new URL('./cut-database.mjs', import.meta.url).href}`,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let said = '';
let questions = 0; // for the database
for (const stream of [site.stdout, site.stderr]) stream.on('data', (part) => { questions += String(part).split('[Load] A question').length - 1; said = (said + part).slice(-20_000); });
let bad = 0;
const check = (what, isGood, seen) => { if (!isGood) bad++; console.log(`${isGood ? 'good' : 'BAD '}  ${what}${isGood ? '' : ` ${JSON.stringify(seen)}`}`); };

const today = Math.floor(Date.now() / 86_400_000);
const people = Array.from({ length: PEOPLE }, (_, i) => ({ id: `person-${i}`, key: randomBytes(32).toString('base64url'), login: `login-${i}` }));
for (const { id, key, login } of people) {
  const song = { title: `Song of ${id}`, artist: 'Lake Day', cover: null, url: 'https://open.spotify.com/track/x', colour: null, isPlaying: true, startedAt: new Date().toISOString(), endsAt: new Date(Date.now() + 9e5).toISOString(), heardAt: new Date().toISOString() };
  for (const [name, value] of [[`widget:key:${hash(key)}`, { userId: id }], [`widget:person:${hash(id)}`, { keyHash: hash(key) }], [`widget:song:${hash(id)}`, song], [`widget:memory:${hash(id)}`, { day: today, memory: null }], [`spotify_user:${hash(login)}`, id]]) {
    store.data.set(PREFIX + name, typeof value === 'string' ? value : JSON.stringify(value));
  }
}

const agent = new Agent({ keepAlive: true, maxSockets: 400 });
/** One call. `status` is 0 when no answer came within the 8 seconds that a phone waits. */
const ask = (path, { headers, body } = {}) => new Promise((done) => {
  const started = performance.now();
  const end = (status, text = '', wait) => done({ status, text, wait, ms: performance.now() - started });
  const out = call({ host: '127.0.0.1', port: PORT, path, agent, method: body ? 'POST' : 'GET', headers }, (answer) => {
    let text = '';
    answer.on('data', (part) => (text += part)).on('end', () => end(answer.statusCode, text, answer.headers['retry-after']));
  });
  out.on('error', () => end(0));
  out.setTimeout(8_000, () => out.destroy());
  out.end(body);
});
const feed = ({ key }) => ask('/api/widget/feed', { headers: { Authorization: `Bearer ${key}` } });
/** The login cookies as the site sets them: src/lib/server/loginCookies.ts */
const cookies = (login) => `spotify_access_token=${login}; spotify_login_proof=${createHmac('sha256', SECRET).update(`login:${login}`).digest('base64url')}`;
const play = ({ login }, title) => ask('/api/widget/song', { headers: { 'Content-Type': 'application/json', Cookie: cookies(login) }, body: JSON.stringify({ id: 'abc', title, artist: 'Lake Day', cover: null, durationMs: 200_000, positionMs: 1_000, isPlaying: true }) });

/** `atOnce` phones ask again and again, for `seconds` or until everybody asked once. */
async function crowd(work, { atOnce, seconds, once }) {
  const answers = [], end = performance.now() + (seconds ?? 60) * 1000;
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (performance.now() < end && (!once || next < PEOPLE)) { const i = next++; answers.push({ ...(await work(people[i % PEOPLE], i)), i: i % PEOPLE }); }
  }));
  return answers;
}
const count = (answers) => answers.reduce((all, { status }) => ({ ...all, [status]: (all[status] ?? 0) + 1 }), {});
const part = (answers, share) => Math.round(answers.map(({ ms }) => ms).sort((a, b) => a - b)[Math.floor((answers.length - 1) * share)]);
const times = (answers) => `half within ${part(answers, 0.5)} ms, 99 of 100 within ${part(answers, 0.99)} ms`;
const all = (answers, status) => answers.length > 0 && answers.every((answer) => answer.status === status);
const memory = () => Math.round(process.memoryUsage.rss() / 1e6);

try {
  for (let tries = 0; (await ask('/api/widget/feed')).status !== 401; tries++) { if (tries > 120) throw new Error(`The site did not start:\n${said}`); await new Promise((ready) => setTimeout(ready, 500)); }

  // 1. More phones than the limit of the app: 600 looks in 5 minutes.
  let r = await crowd(feed, { atOnce: 100, once: true });
  console.log(`      ${PEOPLE} phones at once: ${times(r)}`);
  check('everybody gets an answer, and the song of nobody else', all(r, 200) && r.every(({ text, i }) => JSON.parse(text).song.title === `Song of person-${i}`), count(r));
  r = await crowd(feed, { atOnce: 100, seconds: 3 });
  check('over the limit: a quick, clear "later", and no fault', all(r, 429) && r.every(({ wait }) => Number(wait) > 0) && part(r, 0.99) < 1_500, [count(r), part(r, 0.99)]);

  // 2. The most that the code can do, without the limit.
  store.hasLimits = false;
  r = await crowd(feed, { atOnce: 100, seconds: 8 });
  console.log(`      as fast as it can: ${Math.round(r.length / 8)} looks a second, ${times(r)}`);
  check('no fault at full speed', all(r, 200), count(r));
  r = await crowd((person, i) => (i % 4 ? feed(person) : play(person, `New ${i}`)), { atOnce: 100, seconds: 5 });
  console.log(`      songs come in and widgets look: ${Math.round(r.length / 5)} calls a second, ${times(r)}`);
  check('no fault when songs come in at the same time', all(r, 200), count(r));
  const [one] = people;
  for (const title of ['First', 'Second', 'Third']) await play(one, title);
  check('the newest song wins', JSON.parse((await feed(one)).text).song.title === 'Third');

  // 3. The store is slow, then loses calls, then is cut off, then comes back.
  store.network = 'slow';
  r = await crowd(feed, { atOnce: 50, seconds: 4 });
  check(`a slow store: still an answer in the 8 seconds of a phone (${times(r)})`, all(r, 200) && part(r, 1) < 8_000, count(r));
  store.network = 'flaky';
  r = await crowd(feed, { atOnce: 50, seconds: 5 });
  const good = r.filter(({ status }) => status === 200).length / r.length;
  check(`a store that loses 3 of 10 calls: ${(good * 100).toFixed(1)} of 100 looks are right (${times(r)})`, good > 0.97 && r.every(({ status }) => status === 200 || status === 503), count(r));
  store.network = 'cut';
  const [looks, songs] = await Promise.all([crowd(feed, { atOnce: 50, seconds: 5 }), crowd((person) => play(person, 'Lost'), { atOnce: 20, seconds: 5 })]);
  check(`a store that is cut off: the phones get a quick "not now" and keep their song (${times(looks)})`, all(looks, 503) && part(looks, 1) < 5_000, count(looks));
  check(`and so do the pages, which try again later (${times(songs)})`, all(songs, 503) && part(songs, 1) < 8_000, [count(songs), part(songs, 1)]);
  store.heal();
  const healed = performance.now();
  let first; do first = await feed(people[1]); while (first.status !== 200 && performance.now() - healed < 20_000);
  const back = Math.round(performance.now() - healed);
  check(`the store is back: the next look is right after ${back} ms`, first.status === 200 && back < 3_000, first);
  r = await crowd(feed, { atOnce: 50, seconds: 2 });
  check('and then for everybody', all(r, 200), count(r));

  // 4. The database of the memories never answers, and nobody has a memory yet.
  for (const { id } of people) store.data.delete(`${PREFIX}widget:memory:${hash(id)}`);
  r = await crowd(feed, { atOnce: 100, once: true });
  check('the test did reach the database, one time for each person', questions === PEOPLE, questions);
  check(`a database that is cut off: everybody still gets the song (${times(r)})`, all(r, 200) && part(r, 1) < 5_000 && r.every(({ text }) => JSON.parse(text).song), [count(r), part(r, 1)]);
  await new Promise((ready) => setTimeout(ready, 6_500));
  r = await crowd(feed, { atOnce: 100, once: true });
  check(`and the next look does not wait for it, or ask it again (${times(r)})`, all(r, 200) && part(r, 0.99) < 1_500 && questions === PEOPLE, [count(r), part(r, 0.99), questions]);
  check('the site did not stop', site.exitCode === null);
} finally {
  site.kill();
  store.stop();
  agent.destroy();
}
const crashes = said.split('\n').filter((line) => /unhandled|ECONN|out of memory/i.test(line));
if (crashes.length) console.log(`      in the log of the site: ${[...new Set(crashes)].slice(0, 5).join(' | ').slice(0, 600)}`);
if (process.env.SHOW) console.log([...new Set(said.split('\n').filter((line) => line.includes(process.env.SHOW)))].slice(0, 6).join('\n').slice(0, 1500));
console.log(bad ? `${bad} bad` : `all good (this test used ${memory()} MB)`);
process.exit(bad ? 1 : 0);
