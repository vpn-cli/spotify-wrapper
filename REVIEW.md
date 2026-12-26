# Review instructions

For Claude's `/code-review` and for CodeRabbit. punkrose.fm is a personal Spotify player. Most people use it on a phone, as an installed app, often on a weak network. Review for faults that such a person notices.

## What Important means here

- The music stops, the wrong song plays, or the screen shows another song than the one that plays.
- A person is logged out, or sees an error or an empty screen, because the network was away for a moment.
- A login, a key or the data of one person can reach another person, a log or the browser.
- A screen cannot be used: a sheet does not close, a control is covered or smaller than 44 x 44 px on a phone, the page does not scroll.
- A test was made weaker so that it passes.

Everything else is a nit. Report at most five nits.

## How to report

- Name the file and line, and the steps of a person that lead to the fault. Without such steps, do not report it.
- Read the code that calls the changed code before you say that something is missing. The guard is often there.
- Use short, plain sentences.

## Always check

**Playback** (`src/components/music/playback/`, `src/providers/`)

- A late answer for an old song must not change the new song: its cover, colors, lyrics, times or like.
- Of several quick taps, the last one wins.
- "No answer" is not "refused", and "no network" is not "logged out".
- A press on play is not sent again later. A "play" that comes 30 seconds late is a fault.
- A pause by the person near the end of a song stays a pause.
- `queueOrder.ts` decides the order for the screen and for Spotify. Places in a list count hidden items too, such as podcasts.
- Check the cases without a song, with an empty queue, and with the same song twice.

**Server** (`src/app/api/`, `src/lib/server/`)

- Every route that writes refuses other websites: with `isFromThisApp`, with `personOfPage`, with its own check of `Sec-Fetch-Site`, or with a secret. One of these is enough.
- The person comes from the checked login (`spotifyAuthUser.ts`), never from the request, and is part of each database query.
- Input is checked for type and length before it is used or reaches a complex pattern.
- Every call to another service has a time limit. If Redis or the database is away, the main answer still comes.
- Answers for one person are not stored in a shared cache.
- An error answer has a short text of our own. The cause goes to the log, without logins, keys or search words.
- The repo is public: no secret, key or real person's data in code, tests, pictures or workflow files.
- Spotify never gets `localhost`, only `127.0.0.1`. Playwright in mock mode on `localhost:3100` is fine.

**Screens and motion**

- New animations use only `transform` and `opacity`. `visibility` may switch a layer on and off.
- Every new animation has a form for `prefers-reduced-motion`. That form must not remove a transform that centers something.
- Springs and times come from `src/lib/motion/presets.ts`, layers from the z-index scale in `globals.css`.
- Listeners, timers and wake locks end with their component. No loop runs while nothing moves.
- A visual change works on a phone and at 1024, 1280 and 1440 px, also when a small window gets large.
- The film grain (`body::after` in `globals.css`) stays exactly as it is.

**Widgets** (`public/widget/`, `android/`, `src/app/api/widget/`)

- The widget always draws something: the new answer, the saved one or a kind message.
- The iPhone script ends inside its own time limits, and a damaged saved file does not stop it.
- A widget holds only its own key, never the Spotify login. The Lock Screen shows nothing private.
- The Android app asks for no new permission.

**Tests and plan**

- A repaired fault has a check that fails on the old code.
- No `test.skip`, `test.fixme`, retry, longer wait or looser limit without a cause in the commit message or a comment.
- `MOTION_PLAN.md` changes only on a typed request of Vipin, quoted in its rule 14.

## Do not report

- What the checks on GitHub find: types, lint, formatting, failing tests.
- `package-lock.json`, `drizzle/meta/`, pictures, fonts and screenshot baselines.
- Taste: the stickers, the rounded font, the pink, the wording, or a wish for another library. These are decisions.
- Missing comments, long files, or a refactoring that repairs no fault.
