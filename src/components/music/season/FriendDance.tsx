/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useRef, useState } from 'react';
import { useKeepScreenOn } from '@/hooks/useKeepScreenOn';
import { lastStepOnScreen, loadLastStep, type Box } from './FriendLanding';
import { FriendSticker } from './FriendSticker';
import { FRIEND_DANCE_FIRST, loadFriendDance, loadFriendWarmUp } from './newYearFriend';
import { cancelNewYearSong, firstBeatMs, hearNewYearSong, startNewYearSong, trueNewYearSong, type SongClock } from './newYearSong';

/** The length of the dance in the film: 64 beats of the song, 480 ms each. */
export const DANCE_MS = 30_720;
/** The small sticker dances the first, short dance of 30 beats. `season.css` has the same length. */
const STICKER_DANCE_MS = 14_400;
/**
 * The longest wait for the film. After it the small sticker dances in its place. The film is 7 MB and loads when
 * the app opens. On a slow network it can still be on its way at her tap: it then begins at the place of the song.
 *
 * The film and her warm-up are 8 MB together, and a phone that opens the app for the first time after a new film
 * has none of it. At 4 Mbit a second that takes 16 s. With 6 s here she got the small sticker in place of the
 * film on such a network (found in review, 31 Dec 2026). A dance that comes in 12 s into the song still has 18 s.
 */
const FILM_WAIT_MS = 12_000;
/**
 * The longest wait for the answer of the song. `startNewYearSong` answers by itself: it looks at Spotify first
 * when another device is known (1.2 s at most) and asks for the song (0.8 s at most), then the song says within
 * 2 s whether it sounds, and a song that loads gets 3 s more. Her first picture and her warm-up are on the stage
 * meanwhile. This wait is only for a start that never answers: then the dance goes without the song.
 *
 * It was 5.2 s, counted from her tap. A song that got ready in the last of its 5 s after a look at Spotify came
 * after that: the film had begun without it, and jumped back to it (found in review, 31 Dec 2026).
 */
const SONG_WAIT_MS = 7_700;
/**
 * The longest wait for the player's first true report, after it has said that the song runs. The report comes about
 * a second into the song. Measured: 0.6 to 2.2 s after "the song runs".
 */
const TRUE_PLACE_WAIT_MS = 2_600;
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
 * Measured in Vipin's own recording of the dance with its sound (30 Dec 2026), and it is the number he had found
 * by eye and ear before: "320 milliseconds earlier dance seemed to be the accurate and the right fit" (the number
 * was -70 then). The low drum of the song does not fall on 46.5 s, where the dance begins: by the player's clock it
 * falls 202 ms before that place, and then every 480 ms. So:
 * - 202 ms put each pose of the film on a drum, and 48 ms more let it land just before the drum, which the eye
 *   takes for "on the beat" (in the recording her poses landed 48 and 90 ms before the drum).
 * - With this number her beat 4, 12, 20, ... falls where a new line of the song begins (48.2 s, 52.1 s, ...), and
 *   the dance changes its move there. 480 ms more or less look on the beat too, with the moves one beat off the
 *   lines. 240 ms more or less is the worst place: every pose between two drums.
 *
 * The sound left his laptop through its own loudspeakers, not through a Bluetooth loudspeaker, which plays late: a
 * phone that plays by itself is like that. From one start to the next the sound itself comes up to 40 ms sooner or
 * later than the player reports: nothing in the page can see that.
 *
 * `?beat=100` tries the dance 100 ms later, `?beat=-100` 100 ms earlier.
 */
export const FILM_AHEAD_MS = 250;
/** One beat of the song, and of the film. */
const BEAT_MS = 480;
/**
 * The dance comes in with one cut, on a beat: on beat 4 of the film, where the first new line of the song begins
 * after the start, or on the next beat when the film is ready later than that. Before, it faded in as soon as it
 * ran, in the middle of a move: for a moment two of her stood on the stage, and her pose changed out of nowhere
 * (Vipin's recording of 30 Dec 2026).
 */
const COME_IN_BEAT = 4;
/**
 * The cut is asked for this long before the pose of that beat has landed. The page needs about 50 ms to show it
 * (measured: 40 to 60 ms), and the drum comes 48 ms after the pose: so the cut is seen with the drum.
 */
