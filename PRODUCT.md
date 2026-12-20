# Product

<!-- impeccable:product-schema 1 -->

Written on 20 Dec 2026 from the repository, MOTION_PLAN.md and Vipin's own messages. Lines marked *(inferred)* are not confirmed yet. Vipin confirms or corrects them.

## Platform

web

## Users

- **Primary:** Vipin, and the listeners who sign in with their own Spotify account *(inferred)*. They listen on a phone, mostly in the installed app and in Chrome on Android, and also on iPhone (MOTION_PLAN phone reviews).
- **Secondary:** the same people in a desktop browser.
- **Job:** play and browse their own music (playlists, albums, artists, mixes, lyrics and the queue) in a personal player instead of the Spotify app *(inferred)*.

## Product Purpose

punkrose.fm (repo `spotify-wrapper`) is a personal player for Spotify. It plays through the Spotify Web Playback SDK and reads the Web API through a server proxy with PKCE OAuth.

Success: on a phone it feels as smooth as a native player, with instant tap feedback and no dropped frames, and it keeps its own character.

## Positioning

A player with a personality the Spotify app doesn't have:

- kawaii stickers (Hello Kitty in the header, Snoopy on the vinyl, the progress bar and the menu);
- a vinyl record that spins, and flips to a memory on Side B;
- a scrapbook of memories;
- synced lyrics;
- colors taken from each album cover.

## Operating Context

- Mostly one-handed on a phone, installed as an app (viewport-fit cover, a service worker). There is also a widget view (`?view=widget`).
- Playback in a browser needs Spotify Premium. The app detects `PREMIUM_REQUIRED` and shows a free-tier notice.
- Development and tests run in mock mode (`SPOTIFY_LIVE=0`). Playwright projects: iphone, pixel, iphone-reduced and desktop.

## Capabilities and Constraints

- **Phone navigation:** Home, Playlists, Mix, Memories, and More (Vibes, Library, Frequencies, Recent Plays, Your Playlists).
- **Detail pages:** playlist, album, artist and vibe.
- **Overlays:** the Now Playing sheet, Lyrics, Queue, the memory editor, the playlist dialogs and search.
- **Spotify:** never `localhost`; always `127.0.0.1` (Spotify OAuth rejects `localhost`). iOS browsers ignore the Web Playback SDK volume. Safari can block playback until the first tap.
- **Plan of record:** MOTION_PLAN.md (rules 1–23). Only the reviewer edits it.
- **Existing stack:**
  - Next 16.3.5 (App Router) and React 19.3;
  - `motion` 15 (LazyMotion, `m.*`);
  - `@base-ui/react` Drawer and Dialog;
  - TanStack Query and Zustand;
  - Tailwind v4 tokens in `src/app/globals.css`;
  - `@number-flow/react`.
- **Not used:** GSAP (removed), Vaul, Rive, Lenis or any smooth-scroll library, Magic UI and shadcn.

## Brand Commitments

- **Name:** punkrose.fm.
- **Style:** the kawaii stickers, the rounded font and the album palette. MOTION_PLAN rule 19 names these three as the app's style.
- **PR-keep screens** (MOTION_PLAN, "Phone review checks") change only with Vipin's approval.
- **New looks:** a skill may propose a new look for a screen. Vipin typed: "for this it may propose a new loo[k]". Each proposal needs his approval, in a message he types, before any code changes. Dialog picks are not approvals.
- **Voice:** short, friendly and plain *(inferred from the current copy)*.

## Evidence on Hand

- 34 curated hero slides (`.webp`), the sticker icons in `public/icons/app/`, and the nav icons in `public/icons/nav/`.
- Fredoka and Quicksand, self-hosted in `public/fonts/` with their OFL licences.
- There are no testimonials, metrics or press. Don't invent any.

## Product Principles

1. **Phone first.** Vipin: "I have to optimize this particular product or the website for the phone users a hell lot … obviously it has to be optimized for the PC too." Desktop stays good, and doesn't change unless a task says so (rule 3).
2. **Smooth before showy.** Every animation must hold up on a mid-range phone: `transform` and `opacity` only, the shared presets, no idle loops, and nothing moves under reduced motion.
3. **Keep the character.** New ideas build on the stickers, the rounded type and the album palette, or come as a proposal for Vipin to approve.
4. **Familiar where it helps.** Now Playing follows the order Spotify, Apple Music and YouTube Music use: artwork, then info with like, then the scrubber, the controls and the secondary actions.
5. **Every reported issue gets a check** that runs before every push (rule 17).

## Accessibility & Inclusion

- Reduced motion is mandatory for every animation (rule 6).
- Touch targets are at least 44×44 px on phones (Apple 44 pt, Android 48 dp, WCAG 2.2 AA minimum 24 px).
- Contrast: 4.5:1 for text, and 3:1 for large text and UI parts (WCAG 1.4.3 and 1.4.11).
- Content survives the WCAG 1.4.12 text-spacing overrides.
- A visible keyboard focus ring (2 px outline) on every control.
