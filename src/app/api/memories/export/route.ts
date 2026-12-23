import { NextResponse } from 'next/server';
import type { MemoryEntry } from '@/db';
import { GET as listMemories } from '../route';

/**
 * GET /api/memories/export: all memories of the listener, as a file to keep.
 * The list has the shape that POST /api/memories/import takes, so the file can also put them back.
 */
export async function GET() {
  const answer = await listMemories();
  if (!answer.ok) return answer;

  const rows: MemoryEntry[] = await answer.json();
  const copy = rows.map(({ entityType, spotifyUri, note, category, dateLabel, createdAt }) => ({
    entityType,
    spotifyUri,
    note,
    category,
    dateLabel,
    createdAt,
  }));
  return new NextResponse(JSON.stringify(copy, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="memories-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