const COME_IN_EARLY_MS = 20;
/** The film runs at least this long before the cut, so that it runs for sure when it is seen. */
const COME_IN_LEAST_MS = 120;
/** Where the film is (ms) when the dance comes in, for a film that started at `place`. */
export const comeInPlace = (place: number) =>
  Math.max(COME_IN_BEAT, Math.ceil((place + COME_IN_LEAST_MS) / BEAT_MS)) * BEAT_MS - COME_IN_EARLY_MS;
/**
 * Just before the cut the picture of her small moves goes back a little, for this long: she winds up there, and
 * the dance then comes towards the viewer from further away. That ties the cut to what was before it (Vipin, 30 Dec
 * 2026: "in the start it looks slightly disconnected").
 */
const PULL_BACK_MS = 220;
/**
 * Her warm-up ends in her start pose: knees bent, fists up. The film of the dance stands in the same pose from its
 * beat 3 to its beat 3.5, then goes into a short crouch, and she springs into the dance on beat 4. So the film of
 * the dance takes over from the warm-up while both show the same picture, and the eye sees no change: the crouch
 * and the spring tie the warm-up to the dance. The push and the light come on beat 4, as with the cut. Vipin,
 * 30 Dec 2026: "there should also be a transition from the warming up to the specific dance".
 *
 * Both films must show that pose at the same time. The take-over is asked for until beat 3.4: the page needs
 * about 50 ms to show it, and at beat 3.55 she is half way down in her crouch (measured in the two films). When
 * the film of the dance is ready later than that (a slow phone), or the warm-up still stretches (the song came
 * very fast), the dance comes in with the cut on the beat.
 */
const START_POSE_FROM_MS = 3 * BEAT_MS + 10;
const START_POSE_UNTIL_MS = 3.4 * BEAT_MS;
/** The warm-up film shows the start pose from here on (measured on the film: from 1.07 s on). */
const WARM_UP_SET_MS = 1_100;
/**
 * She stands still on her stage while the song gets ready, and her warm-up begins when the song comes in. Vipin,
 * 31 Dec 2026: "for a brief moment, when the song is getting loaded, she would not do anything, and then when the
 * song gets loaded, then she would like start the warm up and then the beats followed by her dance steps". Before,
 * she warmed up from her tap on, for the 1.3 s in which no song sounded yet.
 *
 * The player says that the song runs 0.35 to 0.85 s before its sound comes (ten starts, 30 Dec 2026), and nobody
 * can tell how long it is this time. With this wait after the player's word her warm-up begins with the first
 * sound, or up to half a second before it. A longer wait would leave the warm-up too little time: the film of the
 * dance takes over 1.3 s into the song, and she must be in her start pose then.
 */
const WARM_UP_AFTER_MS = 300;
/** She does not stand still for longer than this after her tap, whatever the song does. */
const WARM_UP_LATEST_MS = 2_500;
/** The film of the dance runs this long before it is shown: then its picture is the one of its place for sure. */
const TAKE_OVER_AFTER_MS = 30;
/** The last beat before her big jump: she is down in a crouch. On the two beats after it she is in the air. */
const JUMP_BEAT = 57;
/** Where she stands again after her big jump. */
const LAND_BEAT = 60;
/**
 * The next push of the dance after `place` (ms of the film): where the film is then, and whether the song claps
 * there. Null when no more comes.
 *
 * Each beat of the song has its low drum, and the dance comes a little towards the viewer on it. Every second
 * beat, 960 ms apart, has the clap as well: on beat 1, 3, 5, ... of the film (measured in two recorded runs on
 * 30 Dec 2026: the high part of the sound is half again as strong on these beats as on the others). There the push
 * is the large one, and the stage lights up. The beat between two claps gets half the push and a faint light:
 * with the same strength on every beat no beat would stand out, and the stage would flash twice a second.
 * No push while she is in the air for her big jump. The last one, a large one, is where she lands.
 *
 * Vipin, 30 Dec 2026: "the zoom in explosion effect is nice and i want it to be in the rest of the dance too". It
 * then came on each new line of the song, every 3.84 s. He wrote: "the beat drop comes every like 0.9 to 1 second
 * or so [...] have the zoom effect into that particular 0.9 or 1 second, whatever the beat drop is or the claps is",
 * and after that: "Can we double the frequency of it? [...] but in a synced manner".
 */
