/*
 * A crowd of widgets, and a store and a database that break: node tools/widget-load/load.mjs (about one minute)
 * It needs a production build: NEXT_DIST_DIR=.next-perf npx next build
 * It never touches the real site, the real store or Spotify: a flood there would lock friends out.
 */
import { spawn } from 'node:child_process';
import { createCipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Agent, request as call } from 'node:http';
import { startSpotify } from './spotify.mjs';
import { startStore } from './store.mjs';

const PORT = Number(process.env.PORT || 3001), STORE_PORT = PORT + 9, SPOTIFY_PORT = PORT + 10, PEOPLE = 600, LOGIN_PEOPLE = 60;
const PREFIX = 'load:', SECRET = 'load', LOCK_KEY = `${PREFIX}spotify_api_lock`;
const WIDGET_LOGIN_KEY = 'load-test-widget-login-key-at-least-32-chars', SPOTIFY_CLIENT_ID = 'load-test-client-id';
const hash = (text) => createHash('sha256').update(text).digest('hex');
const loginKey = Buffer.from(hkdfSync('sha256', WIDGET_LOGIN_KEY, '', 'punkrose widget login', 32));
/** Locks a refresh token the same way as seal() in src/lib/server/widgetLogin.ts. */
function seal(plain, userId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', loginKey, iv);
  cipher.setAAD(Buffer.from(hash(userId), 'utf8'));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}
const store = await startStore(STORE_PORT);
const spotify = await startSpotify(SPOTIFY_PORT);
const site = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
  env: {
    ...process.env, NODE_ENV: 'production', NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || '.next-perf', SPOTIFY_LIVE: '1', REDIS_KEY_PREFIX: PREFIX,
    UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${STORE_PORT}`, UPSTASH_REDIS_REST_TOKEN: SECRET,
    LOAD_SPOTIFY: `http://127.0.0.1:${SPOTIFY_PORT}`, WIDGET_LOGIN_KEY, NEXT_PUBLIC_SPOTIFY_CLIENT_ID: SPOTIFY_CLIENT_ID,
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
/** One call. `status` is 0 when no answer came within `limitMs` (8 seconds by default; 15 seconds for a button). */
const ask = (path, { headers, body, limitMs = 8_000 } = {}) => new Promise((done) => {
  const started = performance.now();
  const end = (status, text = '', wait) => done({ status, text, wait, ms: performance.now() - started });
  const out = call({ host: '127.0.0.1', port: PORT, path, agent, method: body ? 'POST' : 'GET', headers }, (answer) => {
    let text = '';
    answer.on('data', (part) => (text += part)).on('end', () => end(answer.statusCode, text, answer.headers['retry-after']));
  });
  out.on('error', () => end(0));
  out.setTimeout(limitMs, () => out.destroy());
  out.end(body);
});
const feed = ({ key }) => ask('/api/widget/feed', { headers: { Authorization: `Bearer ${key}` } });
const press = ({ key }, action, tap) => ask('/api/widget/control', { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ do: action, tap }), limitMs: 15_000 });
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };
/** The login cookies as the site sets them: src/lib/server/loginCookies.ts */
const cookies = (login) => `spotify_access_token=${login}; spotify_login_proof=${createHmac('sha256', SECRET).update(`login:${login}`).digest('base64url')}`;
const play = ({ login }, title) => ask('/api/widget/song', { headers: { 'Content-Type': 'application/json', Cookie: cookies(login) }, body: JSON.stringify({ id: 'abc', title, artist: 'Lake Day', cover: null, durationMs: 200_000, positionMs: 1_000, isPlaying: true }) });

