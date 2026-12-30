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
 * The longest wait for the film. After it the small sticker dances in its place. The film is 7 MB and loads when
 * the app opens. On a slow network it can still be on its way at her tap: it then begins at the place of the song.
 */
const FILM_WAIT_MS = 6_000;
/**
 * The song says within two seconds whether it sounds, and a song that loads gets 3 s more: her first picture
 * waits for it on the stage. Should it never answer, the dance goes without it.
 */
const SONG_WAIT_MS = 5_200;
/** Whatever happens, the stage closes after this time: she cannot close it by hand on a phone. */
const LAST_END_MS = DANCE_MS + 8_000;
/**
 * A running film takes about this long to go on after a jump to another place: it starts again from the last full
 * picture, and the film has one every half second. The first films had a full picture only every 8 s: they needed
 * 90 ms and more, and with 90 ms this film lands 80 ms ahead of the song. What a jump leaves, the glide takes away.
 */
export const JUMP_MS = 40;
/**
 * The film is this far ahead of the true place of the song. A minus: it is behind it.
 *
 * Vipin set it by ear on 30 Dec 2026 ("the animation is slightly behind than the music. So can you just move it by
 * 0.2 seconds?"). With those 0.2 s the film ran 80 ms behind the sound that left his PC, in three measured runs, and
 * he called that in sync. The clock of the song was 0.23 s late then (see `listenToPlayer` in newYearSong.ts): the
 * 0.2 s made up for that. With the true clock the same picture needs this number. From one start to the next the
 * sound itself comes up to 40 ms sooner or later than the player reports: nothing in the page can see that.
 *
 * His loudspeaker is a Bluetooth one, and such a loudspeaker plays late. A phone that plays by itself may need
 * another number. `?beat=100` tries the dance 100 ms later, `?beat=-100` 100 ms earlier.
 */
export const FILM_AHEAD_MS = -70;
/** Nearer to its place than this, the film is on the beat and runs at its own speed. */
export const ON_BEAT_MS = 20;
/** A glide that has begun goes on until the film is this near. */
const GLIDE_TO_MS = 6;
/**
 * Further from its place than this, the film jumps there: the song began after the film, or the phone stood still.
 * A jump is a jerk that the eye sees. So everything nearer is a glide: the film runs a little faster or slower.
 */
export const JUMP_FROM_MS = 350;
/** In a glide the film runs at most this much faster or slower. The eye does not see that in a dance. */
export const GLIDE_MOST = 0.12;
/** A glide takes away the distance in about this time. */
const GLIDE_MS = 600;
/** How often the film looks at the clock of the song. */
const STEER_EVERY_MS = 200;
/** After a jump the film needs a moment before its place can be read again. */
const AFTER_JUMP_MS = 600;
/** When the film asks the player again whether the song still sounds, counted from one look to the next. */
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
    let steer: ReturnType<typeof setInterval> | undefined;
    let hasEnded = false;
    const finish = () => {
      if (isOver || hasEnded) return;
      hasEnded = true;
      onEndRef.current();
    };
    const finishIn = (ms: number) => {
      clearTimeout(end);
      end = setTimeout(finish, ms);
    };
    const video = videoRef.current;
    /** Where the film must be now, in ms, for a song at this place. */
    const filmFor = (song: SongClock) => song() - firstBeatMs() + FILM_AHEAD_MS;

    /**
     * Keeps the film on the beat of the song. The clock of the song gets better while the song runs (the player's
     * first true report comes after a second), a slow phone drops pictures, a weak network stops the song for a
     * moment. A small distance goes away in a glide. Only a large one is a jump.
     */
    const stayOnTheBeat = async (first: SongClock | null) => {
      if (!video) return;
      let song = first;
      let jumpedAt = -Infinity;
      const run = (speed: number) => {
        if (video.playbackRate === speed) return;
        video.playbackRate = speed;
        // The dance ends when the film ends, also when it ran faster or slower for a moment.
        finishIn((DANCE_MS - video.currentTime * 1000) / speed + 200);
      };
      steer = setInterval(() => {
        if (isOver || video.paused || !song || performance.now() - jumpedAt < AFTER_JUMP_MS) return;
        const apart = video.currentTime * 1000 - filmFor(song);
        if (Math.abs(apart) < (video.playbackRate === 1 ? ON_BEAT_MS : GLIDE_TO_MS)) return run(1);
        if (Math.abs(apart) < JUMP_FROM_MS) return run(1 - Math.max(-GLIDE_MOST, Math.min(GLIDE_MOST, apart / GLIDE_MS)));
        const place = (filmFor(song) + JUMP_MS) / 1000;
        if (place <= 0 || place >= DANCE_MS / 1000) return;
        video.playbackRate = 1;
        video.currentTime = place;
        jumpedAt = performance.now();
        finishIn(DANCE_MS - place * 1000 + 200);
      }, STEER_EVERY_MS);
      for (const ms of BEAT_CHECKS_MS) {
        await wait(ms);
        if (isOver || video.paused) return;
        song = await hearNewYearSong();
        if (isOver) return;
        // She stopped the song or chose another one: the film goes on as it is, at its own speed.
        if (!song) run(1);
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
          finishIn(DANCE_MS - place + 200);
          // Also without a song yet: it may start late, and then the dance goes to its beat.
          void stayOnTheBeat(song);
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
     * She leaves the app in the middle of the dance (a call, another app): the dance is over. A phone stops a film
     * that nobody sees. A film that went on later would be off the beat, or a still picture that she cannot close.
     */
    document.addEventListener('visibilitychange', finish);
    finishIn(LAST_END_MS);
    void dance();
    return () => {
      isOver = true;
      clearTimeout(end);
      clearInterval(steer);
      document.removeEventListener('visibilitychange', finish);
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
