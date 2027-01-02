import { create } from 'zustand';
import { askWithLogin } from '@/lib/askWithLogin';
import { isFriendPreview } from '@/lib/season';
import { getLastSessionFailureReason } from '@/lib/spotifyClient';
import { loadNewYearSong } from './newYearSong';
import { useSeasonStore } from './seasonStore';

/** A friend in another country, for the small card on this phone. */
export interface FarFriend {
  name: string;
  /** Such as "Japan". */
  place: string;
  /** Such as "Asia/Tokyo". */
  zone: string;
}
/** Without a zone it is the person who holds this phone. */
type NewYearFriend = FarFriend | { name: string };

/** `undefined` until the server has answered. */
export const useNewYearFriend = create<{ friend: NewYearFriend | null | undefined }>(() => ({ friend: undefined }));

/**
 * The sticker of the friend. It shows only where the name of the friend shows. She wears the dress of the film.
 * `bunny-dance.webp` is the sticker in her first clothes: it stays for a phone that still runs an older app.
 */
export const FRIEND_STICKER = '/stickers/friend/bunny-dance-rose.webp';

/**
 * The name for the greeting on this phone, or nothing.
 *
 * The one other person who knows the name gets the plain fireworks, until they press the Fireworks button on Home.
 * From then on, until the app opens new, their phone shows the show as the friend sees it: the greeting, and the
 * dance with its song (Vipin, 2 Jan 2027: "make it availble for me too"). Nothing of it starts there by itself.
 */
export const useOwnName = () => {
  const hasPressed = useSeasonStore((s) => s.show > 0);
  return useNewYearFriend((s) => (s.friend && (!('zone' in s.friend) || isFriendPreview() || hasPressed) ? s.friend.name : null));
};

/** The name and the sticker on the card on Home: the same for the friend and for the other person, from the start. */
export const useCardName = () => useNewYearFriend((s) => s.friend?.name ?? null);

/**
 * The film of her dance on the whole screen, and its first picture. A changed film gets a new name, because a phone
 * keeps the file for a day. `dance.mp4` and `dance-64.mp4` are the earlier films, and `dance-first.webp` is their
 * first picture: they stay for a phone that still runs an older app.
 *
 * The film has 60 pictures a second, and a full picture every half second. The stage moves the film onto the beat of
 * the song (`stayOnTheBeat`): a film can only go on from a full picture, so with one every 8 s it stood still for a
 * quarter of a second at each move. Now it is 30 ms.
 *
 * On its beat 3 she stands in her start pose, the pose in which her warm-up ends. Then she goes into a short
 * crouch and springs into the dance on beat 4: `FriendDance` lets this film take over from the warm-up there.
 */
export const FRIEND_DANCE = '/stickers/friend/dance-rose-6.mp4';
export const FRIEND_DANCE_FIRST = '/stickers/friend/dance-first-rose.webp';
/**
 * Her warm-up before the dance, a film of 7.7 s. She stretches with her arms up and her eyes shut (0.6 s), comes
 * down into her start pose, knees bent and fists up, and looks at you (ready 1.1 s after its start). There she
 * breathes until the film of the dance takes over, in the same pose. Vipin, 30 Dec 2026: "the pre edit section
 * should be as if she's preparing for the nice dance", and: "as if like she's warming up for the dance [...] there
 * should also be a transition from the warming up to the specific dance".
 *
 * It begins when the song comes in, not at her tap: `FriendDance` holds it at its first picture until then (Vipin,
 * 31 Dec 2026: "when the song is getting loaded, she would not do anything"). From there to the take-over she has
 * about 1.4 s, so this cut is in its start pose after 1.1 s. The cut before took 1.8 s, for a warm-up that ran
 * from her tap on.
 *
 * The cuts before had a cheer, a hop and a wave, or a lean in which the dance cut in. She moves evenly and never
 * stands fully still while she warms up: a cut that trembled and stood still between its moves looked like jitter
 * to him.
 */
export const FRIEND_WARM_UP = '/stickers/friend/dance-warm-rose-8.mp4';

/** A film, kept in memory: at midnight it then plays at once, also when the network is gone. Nothing when it did not load. */
function keptFilm(file: string) {
  let film: Promise<string | null> | null = null;
  return {
    load(): Promise<string | null> {
      film ??= fetch(file)
        .then((answer) => (answer.ok ? answer.blob() : null))
        .then((blob) => (blob && blob.size > 0 ? URL.createObjectURL(blob) : null))
        .catch(() => null)
        .then((url) => {
          if (!url) film = null; // the next call tries again
          return url;
        });
      return film;
    },
    forget(): void {
      film = null;
    },
  };
}
const dance = keptFilm(FRIEND_DANCE);
const warmUp = keptFilm(FRIEND_WARM_UP);
export function loadFriendDance(): Promise<string | null> {
  return dance.load();
}
export function loadFriendWarmUp(): Promise<string | null> {
  return warmUp.load();
}
export function _forgetFriendDanceForTesting() {
  dance.forget();
  warmUp.forget();
}

/** The film of her dance, her warm-up and the song. What is here already does not load again. */
export function loadFriendShow(): void {
  void loadFriendDance();
  void loadFriendWarmUp();
  void loadNewYearSong();
}

const RETRY_MS = 60_000;

/** Only an answer of the right shape gives a name. Anything else is "nobody", so a wrong answer cannot break the page. */
function friendFrom(answer: unknown): NewYearFriend | null {
  const friend = answer && typeof answer === 'object' ? (answer as { friend?: unknown }).friend : null;
  if (!friend || typeof friend !== 'object') return null;
  const { name, place, zone } = friend as Record<string, unknown>;
  if (typeof name !== 'string' || !name) return null;
  return typeof place === 'string' && typeof zone === 'string' ? { name, place, zone } : { name };
}

/** Asks the server once whom to greet. Without a network it asks again each minute. */
export function askForFriend(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const ask = async () => {
    if (useNewYearFriend.getState().friend !== undefined) return;
    try {
      const answer = await askWithLogin(() => fetch('/api/new-year'));
      if (answer.ok) {
        const friend = friendFrom(await answer.json());
        // Her dance is one large picture. It loads now, so that it is there at midnight, also on a slow network.
        if (friend && typeof Image !== 'undefined') new Image().src = FRIEND_STICKER;
        // The film of her dance and its song, only for her (and for a look before the night).
        if (friend && (!('zone' in friend) || isFriendPreview())) loadFriendShow();
        return useNewYearFriend.setState({ friend });
      }
      // Nobody is logged in: the page loads again after a login. A login that only could not be renewed now is still there.
      const isLoggedOut = answer.status === 401 && getLastSessionFailureReason() !== 'unavailable';
      if (isLoggedOut || answer.status === 403) return;
    } catch {
      // No network. The show works without a name too.
    }
    if (!isStopped) timer = setTimeout(ask, RETRY_MS);
  };
  void ask();
  return () => {
    isStopped = true;
    clearTimeout(timer);
  };
}

/** True while the friend's zone already has the new year and this phone does not. */
export function isNewYearThere(zone: string, now: Date): boolean {
  const year = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', { timeZone: zone, year: 'numeric' }).format(now);
  return Number(year) > now.getFullYear();
}
