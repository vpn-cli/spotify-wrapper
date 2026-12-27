import type { SharedSong } from '@/app/api/share/sharedSong';
import { getSharedSong } from '@/app/api/share/store';
import { CARD } from '@/components/share/cardBackdrop';
import { renderCard, type RenderedCard } from '@/components/share/renderCard';

export const alt = 'A record player with the cover of the song on the record, its title and its artist';
export const size = CARD;
export const contentType = 'image/jpeg';

const DAY = 24 * 60 * 60;
const RECENT_CARDS = 20;

/** The last cards that this server drew. Chat apps often ask for a new card several times at once. */
const recent = new Map<string, Promise<RenderedCard>>();

function cardFor(song: SharedSong): Promise<RenderedCard> {
  const key = `${song.trackId} ${song.color}`;
  const known = recent.get(key);
  if (known) return known;
  const card = renderCard(song);
  recent.set(key, card);
  if (recent.size > RECENT_CARDS) recent.delete(recent.keys().next().value!);
  // A card with a missing part, or no card at all, gets a new try the next time.
  card.then(({ isComplete }) => isComplete || recent.delete(key), () => recent.delete(key));
  return card;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const song = await getSharedSong(id).catch(() => undefined);
  if (song === undefined) return new Response(null, { status: 503, headers: { 'Retry-After': '30' } });
  if (song === null) return new Response(null, { status: 404 });

  const card = await cardFor(song);
  return new Response(card.body, {
    headers: {
      'Content-Type': card.type,
      // A card that missed a part is made again after some minutes.
      'Cache-Control': card.isComplete
        ? `public, max-age=${DAY}, s-maxage=${30 * DAY}, stale-while-revalidate=${DAY}`
        : 'public, max-age=60, s-maxage=300',
    },
  });
}
