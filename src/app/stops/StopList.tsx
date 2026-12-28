"use client";

import { useSyncExternalStore } from 'react';
import { readStops, type StopNote } from '@/components/music/playback/stopLog';

const WORDS: Record<StopNote['kind'], string> = {
  paused: 'Paused, but not with the button here, and the network was fine. A call, another app with sound, or Pause on another device.',
  'other device': 'Another device or the Spotify app took the song.',
  silent: 'The sound ended because of the network.',
  'goes on': 'punkrose started the song again.',
  'line cut': 'The connection to Spotify was cut. The song can play on from what is loaded.',
  'line back': 'The connection to Spotify is back.',
};

const noChange = () => () => {};
const placeInSong = (second: number) => `${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`;

/** Plain on purpose: it is for finding a fault, and no other page links to it. */
export function StopList() {
  const saved = useSyncExternalStore(noChange, () => JSON.stringify(readStops()), () => null);
  const notes: StopNote[] = saved ? JSON.parse(saved) : [];
  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-[var(--color-bg)] px-4 py-8 text-[var(--color-dark)]">
      <h1 className="font-pixel text-heading font-bold">Why the music stopped</h1>
      <p className="mt-2 text-body">The newest is on top. These notes stay on this phone.</p>
      {saved !== null && notes.length === 0 && <p className="mt-6 text-body">No stops yet.</p>}
      <ol className="mt-6 flex flex-col gap-4">
        {[...notes].reverse().map((note, index) => (
          <li key={`${note.at} ${index}`} className="mw-paper-note rounded-2xl p-4">
            <p className="text-body font-bold">
              {new Date(note.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              {note.second !== undefined && `, at ${placeInSong(note.second)} of the song`}
            </p>
            <p className="mt-1 text-body">{WORDS[note.kind]}</p>
            <p className="mt-1 text-caption">
              {note.isHidden ? 'Page in the background' : 'Page on screen'}, network {note.isOnline ? 'on' : 'off'}
            </p>
          </li>
        ))}
      </ol>
    </main>
  );
}
