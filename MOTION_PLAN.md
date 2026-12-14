MOTION_PLAN.md — Mobile motion & smoothness plan (spotify-wrapper / punkrose.fm)

For the coding agent. Read this file and UI_STRUCTURE.md before every phase. Do only the phase you are asked to do, then stop and report. v5: adds the Phase 2 findings and an answer to your question. Phase 3 gains tasks 0 (a first-paint check) and 8 (the hairline fix, moved from Phase 6), and starts the sheet's animations only after the morph lands. Phase 4 gains task 9 (a bottom-offset variable).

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
Decisions already made

Don't swap these out. If one causes a real problem, flag it in your report.

Job	Choice	Notes
Component animation engine	motion (motion/react)	Exit animations, shared-element morphs (layoutId) and drag with momentum. Load it via LazyMotion and use m.* components.
Bottom sheets & modals	@base-ui/react, used directly: Drawer below sm, Dialog at sm and up	Don't set up shadcn. Don't add Vaul.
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

Goal: every bottom sheet and modal animates in and out, and can be swiped away on mobile.

Shared ResponsiveSheet:
Base UI Drawer below sm, Base UI Dialog at sm and up.
Props: open, onOpenChange, title, children and optional snapPoints. Use the z tokens.
Animation: enter and exit through data-starting-style and data-ending-style, using CSS transitions on transform and opacity only. Use easing cubic-bezier(0.32, 0.72, 0, 1): about 400ms in and about 250ms out. The backdrop fades.
Portal check: Base UI renders into a portal on <body>, outside SpotifyPlayerUI. Check that theme classes, fonts or CSS variables applied on SpotifyPlayerUI's root still reach the portaled content (the palette variables live on :root, so those should be fine). Report anything that's lost.
Migrate the shell only, one at a time. Keep each component's content and logic. Components that currently return null when closed become controlled through open. Order:
More drawer (MobileBottomNav)
QueueModal
MemoryEditorModal
AddToPlaylistModal, keeping its internal switch to the CreatePlaylist form inside one sheet rather than closing one sheet and opening another
CreatePlaylistModal
RemovePlaylistModal
AddLyricsModal

For QueueModal, try snap points at half and full height. If queue reorder conflicts with swipe-to-dismiss, mark the list with data-base-ui-swipe-ignore and tell me.

On-screen keyboard: MemoryEditorModal, CreatePlaylistModal and AddLyricsModal have text inputs. On iOS the sheet must stay above the keyboard without jumping. Test it and report what you saw.
Stacking: AddToPlaylistModal can open from TrackActionsMenu inside the Now Playing sheet. Check Base UI's docs for nested dialogs and drawers, then make sure z-index, focus, Escape and close order are all correct. Explain how you handled it.
Background scroll: the page scrolls in .mw-content-column, not on <body>, so a document-level scroll lock doesn't cover it. Make sure the background can't scroll or rubber-band behind open sheets on iOS, and explain how.
LyricsView below lg is already conditionally rendered. Wrap it in AnimatePresence: enter with a 24px rise and fade (spring.sheet), exit with exitTween. Don't change its desktop behavior, its scroll or the "Back to now" logic.
TrackActionsMenu is conditionally rendered and currently pops. Give it a fast fade-and-scale in and out (≤150ms) with AnimatePresence. VolumePopover already has transitions; leave it alone.
Accessibility: focus trap, Escape to close, focus returning to the trigger, and an accessible title on each sheet. Report whether the Android back gesture closes the sheet or navigates away. Don't change that behavior yet.
Bottom offset variable: replace FreeTierNotice's hard-coded 140px with one CSS variable for the height of the mobile bottom bars (MobileBottomNav, plus MobileMiniPlayer whenever it's shown). The components keep it up to date themselves, for example with a ResizeObserver. Use the variable for every other UI element anchored to the bottom of the screen too. If the mini-player can be hidden (for example, with no track loaded), the offset follows it.

Verify: trace the More drawer and QueueModal opening and closing and compare with baseline (d). Update Playwright baselines only for the sheets you changed, and run the manual keyboard, stacking and background-scroll checks above.

