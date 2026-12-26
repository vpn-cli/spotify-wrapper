// Draws the Android widget on this computer, without an Android phone:
//   node tools/widget-lab/android.mjs <folder> [pixels in a dp]     every size and state
//   node tools/widget-lab/android.mjs --previews                    the pictures for Android's list of widgets
// It runs the painter of the app itself (android/java/.../Look.java, Painter.java, Palette.java) on a small stand-in
// for Android's canvas (tools/widget-lab/android/). It needs a JDK 17 and nothing else.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const isForTheApp = process.argv[2] === '--previews';
const density = isForTheApp ? '2' : process.argv[3] ?? '2';
const work = mkdtempSync(join(tmpdir(), 'widget-lab-'));
const out = isForTheApp ? join(work, 'out') : resolve(process.argv[2] ?? 'widget-pictures');
const files = (folder) => readdirSync(folder, { recursive: true }).map(String).filter((name) => name.endsWith('.java')).map((name) => join(folder, name));

// The covers of the demo on the iPhone (public/widget/punkrose-widget.js), as SVG. No real album is in this repository.
const sky = (top, bottom) => `<linearGradient id="sky" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><rect width="200" height="200" fill="url(#sky)"/>`;
const dots = (all, r, fill, opacity = 1) => all.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`).join('');
const COVERS = {
  'cover-radio': `${sky('#6d5fb3', '#f6a9c4')}${dots([[152, 46]], 24, '#fff3d6')}${dots([[28, 30], [66, 54], [98, 22], [120, 74], [40, 86], [182, 92]], 2, '#fff3d6')}
    ${dots([[40, 224]], 96, '#5b4a94')}${dots([[168, 232]], 92, '#4a3b80')}${[40, 31, 22].map((r) => dots([[44, 78]], r, '#ffe9a8', 0.16)).join('')}
    <path d="M44 78V170" stroke="#2f2556" stroke-width="5"/><rect x="34" y="64" width="20" height="24" rx="6" fill="#ffe08a"/><path d="M31 63H57" stroke="#2f2556" stroke-width="5"/>
    <path d="M104 118L128 88" stroke="#2f2556" stroke-width="3"/><rect x="76" y="112" width="92" height="62" rx="18" fill="#fff7fb"/><rect x="82" y="118" width="80" height="50" rx="13" fill="#f585b1"/>
    ${dots([[122, 143]], 20, '#fff7fb')}${dots([[112, 146], [132, 146]], 2.6, '#f9b9d2')}${dots([[116, 141], [128, 141]], 2.2, '#4a1f31')}<path d="M119 146q3 3.500 6 0" fill="none" stroke="#4a1f31" stroke-width="2" stroke-linecap="round"/>`,
  'cover-dock': `${sky('#ffd9a0', '#f59a9a')}${dots([[100, 92]], 34, '#fff1c9')}<path d="M0 112L52 74L104 112Z" fill="#8f6d9e"/><path d="M84 112L150 62L200 100V112Z" fill="#7a5c90"/>
    <rect y="112" width="200" height="88" fill="#6fa9c4"/>${[[76, 120, 48], [84, 131, 32], [66, 143, 68], [90, 156, 22], [22, 150, 30], [146, 168, 34]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="4.500" rx="2.200" fill="#fff1c9" opacity=".8"/>`).join('')}`,
};

try {
  mkdirSync(out, { recursive: true });
  mkdirSync(join(work, 'in'));
  const stickers = JSON.parse(execFileSync(process.execPath, [join(root, 'android/stickers.mjs')], { encoding: 'utf8' }));
  for (const [name, file] of Object.entries(stickers)) await sharp(join(root, 'public/stickers', file)).png().toFile(join(work, 'in', `${name}.png`));
  for (const [name, drawing] of Object.entries(COVERS)) {
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="600" height="600">${drawing}</svg>`)).png().toFile(join(work, 'in', `${name}.png`));
  }
  for (const font of ['fredoka', 'fredoka_bold']) copyFileSync(join(root, `android/res/font/${font}.ttf`), join(work, 'in', `${font}.ttf`));

  const app = ['News', 'Palette', 'Painter', 'Look', 'Sizes'].map((name) => join(root, `android/java/fm/punkrose/widget/${name}.java`));
  execFileSync('javac', ['-Xlint:all', '-Werror', '-encoding', 'UTF-8', '-d', join(work, 'classes'), ...app, ...files(join(root, 'tools/widget-lab/android'))], { stdio: 'inherit' });
  execFileSync('java', ['-Djava.awt.headless=true', '-cp', join(work, 'classes'), 'fm.punkrose.widget.Lab', join(work, 'in'), out, density, isForTheApp ? 'playing' : 'all'], { stdio: 'inherit' });
  if (isForTheApp) {
    const target = join(root, 'android/res/drawable-nodpi');
    mkdirSync(target, { recursive: true });
    for (const [name, file] of [['memory', '4x4'], ['player', '4x2'], ['record', '2x2']]) await sharp(join(out, `playing-${file}.png`)).webp({ quality: 86 }).toFile(join(target, `preview_${name}.webp`));
  }
  console.log(`${readdirSync(out).filter((name) => name.endsWith('.png')).length} pictures in ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
