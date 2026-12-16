MOTION_PLAN.md — Mobile motion & smoothness plan (spotify-wrapper / punkrose.fm)

For the coding agent. Read this file and UI_STRUCTURE.md before every phase. Do only the phase you are asked to do, then stop and report. v14: adds the Phase 6 findings and my decisions, plus Phase 7, which applies them. The real-phone test now comes after Phase 7.

Ground rules (apply to every phase)
Don't assume. If the code doesn't match what this plan describes, stop and report it instead of guessing. When a decision isn't covered here, ask in your phase report rather than picking a direction yourself.
One phase at a time on branch feat/mobile-motion (create it from main at the start of Phase 1, and commit this file there). Commit at the end of each phase as motion: phase N – <summary>. Don't merge into main or push unless told to.
Mobile first, desktop untouched. Everything targets < lg (1024px) unless a phase says otherwise. Desktop layouts and the docked NowPlayingPanel must look and behave exactly as before.
Keep what already works. Don't change existing CSS animations (vinyl spin, flip and sleeve; SoundWaves EQ bars; lyrics word-wipe; LikeButton star, sparkles and Snoopy; .mw-card and .mw-row micro-interactions; HelloKittyCursor) unless a phase says so. New motion wraps these elements and doesn't replace them.
New animations use only transform and opacity. Don't animate height, width, top/left, filter, box-shadow or backdrop-filter.
Reduced motion is mandatory. Every new animation needs a prefers-reduced-motion path: a short opacity fade or no animation. Gestures still work; they just don't spring.
Use the shared tokens: motion presets in src/lib/motion/ and the z-index scale in globals.css (both created in Phase 2). Don't put spring values, easings or z-index numbers directly in components.
Where to test:
Screenshots and E2E tests: Playwright against the dev server in mock mode on port 3100, using the config from Phase 1. From Phase 1b on, it builds into its own .next-e2e folder.
Performance traces: a production build (npm run build && npm run start, at http://127.0.0.1:3000), run with the committed trace harness from Phase 1b. Run each trace 3 times and report the median. Dev-mode traces aren't representative.
Bundle size: use the Phase 0 method: the gzipped total of the client JS chunks that the built index.html for / references. Next 16.3 no longer prints First Load JS.
Verify, then report. Each phase ends with its Verify checks and a report in this format:
Files changed: one line each, saying what changed and why
Verification: trace observations, screenshots, tests run and their results, bundle size vs. MOTION_BASELINE.md
Didn't match the plan: anything in the code that differed from this document
Open questions: decisions you need from me
Don't stop processes you didn't start, such as my dev server on port 3000. If a port or a lock file is in use, ask me.
Diagnose-only items stay diagnose-only. When a task says "report" or "diagnose", don't fix anything in that phase.
Leave the suite green. At the end of every phase, the full Playwright suite passes. When a phase changes something visually on purpose, update the affected baselines in that same phase and list them in the report.
Benchmark protocol:
Run benchmarks on a cooled machine, before the Playwright suite.
Always include the nowPlayingOpen control.
Measure any older reference commit in the same session as the current one; never compare against numbers from an earlier session.
Only I edit this file. Don't change MOTION_PLAN.md yourself. If something in it is wrong or out of date, say so in your report.
Spotify: never localhost. Spotify rejects localhost as a redirect URI. Over plain HTTP, it accepts only a loopback IP with an explicit port.
Local work: anything that signs in to Spotify, calls the Web API or loads the Web Playback SDK runs and opens at http://127.0.0.1:<port> (or http://[::1]:<port>), never at localhost. The sign-in cookies are tied to 127.0.0.1, so the app opened on localhost shows "Session expired".
Any other address (a preview deploy, a tunnel, a phone on Wi-Fi) must use HTTPS, and its callback URL must be registered in the Spotify dashboard.
Mock-mode Playwright (localhost:3100) makes no Spotify calls, so it can stay as it is. PlayerOverlays has behavior that applies only on localhost, so report before moving it.
The same rule is in AGENTS.md (39c9587).
One session per repo. Only one agent session works in d:\Projects\spotify-wrapper at a time.
Before you start, check for other sessions: node or next processes you didn't start, and uncommitted changes you didn't make. If you find any, stop and ask me.
Temporary A/B edits and builds of old commits happen in a separate git worktree, never in the shared working tree.
Commits: stage only the files you changed. Never use git add -A or git commit -a.
"Stale" processes: rule 10 applies to processes that look stale or orphaned too. If you didn't start a process, ask before you stop it.
Decisions already made

Don't swap these out. If one causes a real problem, flag it in your report.

Job	Choice	Notes
Component animation engine	motion (motion/react)	Exit animations, shared-element morphs (layoutId) and drag with momentum. Load it via LazyMotion and use m.* components.
Bottom sheets & modals	@base-ui/react, used directly: Drawer below sm, Dialog at sm and up	Loaded lazily, preloaded once the first content renders, with an instant CSS loading shell (5a.1/5a.2). Don't set up shadcn. Don't add Vaul.
Tab & detail transitions	React <ViewTransition>	Already works in the app through Next's bundled React 19.3 canary. Phase 2 bumps react and react-dom to 19.3.x so Vitest gets the same API.
GSAP	Remove it in Phase 2	It's used once, and the inline transform it leaves behind traps every fixed overlay (see findings).
Animated numbers	@number-flow/react	For the FrequenciesSection stats.
Haptics	navigator.vibrate, feature-detected, Android only	Don't add a library.
Not using	Vaul, Rive, Lenis or any smooth-scroll library, Magic UI, shadcn	Keep native momentum scrolling.
Upgrade path (ask first)	Silk (@silk-hq/components)	Only if Base UI sheets don't feel good enough.
Phase 0 findings (facts later phases rely on)
Stack:
Next 16.3.5 (Turbopack).
react and react-dom are 19.2.8 in package.json, but the App Router runs Next's bundled React 19.3 canary, which includes ViewTransition. node_modules/react doesn't have it, so Vitest doesn't either.
@types/react 19.3.3, Tailwind 4.3.5, npm.
No animation, gesture or sheet libraries; no shadcn. src/components/ui/ contains only the cursor components.
All open and navigation state is local useState:
useMusicNavigation.ts: activeTab and the selected playlist, album and artist IDs
SpotifyPlayerUI.tsx: isMobilePlayerOpen, showLyrics and every modal's state
MobileBottomNav.tsx: isMoreOpen
LyricsView.tsx: isAddLyricsOpen
VibesSection.tsx: selectedVibeId
NowPlayingPanel is one always-mounted component that switches between docked (lg+) and the mobile sheet with a class toggle. The mobile sheet scrolls itself (overflow-y-auto), and QueuePanel has its own inner scroll list.
MobileMiniPlayer is always mounted (z-30), including while the sheet is open.
Drags inside the sheet:
ProgressBar: pointer events plus pointer capture, with no touch-action set
Volume: an <input type="range">
QueuePanel reorder: HTML5 drag-and-drop
GSAP is used only in MusicWorld.tsx (the mount entrance) and mocked in MusicWorldSwitch.test.tsx. It leaves an inline transform on SpotifyPlayerUI's root, which traps every position: fixed overlay inside that element's stacking context.
z-index is ad hoc. Almost every overlay is z-50, FreeTierNotice (z-40) collides with NowPlayingPanel (z-40), and MemoryEditorModal is z-[100]. FreeTierNotice also sits at bottom-14 without clearing the mini-player or the safe area.
Scrolling: the root is h-[100dvh] overflow-clip, .mw-content-column is the page's scroll container, and there's no scroll lock anywhere.
PlayerHeader: a fixed h-14 plus pt-[env(safe-area-inset-top)] shrinks its usable height on notched iPhones.
Duplicates: the same track, album or memory can appear several times on one screen.
Cards:
Shared components exist (AlbumCard, ArtistCard, PlaylistCard, MediaRow, MemoryCard), but not every screen uses them.
HomeTab uses inline mw-card buttons, and PlaylistsTab uses MediaRow with PlaylistCover.
Mock mode works only in dev (NODE_ENV !== 'production' and SPOTIFY_LIVE !== '1'), and .env.local sets SPOTIFY_LIVE=1.
JS baseline for /: 299.79 kB gzip (1042.59 kB raw) across 11 chunks.
Traces: all four timed out (dev server, live mode, reload at 4× throttle).
Answers to your Phase 0 questions
Traces: retry them in Phase 1 against a production build (see rule 8). Dev mode and a reload under 4× throttle are the likely cause of the timeout. For traces (b)–(d), don't reload: start the trace on the already-loaded page. If (a) times out again, record it at 2× throttle and say so.
Artwork morph target: a new transform-free wrapper around the circular record container, outside .vinyl-perspective, so the mini-player cover turns into the record. Its border radius animates from the cover's rounded corners to a full circle. Don't use the whole stage, or the SoundWaves bars would scale with it.
Branch and Playwright: yes. Create feat/mobile-motion, and run Playwright's webServer with SPOTIFY_LIVE=0 on its own port (3100) with reuseExistingServer: false, so tests can never hit a live-mode server.
Phase 1 findings
Dev mock mode is incomplete:
The mock cover URL returns 404, so MobileMiniPlayer shows its icon fallback instead of an <img>.
The proxy route returns [] for playlists, recently played, saved tracks, top tracks, top artists and the queue.
/api/memories returns 401.

e2e/helpers/mockRoutes.ts fills these gaps for Playwright only.

public/sw.js intercepts fetches once it activates, so Playwright blocks service workers.
PlayerOverlays.tsx:158 (isLocalhost) causes a hydration mismatch on localhost.
Infinite render loop: SpotifyPlayerUI.tsx loops forever (React #185) when recentTracks contains track_mock_* IDs in live mode.
Dev lock: Next 16's dev lock stops two next dev servers sharing .next from running at once.
Baseline, single runs at 4× throttle:
Opening Now Playing contained a 262.7 ms long task, with Layout at 144.8 ms and RecalcStyle at 163.7 ms.
Five tab switches took 1,965 ms of main-thread time (about 390 ms each).
Opening and closing the More drawer and QueueModal cost 584 ms of RecalcStyle.
Trace (a) ran without auth, so it measured the signed-out Connect screen, not Home.

Animations added on top of these long tasks will stutter right at their start. Phase 1b finds out where the time goes before any motion work begins.

Answers to your Phase 1 questions
src/mocks/: yes, fill in dev mock mode in Phase 1b, for the mock branches only. Your own browser checks from Phase 3 on need populated lists and a real cover <img> in the mini-player, because the morph depends on it.
Separate build folder: yes. The Playwright dev server uses its own .next-e2e folder (Phase 1b, task 3), so tests and my dev server can run at the same time.
Phase 1b findings & what they change
React rendering is cheap.
Opening Now Playing re-renders only about 5 small components (a few ms in dev); the heavy sibling components are memoized and skip re-rendering.
During playback, only MobileMiniPlayer re-renders, from its 1-second progress interval.
The un-memoized inline callbacks in SpotifyPlayerUI aren't worth fixing.
The cost is browser rendering, not React:
Opening Now Playing still has a ~200 ms long task (trace b, median), mostly style and layout from switching the panel out of display: none.
Each tab switch pays to mount new content: 200–850 elements restyled, plus the TrackList, TrackRow and MediaRow renders.
Background animations cost main-thread time every frame. About 32–60 elements are restyled per frame (floating notes, orbs, SoundWaves, vinyl, ProgressBar), even when nothing else is happening.
CursorProvider and HelloKittyCursor update on pointer events during these interactions. It's not yet known whether that also happens on touch devices.
The React #185 loop can't be triggered by real Spotify data, so the guard is enough.

What changes:

Phase 3 no longer mounts the sheet on open. Mounting would add React's mount cost on top of an already ~200 ms long task, which delays the start of the animation. Instead, the sheet stays mounted and laid out but invisible, and the cover morph uses a temporary flying copy of the cover (a FLIP clone) instead of layoutId.
Phase 5 tries <Activity> before adding view transitions, so revisiting a tab doesn't re-mount it. A view transition can only start after React has rendered the new tab, so render time becomes the delay between tap and animation.
Phase 2 takes over the ambient-layer diet from Phase 6. It also reports which continuous animations aren't compositor-only and stops cursor work on touch devices, so every later phase has more frame budget.
Phase 2 findings & answer
Results (4× throttle, 3-run medians):
Signed-in load: the longest task dropped from 354.7 to 177.6 ms, and LCP from 1,305 to 1,041 ms.
Idle on Home: main-thread time is down 36%, and RecalcStyle is down 51%.
The cursor was running a 60fps rAF loop and pointer listeners on touch devices. Both are now off on phones and unchanged on desktop.
Only one animation is truly non-composited: MobileMiniPlayer's progress hairline, which transitions width and causes Layout and Paint every second on every screen. Its fix moves to Phase 3 (task 8).
Everything else animates transform or opacity, but Chrome still restyles those elements every frame. SoundWaves is the biggest (14 bars), and it only runs while Now Playing is open, so Phase 3 starts it after the open morph lands.
Answer to your question about the notes' drop-shadow and the orbs: no changes for now. They're composited, and their per-frame cost is small since the diet. However, CPU throttling doesn't model a weak phone GPU, and large blur layers are mainly a GPU cost, so that decision waits for Phase 6 task 3 and real-device testing.
Side-audit findings (run in parallel during Phase 3)
Service worker: sw.js stores nothing in Cache Storage, so new code reaches users on their next reload. However:
it routes every request through itself, including Spotify API calls, images and POSTs, for no benefit
its registration can silently never run
installed PWAs pick up new code only when they're relaunched

→ Phase 6, task 6.

Session check:
The Connect overlay flashes because the session query's pending state is ignored.
Visitors with no session at all end up on "Session expired" instead of Connect.

→ Phase 6, task 4.

Navigation:
"Back" is hard-coded: albums and artists return to Search, and playlists to PlaylistsTab.
Views never reset or restore their scroll position.
Nothing touches browser history, so the Android back gesture very likely leaves the app.
MobileBottomNav and SegmentedControl have no indicator element.
HeroSlideshow would freeze if it's hidden mid-crossfade under <Activity>.

→ Phase 5, rewritten.

Phase 4 prep findings
Base UI 1.9.0 fits, with four caveats the plan now handles:
It only nests sheets that are React descendants of each other. QueueModal and AddToPlaylistModal are siblings today, so one Escape would close both, and both would draw a backdrop.
Its scroll lock covers only <html> and <body>, but this app scrolls inside .mw-content-column.
Drawer focuses the popup by default, while Dialog focuses the first field when opened with a mouse or keyboard.
Drawer registers an Android CloseWatcher, so the back gesture closes it on Chromium. Dialog doesn't.
Exit animations would be cut off: several sheets unmount, or clear their data, the moment they close.
Stale state between opens: QueueModal keeps its tab and search filter, and CreatePlaylistModal sets its fields only when it first mounts.
iOS zoom: two sheets have text fields under 16px, so iOS Safari zooms in when they're focused.
Missing dismissal: MemoryEditor, AddToPlaylist and CreatePlaylist can't be closed with Escape or a backdrop tap today, and QueueModal has no Escape either.
Breakpoints: the More drawer exists below lg, while the other sheets switch to dialogs at sm.
Phase 3 findings & answers
Results (4× throttle, 3-run medians):
Idle with the sheet closed (Home, music playing): main-thread time dropped 80% (2,394 → 486 ms per 10 s), Layout from 182 runs to 1, and Paint by 83%.
Opening Now Playing: the longest task dropped from 199.7 to 118.4 ms, and Layout from 135.5 to 2.7 ms. Tap to first animated frame is 123 ms (about 31 ms unthrottled), with no long tasks during the morph itself.
First paint: FCP went from 550 to 560 ms, which is noise, and LCP improved from 1,148 to 1,037 ms.
Bundle: 320.92 kB gzip, 21 kB more than the baseline because of Motion's features. Phase 6 itemizes it.
Remaining tap cost: about 120 ms at 4×, all inside the click handler. Making the sheet visible forces a style recalc, and then measuring the rectangles forces another. → Phase 4, task 0.
Queue reorder on touch: HTML5 drag-and-drop doesn't work on touch, so the inline QueuePanel can't reorder on phones. Reordering lives in QueueModal's arrow buttons.
Answers:
First paint: keep the entrance as it is. FCP's +10 ms is within run-to-run noise, and LCP improved.
QueueModal baselines: update them in Phase 4, task 0. The diff is Phase 3's grab handle showing behind the backdrop, which is an intended change. From now on, ground rule 12 applies.
Phase 4 findings & answers
Results:
All seven sheets now run on ResponsiveSheet, with the overlay stack, exit animations and iOS-safe text fields. 548 tests pass, and the Playwright suite is green.
Opening Now Playing now takes 95 ms from tap to first frame at 4× throttle, down from 118 ms.
Trace (d) got heavier:
Metric	Before	Now
Main thread	1,398 ms	2,524 ms
Long tasks	5	9
Longest task	184 ms	211 ms
RecalcStyle	254 ms	566 ms
Layout	223 ms	109 ms

Some of this is expected: the sheets now animate instead of appearing instantly, over a longer trace. But four extra long tasks mean opening and closing a sheet now costs more up front. → Phase 5a, task 0 (measure only).

Bundle: 362 kB gzip, 62 kB more than the baseline. Phase 4 alone added 41 kB, most likely because Base UI is now in the initial load, since every sheet mounts unconditionally. → measured in Phase 5a, task 0; options in Phase 6, task 7.
Back gesture: Base UI drawers close on Android back, top layer only, and nesting works. Dialogs (sm and up), Now Playing and Lyrics don't respond to it.
Answers:
Back gesture for Dialogs, Now Playing and Lyrics: yes, in Phase 5a, task 3. They use CloseWatcher directly, so they behave the same way as the drawers. History entries are used only for navigation.
Removing the backdrop blur: measure it first (the A/B test in Phase 5a, task 0). I'll decide based on the numbers.
Phase 5a, 5a.1 & 5a.2 findings
5a (navigation behavior): done.
Back returns to the view you came from, at the same scroll position, and each tab remembers its own state.
The Android back gesture closes the top layer through CloseWatcher, including Dialog-mode sheets, Now Playing and Lyrics; navigation goes back one view; at Home's root, back leaves the app.
phase5a-navigation.spec.ts covers this, and it passes.
5a.1 (sheet performance), ten commits ending at 0081a58:
Lazy loading: Base UI and the modal bodies are lazy-loaded, so the initial JS for / is back to ~325 kB gzip.
Smaller first-open cost: the --drawer-* CSS properties are registered ahead of time, so the first open doesn't trigger a full style invalidation.
Less re-rendering: modal state lives in its own store, and NowPlayingPanel's callbacks are memoized. About 90% fewer components re-render when a sheet opens or closes.
Vibes: the vibe detail view's nested scroll container was removed.
Results (4× throttle): More open (repeat) 107 → 64 ms; More close 215 → 84 ms; Queue close 150 → 76 ms; the longest task on load 386 → 291 ms; LCP 1,215 → 976 ms.
Accepted: closing a sheet still costs about twice what it did before Phase 4 (roughly one frame on a real phone), because of Base UI's own work on close.
Carried to Phase 6: the longest task on load (291 ms at 4×).
5a.2 (fixes after the checks):
Keyboard containment: inert is back on the background while any overlay is settled open, so there are 0 background Tab stops on every overlay. Now Playing now moves focus into the sheet when it opens, and back to the mini-player when it closes.
Accepted cost: More open is about 14% slower and Queue close about 15% slower, roughly 4–6 ms on a real phone.
Instant loading shell: sheet code now preloads right after the first content renders. If a sheet is tapped before its code has arrived, a CSS loading shell appears on the next frame (9–22 ms), and the real sheet takes over without replaying its enter animation. On Slow 4G with a cold cache, the real content arrives in about 760–785 ms.
Open items carried into Phase 5b, task 0:
Double-tap: once a sheet's code has loaded, a quick double-tap on More opens the drawer and then closes it 26 ms later, because the second tap lands on the backdrop.
Flaky test: [iphone-reduced] Pending states: CreatePlaylistModal timed out once during the full suite while waiting for the More button to settle.
Process: v9 and the targets behind 5a.1 didn't come from me. From now on, ground rule 14 applies.
Phase 5b findings
Done:
Tab switches use <ViewTransition>, with a short fade fallback where it isn't supported. The header, mini-player and bottom nav stay still during transitions.
Card-to-detail morphs animate the artwork only, from every source card.
MobileBottomNav and SegmentedControl have gliding indicators.
Lists stagger in on first mount only.
Double-tap guards are on the real sheets, and a second tap on the mini-player no longer closes Now Playing.
The flaky test's real cause was a 20px shift before hydration under reduced motion. It's fixed.
ArtistDetail's inner scroll container is gone, so Back restores the scroll position.
568 unit tests pass, and Playwright is green.
Bundle: 333 kB gzip, up 8 kB in Phase 5b.
Rapid tab switching does more work in total. Five rapid switches at 4× throttle: 3,136 ms of main-thread time, 10 long tasks, 656 ms of RecalcStyle and 202 ms of Paint. The longest single task is lower than before (106 ms vs 153 ms). The comparison was against an earlier session's baseline, though, so it isn't conclusive. → Phase 6, task 8 (a same-session A/B) and the real-phone test.
Accepted edge case: closing the More drawer at the exact moment a view transition starts cancels that transition. This only shows a dev-mode console notice, and nothing breaks.
Phase 6 findings & decisions
Done: NumberFlow stats, the session-check fix, Android haptics, and the service worker fixes. The app is still installable, and /sw.js is served with no-cache. The suite is green (588 unit tests).
Tab switches (task 8), five rapid switches at 4× throttle, same session:
Version	Main thread	Dropped frames	Tap-to-draw
Current (view transition on tabs)	3,015 ms	39	243–470 ms
Without the tab view transition	2,008 ms	0	76–230 ms
Also without pill glide and staggers	1,352 ms	0	45–159 ms

The view transition is also why WebKit drops taps.

Decision: remove the view transition from tab switches and use a cheap CSS fade. Keep the pill and the staggers, but rebuild them in CSS so they cost close to the third version. → Phase 7, tasks 1–2.
Dropped taps (check 2): on WebKit, taps on Back buttons, cards and SegmentedControl are lost while any view transition runs. Card-to-detail morphs keep their view transition.
Decision: put the bottom nav's tap recovery into one shared helper and use it everywhere. → Phase 7, task 3.
Startup (task 7): the first load is 340 kB gzip, 48 kB more than at the end of Phase 2. The extra comes from Motion, NumberFlow and Base UI, plus every tab being imported up front. LCP is better (829 → 422 ms), but startup script and style time grew.
Approved: lazy-load the non-Home tabs, the detail views and LyricsView, with preloading (this also moves NumberFlow out); make sure Motion's features really load asynchronously; and test mounting the closed Now Playing sheet after first content.
Rejected: moving the Now Playing sheet behind the first tap, because opening it must stay instant. → Phase 7, tasks 4–5.
Blur (task 3): removing blur changes nothing measurable on desktop. The real cost is on a phone's GPU, and headless Chromium can't show that.
Approved now: replace the orbs' blur-[100px] with radial gradients that look the same. → Phase 7, task 6.
Waits for the phone test: removing backdrop-blur from sheets and bars.
Hosting: punkrose.fm doesn't resolve (NXDOMAIN), and there's no hosting config in the repo. The deploy-recovery decision waits until I know where the app is hosted.
Phase 1 — Test harness + baseline (no app code changes)

Goal: "before" screenshots and real performance numbers, with zero changes to app source.

Create the branch and commit this file to it.
Install @playwright/test as a dev dependency, plus the Chromium and WebKit browsers.
playwright.config.ts:
webServer runs the dev server on port 3100 with SPOTIFY_LIVE=0; baseURL: http://localhost:3100; reuseExistingServer: false.
Projects: iphone (devices['iPhone 15']), pixel (devices['Pixel 7']), iphone-reduced (iPhone 15 with reducedMotion: 'reduce') and desktop (Chromium, 1440×900).
Put the specs in e2e/. Make sure Vitest's include pattern doesn't pick them up, and add Playwright's output folders to .gitignore.
Mock state: check that mock mode renders a track with cover art, so Now Playing and Lyrics have content. If a deterministic state needs setup, use the existing mock tooling. Don't modify mock code without asking.
Baseline toHaveScreenshots:
Home
Now Playing open (mobile)
More drawer open
QueueModal open
Lyrics open (mobile)
Memories grid
Mix
desktop Home with the docked panel

For stable screenshots, wait for document.fonts.ready and images, and mask anything that changes on its own: progress bar, timestamps, floating notes, hero slideshow, vinyl and EQ bars.

Traces: rerun Phase 0's traces (a)–(d), following answer 1 above.
MOTION_BASELINE.md: write one with the trace results, the bundle baseline (299.79 kB gzip, re-measured on this branch) and the screenshot list. Every later phase compares against this file.

Verify: git diff main --stat touches no files under src/ (only test config, e2e/, package.json, the lockfile, .gitignore and the two .md files). Vitest still passes, and Playwright passes on all four projects.

Phase 1b — Harness fixes & diagnosis (before any motion work)

Goal: make the baseline trustworthy, and find out what's actually slow before adding animation on top of it. Do tasks 1–3 before touching anything under src/.

Commit the trace harness. If traces (a)–(d) came from an uncommitted script or one-off MCP calls, turn them into a committed script (e.g. under e2e/perf/) that runs all four with one command.
Use the same auth and proxy fulfillment for all four, including (a), so (a) measures the signed-in Home.
Use real-looking track IDs that don't trigger the loop described in task 6.
Re-baseline. Run each trace 3 times on the current production build and record the median in MOTION_BASELINE.md:
main-thread time
long-task count and longest task
Layout, RecalcStyle and Paint
LCP, for trace (a) only

Keep the Phase 1 single-run numbers in a short "superseded" note.

Separate build folder for E2E. Have next.config.ts read distDir from an environment variable (default .next), and have Playwright's webServer use .next-e2e. Add .next-e2e to .gitignore, and check whether the include in tsconfig.json needs updating.
Fill dev mock mode (src/mocks/ and the mock-only code branches, nothing else):
Point the mock cover URLs at local images in public/, so MobileMiniPlayer renders a real <img>.
Make the proxy route's mock branch return fixture data for playlists, recently played, saved tracks, top tracks, top artists and the queue, and make /api/memories work in mock mode. Reuse src/mocks/spotify/fixtures/ (the same data mockRoutes.ts uses).
Live-mode code paths must not change. Add or update Vitest tests that prove it.
Remove whatever in mockRoutes.ts is now redundant, but keep anything tests need for determinism.
Screenshots must not change.
Hydration mismatch: fix PlayerOverlays.tsx:158 so the server and the client render the same thing (read isLocalhost after mount). Then remove its workaround from stabilizeVisuals.
Infinite render loop (React #185): diagnose the setCurrentTrack loop in SpotifyPlayerUI.tsx and report the root cause.
Check what real data can trigger it: an unavailable, region-locked or removed track, a local file, a podcast episode, or a recentTracks list saved from an earlier session.
If real data can trigger it: first add a Vitest test that reproduces the loop, then fix it minimally.
If only mock IDs in live mode can trigger it: add a guard and say so.
Render profile (diagnose only, don't fix). In dev mock mode, use React's Performance Tracks in a Chrome trace or the React DevTools Profiler. Record each of these:
opening Now Playing
one tab switch
opening the More drawer
one second of normal playback

For each one, report:

which components re-rendered, and the top 10 by render time
whether the whole SpotifyPlayerUI tree re-renders because the open states live there

Also report what's behind the RecalcStyle cost in traces (c) and (d): roughly how many elements are affected, and whether :root CSS variable changes, backdrop-filter, or broad selectors are involved.

Verify:

Playwright screenshots are unchanged, and Vitest passes.
MOTION_BASELINE.md has the 3-run medians.
npm run dev on port 3000 and npx playwright test can run at the same time.
Phase 2 — Foundation + layout bug fixes

Goal: infrastructure in place, with GSAP's stacking trap and the z-index collisions fixed. Nothing should change visually apart from the specific bug fixes listed here.

Install motion and @base-ui/react.
Bump React: update react and react-dom to the latest 19.3.x so Vitest gets ViewTransition. If npm reports a peer conflict with Next 16.3.5, stop and report. Then run Vitest.
src/lib/motion/presets.ts, typed with Motion's Transition type. These values are starting points; all tuning happens in this file.
ts
export const spring = {
  snappy:  { type: "spring", visualDuration: 0.22, bounce: 0.12 }, // pills, toggles, small UI
  sheet:   { type: "spring", visualDuration: 0.38, bounce: 0.06 }, // sheets, full-screen panels
  playful: { type: "spring", visualDuration: 0.5,  bounce: 0.28 }, // stickers, likes, kawaii accents
};
export const exitTween = { type: "tween", duration: 0.2, ease: [0.32, 0.72, 0, 1] };
export const stagger = { each: 0.04, maxItems: 8 };
MotionProvider (client component), mounted in layout.tsx inside the existing providers. It should:
Wrap the app in LazyMotion, loading the domMax features asynchronously, with strict on.
Wrap that in MotionConfig reducedMotion="user".
From here on, use m.* components only, never motion.*.
Mobile breakpoint hook: add an SSR-safe hook for < lg that causes no hydration mismatch, or reuse one if it already exists.
Remove GSAP:
Rebuild the MusicWorld.tsx entrance with Motion: fade in, rise 20px, a spring with a slight overshoot (≈ visualDuration: 0.6, bounce: 0.2), and no animation under reduced motion.
After the entrance finishes, SpotifyPlayerUI's root must have computed transform: none. Check this in the browser, because it's what un-traps the fixed overlays.
Remove gsap from the dependencies and update the mock in MusicWorldSwitch.test.tsx.
z-index scale: define CSS variables in globals.css, use them through Tailwind v4 (e.g. z-(--z-modal)), and replace the hard-coded z-index values on every overlay and bar:
Token	Value	Used by
--z-content	10	content column
--z-chrome	30	PlayerHeader, MobileMiniPlayer, MobileBottomNav
--z-banner	35	FreeTierNotice, Reconnecting/Error pills, SpotifyRestingBanner
--z-player-sheet	40	mobile NowPlayingPanel
--z-overlay	50	LyricsView (mobile), More drawer
--z-modal	60	Queue, MemoryEditor, AddToPlaylist, CreatePlaylist, RemovePlaylist and AddLyrics modals
--z-popover	70	TrackActionsMenu, VolumePopover
--z-blocking	90	Connect Spotify / Session Expired modal

The cursor stays topmost, as it is now. If a component needs a different order than this table, report it rather than inventing a new level. Include a before → after table for each component in your report.

FreeTierNotice: position it so it clears the mini-player, the bottom nav and env(safe-area-inset-bottom). Explain how you calculated the offset.
PlayerHeader: make its total height 56px + env(safe-area-inset-top), so the usable area stays 56px on notched iPhones, and confirm the content below is offset by the same amount.
Ambient layer diet (moved from Phase 6), below lg:
Cut the floating notes from 25 to about 8.
Pause the notes and the orb pulse while Now Playing or LyricsView is open.
Fix the rotation bug: set each note's random tilt with the CSS rotate property instead of transform: rotate(), so animate-float's transform stops overwriting it.
Non-composited animations (report only, don't fix). Use DevTools' non-composited animation diagnostics, or Lighthouse's "Avoid non-composited animations" audit. List which continuously running animations cause per-frame main-thread work, and why (the animated property, CSS variables in keyframes, filters, and so on). Check:
floating notes
orbs
SoundWaves bars
vinyl spin
MobileMiniPlayer's progress hairline
ProgressBar
Cursor work on touch devices. In mobile emulation with touch, check whether CursorProvider or HelloKittyCursor run any state updates or event listeners. If they do, skip that work unless (hover: hover) and (pointer: fine) matches. Desktop cursor behavior must not change.

Verify:

Playwright matches the baselines. Only a FreeTierNotice screenshot may change; report it if so.
Vitest passes, and the root's computed transform is none.
Report the bundle change vs. the baseline.
Re-run trace (a), plus a 10-second idle trace on mobile Home (3-run median each). Report per-frame RecalcStyle before and after task 10.
Phase 3 — Now Playing sheet (the hero interaction)

Goal: below lg, tapping MobileMiniPlayer opens the full Now Playing sheet while the cover flies up and turns into the spinning record. Dragging the sheet down sends it back. The animation must start within a frame or two of the tap.

Approach (changed in v4 after the Phase 1b profile). Opening currently costs a ~200 ms long task, mostly style and layout from switching the panel out of display: none, and mounting the sheet on open would make that worse. So keep the single, always-mounted NowPlayingPanel, and change its closed mobile state from "not displayed" to "laid out but invisible". Opening then needs almost no main-thread work, and the cover morph uses a temporary flying copy of the cover (a FLIP clone) instead of layoutId.

Phase 2 follow-up: first paint (measure only). Motion's initial state for the MusicWorld entrance is now in the server HTML, so the app shell stays invisible until hydration. Using the trace harness, measure FCP and LCP for trace (a) (3-run median) on the commit before Phase 2 (7538a3f) and on the current commit, and report both. Don't change anything; I'll decide if FCP got notably worse.
Closed state below lg:
The sheet keeps its open layout (fixed inset-0), but is visibility: hidden, opacity: 0, pointer-events: none and inert.
Pause everything inside it while it's closed: vinyl spin, SoundWaves bars, .kitty-play-pulse, the ProgressBar rAF loop and any other loop or timer. Reuse existing pause mechanisms (such as the .tab-hidden hook) where possible.
Resume them only after the open morph lands, not at the tap, and pause them again as soon as closing starts. This keeps the morph's frames free of their per-frame cost.
If a track changes while the sheet is closed, skip or pause VinylRecord's sleeve transition.
The docked desktop layout (lg+) is unchanged.
Record a 10-second idle trace with the sheet closed, before and after this change, and report the difference.
Open and close choreography:
The sheet container itself doesn't slide. Its surface fades in (about 150ms).
The sections (header, meta, ProgressBar, controls, queue) each rise 12px and fade in, starting after about 80ms with a 40ms stagger.
Closing reverses this with exitTween.
Nothing unmounts, so drive this from isMobilePlayerOpen with m.* components; AnimatePresence isn't needed here.
Cover-to-record morph (FLIP clone):
Add a transform-free wrapper around the circular record container, outside .vinyl-perspective. This is the morph target.
On open, measure the mini-player cover's rectangle and the record wrapper's rectangle. The sheet is already laid out, so the target rectangle is final.
Render a temporary position: fixed copy of the cover image at the mini-player's rectangle, in a portal just above --z-player-sheet. Hide the mini cover and the real record, then animate the copy to the record's rectangle with spring.sheet, using transforms only (x, y, scale).
Don't animate border-radius: it repaints every frame. As the copy lands, crossfade it into the real round record with opacity, then remove the copy.
Closing (Minimize button or drag dismissal) runs the same morph in reverse, measured from wherever the record actually is at that moment, including any drag offset.
Interruptions: a tap mid-animation must reverse smoothly, not jump. Rapid open/close must never leave the copy on screen or the mini cover hidden.
Drag to dismiss:
Add a visible grab handle above the header. Dragging starts only from the handle and header area: use useDragControls with dragListener={false}.
Use drag="y". The sheet can't go above its open position and resists elastically downward.
Dismiss when the sheet is dragged past about 25% of the viewport height, or released moving down faster than about 500 px/s. Otherwise spring back with spring.sheet.
While the sheet is dragged, fade the surface in proportion, using motion values rather than React state.
On dismissal, run the reverse morph from the dragged position.
Touch handling: set touch-action: none on the handle and on ProgressBar's track, and overscroll-behavior: contain on the sheet's scroll areas.
Queue reorder: check whether HTML5 drag-and-drop works on touch at all. Just report; the arrow buttons are the fallback.
The existing Minimize (ChevronDown) button keeps working, using the reverse morph.
Background: while the sheet is open, make the main column inert and stop .mw-content-column from scrolling behind it.
Reduced motion: open and close become a 150ms opacity fade. No flying copy, no stagger. Drag-to-dismiss still works, without spring overshoot.
Desktop (lg+): unchanged. Confirm this.
Mini-player progress hairline (moved from Phase 6): replace its width transition with transform: scaleX(...) written directly to the DOM, the way ProgressBar already does. It then runs on the compositor, and the mini-player stops re-rendering every second. The hairline must look the same, including its origin and its rounded ends, if it has any.

Verify:

Trace (b), 3-run median vs. baseline: the longest task at the tap should be well below the 199.7 ms baseline. Also report the time from the tap to the first animated frame.
Idle trace: 10 seconds with the sheet closed, before vs. after (from task 1). Also report Layout and Paint on mobile Home before vs. after task 8.
During the morph: report per-frame RecalcStyle and any long task between the tap and the morph landing.
If you see jank, suspect the backdrop-blur on MobileMiniPlayer and MobileBottomNav first. Report what you find; don't change it in this phase.
Manual checks:
a fast flick down
a slow drag released halfway (it should spring back)
tapping the mini-player twice quickly, and pressing Minimize mid-open
scrubbing the ProgressBar and scrolling the queue (the sheet must not move)
resizing across lg while the sheet is open
a track change while the sheet is closed, then opening it
Playwright: update only the Now Playing baselines.
Recording: attach a browser recording of the interaction.
Phase 4 — Sheets & overlays

Goal: every bottom sheet and modal animates in and out, can be swiped away on mobile, and never lets the page behind it scroll. Read "Phase 4 prep findings" first.

Do task 0 first. Then build the shared pieces (tasks 1–3), then migrate one sheet at a time (task 4), committing after each sheet.

Phase 3 follow-ups:
QueueModal baselines: update queue-modal for iphone and iphone-reduced, after confirming that the only diff is Now Playing's grab handle showing behind the backdrop.
Cheaper tap: in the open handler, measure both rectangles before making the sheet visible. The sheet is already laid out, so the measurements are valid. Alternatively, cache the rectangles and refresh them on resize with a ResizeObserver. Either way, the tap shouldn't force a second style and layout pass. Report tap-to-first-frame and the longest task (trace b, 3-run median) before and after.
Inline QueuePanel: turn off HTML5 draggable on touch devices. It can't work there, and reordering lives in QueueModal.
ResponsiveSheet:
Which component: a Base UI Drawer below a breakpoint and a Base UI Dialog above it.
Put the Drawer inside Drawer.Viewport; without it, swipe handling and touch scroll-locking are off.
The breakpoint is a prop: sm by default, and lg for the More drawer, because it belongs to the mobile nav, which exists up to lg.
Props: open, onOpenChange, onOpenChangeComplete, title, children, and optional snapPoints, initialFocus, finalFocus and dismissible (false while a save or delete is in flight). Use the z tokens.
Animation: enter and exit through data-starting-style and data-ending-style, using CSS transitions on transform and opacity only. Use easing cubic-bezier(0.32, 0.72, 0, 1): about 400ms in and about 250ms out. The backdrop fades.
Touch: give the backdrop touch-action: none, and inner scroll areas overscroll-behavior: contain.
Text fields: sheets with text fields wrap their content in Drawer.VirtualKeyboardProvider, with a scrollable body.
Fresh state on every open: keep stateful content (form fields, tabs, search filters) inside the popup, so it resets naturally each time the sheet opens. Base UI unmounts popup content after the close animation unless keepMounted is set; confirm this in 1.9.0.
Keep content through the exit animation. Today several sheets are mounted conditionally ({addingTrackUri && …}, {removingPlaylist && …}, {editingPlaylist && …}), and MemoryEditorModal returns null as soon as its entity is cleared. Both cut the exit animation off.
Mount each sheet unconditionally, with open={Boolean(x)}.
Add a small shared hook that keeps the last non-null value (track URI, playlist, entity, memory) until onOpenChangeComplete reports that closing has finished.
Overlay stack + background lock. Base UI only nests sheets that are React descendants of each other, and NowPlayingPanel and LyricsView aren't Base UI components at all. Add a small overlay-stack context that records the order of open layers: the Now Playing sheet (from Phase 3), LyricsView and every ResponsiveSheet.
Escape: window-level Escape handlers (including LyricsView's) act only when their layer is on top, so Escape closes exactly one layer.
Background lock: while any layer is open, .mw-content-column is inert and can't scroll. Base UI's scroll lock only covers <html> and <body>, which don't scroll in this app. Reuse Phase 3's background lock rather than adding a second one.
Phase 5's back-gesture task builds on this stack.
Migrate each sheet's shell, simplest first. Keep each one's content and logic.
RemovePlaylistModal proves out the pattern:
initial focus on Cancel
no dismissal while the delete is pending
the playlist name stays visible during the exit animation (task 2)
More drawer:
Use a Drawer up to lg.
Make the More button the trigger, so focus returns to it on close.
Remove the manual window Escape listener.
"New Playlist" closes More and opens CreatePlaylist. Check that the hand-off looks right, and report.
CreatePlaylistModal (both new and edit):
Keep the form state inside the popup (task 1), so it shows the right playlist each time it opens.
Focus Name when opened with a mouse or keyboard. On touch, keep focus on the popup so the keyboard doesn't jump open mid-animation.
No dismissal while saving.
Extract the form body as a shared CreatePlaylistForm for the next step.
AddToPlaylistModal:
Its switch to the create form happens inside the same sheet, using CreatePlaylistForm. The title switches between ADD TO PLAYLIST and CREATE PLAYLIST.
Focus moves to Name when switching to the form, and back to "Create New Playlist" on cancel.
When it's opened from TrackActionsMenu, pass finalFocus as a ref to the menu's button, because the clicked menu item unmounts.
QueueModal:
Snap points at half and full height. Pad the popup's bottom the way Base UI's snap-point example does, so the footer stays visible at the half point.
Opening: sync the tab to initialTab on every open (task 1 handles this if the tab state lives in the popup). Don't auto-focus #queue-search on touch.
Reorder: below sm, turn off HTML5 draggable on the rows, since the up/down buttons are the mobile way to reorder. If anything in the list still fights swipe-to-dismiss, add data-base-ui-swipe-ignore.
Nesting: when AddToPlaylist is opened from the queue, render it inside QueueModal's tree so Base UI nests it properly: one Escape, one backdrop, and nested styling on the parent.
MemoryEditorModal:
Add backdrop-tap and Escape dismissal; it has neither today.
Handle the keyboard as in task 1, and focus the note when opened with a mouse or keyboard.
AddLyricsModal:
Below sm it becomes a bottom sheet with a scrollable body and keyboard handling.
Escape closes only this sheet, not LyricsView behind it (task 3).
SyncOffsetControl's modal (inside LyricsView): migrate it too if that's trivial; otherwise report.
iOS zoom on focus. iOS Safari zooms the page when a text field with text smaller than 16px gets focus. MemoryEditorModal (14px) and AddLyricsModal (13px) are affected. Check every text field in the app, including the header search and the queue search, and make each one at least 16px on touch devices. Report the list.
LyricsView below lg: wrap it in AnimatePresence: enter with a 24px rise and fade (spring.sheet), exit with exitTween. Register it in the overlay stack. Don't change its desktop behavior, its scroll or the "Back to now" logic.
TrackActionsMenu: give it a fast fade-and-scale in and out (≤150ms) with AnimatePresence. VolumePopover already has transitions; leave it alone.
Accessibility & the back gesture:
Every sheet gets a focus trap, Escape to close, focus returning to its trigger, and an accessible title.
Base UI drawers register an Android CloseWatcher on Chromium, so the back gesture may already close them. Report what the back gesture does for each layer: drawers, dialogs, Now Playing and Lyrics.
Don't add any history handling yet; that's Phase 5.
Bottom offset variable: replace FreeTierNotice's hard-coded 140px with one CSS variable for the height of the mobile bottom bars (MobileBottomNav, plus MobileMiniPlayer whenever it's shown). The components keep it up to date themselves, for example with a ResizeObserver. Use the variable for every other UI element anchored to the bottom of the screen too. If the mini-player can be hidden (for example, with no track loaded), the offset follows it.

Verify:

Traces: open and close the More drawer and QueueModal, and compare with baseline (d).
Playwright: update baselines only for the sheets you changed.
Manual checks:
Every sheet: open it, then close it each way: swipe, close button, backdrop tap and Escape. The exit animation must play with its content still showing.
Keyboard, in WebKit: Create, AddToPlaylist's create form, MemoryEditor and AddLyrics. No zoom on focus, and the fields stay above the keyboard.
Stacking: AddToPlaylist from TrackActionsMenu inside Now Playing; AddToPlaylist from the queue; MemoryEditor from Now Playing; AddLyrics inside Lyrics. One Escape closes exactly one layer.
Background: the page can't scroll or rubber-band behind any open sheet.
Pending states: Create and Remove can't be dismissed while their request is in flight.
Phase 5a — Navigation behavior: back stack, tab caching, back gesture

Read "Phase 4 findings & answers" and "Side-audit findings" first, and do the tasks in order. Task 0 is measure-only, and task 1 is the foundation for everything after it.

Phase 4 follow-up (measure only, don't change anything):
Per-interaction breakdown of trace (d). For each of More open, More close, Now Playing open, Queue open, Queue close and Minimize, report:
tap-to-first-frame
the longest task
what that task is made of: script and React commit, style, layout and paint

Measure the same interactions on b2f0479 (before Phase 4's code) and on the current commit. Before Phase 4, More and Queue appeared instantly, so for those compare tap-to-first-visible-frame.

Backdrop blur A/B: repeat the current-commit measurements with backdrop-blur-xs removed from the sheet backdrops, as a temporary local change. Revert it, and don't commit it.
Load cost: trace (a), 3-run median (FCP, LCP, longest task), compared with Phase 3. Is the larger bundle slowing the first load?
Bundle growth: which chunks grew in Phase 4, by how much, and whether Base UI is now part of the initial load for /.
Navigation stack (in useMusicNavigation.ts). Today "back" is hard-coded: albums and artists always go back to Search, and playlists always go back to PlaylistsTab. New views also open at whatever scroll position the previous view had. Replace this with a small in-memory stack of views:
What each entry records: the view (tab plus selected IDs), the card that was tapped to open it (Phase 5b needs this for the reverse morph), and .mw-content-column's scroll position when the user left it.
Opening a detail view pushes an entry and shows the new view scrolled to the top. Back pops the entry and restores the previous view and its scroll position.
Switching tabs with the bottom nav or sidebar: each tab remembers its own last view and scroll position, as native apps do. Tapping the tab you're already on returns it to its root view, scrolled to the top.
Highlighting: while a detail view is open, MobileBottomNav highlights the tab it was opened from. Search (opened from the header) highlights nothing.
Vibes: VibesSection's local selectedVibeId joins the same stack, so the vibe detail's back button behaves like the others.
Transitions: wrap every navigation update in startTransition here, in one place (Phase 5b needs it).
Vitest tests:
opening a view and going back restores the previous view and its scroll position
switching tabs keeps each tab's state
tapping the active tab again resets it
back from an artist opened in Mix returns to Mix
Tab-caching experiment (measure, keep only if it helps): keep each visited mobile tab mounted inside React <Activity>, hidden while it isn't active.
Fix this first: HeroSlideshow freezes for good if it's hidden in the middle of a crossfade. Its cleanup cancels the fade timer but leaves isFading stuck at true. Make hiding finish or cancel the crossfade cleanly so the slideshow resumes when shown again, and add a test.
Tab state: tabs keeping their local state (the open vibe detail, search filters, time ranges) is the intended behavior and matches task 1.
Scroll position: task 1's per-tab scroll memory takes care of the shared scroll container.
Measure: trace (c) (3-run median) with and without <Activity>: script time per switch, longest task and memory. Keep it only if it clearly helps; otherwise remove it and report the numbers.
Back gesture. Make this a separate commit so it can be reverted on its own.
Overlays use CloseWatcher, not history.
Base UI drawers already close on the Android back gesture through CloseWatcher.
Give Now Playing, LyricsView and the Dialog-mode sheets (sm and up) the same behavior: when the overlay stack opens one of them, register a CloseWatcher (where the browser supports it), and close that layer when it fires.
Create each watcher in the same tap that opens the overlay. Chrome groups watchers created without a fresh user action, and one back press could then close more than one layer.
Don't push history entries for overlays.
Navigation uses history:
Push a history entry for each forward navigation in the task 1 stack, and pop the stack on popstate.
Route the in-app back buttons through history.back(), so both paths stay in sync.
If the browser reports that it already animated a swipe-back (hasUAVisualTransition on the popstate event, where supported), skip our own transition.
A reload still lands on Home, as it does today.
Rule: one back press always closes exactly one thing. That's the top overlay if one is open; otherwise it goes back one view; and at the root of Home it leaves the app.
Report how it behaves in Android Chrome emulation and in WebKit (iOS Safari).

Verify:

Tests: Vitest passes, including the new stack tests, and the full Playwright suite is green (ground rule 12).
Back behavior: for each detail type, open it from every source listed in Phase 5b, task 3, and check that back returns to the right view and scroll position. Use both the in-app back button and browser back.
Back gesture (Android Chrome emulation): with More open → closes More; with Queue open over Now Playing → closes Queue only; with Lyrics open → closes Lyrics; in an album opened from Mix → back to Mix; at Home's root → leaves.
Report: the task 0 numbers and the task 2 with/without numbers.
Phase 5b — Navigation animations: transitions, morphs, indicators, lists
Follow-ups from 5a.2 (do these first, each in its own commit):
Double-tap guard on the real sheets. Apply the loading shell's guard to the loaded Drawer and Dialog too: ignore backdrop presses on the opening trigger's area during the first ~500 ms after opening. Escape, the close button, back and backdrop taps elsewhere still close the sheet immediately.
Now Playing double-tap. A second quick tap on the mini-player while Now Playing is opening must not close it. Minimize mid-open still reverses smoothly. Update the Phase 3 test that expected the old behavior.
Flaky test: find the root cause of the iphone-reduced "Pending states: CreatePlaylistModal" timeout. If something is still animating under reduced motion, fix that. Only if the cause really is a test wait, fix the wait. Don't just raise the timeout.
Tab switches with <ViewTransition>:
A view transition starts only after React has rendered the new view, so render time is the delay between the tap and the animation.
Wrap the keyed view in .mw-content-column in <ViewTransition>, with a short custom animation defined through CSS view-transition classes: fade plus a 6–8px rise, ≤220ms.
Once this works, remove .mw-view-enter from the wrapper. Grep before deleting the CSS class.
Navigations started inside Now Playing or Lyrics (artist or album links): don't run a view transition. A view transition would freeze the sheet's closing animation in its snapshot. Instead, swap the content underneath instantly while the sheet closes, so the closing sheet reveals the new page.
Persistent elements must not flash. PlayerHeader, MobileMiniPlayer, MobileBottomNav, PaletteBackground and the ambient layer must stay completely still during transitions. Check this with a recording. Fix it either by giving them their own view-transition names or by excluding them, whichever is cleaner, and explain your choice.
Card-to-detail morphs (sources and targets come from the Phase 5 prep audit):
Opens	Sources (tapped card)	Target
Playlist	HomeTab Continue Listening cards; PlaylistCard (MixSection, SearchResults); PlaylistsTab rows (PlaylistCover); MemoryCard	PlaylistHeader's 160px image
Artist	ArtistCard (MixSection, SearchResults); MediaRow circles (FrequenciesSection, VibesSection); MemoryCard	ArtistHeader's round image
Album	AlbumCard (ArtistDetail, SearchResults)	AlbumHeader's image
Vibe	VibesSection grid cards	the vibe detail's 160px cover
Name only the tapped card (the Phase 5a stack records it) and the matching header. Never name every card.
Some sources are 2×2 collages while the header shows a single image. The default crossfade between the old and new snapshots handles that.
Going back morphs into the same card if it's on screen; otherwise it uses the tab fade.
Inner scroll containers: 5a.1 removed the vibe detail view's (a85acf3). Check whether ArtistDetail's inner scroll container causes the same double scrolling or breaks scroll restoration. If it does, fix it the same way, and report.
Indicators:
MobileBottomNav has no indicator element today; each button toggles its own background. Add a single pill that glides between items using layoutId and spring.snappy, following the highlight rules in Phase 5a, task 1. It fades out when nothing is highlighted. Keep the icon scale effect.
SegmentedControl (used in both MixSection and VibesSection): same approach, with the layoutId scoped to each instance (for example with useId()) so the two never connect, since both can stay mounted under <Activity>.
Keep both indicators out of the view transition (see task 2).
Staggered entrances in HomeTab (Continue Listening, Recently Played), MixSection, the VibesSection grid, MemoriesSection and PlaylistsTab rows:
Items rise and fade in using stagger.each, for the first stagger.maxItems visible items only. Later items appear without animation.
Animate only on a view's first mount: not when TanStack Query refetches, when the list re-renders, or when a cached tab is shown again.
MemoryCard keeps its tilt (--memory-tilt): animate a wrapper, not the card itself.
Speed: keep every navigation transition at or under 250ms. React waits for a running view transition to finish before starting the next one, so test rapid tab taps specifically and report whether they feel laggy.

Verify:

Traces: five fast tab switches in a row; card → detail → back for a playlist, an artist, an album and a vibe.
Tests: Vitest passes. The full Playwright suite is green, and the iphone-reduced project shows no movement.
Recording: attach a browser recording of tab switches and one card-to-detail morph and back.
Phase 6 — Polish, performance budget & ship readiness
FrequenciesSection: show the stat numbers with @number-flow/react, respecting reduced motion.
(The hairline fix moved to Phase 3, task 8.) Don't change the notes' drop-shadow or the orbs' animation here; task 3 covers the blur cost.
Blur cost: in a throttled production trace, measure the blur-[100px] orbs and the backdrop-blur on MobileMiniPlayer, MobileBottomNav, PlayerHeader and the modals. If they're a measurable cost, propose cheaper mobile options (a more opaque surface, a smaller radius, a pre-blurred image) but don't apply them yet.
Session check and the "Connect Spotify" flash (the side audit found the cause):
The flash: SpotifyPlayerUI ignores the session query's pending state, so while /api/spotify/session is in flight, token is null and the Connect overlay shows. Pass the pending state to PlayerOverlays and show Connect only once the check has finished. Until then, show the normal shell (skeletons are fine).
Second bug: a visitor with no session at all gets a 401 "No active session", which currently ends in the "Session expired" modal. Tell the two cases apart: no session shows Connect, and an expired session shows Session Expired.
Add Vitest tests for all three states: checking, signed out and expired. Keep the change minimal, and explain it.
Android haptics:
Add a tiny haptic() helper that calls navigator.vibrate(8) only when the API exists.
Fire it on: Like toggle, a sheet snapping or dismissing, and play/pause. Never fire it on scroll.
It does nothing on iOS, and that's expected.
Service worker and deploys. The side audit found that sw.js caches nothing, so new code reaches users when they reload, but there are still problems to fix:
Registration race: ServiceWorkerRegister registers only inside a load listener that's added after hydration, so if load has already fired, it never registers or updates. Register immediately when the document has already loaded, and remove the listener on unmount.
Update settings: register with updateViaCache: "none", serve /sw.js with Cache-Control: no-cache from next.config.ts, and wrap skipWaiting() in event.waitUntil.
Updates on resume: check for a new worker when the app returns to the foreground (visibilitychange, at most every few minutes), so installed PWAs don't stay on old code until they're relaunched.
Stop routing every request through the worker. Today it calls respondWith(fetch(...)) for every request, including Spotify API calls, images, POSTs and /api, for no benefit. Don't intercept non-GET, cross-origin, /api/* or media requests. Afterwards, confirm Chrome still reports the app as installable (DevTools → Application → Manifest).
Deploys during an open session: an open session can request JS chunks that a new deploy has removed. Find out where the app is hosted and report it. If it's Vercel, recommend turning on Skew Protection; otherwise, propose a one-time reload when a chunk fails to load. Don't build either until I confirm.
Report trace (a) before and after this task.
Bundle and startup (report only):
Base UI is already lazy (5a.1). List the five largest chunks in the initial load for / and what's in them.
In one session (ground rule 13), measure trace (a) on fbd3a11 (the end of Phase 2, when the longest task on load was ~178 ms) and on the current commit. Report whether startup got slower since then, and why.
Propose ways to cut the initial JS and the startup long task, with an estimated saving for each. I'll decide what to apply.
Tab-switch cost A/B (report only). In one session (ground rule 13), measure trace (c) and 5b-fast-tabs on three versions:
the current commit
tab switches without <ViewTransition> (card morphs still on)
no pill glide and no staggers

For each version, report per-switch tap-to-first-frame, the long tasks, and dropped frames during the transition. Make versions 2 and 3 temporary local changes: revert them, and don't commit them.

Verify:

Repeat all four baseline traces on a production build, and give me a side-by-side table (baseline vs. now).
The full Playwright suite passes on all four projects.
Chrome still reports the app as installable.
Phase 7 — Apply the Phase 6 decisions

Read "Phase 6 findings & decisions" first. Follow ground rules 13 and 16, and commit each task separately.

Reference numbers first (measure only). Before you change anything, use measure-detailed.mjs on the current commit to record traces a, b, c, d and 5b-fast-tabs (3-run medians): dropped frames, per-tap tap-to-draw and the longest task. Every later task compares against these numbers, measured in this same session.
No view transition on tab switches.
Remove <ViewTransition> from tab switches. Use a short CSS fade on the incoming view instead: opacity only, about 150 ms, on the compositor. Under reduced motion, there's no fade.
Keep <ViewTransition> only for card-to-detail morphs and the matching Back.
The header, mini-player and bottom nav still stay completely still.
Cheaper pill and stagger (keep the look, cut the cost):
MobileBottomNav pill: a single element that moves with a CSS transform transition, positioned by tab index (the bar is an equal-width grid). No layoutId and no measuring. Use an easing close to spring.snappy, for example a CSS linear() spring curve. The pill still fades out when nothing is highlighted.
SegmentedControl: use the same CSS approach if its items have equal widths. Otherwise keep Motion's layoutId there, because it changes rarely. Report your choice.
StaggerItem: replace the Motion components with one CSS keyframe animation (opacity plus a small rise), delayed with animation-delay: calc(var(--i) * 40ms). Keep the current rules: the first 8 items only, first mount only, and nothing under reduced motion.
Goal: traces c and 5b-fast-tabs close to Phase 6's v3 numbers, with 0 dropped frames.
No lost taps on WebKit.
Turn MobileBottomNav's native pointerdown recovery into one shared helper. Use it for the bottom nav, every Back button, the cards that open a detail view, and SegmentedControl.
One tap must always cause exactly one action. Extend the navigation-count tests from 24cac50 to cover the new users of the helper.
Verify with the Check 2 probe: 0 dropped taps on WebKit while a card-to-detail morph runs.
Smaller first load:
Lazy-load the non-Home tabs, the detail views, SearchResults and LyricsView with next/dynamic.
Preload their chunks after the first content renders, the same way as the sheets.
If a tab is opened before its chunk arrives, show a light skeleton for that tab, never a blank screen.
This also takes @number-flow/react out of the first load, because FrequenciesSection becomes lazy.
Motion's features: check that LazyMotion's features really load asynchronously, as Phase 2 intended. If the Motion feature runtime is in the initial chunks, fix that.
Not doing: don't move the Now Playing sheet behind the first tap (Phase 6, proposal 4). Opening it must stay instant.
Mount the closed Now Playing sheet after first content (experiment):
Mount the closed sheet right after the first content renders, instead of at startup, the same way the sheets preload.
Keep the change only if trace (a) improves and opening Now Playing stays just as fast once the sheet is mounted (trace b and tap-to-first-frame).
If the mini-player is tapped before the sheet is mounted, it must still open. Report the delay.
Glow orbs without blur.
Replace the blur-[100px] filter on the two orbs in MusicWorld.tsx with radial-gradient circles that look the same. Compare old and new screenshots side by side, and update the affected baselines (ground rule 12).
Leave every backdrop-blur as it is until the phone test.
Trace (d)'s longest task (report only): say which interaction in trace (d) produces the 230.8 ms task, and what it's made of.

Verify:

Same-session before/after table (task 0 numbers vs. the end of the phase) for traces a, b, c, d and 5b-fast-tabs: dropped frames, tap-to-draw, longest task and main-thread time.
Bundle: initial JS for / vs. fbd3a11 and vs. Phase 6.
Tests: typecheck, Vitest and the full Playwright suite are all green.
Real-phone test (for me, after Phase 7)

Test a production build with my real Spotify account on my iPhone (in Safari and as the installed PWA) and on an Android phone. Two ways to reach it:

a preview deploy of feat/mobile-motion, with its callback URL added to the Spotify app's redirect URIs, or
an HTTPS tunnel to next start on my PC. A plain LAN address won't work for sign-in, because Spotify only accepts HTTPS redirect URIs (apart from 127.0.0.1).

Checklist:

Now Playing: open it, flick it away, drag halfway and let go, Minimize.
Sheets: swipe each one away and tap the backdrop. The keyboard in Create Playlist and Memory Editor must not zoom.
Android back: back through the layers.
Navigation: rapid tab switching (does it feel laggy?), card → detail and back, lists appearing, and scroll position kept on Back.
Endurance: 10 minutes of normal use. Watch for heat, stutter and battery drain.

The results decide whether to remove backdrop-blur from sheets and bars, and which springs or durations to retune in presets.ts.

After Phase 7 and the phone test

Any tuning from the phone test goes in as a small last commit. Then feat/mobile-motion is merged into main and deployed.