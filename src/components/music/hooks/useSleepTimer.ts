import { useEffect } from 'react';
import { useSleepTimerStore } from '@/store/sleepTimerStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { pauseGlobal } from '../playback/globalPlaybackActions';
import { subscribeToClockJumps } from '../playback/playbackClock';

const CHECK_EVERY_MS = 500;
/** Before the end of the song, so the next one never starts. A hidden page checks only once a second. */
const SONG_END_MS = 1500;

/** Pauses the music when the sleep timer is up. */
export function useSleepTimer(getPositionMs: () => number): void {
  const timer = useSleepTimerStore((s) => s.timer);

  useEffect(() => {
    if (!timer) return;
    const check = () => {
      if (useSleepTimerStore.getState().timer !== timer) return;
      const { duration, isPaused } = useSpotifyPlayerStore.getState();
      const isUp =
        timer.kind === 'time'
          ? Date.now() >= timer.endsAt
          : !isPaused && duration > 0 && duration - getPositionMs() <= SONG_END_MS;
      if (!isUp) return;
      useSleepTimerStore.getState().setTimer(null);
      if (isPaused) return;
      void pauseGlobal();
      useToastStore.getState().showToast({ message: 'Sleep timer paused the music' });
    };
    const id = setInterval(check, CHECK_EVERY_MS);
    // A jump to the very end leaves no time for the next check. The delay lets a new song set its length first.
    const stopListening = subscribeToClockJumps(() => setTimeout(check, 0));
    return () => {
      clearInterval(id);
      stopListening();
    };
  }, [timer, getPositionMs]);
}