export const nextPush = (place: number): { place: number; isClap: boolean } | null => {
  const next = Math.floor((place + COME_IN_EARLY_MS) / BEAT_MS) + 1;
  if (next > LAND_BEAT) return null;
  const beat = next > JUMP_BEAT ? LAND_BEAT : next;
  return { place: beat * BEAT_MS - COME_IN_EARLY_MS, isClap: beat % 2 === 1 || beat === LAND_BEAT };
};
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
/**
 * A slow phone needs longer than `JUMP_MS` to go on after a jump, and the film is then behind its place by that
 * time. What a jump has left goes away in a glide, for this long at most, and brings no second jump: with a jump
 * that takes 0.4 s or more, each jump brought the next one, every 0.8 s until the end of the dance (found in
 * review, 31 Dec 2026). The film learns the time from its jump, and the next jump goes that much further.
 *
 * It learns in both directions. A phone that stood still just after a jump looks like a slow jump: the next jump
 * then lands ahead of its place, the time goes down again, and that distance glides away too.
 */
const NO_SECOND_JUMP_MS = 3_000;
/** No phone needs longer than this for a jump. A film that is further from its place was moved by something else. */
const JUMP_MOST_MS = 1_500;
/** When the film asks the player again whether the song still sounds, counted from one look to the next. */
const BEAT_CHECKS_MS = [900, 2_000, 4_000, 8_000, 8_000];

const wait = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/**
 * The friend alone on the whole screen: her dance as a film, with its song when the music can start by itself.
 * The film starts on the beat of the song. She stands still until the song comes in, a good second after her
 * tap. Then a short film plays in which she warms up: a stretch, then her start pose. From that pose the film of
 * the dance takes over,
 * she goes into a short crouch and springs into the dance on a beat of the song (or the dance comes in with one
 * cut on a beat, when the two films do not meet in that pose). When the film cannot play (no network at all,
 * or a phone that saves power and lets no film start by itself), her small sticker dances its own, shorter dance,
 * large.
 */
