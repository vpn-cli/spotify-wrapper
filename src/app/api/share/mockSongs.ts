import tracksFixture from '@/mocks/spotify/fixtures/tracks.json';
import { coverColor, loadCover } from './cover';
import { shareIdFor } from './shareId';
import type { SharedSong } from './sharedSong';

/** Songs that are hard to draw: long names, other scripts, many artists, emoji, no cover. */
const HARD_SONGS: SharedSong[] = [
  {
    trackId: 'share_mock_long',
    title: "If You're Too Shy to Dance With Me at the End of the World, Then Leave the Kitchen Light On - Live From the Rooftop",
    artists: ['The Paper Aeroplanes and the Midnight Garden Orchestra'],
    cover: '/slideshow/m-totoro-wallpaper-3b271f03.webp',
    color: '#4a7c59',
  },
  {
    trackId: 'share_mock_korean',
    title: '봄날',
    artists: ['방탄소년단'],
    cover: '/slideshow/m-melody-wallpaper-for-laptop-40d8ee43.webp',
    color: '#d86a8f',
  },
  {
    trackId: 'share_mock_japanese',
    title: '夜に駆ける',
    artists: ['YOASOBI'],
    cover: '/slideshow/m-fantasy-castle-nature-background-24222e7e.webp',
    color: '#3f6fb5',
  },
  {
    trackId: 'share_mock_hindi',
    title: 'तुम ही हो (From "Aashiqui 2")',
    artists: ['अरिजीत सिंह', 'Mithoon'],
    cover: '/slideshow/m-gato-hello-kitty-8b350eaa.webp',
    color: '#b5483a',
  },
  {
    trackId: 'share_mock_arabic',
    title: 'نسم علينا الهوى',
    artists: ['فيروز'],
    cover: '/slideshow/m-childhood-nostalgia-in-crayon-form-featuring-hello-kitty-shin-chan-miffy-rilakkuma-more-86fd66eb.webp',
    color: '#c98a1b',
  },
  {
    trackId: 'share_mock_artists',
    title: 'Everybody Sing (feat. The Whole Street)',
    artists: ['Mina Park', 'Jonas & Lee', 'DJ Marmalade', 'Aarav', 'The Night Bus', 'Zoë Łódź'],
    cover: '/slideshow/m-sanrio-478d531d.webp',
    color: '#7a4fc0',
  },
  { trackId: 'share_mock_emoji', title: 'Good Days ☀️🌼', artists: ['Marigold'], cover: null, color: null },
];

const songs: SharedSong[] = [
  ...tracksFixture.map((track) => ({
    trackId: track.id,
    title: track.name,
    artists: track.artists.map((artist) => artist.name),
    cover: track.album.images[0]?.url ?? null,
    color: null,
  })),
  ...HARD_SONGS,
];

const colors = new Map<string, Promise<string | null>>();

function colorOf(cover: string): Promise<string | null> {
  const known = colors.get(cover) ?? loadCover(cover).then(coverColor);
  colors.set(cover, known);
  return known;
}

export const isMockTrack = (trackId: unknown): trackId is string => songs.some((song) => song.trackId === trackId);

/** In mock mode there is no store: the id in a link always finds the same test song. */
export async function mockSharedSong(id: string): Promise<SharedSong | null> {
  const song = songs.find((candidate) => shareIdFor(candidate.trackId) === id);
  if (!song) return null;
  return { ...song, color: song.color ?? (song.cover ? await colorOf(song.cover) : null) };
}
