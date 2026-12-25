import { useEffect } from 'react';
import { useSleepTimerStore } from '@/store/sleepTimerStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { pauseGlobal } from '../playback/globalPlaybackActions';
import { subscribeToClockJumps } from '../playback/playbackClock';

const CHECK_EVERY_MS = 500;
/** With the screen off the timer sleeps until the end. It looks again after this long, because a phone that slept can be late. */
const LONG_CHECK_MS = 30_000;
/** Before the end of the song, so the next one never starts. A hidden page gets its timers up to a second late. */
const SONG_END_MS = 1500;

/** Pauses the music when the sleep timer is up. */
export function useSleepTimer(getPositionMs: () => number): void {
  const timer = useSleepTimerStore((s) => s.timer);

  useEffect(() => {
    if (!timer) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(id);
      if (useSleepTimerStore.getState().timer !== timer) return;
      const { duration, isPaused } = useSpotifyPlayerStore.getState();
      let leftMs: number;
      if (timer.kind === 'time') leftMs = timer.endsAt - Date.now();
      else if (!isPaused && duration > 0) leftMs = duration - getPositionMs() - SONG_END_MS;
      else return; // The song stands still. Its next start wakes this.
      if (leftMs > 0) {
        const longest = document.hidden || timer.kind === 'time' ? LONG_CHECK_MS : CHECK_EVERY_MS;
        id = setTimeout(check, Math.min(leftMs, longest));
        return;
      }
      useSleepTimerStore.getState().setTimer(null);
      if (isPaused) return;
      void pauseGlobal();
      useToastStore.getState().showToast({ message: 'Sleep timer paused the music' });
    };
    // A jump, a pause, a start or a new length moves the end of the song. The delay lets a new song set its length first.
    const checkSoon = () => {
      clearTimeout(id);
      id = setTimeout(check, 0);
    };
    checkSoon();
    const stopClock = subscribeToClockJumps(checkSoon);
    const stopStore = useSpotifyPlayerStore.subscribe((now, before) => {
      if (now.isPaused !== before.isPaused || now.duration !== before.duration) checkSoon();
    });
    document.addEventListener('visibilitychange', checkSoon);
    return () => {
      clearTimeout(id);
      stopClock();
      stopStore();
      document.removeEventListener('visibilitychange', checkSoon);
    };
  }, [timer, getPositionMs]);
}
