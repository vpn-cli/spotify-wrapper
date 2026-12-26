/*
 * Puts invented songs and the app's own art into the sample data, for pictures that can be shown to anyone.
 * It changes the sample files in src, so run it only in a throwaway copy, as the iPhone job on GitHub does.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const art = (name) => `/slideshow/m-${name}.webp`;
const SONGS = {
  'Karma Police': ['Two Cats, One Moon', 'Paper Boats', art('download-11-hgf-4fdc955a')],
  'No Surprises': ['Lake Day', 'Paper Boats', art('download-41-b9507766')],
  'Paranoid Android': ['Street Lamp Radio', 'Night Window', art('fantasy-castle-nature-background-24222e7e')],
  Just: ['Strawberry Season', 'The Quiet Corner', art('download-8-faf8c569')],
  'High and Dry': ['Swing Set', 'The Quiet Corner', art('sanrio-1-c8c2d0a5')],
  'Fake Plastic Trees': ['Denim Sky', 'Paper Boats', art('download-37-31a522a4')],
  'Weird Fishes / Arpeggi': ['Slow Swim', 'Night Window', art('totoro-wallpaper-3b271f03')],
  'Jigsaw Falling Into Place': ['Donut Shop', 'The Quiet Corner', art('image-f7a164a6')],
  Reckoner: ['Pink Planet', 'Paper Boats', art('gh-3f7567ef')],
  'Everything In Its Right Place': ['Glass Garden', 'Night Window', art('fresakitty-6b3f75b3')],
};
const PLAYLISTS = {
  'My Favorites': ['Sunday Pancakes', art('download-41-b9507766')],
  'Late Night Vibes': ['Late Night Vibes', art('download-11-hgf-4fdc955a')],
  'Discover Weekly': ['Rainy Window', art('fantasy-castle-nature-background-24222e7e')],
};
const WORDS = {
  'OK Computer': 'Little Lamps', 'The Bends': 'Soft Corners', 'In Rainbows': 'Slow Rooms', 'Kid A': 'Glass Garden', Radiohead: 'Paper Boats',
  'Mock VIPIN': 'Vipin', 'Hand-picked mock playlist': 'For slow mornings and warm syrup',
};

function dress(value) {
  if (Array.isArray(value)) return value.map(dress);
  if (typeof value === 'string') return WORDS[value] ?? value;
  if (!value || typeof value !== 'object') return value;
  const dressed = Object.fromEntries(Object.entries(value).map(([key, part]) => [key, dress(part)]));
  const images = (url) => [{ url, width: 640, height: 640 }];
  const song = SONGS[value.name], playlist = PLAYLISTS[value.name];
  if (song && dressed.album) return { ...dressed, name: song[0], artists: dressed.artists.map((a) => ({ ...a, name: song[1] })), album: { ...dressed.album, images: images(song[2]) } };
  if (playlist) return { ...dressed, name: playlist[0], images: images(playlist[1]), tracks: { ...dressed.tracks, total: 3 } };
  return dressed;
}

for (const name of ['tracks', 'playlists', 'player', 'artists', 'me']) {
  const file = new URL(`../../src/mocks/spotify/fixtures/${name}.json`, import.meta.url);
  writeFileSync(file, JSON.stringify(dress(JSON.parse(readFileSync(file, 'utf8'))), null, 2) + '\n');
}
// The sample server gives every playlist the same three songs, so every playlist would show the same cover.
const route = new URL('../../src/app/api/spotify/proxy/[...path]/route.ts', import.meta.url);
const same = 'tracksFixture.slice(0, 3)', code = readFileSync(route, 'utf8');
if (code.split(same).length !== 3) throw new Error('The sample answer for playlists changed');
const own = '({ 1: [1, 0, 2], 2: [0, 3, 4], 3: [2, 6, 7] } as Record<string, number[]>)[/playlist_mock_([123])/.exec(pathString)?.[1] ?? 1].map((n) => tracksFixture[n])';
// The sample server refuses to save a song. Here it says yes, and writes a line that the iPhone test counts.
const play = "if (request.method === 'PUT' && pathString === 'me/player/play') {";
if (code.split(play).length !== 2) throw new Error('The sample answer for play changed');
const save = `if (request.method !== 'GET' && pathString === 'me/library') {
      console.info('[Spotify Proxy] Mock served:', pathString);
      return new NextResponse(null, { status: 204 });
    }
    `;
writeFileSync(route, code.replaceAll(same, own).replace(play, save + play));
// Invented words for the Lyrics screen.
const lines = ['Morning finds the window', 'and the kettle starts to sing', 'I was halfway out the door again', 'when the radio came in',
  'You said the light looks better', 'when we let it find its way', 'So we left the curtains open', 'and we let it stay', 'Stay a little longer',
  'till the street lamps start to glow', 'I have nowhere better', 'and nowhere else to go', 'Every quiet corner', 'has a colour of its own'];
const lyrics = { status: 'found', plain: null, instrumental: false, source: 'lrclib', notFound: false, offsetMs: 0, synced: lines.map((text, i) => ({ timeMs: 1000 + 5500 * i, text })) };
writeFileSync(new URL('../../src/app/api/lyrics/route.ts', import.meta.url), `export const GET = () => Response.json(${JSON.stringify(lyrics)});\n`);
console.log('The sample data has invented songs now');