/** `atOnce` phones ask again and again, for `seconds` or until everybody asked once. */
async function crowd(work, { atOnce, seconds, once, list = people }) {
  const answers = [], end = performance.now() + (seconds ?? 60) * 1000;
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (performance.now() < end && (!once || next < list.length)) { const i = next++; answers.push({ ...(await work(list[i % list.length], i)), i: i % list.length }); }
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

  // 5. The buttons of the iPhone widget, and a Spotify that slows down, pushes back or is cut off.
  // Logins are added here so parts 1 to 4 stay free of Spotify calls.
  const loginPeople = people.slice(0, LOGIN_PEOPLE);
  for (const { id } of loginPeople) {
    store.data.set(`${PREFIX}widget:login:refresh:${hash(id)}`, seal(`refresh-${id}-0`, id));
    spotify.people.set(id, { at: 0, isPlaying: true, progressMs: 10_000, presses: { next: 0, back: 0, play: 0, pause: 0 } });
  }

  // a. 60 people press Next at once with no access token kept yet.
  r = await crowd((person) => press(person, 'next'), { atOnce: LOGIN_PEOPLE, once: true, list: loginPeople });
  console.log(`      ${LOGIN_PEOPLE} Next presses at once: ${times(r)}`);
  const badNextTitles = r.filter(({ text, i }) => json(text)?.song?.title !== `person-${i} song 1`).length;
  const badNextPresses = loginPeople.filter(({ id }) => spotify.people.get(id).presses.next !== 1).length;
  const badRenewals = loginPeople.filter(({ id }) => spotify.renewals.get(id) !== 1).length;
  check('60 Next presses with no access token: all 200, own next song, one press and one renewal each', all(r, 200) && badNextTitles === 0 && badNextPresses === 0 && badRenewals === 0, { statuses: count(r), badNextTitles, badNextPresses, badRenewals });

  // b. 4 widgets of the same person look at once with no access token kept.
  const same = loginPeople[0];
  store.data.delete(`${PREFIX}widget:login:access:${hash(same.id)}`);
  store.data.delete(`${PREFIX}widget:login:lock:${hash(same.id)}`);
  spotify.renewals.delete(same.id);
  const sameAt = spotify.people.get(same.id).at;
  r = await crowd(feed, { atOnce: 4, once: true, list: Array(4).fill(same) });
  check(`4 widgets of one person with no access token: one renewal and 4 answers 200 (${times(r)})`, all(r, 200) && r.every(({ text }) => json(text)?.song?.title === `${same.id} song ${sameAt}`) && spotify.renewals.get(same.id) === 1, { statuses: count(r), renewals: spotify.renewals.get(same.id) ?? 0 });

  // c. Pause, play and back under load, with the right state in each answer.
  const pauses = await crowd((person) => press(person, 'pause'), { atOnce: LOGIN_PEOPLE, once: true, list: loginPeople });
  const plays = await crowd((person) => press(person, 'play'), { atOnce: LOGIN_PEOPLE, once: true, list: loginPeople });
  const atBeforeBack = new Map(loginPeople.map(({ id }) => [id, spotify.people.get(id).at]));
  const backs = await crowd((person) => press(person, 'back'), { atOnce: LOGIN_PEOPLE, once: true, list: loginPeople });
  console.log(`      pause, play and back under load: ${times([...pauses, ...plays, ...backs])}`);
  const pauseGood = all(pauses, 200) && pauses.every(({ text }) => json(text)?.state === 'last') && loginPeople.every(({ id }) => spotify.people.get(id).presses.pause === 1);
  const playGood = all(plays, 200) && plays.every(({ text }) => json(text)?.state === 'playing') && loginPeople.every(({ id }) => spotify.people.get(id).presses.play === 1);
  const backGood = all(backs, 200) && backs.every(({ text, i }) => json(text)?.state === 'playing' && json(text)?.song?.title === `person-${i} song ${atBeforeBack.get(`person-${i}`) - 1}`) && loginPeople.every(({ id }) => spotify.people.get(id).presses.back === 1);
  check('pause, play and back work under load with the right state and song', pauseGood && playGood && backGood, { pause: count(pauses), play: count(plays), back: count(backs), pauseGood, playGood, backGood });

  // The phones lose the answer and send the same tap again, some of them while the first one is still under way.
  const skipped = () => loginPeople.reduce((sum, { id }) => sum + spotify.people.get(id).presses.next, 0);
  const skippedBefore = skipped();
  const doubles = await crowd((person, i) => press(person, 'next', `load-tap-${i % LOGIN_PEOPLE}`), { atOnce: LOGIN_PEOPLE * 3, once: true, list: [...loginPeople, ...loginPeople, ...loginPeople] });
  check(`each tap comes 3 times: 60 taps skip 60 songs, not 180 (${times(doubles)})`, all(doubles, 200) && skipped() - skippedBefore === LOGIN_PEOPLE, { statuses: count(doubles), skipped: skipped() - skippedBefore });

  // d. Spotify is slow (3 s per call).
  const slowPerson = loginPeople[1];
  const nextBeforeSlow = spotify.people.get(slowPerson.id).presses.next;
  spotify.network = 'slow';
  const slow = await press(slowPerson, 'next');
  const slowPresses = spotify.people.get(slowPerson.id).presses.next - nextBeforeSlow;
  spotify.network = 'good';
  check(`Spotify is slow: Next answers 200 in under 15 s and counts once (${Math.round(slow.ms)} ms)`, slow.status === 200 && slow.ms < 15_000 && slowPresses === 1, { status: slow.status, ms: Math.round(slow.ms), presses: slowPresses });

  // e. The press worked, then reads get 429: the answer must still be 200 so the person does not press again.
  const busyAfterPerson = loginPeople[2];
  store.data.delete(LOCK_KEY);
  const nextBeforeBusyAfter = spotify.people.get(busyAfterPerson.id).presses.next;
  spotify.busyAfterPress = true;
  const busyAfter = await press(busyAfterPerson, 'next');
  const busyAfterPresses = spotify.people.get(busyAfterPerson.id).presses.next - nextBeforeBusyAfter;
  spotify.busyAfterPress = false;
  store.data.delete(LOCK_KEY);
  check('busy read after a press that worked: answer is still 200, not 429, and says that it is not sure', busyAfter.status === 200 && json(busyAfter.text)?.unsure === true && busyAfterPresses === 1, { status: busyAfter.status, presses: busyAfterPresses });

  // f. Spotify is busy: Next returns 429 with Retry-After, nothing counts, and the feed keeps the old song.
  const busyPerson = loginPeople[3];
  const busyKept = json(store.data.get(`${PREFIX}widget:song:${hash(busyPerson.id)}`))?.title;
  const nextBeforeBusy = spotify.people.get(busyPerson.id).presses.next;
  spotify.network = 'busy';
  const busyPress = await press(busyPerson, 'next');
  const busyFeed = await feed(busyPerson);
  const busyPresses = spotify.people.get(busyPerson.id).presses.next - nextBeforeBusy;
  check(`Spotify is busy: Next gives 429 with Retry-After, nothing counts, feed keeps the song (${Math.round(busyFeed.ms)} ms)`, busyPress.status === 429 && Number(busyPress.wait) > 0 && busyPresses === 0 && busyFeed.status === 200 && json(busyFeed.text)?.song?.title === busyKept && busyFeed.ms < 1_500, { pressStatus: busyPress.status, wait: busyPress.wait, presses: busyPresses, feedStatus: busyFeed.status, feedMs: Math.round(busyFeed.ms), feedTitle: json(busyFeed.text)?.song?.title, busyKept });

  // g. Spotify is cut off: the feed keeps the song within 5 s, and Next fails within 15 s without counting.
  store.data.delete(LOCK_KEY);
  const cutPerson = loginPeople[4];
  const cutKept = json(store.data.get(`${PREFIX}widget:song:${hash(cutPerson.id)}`))?.title;
  const nextBeforeCut = spotify.people.get(cutPerson.id).presses.next;
  spotify.network = 'cut';
  const [cutFeed, cutPress] = await Promise.all([feed(cutPerson), press(cutPerson, 'next')]);
  const cutPresses = spotify.people.get(cutPerson.id).presses.next - nextBeforeCut;
  check(`Spotify is cut off: feed gives 200 in under 5 s (${Math.round(cutFeed.ms)} ms) and Next errors in under 15 s (${Math.round(cutPress.ms)} ms)`, cutFeed.status === 200 && json(cutFeed.text)?.song?.title === cutKept && cutFeed.ms < 5_000 && cutPress.status >= 500 && cutPress.ms < 15_000 && cutPresses === 0, { feedStatus: cutFeed.status, feedMs: Math.round(cutFeed.ms), feedTitle: json(cutFeed.text)?.song?.title, cutKept, pressStatus: cutPress.status, pressMs: Math.round(cutPress.ms), presses: cutPresses });

  // h. Spotify is back: the next press works.
  spotify.network = 'good';
  store.data.delete(LOCK_KEY);
  const atBeforeRecovered = spotify.people.get(cutPerson.id).at;
  const nextBeforeRecovered = spotify.people.get(cutPerson.id).presses.next;
  const recovered = await press(cutPerson, 'next');
  const recoveredPresses = spotify.people.get(cutPerson.id).presses.next - nextBeforeRecovered;
  check('Spotify is back: the next press works', recovered.status === 200 && json(recovered.text)?.song?.title === `${cutPerson.id} song ${atBeforeRecovered + 1}` && recoveredPresses === 1, { status: recovered.status, title: json(recovered.text)?.song?.title, expected: `${cutPerson.id} song ${atBeforeRecovered + 1}`, presses: recoveredPresses });

  check('the site did not stop', site.exitCode === null);
} finally {
  site.kill();
  store.stop();
  spotify.stop();
  agent.destroy();
}
const crashes = said.split('\n').filter((line) => /unhandled|ECONN|out of memory/i.test(line));
if (crashes.length) console.log(`      in the log of the site: ${[...new Set(crashes)].slice(0, 5).join(' | ').slice(0, 600)}`);
if (process.env.SHOW) console.log([...new Set(said.split('\n').filter((line) => line.includes(process.env.SHOW)))].slice(0, 6).join('\n').slice(0, 1500));
console.log(bad ? `${bad} bad` : `all good (this test used ${memory()} MB)`);
process.exit(bad ? 1 : 0);