Phase 5 — Navigation: tabs, details, indicators, lists
Transitions: in useMusicNavigation.ts, wrap the state setters (activeTab and the selected playlist, album and artist IDs) in startTransition, so it happens in one place. Do the same for selectedVibeId in VibesSection. 1a. Tab-caching experiment (measure before adding view transitions). Keep each mobile tab that has been visited mounted inside React <Activity>, with mode="hidden" while it isn't active, so switching back to it doesn't re-mount it.
Hidden Activity content uses display: none, so showing it still costs style and layout, but it skips React's mount work.
Effects in hidden content are cleaned up and re-run when it's shown again. Check that TanStack Query and any timers behave correctly.
.mw-content-column is one scroll container shared by every tab. Report what happens to the scroll position.
Measure trace (c) (3-run median) with and without it, and report script time per switch, the longest task and memory.
Keep it only if it clearly helps; otherwise remove it and report the numbers.
Tab switches:
A view transition starts only after React has rendered the new tab, so render time is the delay between tap and animation. Do item 1a first.
Wrap the keyed view in .mw-content-column in <ViewTransition>, with a short custom animation defined through CSS view-transition classes: fade plus a 6–8px rise, ≤220ms.
Keep the current scroll-position behavior on tab change.
Once this works, remove .mw-view-enter from the wrapper. Grep before deleting the CSS class.
Persistent elements must not flash. PlayerHeader, MobileMiniPlayer, MobileBottomNav, PaletteBackground and the ambient layer must stay completely still during tab transitions. Check this with a recording. Fix it either by giving them their own view-transition names or by excluding them, whichever is cleaner, and explain your choice.
Card-to-detail morphs:
Playlist covers (HomeTab Continue Listening, MixSection Your Playlists, PlaylistsTab rows) → PlaylistHeader
Artist images (MixSection Top Artists, SearchResults) → ArtistHeader
Album art (ArtistDetail albums, SearchResults) → AlbumHeader
Vibe cards → the vibe detail header

The same item can appear several times on one screen, so give a view-transition name only to the card that was tapped (record which one in navigation state) and to the matching header. Never name every card. Going back morphs into that same card if it's still on screen; otherwise it just uses the tab fade.

Indicators: the MobileBottomNav active pill and the SegmentedControl indicator glide between items using a shared layoutId and spring.snappy. Keep them out of the view transition; see item 3.
Staggered entrances in HomeTab (Continue Listening, Recently Played), MixSection, the VibesSection grid, MemoriesSection and PlaylistsTab rows:
Items rise and fade in using stagger.each, for the first stagger.maxItems visible items only. Later items appear without animation.
Animate only on the tab's first mount, not when TanStack Query refetches or the list re-renders.
MemoryCard keeps its tilt (--memory-tilt): animate a wrapper, not the card itself.
Speed: keep every navigation transition at or under 250ms. React waits for a running view transition to finish before it starts the next one, so test rapid tab taps specifically and report whether they feel laggy.

Verify:

Traces: five fast tab switches in a row; card → detail → back for a playlist, an artist, an album and a vibe.
Tests: Vitest passes (it now has ViewTransition). The full Playwright suite passes, and the iphone-reduced project shows no movement.
Phase 6 — Polish & performance budget
FrequenciesSection: show the stat numbers with @number-flow/react, respecting reduced motion.
(The hairline fix moved to Phase 3, task 8.) Don't change the notes' drop-shadow or the orbs' animation here; task 3 covers the blur cost.
Blur cost: in a throttled production trace, measure the blur-[100px] orbs and the backdrop-blur on MobileMiniPlayer, MobileBottomNav, PlayerHeader and the modals. If they're a measurable cost, propose cheaper mobile options (a more opaque surface, a smaller radius, a pre-blurred image) but don't apply them yet.
"Connect Spotify" flash: under slow CPUs, the Connect overlay flashes before /api/spotify/session resolves. Show the normal shell (skeletons are fine) until the session check finishes, and show Connect only once the user is confirmed signed out. Keep the logic change minimal, and explain it.
Android haptics:
Add a tiny haptic() helper that calls navigator.vibrate(8) only when the API exists.
Fire it on: Like toggle, a sheet snapping or dismissing, and play/pause. Never fire it on scroll.
It does nothing on iOS, and that's expected.
Bundle: compare with MOTION_BASELINE.md, list what grew and why, and list the five largest chunks for / and what's in them. Just report; the existing ~300 kB gzip is already heavy for phones, and I'll decide later whether to tackle it.

Verify: repeat all four baseline traces on a production build and give me a side-by-side table (baseline vs. now). The full Playwright suite must pass on all four projects.

After Phase 6 (for me, not the agent)

Test on a real iPhone in Safari and as the installed PWA, plus a mid-range Android phone. Cover the sheet drag, the cover-to-record morph, the keyboard in the modals, rapid tab switching and the card-to-detail morphs. Playwright's WebKit isn't the same as iOS Safari.