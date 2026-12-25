import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { getSharedSong } from '@/app/api/share/store';
import { SharedSongPage } from '@/components/share/SharedSongPage';
import { siteOrigin } from '@/components/share/siteOrigin';
import { generatePalette } from '@/lib/palette';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const song = await getSharedSong(id);
  if (!song) return { title: "This song link doesn't exist | punkrose" };

  const title = song.artists.length ? `${song.title} by ${song.artists.join(', ')}` : song.title;
  const description = 'Someone picked this song for you on punkrose. Listen on Spotify.';
  return {
    metadataBase: await siteOrigin(),
    title: `${title} | punkrose`,
    description,
    // The page is for the friend who got the link, not for search engines. Chat apps still read the card.
    robots: { index: false },
    openGraph: { type: 'music.song', siteName: 'punkrose', title, description, url: `/s/${id}` },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const song = await getSharedSong((await params).id);
  return song ? { themeColor: generatePalette(song.color ?? undefined).muted } : {};
}

export default async function Page({ params }: Props) {
  const song = await getSharedSong((await params).id);
  if (!song) notFound();
  return <SharedSongPage song={song} palette={generatePalette(song.color ?? undefined)} />;
}
