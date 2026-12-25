/*
 * Checks the widget script in Safari's engine and in Chrome's: node tools/widget-lab/check.mjs [picture folder]
 * LIVE=http://127.0.0.1:3203 also checks the way from the app to the widget (mock mode only: it makes a key).
 * This is not a test on an iPhone.
 */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';

const PORT = 3211, lab = `http://127.0.0.1:${PORT}/`, live = process.env.LIVE, pictures = process.argv[2];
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
        const text = result.node ? [...result.node.querySelectorAll('.txt')].map((t) => t.textContent).join(' | ') : '';
        return { ...result, node: undefined, text, buttons: result.node?.querySelectorAll('[role=button]').length ?? 0 };
      } catch (error) { return { text: `ERROR ${error.message}`, asked: [] }; }
    }, options);

    let r = await run({ feed: 'playing' });
    check('a song that plays', r.text.includes('Started at 9:38') && r.buttons === 1, r);
    check('the key goes in the header, never in the address', r.asked.length === 1 && r.asked[0].endsWith('/api/widget/feed Bearer test-key'), r.asked);
    check('the next look is not within 5 minutes', r.minutesToRefresh === 5, r.minutesToRefresh);
    r = await run({ feed: 'playing', now: '10:30' }); check('the song ended long ago', r.text.includes('Heard at 9:38'), r);
    r = await run({ feed: 'playing', offline: true, keepFiles: true, now: '10:30' }); check('no connection: the last answer, with its own time', r.text.includes('Street Lamp Radio') && r.text.includes('10:30'), r);
    r = await run({ status: 401, keepFiles: true }); check('the key was taken back', r.text.includes('Hello again'), r);
    r = await run({ offline: true, keepFiles: true }); check('after that, the old answer is gone', r.text.includes('No connection'), r);
    r = await run({ status: 500, feed: 'playing' }); check('the server has a fault', r.text.includes('No connection'), r);
    r = await run({ feed: { v: 1, state: 'playing' } }); check('playing without a song', r.text.includes('What shall we play?'), r);
    r = await run({ feed: { v: 1, state: 'something new' } }); check('an unknown state', r.text.includes('What shall we play?'), r);
    r = await run({ demo: '', feed: null }); check('no key: the demo, and no call at all', r.text.includes('Street Lamp Radio') && r.asked.length === 0, r);
    for (const [i, size] of ['Small', 'Medium', 'Large', 'AccessoryCircular', 'AccessoryRectangular'].entries()) { r = await run({ pick: i }); check(`the menu in Scriptable: ${size}`, r.shown === size && r.done && !r.set, r); }
    for (const family of ['accessoryCircular', 'accessoryRectangular', 'accessoryInline']) { r = await run({ family, feed: 'playing' }); check(`no memory on the Lock Screen: ${family}`, !/Golden|memory/i.test(r.text) && !r.text.startsWith('ERROR'), r); }

    const network = await page.evaluate(() => window.checkNetwork());
    check('a bad network and damaged files', network.length === 0, network);

    const over = await page.evaluate(() => window.checkAll());
    check('every size, state, look and iPhone fits', over.length === 0, over.slice(0, 12));

    // By hand, as a person does it.
    await page.getByRole('button', { name: 'Look for the song again' }).click();
    await page.waitForFunction(() => document.getElementById('said').textContent.includes('ran again'));
    check('a tap on the round arrow runs the script again', true);
    if (live) {
      const say = (path, method, body) => fetch(`${live}/api/widget/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      const { key } = await (await say('key', 'POST')).json();
      const answer = await (await say('song', 'POST', { id: 'mock1', title: 'Paper Boats', artist: 'Lake Day', cover: null, colour: '#1f7f88', durationMs: 240000, positionMs: 60000, isPlaying: true })).json();
      check('the server keeps the song for a person with a widget', answer.hasWidget === true, answer);
      await page.locator('input[value=live]').check({ force: true });
      await page.locator('#key').fill(key);
      await page.waitForFunction(() => document.getElementById('place').textContent.includes('Paper Boats'), null, { timeout: 15000 });
      check('the real feed reaches the widget', true);
      if (pictures) await page.screenshot({ path: join(pictures, `live-${name}.png`) });
      await say('key', 'DELETE');
      await page.getByRole('button', { name: 'Look for the song again' }).click();
      await page.waitForFunction(() => document.getElementById('place').textContent.includes('Hello again'), null, { timeout: 15000 });
      check('after "turn off", the key no longer works', true);
    }
    if (pictures) for (const [i, query] of ['family=small', 'family=medium', 'family=large', 'family=large&state=long&mode=dark', 'family=medium&state=last&mode=dark', 'family=small&state=nothing', 'family=medium&state=login', 'family=medium&state=offline', 'family=accessoryRectangular&mode=dark'].entries()) {
      await page.goto(`${lab}?${query}`); await page.waitForFunction(() => window.READY); await page.locator('#phone').screenshot({ path: join(pictures, `${name}-${i + 1}.png`) });
    }
    console.log(`${name}: ${total} checks are good`);
  } finally { await browser.close(); }
}
try { for (const [name, engine] of [['safari-engine', webkit], ['chrome-engine', chromium]]) await checkIn(name, engine); } finally { server.kill(); }
console.log(bad ? `${bad} bad` : 'all good');
process.exit(bad ? 1 : 0);
