---
name: run-spotify-wrapper
description: Run, start, drive, screenshot and verify the spotify-wrapper (punkrose.fm) Next.js app signed in, without real Spotify login, via mock mode and a Playwright driver. Use when asked to run the app, take a screenshot of a page or sheet, check a UI change on iPhone/Pixel/desktop, or run its unit/e2e tests.
---

Start the Next dev server in **Spotify mock mode** on `http://127.0.0.1:3200`, then drive it with
`.claude/skills/run-spotify-wrapper/driver.mjs` (Playwright, headless Chromium). Mock mode is how
both this driver and `e2e/` get past Spotify login. Paths are relative to the repo root. Commands are
PowerShell (Windows dev machine).

**Always use `127.0.0.1`, never `localhost`.** Spotify OAuth and the Web Playback SDK only accept
the registered loopback host (see AGENTS.md).

## Setup

After `npm install`:

```powershell
npx playwright install chromium   # once; no-op when already installed
```

No Spotify credentials are needed for mock mode.

## Run (agent path)

1. Start the server **in the background** (keep it running):

```powershell
$env:SPOTIFY_LIVE='0'; $env:NEXT_DIST_DIR='.next-run'; npx next dev -H 127.0.0.1 -p 3200
```

2. Wait until it serves. This also proves the login bypass: it returns `mock_spotify_access_token`.

```powershell
$t=[DateTime]::Now; do { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 http://127.0.0.1:3200/api/spotify/session | Out-Null; break } catch { Start-Sleep 1 } } while(([DateTime]::Now-$t).TotalSeconds -lt 120)
```

3. Drive it. Each call opens a fresh signed-in page, waits for the mock "Karma Police" track, runs
   the clicks, screenshots, and prints JSON. It exits 1 if the page logged console errors.

```powershell
node .claude/skills/run-spotify-wrapper/driver.mjs
node .claude/skills/run-spotify-wrapper/driver.mjs / --device pixel --click 'nav >> text=More' --out test-results/run/more.png
node .claude/skills/run-spotify-wrapper/driver.mjs / --device desktop --out test-results/run/desktop.png
```

| arg | meaning (default) |
|---|---|
| first positional | route path (`/`) |
| `--device` | `iphone` \| `pixel` \| `desktop` (`iphone`); same profiles as `playwright.config.ts` |
| `--click <selector>` | Playwright selector to click, repeatable, 800ms settle after each |
| `--wait <text>` | text to wait for before acting (`Karma Police`) |
| `--out <png>` | screenshot path (`test-results/run/screenshot.png`) |

The output JSON's `mode` must read `mock spotify (premium)`. Open the PNG and look at it before you
report success. `APP_URL` overrides the base URL.

4. Stop the server:

```powershell
$p=(Get-NetTCPConnection -State Listen -LocalPort 3200).OwningProcess | Select -Unique; Stop-Process -Id $p -Force
```

## Test

```powershell
npm test                                                  # vitest: 77 files, 591 tests pass
npx playwright test e2e/baseline.spec.ts --project=desktop  # e2e: starts its own server on :3100
```

## Gotchas

- **`.env.local` sets `SPOTIFY_LIVE=1`.** Without the shell override in step 1 the server runs live
  and redirects to real Spotify OAuth. Variables set in the shell beat `.env.local`. Mock mode is
  dev-only: `next build`/`start` is always live.
- **Next allows one dev server per build folder.** A second server on the same `NEXT_DIST_DIR`
  dies with `Another next dev server is already running`. So keep the three apart: `.next` (your
  `npm run dev`), `.next-e2e` (Playwright's `webServer`) and `.next-run` (this driver). With those
  separate, the driver and e2e can run side by side.
- **Port 3100 belongs to Playwright** (`reuseExistingServer: false`), so the driver uses 3200.
- `playwright.config.ts` uses `localhost:3100`. That works only because mock mode never touches
  Spotify. Don't copy it for anything live.
- The iPhone profile defaults to WebKit. The driver forces Chromium so only one browser install
  is needed.
- Next's "N" dev-indicator badge shows in the bottom-left corner on `.next-run` builds and covers
  the More drawer's Logout button. `next.config.ts` hides it only for `.next-e2e`. Don't click
  that corner, and don't mistake the badge for app UI.
- `text=More` matches more than one element. Scope selectors to the bottom nav: `nav >> text=More`.
- **Already failing, not your change:** as of 2026-12-17, `desktop: Home with docked panel` in
  `e2e/baseline.spec.ts` fails by 49,034 px (4%) even with no other server running. Its stored
  baseline is older than the current playlist-card layout.
