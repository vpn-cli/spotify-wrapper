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

Recorded against `npm run build && npm run start` via the committed CDP trace harness (`node e2e/perf/trace.mjs --runs=3`, Chromium `Tracing` with `Emulation.setCPUThrottlingRate({ rate: 4 })`, `deviceScaleFactor: 3`, `isMobile: true`, `hasTouch: true`).

All four traces **(a)–(d)** use the same Playwright auth and proxy fulfillment (`/api/spotify/session`, `/api/spotify/proxy/**`, `/api/album-palette*`, `/api/memories*`, `/api/lyrics*`, `i.scdn.co`, `sdk.scdn.co`) using `src/mocks/spotify/fixtures/` remapped to realistic 22-character Spotify IDs (avoiding `track_mock_*` so `SpotifyPlayerUI`'s production cleanup effect does not loop), so **(a)** measures the signed-in Home screen.

### 3-Run Medians (Phase 1b Re-baseline)

| Trace | Scenario | Main Thread (ms) | Long Tasks (>50ms) | Longest Task (ms) | RecalcStyle (ms) | Layout (ms) | Paint (ms) | LCP (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **(a)** | Signed-in Home reload (4× CPU) | 1,450.2 | 6 | 354.7 | 161.2 | 357.6 | 42.1 | 1,305.4 |
| **(b)** | Now Playing open → Minimize | 605.0 | 1 | 199.7 | 136.1 | 135.5 | 8.7 | — |
| **(c)** | 5 rapid tab switches (`Mix → Memories → Playlists → Mix → Home`) | 1,760.8 | 4 | 152.6 | 388.2 | 104.7 | 114.0 | — |
| **(d)** | More drawer open/close + Now Playing → QueueModal open/close → Minimize | 1,398.0 | 5 | 183.8 | 254.3 | 223.0 | 45.7 | — |

<details>
<summary>Per-run breakdown (3 runs each, 4× CPU throttle)</summary>

- **(a)**: main `[1772.0, 1450.2, 1400.5]` ms · long `[7, 6, 5]` · longest `[369.1, 335.1, 354.7]` ms · style `[185.5, 161.2, 155.7]` ms · layout `[393.4, 323.3, 357.6]` ms · paint `[51.1, 42.1, 37.0]` ms · LCP `[1587.2, 1305.4, 1294.9]` ms
- **(b)**: main `[517.5, 717.7, 605.0]` ms · long `[1, 1, 2]` · longest `[191.3, 252.9, 199.7]` ms · style `[112.5, 165.4, 136.1]` ms · layout `[132.1, 170.0, 135.5]` ms · paint `[6.1, 11.4, 8.7]` ms
- **(c)**: main `[1900.6, 1760.8, 1675.3]` ms · long `[6, 4, 4]` · longest `[191.8, 147.0, 152.6]` ms · style `[409.4, 388.2, 370.2]` ms · layout `[104.7, 99.4, 105.2]` ms · paint `[117.5, 114.0, 103.2]` ms
- **(d)**: main `[1407.9, 1398.0, 1328.1]` ms · long `[5, 5, 5]` · longest `[183.8, 171.0, 188.0]` ms · style `[272.6, 254.3, 251.5]` ms · layout `[236.6, 222.3, 223.0]` ms · paint `[44.8, 47.9, 45.7]` ms

</details>

> **Superseded Phase 1 single-run numbers** (kept for reference; Phase 1 trace (a) ran unauthenticated on the signed-out Connect screen, and (b)–(d) were single un-scripted runs):
> - **(a)** signed-out reload: Main Thread `1,613.2` ms, 6 long tasks, max `244.5` ms, RecalcStyle `222.4` ms, Layout `307.0` ms, Paint `99.2` ms, LCP `940.0` ms.
> - **(b)** Now Playing open → Minimize: Main Thread `890.0` ms, 2 long tasks, max `262.7` ms, RecalcStyle `163.7` ms, Layout `144.8` ms, Paint `49.9` ms.
> - **(c)** 5 rapid tab switches: Main Thread `1,965.2` ms, 6 long tasks, max `200.5` ms, RecalcStyle `492.2` ms, Layout `205.4` ms, Paint `362.9` ms.
> - **(d)** More drawer + QueueModal: Main Thread `1,950.6` ms, 4 long tasks, max `118.0` ms, RecalcStyle `583.9` ms, Layout `96.5` ms, Paint `179.6` ms.

### Key Trace Observations
- **Trace (a)**: Signed-in Home reload takes ~1.45 s of main-thread work (354.7 ms longest task, 357.6 ms Layout, 1,305.4 ms LCP).
- **Trace (b)**: Opening and minimizing the always-mounted `NowPlayingPanel` costs ~605 ms main-thread time with a single ~200 ms long task, ~136 ms RecalcStyle, and ~135 ms Layout.
- **Trace (c)**: Five tab switches remain the heaviest main-thread interaction (1,760.8 ms total, 388.2 ms RecalcStyle, 114.0 ms Paint).
- **Trace (d)**: Opening/closing the More drawer and QueueModal via Now Playing costs 1,398.0 ms main-thread time, 254.3 ms RecalcStyle, and 223.0 ms Layout.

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