export function FriendDance({ onEnd }: { onEnd: (lastStep?: Box | null, wasCut?: boolean, ranMs?: number) => void }) {
  const stageRef = useRef<HTMLSpanElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const warmRef = useRef<HTMLVideoElement>(null);
  // Nobody touches the screen for half a minute: without this a phone dims and locks it before the dance ends.
  useKeepScreenOn(true);
  const [isSticker, setIsSticker] = useState(false);
  const [isWarm, setIsWarm] = useState(true);
  // The picture of her small moves goes back a little just before the dance comes in.
  const [isPulled, setIsPulled] = useState(false);
  // The pushes of the dance so far: one when it comes in, then one on each beat of the song. A soft one is between two claps.
  const [push, setPush] = useState({ count: 0, isSoft: false });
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
    /** Her stage came with her tap, at this moment. */
    const beganAt = performance.now();
    /**
     * Where her last step is on the screen: the place of the last pose of her sticker, laid over her. From there
     * she can go into her sticker on a card. Null when the dance did not reach its end, or when nobody sees it.
     */
    const lastStep = (): Box | null => {
      if (document.visibilityState === 'hidden') return null;
      // The small sticker danced, large: it stands in its last pose.
      const sticker = stageRef.current?.querySelector('.mw-pal');
      if (sticker) {
        const { left, top, width, height } = sticker.getBoundingClientRect();
        return width > 0 && height > 0 ? { left, top, width, height } : null;
      }
      const film = videoRef.current;
      if (!film || !film.videoWidth || !film.videoHeight || film.currentTime * 1000 < DANCE_MS - 400) return null;
      // The film fills the stage of a phone, and a wide screen shows the whole film in the middle.
      const { left, top, width, height } = film.getBoundingClientRect();
      return lastStepOnScreen({ left, top, width, height }, film.videoWidth, film.videoHeight, getComputedStyle(film).objectFit === 'contain');
    };
    loadLastStep();
    /** `wasCut`: she left the app before the end of her dance. */
    const finish = (wasCut = false) => {
      if (isOver || hasEnded) return;
      hasEnded = true;
      let step: Box | null = null;
      try {
        step = lastStep();
      } catch {
        // Without a place the show closes as it did before.
      }
      onEndRef.current(wasCut ? null : step, wasCut, performance.now() - beganAt);
    };
    const leave = () => finish(true);
    const finishIn = (ms: number) => {
      clearTimeout(end);
      end = setTimeout(() => finish(), ms);
    };
    const video = videoRef.current;
    const warm = warmRef.current;
    let hasWarmBegun = false;
    let isWarmOver = false;
    /** The dance comes in, or the sticker dances: her small moves before the dance go, in one cut. */
    const endWarmUp = (withFilm = false) => {
      if (isOver) return;
      if (withFilm) setPush((now) => (now.count ? now : { count: 1, isSoft: false }));
      if (isWarmOver) return;
      isWarmOver = true;
      setIsWarm(false);
      if (hasWarmBegun) warm?.pause();
    };
    /**
     * Her warm-up. It waits at its first picture, the picture that stands on the stage, for `moment`: the song
     * comes in (see `WARM_UP_AFTER_MS`). A film that arrives after that moment begins at once.
     */
    const warmUp = async (moment: Promise<unknown>) => {
      const url = await loadFriendWarmUp();
      if (!url || !warm || isOver || isWarmOver) return;
      warm.src = url;
      await moment;
      if (isOver || isWarmOver) return;
      hasWarmBegun = true;
      try {
        await warm.play();
      } catch {
        // A phone that saves power lets no film start: her first picture stands there.
        endWarmUp();
      }
    };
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
      /** How long this phone needs to go on after a jump, and whether the last jump still has to tell it. */
      let jumpMs = JUMP_MS;
      let isJumpNew = false;
      /** The last jump left the film beside its place: that goes away in a glide. */
      let glidesAfterJump = false;
      const run = (speed: number) => {
        if (video.playbackRate === speed) return;
        video.playbackRate = speed;
        // The dance ends when the film ends, also when it ran faster or slower for a moment.
        finishIn((DANCE_MS - video.currentTime * 1000) / speed + 200);
      };
      steer = setInterval(() => {
        if (isOver || video.paused || !song || performance.now() - jumpedAt < AFTER_JUMP_MS) return;
        const apart = video.currentTime * 1000 - filmFor(song);
        // The first look after a jump: what the film is behind, the jump took longer than it was given. What it is
        // ahead, the jump was given too long.
        if (isJumpNew && Math.abs(apart) > ON_BEAT_MS && Math.abs(apart) < JUMP_MOST_MS) {
          jumpMs = Math.max(0, Math.min(JUMP_MOST_MS, jumpMs - apart));
          glidesAfterJump = true;
        }
        isJumpNew = false;
        if (performance.now() - jumpedAt >= NO_SECOND_JUMP_MS) glidesAfterJump = false;
        if (Math.abs(apart) < (video.playbackRate === 1 ? ON_BEAT_MS : GLIDE_TO_MS)) {
          glidesAfterJump = false;
          return run(1);
        }
        if (Math.abs(apart) < JUMP_FROM_MS || (glidesAfterJump && Math.abs(apart) < JUMP_MOST_MS)) return run(1 - Math.max(-GLIDE_MOST, Math.min(GLIDE_MOST, apart / GLIDE_MS)));
        const place = (filmFor(song) + jumpMs) / 1000;
        if (place <= 0 || place >= DANCE_MS / 1000) return;
        video.playbackRate = 1;
        video.currentTime = place;
        jumpedAt = performance.now();
        isJumpNew = true;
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

    /** The dance comes a little towards the viewer on each beat of the song, and the stage lights up on each clap. */
    const pushOnTheBeats = async () => {
      if (!video) return;
      let last = video.currentTime * 1000;
      for (;;) {
        const next = nextPush(Math.max(last, video.currentTime * 1000));
        if (!next) return;
        while (!isOver && !video.paused && video.currentTime * 1000 < next.place) {
          await wait(Math.max(4, Math.min(200, next.place - video.currentTime * 1000)));
        }
        if (isOver || video.paused) return;
        last = next.place;
        // A film that jumped far over the beat (the phone stood still) gets no late push.
        if (video.currentTime * 1000 - next.place < 150) setPush((now) => ({ count: now.count + 1, isSoft: !next.isClap }));
      }
    };

    const dance = async (songOnItsWay: Promise<SongClock | null>) => {
      // The film and the song get ready at the same time. Her first picture stands on the stage meanwhile.
      const film = Promise.race([loadFriendDance(), wait(FILM_WAIT_MS)]).then((url) => {
        if (url && video && !isOver) video.src = url;
        return url;
      });
      const [url, song] = await Promise.all([film, songOnItsWay]);
      if (isOver) return;
      // The player's "the song runs" is early by up to a second, and nobody can tell by how much. So the film of
      // the dance waits for the first true report, and begins on the beat at once. Her small moves go on until then.
      if (song) await trueNewYearSong(TRUE_PLACE_WAIT_MS);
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
          if (song) {
            // The film runs under her small moves until its beat comes. A film that stands still is not waited for.
            const cut = comeInPlace(place);
            const latest = Date.now() + cut - place + 600;
            let hasTakenOver = false;
            while (!isOver && !video.paused && Date.now() < latest && video.currentTime * 1000 < cut) {
              const now = video.currentTime * 1000;
              const left = cut - now;
              // Both films show her start pose: the film of the dance takes over, and nothing is seen of it.
              // From there she goes into her crouch and springs into the dance on the beat.
              if (
                !hasTakenOver &&
                !isWarmOver &&
                hasWarmBegun &&
                cut === COME_IN_BEAT * BEAT_MS - COME_IN_EARLY_MS &&
                now >= Math.max(START_POSE_FROM_MS, place + TAKE_OVER_AFTER_MS) &&
                now <= START_POSE_UNTIL_MS &&
                (warm?.currentTime ?? 0) * 1000 >= WARM_UP_SET_MS
              ) {
                hasTakenOver = true;
                endWarmUp();
              }
              if (hasTakenOver) {
                await wait(Math.max(4, Math.min(50, left)));
                continue;
              }
              if (left <= PULL_BACK_MS) setIsPulled(true);
              await wait(Math.max(4, Math.min(16, left > PULL_BACK_MS ? left - PULL_BACK_MS : left)));
            }
            if (isOver) return;
          }
          endWarmUp(true);
          void pushOnTheBeats();
          return;
        } catch {
          // No film on this phone now: the sticker dances.
        }
      }
      if (isOver) return;
      endWarmUp();
      setIsSticker(true);
      finishIn(STICKER_DANCE_MS + 200);
    };
    /**
     * She leaves the app in the middle of the dance (a call, another app): the dance is over. A phone stops a film
     * that nobody sees. A film that went on later would be off the beat, or a still picture that she cannot close.
     */
    document.addEventListener('visibilitychange', leave);
    finishIn(LAST_END_MS);
    const songOnItsWay = Promise.race([startNewYearSong(), wait(SONG_WAIT_MS)]);
    // The song comes in: a moment after the player's word. Without a song that moment is now, and it is never
    // later than `WARM_UP_LATEST_MS` after her tap.
    const songComesIn = songOnItsWay.then((song) => (song ? wait(WARM_UP_AFTER_MS) : null));
    void warmUp(Promise.race([songComesIn, wait(WARM_UP_LATEST_MS)]));
    void dance(songOnItsWay);
    return () => {
      isOver = true;
      clearTimeout(end);
      clearInterval(steer);
      document.removeEventListener('visibilitychange', leave);
      // The show is closed before the song sounds: its start is taken back.
      cancelNewYearSong();
    };
  }, []);

  return (
    <span ref={stageRef} className="mw-dance" data-testid="friend-dance" aria-hidden="true">
      {isSticker ? (
        <FriendSticker height={height} className="mw-dance-sticker" />
      ) : (
        <>
          {/* The first picture of the film stands there while the film and the song get ready. */}
          <img src={FRIEND_DANCE_FIRST} alt="" draggable={false} className="mw-dance-film" />
          {/* "0" and "1" in turn: each new light starts the small push again. */}
          <video ref={videoRef} muted playsInline preload="auto" disablePictureInPicture className="mw-dance-film" data-in={push.count ? String(push.count % 2) : undefined} data-soft={push.isSoft ? '' : undefined} />
          {/* Her small moves before the dance lie over its film, and go when the dance comes in. */}
          <video
            ref={warmRef}
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            className="mw-dance-film mw-dance-warm"
            data-pull={isPulled ? '' : undefined}
            data-off={isWarm ? undefined : ''}
          />
          {/* The stage lights up for a moment on the beat on which the dance comes in, and on each clap of the song. The beat between gets a faint light. */}
          {push.count > 0 && <span key={push.count} className="mw-dance-flash" data-soft={push.isSoft ? '' : undefined} />}
        </>
      )}
    </span>
  );
}
