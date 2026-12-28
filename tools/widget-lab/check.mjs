/*
 * Checks the widget script in Safari's engine and in Chrome's: node tools/widget-lab/check.mjs [picture folder]
 * LIVE=http://127.0.0.1:3203 also checks the way from the app to the widget (mock mode only: it makes a key).
 * ENGINE=safari-engine (or chrome-engine) with its own PORT checks one engine, so that both can run at the same time.
 * This is not a test on an iPhone.
 */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';

const PORT = Number(process.env.PORT || 3211), lab = `http://127.0.0.1:${PORT}/`, live = process.env.LIVE, pictures = process.argv[2];
const server = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'server.mjs')], { env: { ...process.env, PORT, APP_URL: live || 'http://127.0.0.1:9' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ready) => server.stdout.once('data', ready));
let bad = 0;

async function checkIn(name, engine) {
  // Chrome on Linux rounds the width of each letter up. A phone does not.
  const browser = await engine.launch(engine === chromium ? { args: ['--font-render-hinting=none'] } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 860, height: 960 }, deviceScaleFactor: 2 });
    const check = (what, ok, seen) => { if (!ok) { bad++; console.log(`BAD  ${name}: ${what}`, JSON.stringify(seen)); } else total++; };
    let total = 0;
    page.on('pageerror', (error) => check('no error in the page', false, error.message));
    await page.goto(lab);
    await page.waitForFunction(() => window.READY);
    const run = (options) => page.evaluate(async (given) => {
      try {
        const result = await window.renderWidget({ family: 'medium', ...given, feed: typeof given.feed === 'string' ? FEED[given.feed] : given.feed });
        let cut = [], over = [], small = [];
        if (result.node) {
          const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0'; box.append(result.node); document.body.append(box);
          cut = window.fitText(result.node);
          const rect = result.node.getBoundingClientRect();
          small = [...result.node.querySelectorAll('[role=button]')].filter((b) => /^(Back|Pause|Play|Next)$/.test(b.getAttribute('aria-label')) && Math.min(b.offsetWidth, b.offsetHeight) < 44).map((b) => `${b.getAttribute('aria-label')} ${b.offsetWidth} x ${b.offsetHeight}`);
          for (const part of result.node.querySelectorAll('.txt, .pic, .sym')) { const p = part.getBoundingClientRect(); if (p.left < rect.left - 1 || p.top < rect.top - 1 || p.right > rect.right + 1 || p.bottom > rect.bottom + 1) over.push(part.textContent || part.className); }
          box.remove();
        }
        const text = result.node ? [...result.node.querySelectorAll('.txt')].map((t) => t.textContent).join(' | ') : '';
        const labels = result.node ? [...result.node.querySelectorAll('[role=button]')].map((b) => b.getAttribute('aria-label')).filter((name) => !name.endsWith('Refresh')) : []; // the places beside the buttons
        const spoken = result.node ? [...result.node.querySelectorAll('[role=button]')].map((b) => b.getAttribute('aria-label')) : [], links = result.node ? [...result.node.querySelectorAll('[data-url]')].map((b) => b.dataset.url) : [];
        return { ...result, node: undefined, text, labels, spoken, links, small, cut, over, buttons: labels.length, signs: result.node ? result.node.querySelectorAll('.sym').length : 0 };
      } catch (error) { return { text: `ERROR ${error.message}`, asked: [], requests: [], labels: [], cut: [], over: [] }; }
    }, options);

    let r = await run({ feed: 'playing' });
    check('a song that plays', r.text.includes('until | 9:42') && r.buttons === 1, r);
    check('the key goes in the header, never in the address', r.asked.length === 1 && r.asked[0].endsWith('/api/widget/feed Bearer test-key'), r.asked);
    check('the next look is not within 5 minutes', r.minutesToRefresh === 5, r.minutesToRefresh);
    r = await run({ feed: 'playing', now: '10:30' }); check('the song ended long ago', r.text.includes('Heard at 9:38'), r);
    r = await run({ feed: 'playing', offline: true, keepFiles: true, now: '10:30' }); check('no connection: the last answer, with its own time', r.text.includes('Street Lamp Radio') && r.text.includes('10:30'), r);
    r = await run({ status: 401, keepFiles: true }); check('the key was taken back', r.text.includes('Hello again'), r); check('a tap then opens the widget steps', r.url === 'https://punkrose.vercel.app/?widget=steps', r.url);
    r = await run({ offline: true, keepFiles: true }); check('after that, the old answer is gone', r.text.includes('No connection'), r);
    r = await run({ status: 500, feed: 'playing' }); check('the server has a fault', r.text.includes('No connection'), r);
    r = await run({ feed: { v: 1, state: 'playing' } }); check('playing without a song', r.text.includes('What shall we play?'), r);
    r = await run({ feed: { v: 1, state: 'something new' } }); check('an unknown state', r.text.includes('What shall we play?'), r);
    r = await run({ demo: '', feed: null }); check('no key: the demo, and no call at all', r.text.includes('Street Lamp Radio') && r.asked.length === 0, r);
    r = await run({ demo: 'demo playing', feed: null, action: { id: 'next' } }); check('demo tap: asks no server and switches nothing', r.text.includes('Street Lamp Radio') && r.buttons === 4 && r.requests.length === 0, r);
    r = await run({ demo: 'demo last', feed: null }); check('demo last shows Play button', r.labels.includes('Play') && r.requests.length === 0, r);
    for (const [i, size] of ['Small', 'Medium', 'Large', 'AccessoryCircular', 'AccessoryRectangular'].entries()) { r = await run({ pick: i }); check(`the menu in Scriptable: ${size}`, r.shown === size && r.done && !r.set, r); }
    for (const family of ['accessoryCircular', 'accessoryRectangular', 'accessoryInline']) { r = await run({ family, feed: 'playing' }); check(`no memory on the Lock Screen: ${family}`, !/Golden|memory/i.test(r.text) && !r.text.startsWith('ERROR'), r); }

    const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
    const playingOn = { v: 1, state: 'playing', colour: '#f585b1', buttons: 'on', song: { title: 'Street Lamp Radio', artist: 'The Quiet Corner', cover: null, url: 'https://open.spotify.com/track/x', startedAt: at(9, 38), endsAt: at(9, 42), heardAt: at(9, 38) }, memory: null };
    const lastOn = { ...playingOn, state: 'last' };
    const nextSong = { ...playingOn, song: { ...playingOn.song, title: 'Next Song', artist: 'Other Band' } };
    const refreshedSong = { ...playingOn, song: { ...playingOn.song, title: 'Refreshed Song' } };
    r = await run({ feed: { ...playingOn, buttons: 'off' } }); check('buttons off: only refresh button', r.buttons === 1 && r.labels[0] === 'Look for the song again', r);
    r = await run({ feed: playingOn }); check('buttons on (playing): 4 buttons', r.buttons === 4 && ['Look for the song again', 'Back', 'Pause', 'Next'].every((n) => r.labels.includes(n)), r);
    r = await run({ feed: lastOn }); check('buttons on (last): Play button', r.buttons === 4 && r.labels.includes('Play'), r);
    r = await run({ family: 'large', feed: playingOn }); check('buttons on (large): 4 buttons', r.buttons === 4, r);
    // Until when the song plays, and when the widget looked. iOS draws a card once and shows it for a long time, so each word on it stays true.
    for (const family of ['small', 'medium', 'large', 'extraLarge']) for (const buttons of ['on', 'off']) {
      const where = `${family}, buttons ${buttons}`, feed = { ...playingOn, buttons };
      const until = (time) => (family === 'extraLarge' || (family !== 'small' && buttons === 'off') ? `until | ${time}` : 'Checked'), fits = () => r.cut.length === 0 && r.over.length === 0;
      r = await run({ family, feed, now: '9:40:32' }); check(`a song that plays: ${where}`, r.text.includes(until('9:42')) && r.text.includes('9:40') && !r.text.includes('Started at') && fits(), r);
      r = await run({ family, feed: { ...feed, state: 'last', paused: true } }); check(`a paused song: ${where}`, !r.text.includes('until') && r.text.includes('Paused') && !r.text.includes('Heard'), r);
      r = await run({ family, feed, now: '9:43' }); check(`a song that ended a minute ago: ${where}`, r.text.includes('Street Lamp Radio') && !r.text.includes('until') && !r.text.includes('Paused'), r);
      r = await run({ family, feed: { ...feed, state: 'last' }, now: '10:30' }); check(`the server says that it ran out: ${where}`, r.text.includes('Heard at 9:38') && !r.text.includes('Paused'), r);
      r = await run({ family, feed, now: '10:30' }); check(`a song that ran out: ${where}`, !r.text.includes('until') && r.text.includes('Heard at 9:38') && !r.text.includes('Paused'), r);
      r = await run({ family, feed: { ...feed, state: 'last', paused: true, song: { ...feed.song, heardAt: new Date(Date.parse(at(9, 38)) - 2 * 864e5).toISOString() } } }); check(`a song of another day: ${where}`, r.text.includes('Heard on ') && !r.text.includes('Paused'), r);
      for (const [what, endsAt] of [['no end', undefined], ['a bad end', 'soon'], ['an end before the start', at(9, 37)]]) { r = await run({ family, feed: { ...feed, song: { ...feed.song, endsAt } }, now: '9:38:20' }); check(`${what}: ${where}`, r.text.includes('Street Lamp Radio') && !r.text.includes('until'), r); }
      r = await run({ family, feed: { ...feed, song: { ...feed.song, endsAt: at(10, 43) } }, now: '10:39:07' }); check(`a mix of more than an hour: ${where}`, r.text.includes(until('10:43')) && fits(), r);
      // The same song after a tap: the time of the look is the sign that the tap worked.
      await run({ family, feed: { ...feed, song: { ...feed.song, endsAt: at(10, 43) } }, now: '9:41' });
      await run({ family, feed: { ...feed, song: { ...feed.song, endsAt: at(10, 43) } }, keepFiles: true, action: { id: 'refresh' }, now: '9:52' });
      r = await run({ family, feed: null, keepFiles: true, now: '9:52:03' }); check(`a look with the same song shows its time: ${where}`, r.text.includes('Street Lamp Radio') && r.text.includes('9:52') && !r.text.includes('9:41'), r);
      await run({ family, feed: null, keepFiles: true, action: { id: 'refresh' }, offline: true, now: '9:54' });
      r = await run({ family, feed: null, keepFiles: true, now: '9:54:03' }); check(`a look without a network says so: ${where}`, r.text.includes('Street Lamp Radio') && r.text.includes('No connection, try again') && !r.text.includes('9:54') && fits(), r);
    }
    r = await run({ feed: { ...playingOn, state: 'last', paused: true } }); check('nothing plays: the next look is in a quarter of an hour', r.minutesToRefresh === 15, r.minutesToRefresh);
    r = await run({ family: 'extraLarge', feed: playingOn }); check('buttons on (widest): 4 buttons', r.buttons === 4 && ['Look for the song again', 'Back', 'Pause', 'Next'].every((n) => r.labels.includes(n)), r);
    r = await run({ family: 'extraLarge', feed: { v: 1, state: 'nothing', memory: null } }); check('the widest size without a song', r.text.includes('What shall we play?'), r);
    for (const family of ['small', 'medium', 'large', 'extraLarge']) {
      r = await run({ family, feed: playingOn }); check(`VoiceOver reads the song: ${family}`, r.spoken.some((name) => name.includes('Street Lamp Radio') && name.includes('The Quiet Corner')), r.spoken);
      check(`each button of the music has room for a finger: ${family}`, r.small.length === 0, r.small);
    }
    r = await run({ family: 'large', feed: { v: 1, state: 'nothing', memory: { note: 'Lake', dateLabel: 'Nov 2025', cover: null } } }); check('a memory without a song opens the memories', r.links.includes('https://punkrose.vercel.app/?screen=memories'), r.links);

    r = await run({ family: 'small', feed: playingOn }); check('buttons on (small playing): Pause button', r.buttons === 1 && r.labels[0] === 'Pause', r);
    r = await run({ family: 'small', feed: lastOn }); check('buttons on (small last): Play button', r.buttons === 1 && r.labels[0] === 'Play', r);
    r = await run({ feed: { v: 1, state: 'nothing', buttons: 'on', memory: null } }); check('buttons on without a song: no music buttons', r.buttons === 1 && r.labels[0] === 'Look for the song again', r);
    for (const family of ['accessoryCircular', 'accessoryRectangular', 'accessoryInline']) { r = await run({ family, feed: playingOn }); check(`Lock Screen unchanged with buttons on: ${family}`, r.buttons === 0, r); }

    r = await run({ feed: playingOn });
    r = await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:00', control: nextSong });
    check('a tap on next sends one POST with next and shows the new song', r.requests.length === 1 && r.requests[0].method === 'POST' && r.requests[0].url.endsWith('/api/widget/control') && /^{"do":"next","tap":"[\w-]{8,40}","waits":15}$/.test(r.requests[0].body) && r.text.includes('Next Song'), r);
    r = await run({ keepFiles: true, now: '9:41:05', feed: playingOn });
    check('drawing after tap uses new song without asking feed', r.requests.length === 0 && r.text.includes('Next Song'), r);
    r = await run({ action: { id: 'refresh' }, keepFiles: true, now: '9:41:06', feed: refreshedSong });
    check('round arrow always asks the feed', r.requests.length === 1 && r.requests[0].method === 'GET' && r.requests[0].url.endsWith('/api/widget/feed') && r.text.includes('Refreshed Song'), r);
    r = await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:00', control: nextSong });
    r = await run({ keepFiles: true, now: '9:41:15', feed: refreshedSong });
    check('after 12 seconds a normal drawing asks the feed again', r.requests.length === 1 && r.text.includes('Refreshed Song'), r);

    await run({ feed: playingOn, now: '9:41:00' });
    r = await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:01', controlStatus: 409, control: { error: 'Open punkrose', needs: 'player' } });
    check('409 player on tap keeps song and shows Open punkrose first', r.requests.length === 1 && r.text.includes('Street Lamp Radio') && r.text.includes('Open punkrose first'), r);
    r = await run({ keepFiles: true, now: '9:41:02', feed: refreshedSong });
    check('409 player in drawing after tap keeps song without feed call', r.requests.length === 0 && r.text.includes('Street Lamp Radio') && r.text.includes('Open punkrose first'), r);
    r = await run({ keepFiles: true, now: '9:41:03', feed: playingOn });
    check('409 player shows for the drawing after the tap only', r.requests.length === 1 && r.text.includes('Street Lamp Radio') && !r.text.includes('Open punkrose first'), r);
    r = await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:04', controlStatus: 409, control: { error: 'Premium', needs: 'premium' } });
    r = await run({ keepFiles: true, now: '9:41:05' });
    check('409 premium keeps song and shows Needs Spotify Premium', r.requests.length === 0 && r.text.includes('Street Lamp Radio') && r.text.includes('Needs Spotify Premium'), r);
    for (const badRun of [{ controlStatus: 429, control: { error: 'Slow down' } }, { controlStatus: 503, control: { error: 'Down' } }, { offline: true }]) {
      await run({ feed: playingOn, screen: [375, 667], now: '9:41:00' });
      await run({ action: { id: 'next' }, keepFiles: true, screen: [375, 667], now: '9:41:01', ...badRun });
      r = await run({ keepFiles: true, screen: [375, 667], now: '9:41:02' });
      check('failed button keeps song and fits SE medium', r.requests.length === 0 && r.text.includes('Street Lamp Radio') && r.text.includes('No connection, try again') && r.cut.length === 0 && r.over.length === 0, r);
    }
    await run({ family: 'small', feed: playingOn, screen: [375, 667], now: '9:41:00' });
    await run({ family: 'small', action: { id: 'pause' }, keepFiles: true, screen: [375, 667], now: '9:41:01', controlStatus: 503, control: {} });
    r = await run({ family: 'small', keepFiles: true, screen: [375, 667], now: '9:41:02' });
    check('failed button on SE small shows note and fits', r.text.includes('Street Lamp Radio') && r.text.includes('No connection, try again') && r.cut.length === 0 && r.over.length === 0, r);
    await run({ feed: playingOn, now: '9:41:00' });
    await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:01', controlStatus: 409, control: { error: 'Login', needs: 'login' } });
    r = await run({ keepFiles: true, now: '9:41:02' });
    check('409 login keeps song and draws without buttons', r.requests.length === 0 && r.text.includes('Street Lamp Radio') && r.buttons === 1 && r.labels[0] === 'Look for the song again', r);
    r = await run({ action: { id: 'next' }, keepFiles: true, now: '9:41:03', controlStatus: 401, control: { error: 'Bad key' } });
    check('401 on tap shows Hello again', r.text.includes('Hello again'), r);
    r = await run({ offline: true, keepFiles: true, now: '9:41:20' });
    check('401 on tap forgets the old answer', r.text.includes('No connection'), r);

    const network = await page.evaluate(() => window.checkNetwork());
    check('a bad network and damaged files', network.length === 0, network);

    const over = await page.evaluate(() => window.checkAll());
    check('every size, state, look, iPhone and iPad fits', over.length === 0, over.slice(0, 12));

    const names = await page.evaluate(() => [...window.USED]);
    check('no time moves by itself: Scriptable has no way to stop it at the end of the song', names.length > 50 && !names.some((name) => name.endsWith('.addDate')), names.filter((name) => name.includes('Date')));

    // By hand, as a person does it.
    await page.getByRole('button', { name: 'Next' }).click();
    await page.waitForFunction(() => document.getElementById('said').textContent.includes('Next: the script ran again'));
    check('a tap on Next runs the script again', true);
    await page.getByRole('button', { name: 'Look for the song again' }).click();
    await page.waitForFunction(() => document.getElementById('said').textContent.includes('Look for the song again: the script ran again'));
    check('a tap on the round arrow runs the script again', true);
    const card = await page.locator('#place .widget').boundingBox();
    await page.mouse.click(card.x + card.width / 2 + 30, card.y + card.height - 3);
    await page.waitForFunction(() => document.getElementById('said').textContent.includes('Refresh: the script ran again'));
    check('a tap beside the buttons looks again too, and opens nothing', true);
    await page.mouse.click(card.x + 60, card.y + card.height / 2);
    await page.waitForFunction(() => document.getElementById('said').textContent.includes('This tap opens https://open.spotify.com/track/x'));
    check('a tap on the cover opens the song', true);
    if (live) {
      const say = (path, method, body) => fetch(`${live}/api/widget/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      const { key } = await (await say('key', 'POST')).json();
      // In mock mode this allows the buttons. It comes before the first look, because the lab keeps an answer for 12 seconds.
      await fetch(`${live}/api/widget/login`, { redirect: 'manual' });
      const answer = await (await say('song', 'POST', { id: 'mock1', title: 'Paper Boats', artist: 'Lake Day', cover: null, colour: '#1f7f88', durationMs: 240000, positionMs: 60000, isPlaying: true })).json();
      check('the server keeps the song for a person with a widget', answer.hasWidget === true, answer);
      await page.locator('input[value=live]').check({ force: true });
      await page.locator('#key').fill(key);
      await page.waitForFunction(() => document.getElementById('place').textContent.includes('Paper Boats'), null, { timeout: 15000 });
      check('the real feed reaches the widget', true);
      if (pictures) await page.screenshot({ path: join(pictures, `live-${name}.png`) });
      const shows = (words) => page.waitForFunction((given) => document.getElementById('place').textContent.includes(given), words, { timeout: 15000 });
      const press = (button) => page.locator('#place').getByRole('button', { name: button }).click();
      await press('Next'); await shows('Rain on the Glass');
      await press('Back'); await shows('Lantern Walk');
      await press('Pause'); await page.locator('#place').getByRole('button', { name: 'Play' }).waitFor({ timeout: 15000 });
      await press('Play'); await page.locator('#place').getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15000 });
      check('back, pause, play and next reach punkrose, and the widget shows the outcome', true);
      await say('key', 'DELETE');
      await page.getByRole('button', { name: 'Look for the song again' }).click();
      await page.waitForFunction(() => document.getElementById('place').textContent.includes('Hello again'), null, { timeout: 15000 });
      check('after "turn off", the key no longer works', true);
    }
    if (pictures) for (const [i, query] of ['family=small', 'family=medium', 'family=large', 'family=large&state=long&mode=dark', 'family=extraLarge', 'family=extraLarge&state=long&mode=dark', 'family=medium&state=last&mode=dark', 'family=small&state=nothing', 'family=medium&state=login', 'family=medium&state=offline', 'family=accessoryRectangular&mode=dark'].entries()) {
      await page.goto(`${lab}?${query}`); await page.waitForFunction(() => window.READY); await page.locator('#phone').screenshot({ path: join(pictures, `${name}-${i + 1}.png`) });
    }
    console.log(`${name}: ${total} checks are good`);
  } finally { await browser.close(); }
}
try { for (const [name, engine] of [['safari-engine', webkit], ['chrome-engine', chromium]]) if (!process.env.ENGINE || process.env.ENGINE === name) await checkIn(name, engine); } finally { server.kill(); }
console.log(bad ? `${bad} bad` : 'all good');
process.exit(bad ? 1 : 0);
