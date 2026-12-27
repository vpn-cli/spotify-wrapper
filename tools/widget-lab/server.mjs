/*
 * The test page for the iPhone widget: node tools/widget-lab/server.mjs, then open http://127.0.0.1:3210
 * It runs the real public/widget/punkrose-widget.js in a stand-in for the app Scriptable.
 * APP_URL (default http://127.0.0.1:3000) is the running app, for "The real feed".
 * http://127.0.0.1:3210/?home#key=<your key> shows the Home Screen and the Lock Screen with the real song of one person.
 * POST /network with good, weak, drip, cut, hotel, broken or lost: how the network between the phone and punkrose is from now on.
 * SCRIPT: another version of the widget script, to compare.
 * REPORT: a file for the result of http://127.0.0.1:3210/?report (the iPhone simulator on GitHub).
 * DRAWN: a file for the notes of the widgets on the simulator's Home Screen (tools/iphone-widget). Their punkrose is http://127.0.0.1:3210/app
 */
import { createServer } from 'node:http';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const app = process.env.APP_URL || 'http://127.0.0.1:3000';
const port = Number(process.env.PORT || 3210);
const FILES = {
  '/': ['text/html', join(here, 'lab.html')],
  '/scriptable-names.js': ['text/javascript', join(here, 'scriptable-names.js')],
  '/scriptable-standin.js': ['text/javascript', join(here, 'scriptable-standin.js')],
  '/font.woff2': ['font/woff2', join(root, 'public', 'fonts', 'fredoka-v17-latin.woff2')],
};
const GIVEN = 'ListWidget, DrawContext, Path, Rect, Point, Size, Color, LinearGradient, Font, SFSymbol, FileManager, Request, DateFormatter, Script, config, args, Device, Date, Alert, Timer';

/** The real script as a function, so that the page can run it many times. Only its two settings change. */
async function script() {
  const text = await readFile(process.env.SCRIPT || join(root, 'public', 'widget', 'punkrose-widget.js'), 'utf8');
  const ready = text.replace('const KEY = "";', 'const KEY = __settings.key;').replace('const NO_CARD = false;', 'const NO_CARD = __settings.noCard;');
  if (!ready.includes('__settings.key') || !ready.includes('__settings.noCard')) throw new Error('The settings lines of the script changed');
  return `window.runScript = async (__settings, { ${GIVEN} }) => {\n${ready}\n};\n`;
}

/** The page draws six widgets at once, and the app allows 30 looks in 5 minutes. So one answer serves them all. */
const FEED_KEPT_MS = process.env.REPORT ? 1_000 : 12_000;
let feed = null;
/**
 * weak: an answer in pieces, 4 seconds. drip: the same, 60 seconds. cut: no answer at all.
 * hotel: a Wi-Fi that answers everything with its own login page. broken: each answer breaks off in the middle.
 * lost: a tap reaches punkrose, but the first answer never comes back.
 */
const HOTEL = '<!DOCTYPE html><html><body>Welcome to the hotel. Please log in.</body></html>';
const PIECES_MS = { weak: 4_000, drip: 60_000 }, PIECES = 20;
let network = 'good';
const taps = new Set();
async function sendSlowly(response, status, body, takesMs) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  const bytes = Buffer.from(body), size = Math.ceil(bytes.length / PIECES);
  for (let at = 0; at < bytes.length && !response.destroyed; at += size) { response.write(bytes.subarray(at, at + size)); await new Promise((ready) => setTimeout(ready, takesMs / PIECES)); }
  response.end();
}
function breakOff(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  response.write(body.slice(0, body.length / 2), () => setTimeout(() => response.destroy(), 100));
}
async function readFeed(authorization) {
  if (feed?.authorization !== authorization || Date.now() - feed.at > FEED_KEPT_MS) {
    const answer = fetch(`${app}/api/widget/feed`, { headers: { Authorization: authorization } }).then(async (a) => ({ status: a.status, body: await a.text() }));
    feed = { authorization, at: Date.now(), answer };
    answer.catch(() => (feed = null));
  }
  return feed.answer;
}

const say = (what) => process.env.REPORT && console.log(new Date().toISOString().slice(11, 19), network, what);
createServer(async (request, response) => {
  const send = (status, type, body) => response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(body);
  try {
    const { pathname, search } = new URL(request.url, 'http://lab');
    if (pathname === '/script.js') return send(200, 'text/javascript', await script());
    if (pathname === '/app/api/widget/feed') {
      const now = network; // it may change while punkrose answers
      say('a widget asks');
      response.on('close', () => say(`the call of the time "${now}" ends`));
      if (now === 'cut') return;
      if (now === 'hotel') return send(200, 'text/html', HOTEL);
      const { status, body } = await readFeed(request.headers.authorization ?? '');
      if (now === 'broken') return breakOff(response, status, body);
      if (PIECES_MS[now]) return await sendSlowly(response, status, body, PIECES_MS[now]);
      return send(status, 'application/json', body);
    }
    if (pathname === '/app/api/widget/control' && request.method === 'POST') {
      const now = network;
      let body = '';
      for await (const part of request) body += part;
      feed = null;
      const tap = JSON.parse(body).tap, isRepeat = taps.has(tap);
      taps.add(tap);
      say(`a widget sends the tap ${tap}`);
      if (now === 'cut') return;
      if (now === 'hotel') return send(200, 'text/html', HOTEL);
      const answer = await fetch(`${app}/api/widget/control`, { method: 'POST', headers: { Authorization: request.headers.authorization ?? '', 'Content-Type': 'application/json' }, body });
      const text = await answer.text();
      if (now === 'broken' || (now === 'lost' && !isRepeat)) return breakOff(response, answer.status, text);
      if (PIECES_MS[now]) return await sendSlowly(response, answer.status, text, PIECES_MS[now]);
      return send(answer.status, 'application/json', text);
    }
    if (pathname === '/network' && request.method === 'POST') {
      let next = '';
      for await (const part of request) next += part;
      network = next;
      return send(200, 'text/plain', `The network is ${network}`);
    }
    if (pathname === '/report' && request.method === 'POST' && process.env.REPORT) {
      let body = '';
      for await (const part of request) body += part;
      await writeFile(process.env.REPORT, body);
      say(`the page shows ${body.slice(0, 80)}`);
      return send(200, 'text/plain', 'Thanks');
    }
    if (pathname === '/drawn' && request.method === 'POST' && process.env.DRAWN) {
      let note = '';
      for await (const part of request) note += part;
      await appendFile(process.env.DRAWN, `${note}\n`);
      return send(200, 'text/plain', 'Thanks');
    }
    const sticker = /^(?:\/app)?(\/stickers\/[a-z0-9-]+\/[a-z0-9-]+\.(png|webp))$/.exec(pathname);
    if (sticker) return send(200, `image/${sticker[2]}`, await readFile(join(root, 'public', sticker[1])));
    // A tap on the widget opens its punkrose: that is the running app.
    if (pathname === '/app' || pathname === '/app/') return response.writeHead(302, { Location: `${app}/${search}` }).end();
    const file = FILES[pathname];
    return file ? send(200, file[0], await readFile(file[1])) : send(404, 'text/plain', 'Not here');
  } catch (error) {
    return send(502, 'text/plain', String(error));
  }
}).listen(port, '127.0.0.1', () => console.log(`Widget lab: http://127.0.0.1:${port} (app: ${app})`));
