/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useRef, useState } from 'react';
import { useKeepScreenOn } from '@/hooks/useKeepScreenOn';
import { FriendSticker } from './FriendSticker';
import { FRIEND_DANCE_FIRST, loadFriendDance } from './newYearFriend';
import { cancelNewYearSong, firstBeatMs, hearNewYearSong, startNewYearSong, type SongClock } from './newYearSong';

/** The length of the dance in the film: 64 beats of the song, 480 ms each. */
export const DANCE_MS = 30_720;
/** The small sticker dances the first, short dance of 30 beats. `season.css` has the same length. */
const STICKER_DANCE_MS = 14_400;
/**
 * The longest wait for the film. After it the small sticker dances in its place. The film is 3.3 MB and loads when
 * the app opens. On a slow network it can still be on its way at her tap: it then begins at the place of the song.
 */
const FILM_WAIT_MS = 6_000;
/** The song says within two seconds whether it sounds. Should it never answer, the dance goes without it. */
const SONG_WAIT_MS = 3_600;
/** Whatever happens, the stage closes after this time: she cannot close it by hand on a phone. */
const LAST_END_MS = DANCE_MS + 8_000;
/** A running film takes about this long to go on after a jump to another place. Measured again after each jump. */
const JUMP_MS = 90;
/** Further from the song than this, the eye sees it: the film jumps back onto the beat. */
const OFF_BEAT_MS = 70;
/** When the film looks at the song again, counted from one look to the next. */
const BEAT_CHECKS_MS = [900, 2_000, 4_000, 8_000, 8_000];

const wait = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/**
 * The friend alone on the whole screen: her dance as a film, with its song when the music can start by itself.
 * The film starts on the beat of the song. When the film cannot play (no network at all, or a phone that saves
 * power and lets no film start by itself), her small sticker dances its own, shorter dance, large.
 */
export function FriendDance({ onEnd }: { onEnd: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Nobody touches the screen for half a minute: without this a phone dims and locks it before the dance ends.
  useKeepScreenOn(true);
  const [isSticker, setIsSticker] = useState(false);
  const [height] = useState(() => Math.round(Math.min(window.innerHeight * 0.52, window.innerWidth * 1.05, 520)));
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    let isOver = false;
    let end: ReturnType<typeof setTimeout> | undefined;
    const finish = () => !isOver && onEndRef.current();
    const finishIn = (ms: number) => {
      clearTimeout(end);
      end = setTimeout(finish, ms);
    };
    const video = videoRef.current;
    let hasBegun = false;
    /** Where the film must be now, in ms, for a song at this place. */
    const filmFor = (song: SongClock) => song() - firstBeatMs();

    /**
     * Asks the player again a few times and moves the film when it has left the beat: a slow phone, a weak
     * network, or a song that began after the film.
     */
    const stayOnTheBeat = async () => {
      let jumpMs = JUMP_MS;
      let hasJumped = false;
      for (const ms of BEAT_CHECKS_MS) {
        await wait(ms);
        if (isOver || !video || video.paused) return;
        const song = await hearNewYearSong();
        if (isOver) return;
        // She stopped the song or chose another one: the film goes on as it is.
        if (!song) continue;
        const apart = video.currentTime * 1000 - filmFor(song);
        if (Math.abs(apart) < OFF_BEAT_MS) continue;
        // Still off after a jump: this phone needs more (or less) time for a jump than the last one allowed.
        if (hasJumped) jumpMs = Math.min(600, Math.max(0, jumpMs - apart));
        const place = (filmFor(song) + jumpMs) / 1000;
        if (place <= 0 || place >= DANCE_MS / 1000) continue;
        video.currentTime = place;
        hasJumped = true;
        finishIn(DANCE_MS - place * 1000 + 200);
      }
    };

    const dance = async () => {
      // The film and the song get ready at the same time. Her first picture stands on the stage meanwhile.
      const film = Promise.race([loadFriendDance(), wait(FILM_WAIT_MS)]).then((url) => {
        if (url && video && !isOver) video.src = url;
        return url;
      });
      const [url, song] = await Promise.all([film, Promise.race([startNewYearSong(), wait(SONG_WAIT_MS)])]);
      if (isOver) return;
      // The film is as far as the song: beat on beat. Before the first beat it waits.
      if (song && filmFor(song) < 0) await wait(-filmFor(song));
      if (isOver) return;
      if (url && video) {
        try {
          const place = song ? Math.max(0, filmFor(song)) : 0;
          if (place > 0) video.currentTime = place / 1000;
          // A phone that saves power refuses here. A film that never starts counts as refused too.
          await Promise.race([video.play(), wait(1_500).then(() => Promise.reject(new Error('the film did not start')))]);
          if (isOver) return;
          hasBegun = true;
          finishIn(DANCE_MS - place + 200);
          // Also without a song yet: it may start late, and then the dance goes to its beat.
          void stayOnTheBeat();
          return;
        } catch {
          // No film on this phone now: the sticker dances.
        }
      }
      if (isOver) return;
      setIsSticker(true);
      finishIn(STICKER_DANCE_MS + 200);
    };
    /**
     * She left the app for a moment (a call, another app), and the phone stopped the film. Back in the app the film
     * goes on: at the place of the song, or where it stopped when the song is silent. A film that cannot go on ends
     * the stage: no still picture stays that she cannot close.
     */
    const comeBack = async () => {
      if (document.visibilityState !== 'visible' || isOver || !hasBegun || !video?.paused) return;
      const song = await hearNewYearSong();
      if (isOver || !video.paused) return;
      const place = Math.max(0, song ? filmFor(song) : video.currentTime * 1000);
      if (place >= DANCE_MS) return void finish();
      try {
        if (song) video.currentTime = place / 1000;
        await video.play();
      } catch {
        return void finish();
      }
      if (!isOver) finishIn(DANCE_MS - place + 200);
    };
    document.addEventListener('visibilitychange', comeBack);
    finishIn(LAST_END_MS);
    void dance();
    return () => {
      isOver = true;
      clearTimeout(end);
      document.removeEventListener('visibilitychange', comeBack);
      // The show is closed before the song sounds: its start is taken back.
      cancelNewYearSong();
    };
  }, []);

  return (
    <span className="mw-dance" data-testid="friend-dance" aria-hidden="true">
      {isSticker ? (
        <FriendSticker height={height} className="mw-dance-sticker" />
      ) : (
        <>
          {/* The first picture of the film stands there while the film and the song get ready. */}
          <img src={FRIEND_DANCE_FIRST} alt="" draggable={false} className="mw-dance-film" />
          <video ref={videoRef} muted playsInline preload="auto" disablePictureInPicture className="mw-dance-film" />
        </>
      )}
    </span>
  );
}
