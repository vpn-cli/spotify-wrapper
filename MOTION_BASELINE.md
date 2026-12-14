# MOTION_BASELINE.md — Phase 1 Baseline

Captured on branch `feat/mobile-motion` (before any `src/` changes) to serve as the comparison baseline for Phases 2–6.

---

## 1. Bundle Size Baseline (`/`)

Method: built production app (`npm run build`), started production server (`next start -H 127.0.0.1 -p 3000`), fetched `GET http://127.0.0.1:3000/`, and summed raw + gzipped (`zlib.gzipSync`) byte sizes of all referenced `/_next/static/chunks/*.js` files.

- **Total for `/`**: **299.79 kB gzip** (`1042.59 kB` raw) across **11 chunks** (exact match to Phase 0's `299.79 kB gzip / 1042.59 kB raw / 11 chunks`).

| # | Chunk | Raw (B) | Gzip (B) | Gzip (kB) |
| --- | --- | ---: | ---: | ---: |
| 1 | `chunks/2k5_3q_6mp_ak.js` | 392,931 | 98,721 | 96.41 |
| 2 | `chunks/27t_qfc-3_lzs.js` | 229,156 | 71,628 | 69.95 |
| 3 | `chunks/3zor1nnfm4_l-.js` | 179,179 | 47,464 | 46.35 |
| 4 | `chunks/0cz1d0mv5g_q7.js` | 112,594 | 39,627 | 38.70 |
| 5 | `chunks/2v843xwsiptnv.js` | 50,199 | 15,249 | 14.89 |
| 6 | `chunks/32jtj16mzjtxu.js` | 27,241 | 9,221 | 9.00 |
| 7 | `chunks/1hut6tnt271h4.js` | 24,887 | 7,854 | 7.67 |
| 8 | `chunks/1inwntv0b4r-7.js` | 20,714 | 6,929 | 6.77 |
| 9 | `chunks/25nakp9t40v1i.js` | 19,519 | 5,697 | 5.56 |
| 10 | `chunks/turbopack-34qj7s1r0da6i.js` | 9,688 | 3,835 | 3.75 |
| 11 | `chunks/2j6ikuqdg52zh.js` | 1,507 | 759 | 0.74 |
| **Total** | **11 chunks** | **1,042,590** | **299,784** | **299.79** |

---

## 2. Production Performance Traces (`http://127.0.0.1:3000`, 390×844 mobile, 4× CPU throttle)

Recorded against `npm run build && npm run start` via Chromium CDP `Tracing` with `Emulation.setCPUThrottlingRate({ rate: 4 })`, `deviceScaleFactor: 3`, `isMobile: true`, `hasTouch: true`.

- **Trace (a)** ran directly against the un-intercepted production server in live mode (`page.reload()` under 4× CPU throttle; did not time out).
- **Traces (b)–(d)** ran on the already-loaded production page with Playwright network fulfillment for `/api/spotify/session`, `/api/spotify/proxy/**`, `/api/album-palette*`, `/api/memories*`, `/api/lyrics*`, `i.scdn.co`, and `sdk.scdn.co` (using `src/mocks/spotify/fixtures/` with non-`track_mock_*` IDs so `SpotifyPlayerUI`'s production mock-track cleanup effect does not clear `currentTrack`), because headless Chromium has no Spotify OAuth cookie and the unauthenticated "Connect Spotify" overlay would otherwise block all interactions.

| Trace | Scenario | Wall (ms) | Trace Span (ms) | Main Thread (ms) | Long Tasks (>50ms) | Total Long Task (ms) | Max Task (ms) | Script (ms) | RecalcStyle (ms) | Layout (ms) | Paint (ms) | CLS | FCP (ms) | LCP (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **(a)** | Page reload (live mode, 4× CPU) | 2,914 | 4,233.8 | 1,613.2 | 6 | 680.2 | 244.5 | 406.6 | 222.4 | 307.0 | 99.2 | 0 | 669.6 | 940.0 |
| **(b)** | Now Playing open → Minimize | 1,485 | 3,092.5 | 890.0 | 2 | 348.6 | 262.7 | 122.3 | 163.7 | 144.8 | 49.9 | 0 | — | — |
| **(c)** | 5 rapid tab switches (`Mix → Memories → Playlists → Mix → Home`) | 2,299 | 2,335.4 | 1,965.2 | 6 | 685.7 | 200.5 | 414.5 | 492.2 | 205.4 | 362.9 | 0 | — | — |
| **(d)** | More drawer open/close + QueueModal open/close | 2,560 | 2,595.4 | 1,950.6 | 4 | 350.0 | 118.0 | 356.2 | 583.9 | 96.5 | 179.6 | 0 | — | — |

### Key Trace Observations
- **Trace (a)**: Cleanly finishes under 4× CPU throttle on a production build (~2.9 s wall time), unlike dev mode which timed out in Phase 0. Largest single task is 244.5 ms during initial hydration + GSAP mount.
- **Trace (b)**: Opening the always-mounted `NowPlayingPanel` produces a 262.7 ms max task; layout + style recalc account for ~308.5 ms combined.
- **Trace (c)**: Rapid tab switching shows the highest paint (362.9 ms) and style recalc (492.2 ms) cost with 6 long tasks (up to 200.5 ms).
- **Trace (d)**: Opening/closing the More drawer and `QueueModal` incurs 583.9 ms of `RecalcStyle` (with `backdrop-blur-xs` / `backdrop-blur-md` overlays).

---

## 3. Baseline Screenshots (`e2e/baseline.spec.ts`)

Captured against `npx next dev -p 3100` with `SPOTIFY_LIVE=0` and `reuseExistingServer: false` across 4 Playwright projects (`iphone`, `pixel`, `iphone-reduced`, `desktop`) with `serviceWorkers: 'block'` and `maxDiffPixels: 50`.

Deterministic visual stabilization in `e2e/baseline.spec.ts` + `e2e/helpers/mockRoutes.ts`:
- `Math.random` seeded for deterministic `HeroSlideshow` and `MemoryCard` decor.
- `https://i.scdn.co/**` fulfilled with `public/soundscape_ref/finalui.png` and `/api/spotify/proxy/**` + `/api/memories` + `/api/lyrics` + `/api/album-palette` fulfilled using `src/mocks/spotify/fixtures/` so cover art, Home, Mix, More drawer playlists, QueueModal tracks, Lyrics, and Memories grid have deterministic content without editing `src/`.
- Masked: progress bar & timestamps (`.group\/slider`, mini-player hairline), hero slideshow (`section`), vinyl + EQ bars (`.aspect-square`), and active karaoke lyric line (`.lyric-line-active`); hidden in test CSS: `.animate-float`, `.animate-pulse`, `.progress-thumb`, and `nextjs-portal`.

**22 baseline snapshots** in `e2e/baseline.spec.ts-snapshots/`:

| Screen | `iphone` (WebKit) | `pixel` (Chromium) | `iphone-reduced` (WebKit, reduced motion) | `desktop` (Chromium 1440×900) |
| --- | --- | --- | --- | --- |
| Home | `home-iphone-win32.png` | `home-pixel-win32.png` | `home-iphone-reduced-win32.png` | — |
| Now Playing open (mobile) | `now-playing-iphone-win32.png` | `now-playing-pixel-win32.png` | `now-playing-iphone-reduced-win32.png` | — |
| More drawer open | `more-drawer-iphone-win32.png` | `more-drawer-pixel-win32.png` | `more-drawer-iphone-reduced-win32.png` | — |
| QueueModal open | `queue-modal-iphone-win32.png` | `queue-modal-pixel-win32.png` | `queue-modal-iphone-reduced-win32.png` | — |
| Lyrics open (mobile) | `lyrics-iphone-win32.png` | `lyrics-pixel-win32.png` | `lyrics-iphone-reduced-win32.png` | — |
| Memories grid | `memories-iphone-win32.png` | `memories-pixel-win32.png` | `memories-iphone-reduced-win32.png` | — |
| Mix | `mix-iphone-win32.png` | `mix-pixel-win32.png` | `mix-iphone-reduced-win32.png` | — |
| Desktop Home (docked panel) | — | — | — | `desktop-home-desktop-win32.png` |
