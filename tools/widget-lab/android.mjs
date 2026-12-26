// Draws the Android widget on this computer, without an Android phone: node tools/widget-lab/android.mjs <folder> [pixels in a dp]
// It runs the painter of the app itself (android/java/.../Look.java, Painter.java, Palette.java) on a small stand-in
// for Android's canvas (tools/widget-lab/android/). It needs a JDK 17 and nothing else.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(process.argv[2] ?? 'widget-pictures');
const density = process.argv[3] ?? '2';
const covers = process.env.COVERS; // a folder with cover-radio.jpg and cover-dock.jpg; without it the lab paints two
const work = mkdtempSync(join(tmpdir(), 'widget-lab-'));
const files = (folder) => readdirSync(folder, { recursive: true }).map(String).filter((name) => name.endsWith('.java')).map((name) => join(folder, name));

try {
  mkdirSync(out, { recursive: true });
  mkdirSync(join(work, 'in'));
  const stickers = JSON.parse(execFileSync(process.execPath, [join(root, 'android/stickers.mjs')], { encoding: 'utf8' }));
  for (const [name, file] of Object.entries(stickers)) await sharp(join(root, 'public/stickers', file)).png().toFile(join(work, 'in', `${name}.png`));
  for (const [name, colours] of [['cover-radio', ['#6d5fb3', '#f6a9c4']], ['cover-dock', ['#ffd9a0', '#6fa9c4']]]) {
    const picture = covers
      ? sharp(join(covers, `${name}.jpg`)).resize(300, 300)
      : sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><linearGradient id="g" x2="0" y2="1"><stop stop-color="${colours[0]}"/><stop offset="1" stop-color="${colours[1]}"/></linearGradient><rect width="300" height="300" fill="url(#g)"/><circle cx="210" cy="90" r="42" fill="#fff3d6"/></svg>`));
    await picture.png().toFile(join(work, 'in', `${name}.png`));
  }
  for (const font of ['fredoka', 'fredoka_bold']) copyFileSync(join(root, `android/res/font/${font}.ttf`), join(work, 'in', `${font}.ttf`));

  const app = ['News', 'Palette', 'Painter', 'Look'].map((name) => join(root, `android/java/fm/punkrose/widget/${name}.java`));
  execFileSync('javac', ['-Xlint:all', '-Werror', '-encoding', 'UTF-8', '-d', join(work, 'classes'), ...app, ...files(join(root, 'tools/widget-lab/android'))], { stdio: 'inherit' });
  execFileSync('java', ['-Djava.awt.headless=true', '-cp', join(work, 'classes'), 'fm.punkrose.widget.Lab', join(work, 'in'), out, density], { stdio: 'inherit' });
  console.log(`${readdirSync(out).filter((name) => name.endsWith('.png')).length} pictures in ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
