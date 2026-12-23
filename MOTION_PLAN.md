# MOTION_PLAN.md — Mobile motion & smoothness plan (spotify-wrapper / punkrose.fm)

> **For the coding agent.** Read this file and `UI_STRUCTURE.md` before every phase.
> Do **only** the phase you are asked to do, then stop and report.
> **v34:** new checks **PR-43** (the round 4 look on all screens), **PR-44** (Escape while Lyrics loads) and **PR-45** (no outline after a tap on the bottom bar). Written by the coding agent at Vipin's typed request (see rule 14).
> **v33:** row **PR-3** and item 5 of the More drawer text: the playlists are a sticker shelf (round 3). Written by the coding agent at Vipin's typed request (see rule 14). v32 is the Home card edit that waits on branch `feat/home-card-sticker-wide`.
> **v31:** rows **PR-41** and **PR-42** changed at 1440 wide: the Home playlist cards are stickers at every width. Written by the coding agent (see rule 14).
> **v30:** new checks **PR-41** and **PR-42** (Home card hover, round 3). Rule 5 names one exception: `visibility` as an on/off switch. Written by the coding agent at Vipin's typed request (see rule 14).
> **v29:** new ground rule 24, **testing pace**: build with fast local checks, then run Docker once at the end of the task (or of the day), with a gate sized to the change. Rules 14, 17, 20 and 23 point to it. Written by the coding agent at Vipin's typed request (see rule 14).
> **v28:** records the 8c.4 progress (F1 and F2 fixed, the WebKit hang cause, PR-27), the ambient decision for tests and the task 1 gate exclusions. Rule 16 is clearer (one Claude Code chat per repo; always send the prompt with this file). 8d gets **task 0, the screen-size list** (iPhone 13, 17, 17 Pro, Air, Pro Max, SE, and my Android phone). New: "Review 4" with the Spotify comparison and four approved Spotify ideas: **Phase 8c.5** (P1 floating Back and ⋮, P2 sticky bar), and in 8d P3 (lyric line under the cover) and P4 (current song first in the Queue). New checks PR-28 to PR-31.
> **v27:** records the 8c.2 and 8c.3 results and adds **Phase 8c.4** (flaky tests, the Fredoka weight bug, PR-26 meta line without dots, the cover minimum, the missing + button on album and artist rows, three audit items, then CI). New ground rules 21 (report format), 22 (question dialogs) and 23 (small commits, pushed as you go). Rules 2, 8, 9, 12, 13 and 17 are updated. 8d gets the iPhone volume decision, 8e the z-index gap, and the real-phone test now uses cloud iPhones. v26 added Phase 8c.3.

---

## Ground rules (apply to every phase)

1. **Don't assume.** If the code doesn't match what this plan describes, stop and report it instead of guessing. When a decision isn't covered here, ask in your phase report rather than picking a direction yourself.
2. **One phase at a time** on branch `feat/mobile-motion` (create it from `main` at the start of Phase 1, and commit this file there). Commit at the end of each phase as `motion: phase N – <summary>`. Never merge into `main`. **Pushing follows rule 23 (v27).**
3. **Mobile first, desktop untouched.** Everything targets `< lg` (1024px) unless a phase says otherwise. Desktop layouts and the docked `NowPlayingPanel` must look and behave exactly as before.
4. **Keep what already works.** Don't change existing CSS animations (vinyl spin, flip and sleeve; SoundWaves EQ bars; lyrics word-wipe; LikeButton star, sparkles and Snoopy; `.mw-card` and `.mw-row` micro-interactions; HelloKittyCursor) unless a phase says so. New motion wraps these elements and doesn't replace them.
5. **New animations use only `transform` and `opacity`.** Don't animate `height`, `width`, `top`/`left`, `filter`, `box-shadow` or `backdrop-filter`.
   - **Exception (v30):** `visibility` may switch a layer on and off, with no duration. The fade itself stays `opacity`. Use it when a layer with a fixed `filter` must be out of the picture at rest. In PR-42, such a layer at `opacity: 0` changed 2971 edge pixels of the Home sticker in Chromium; with `visibility: hidden` at rest, 0 pixels changed.
6. **Reduced motion is mandatory.** Every new animation needs a `prefers-reduced-motion` path: a short opacity fade or no animation. Gestures still work; they just don't spring.
7. **Use the shared tokens:** motion presets in `src/lib/motion/` and the z-index scale in `globals.css` (both created in Phase 2). Don't put spring values, easings or z-index numbers directly in components.
8. **Where to test:**
   - **Screenshots and E2E tests:** Playwright against the **dev server in mock mode** on port 3100, using the config from Phase 1. From Phase 1b on, it builds into its own `.next-e2e` folder.
   - **Performance traces:** a **production build** run with the **committed trace harness** (Phase 1b, extended in 8c.2). Dev-mode traces aren't representative.
     - **Where (v27):** agents build into `.next-perf` and serve on port **3001**. Never use port 3000 or `.next`: they are Vipin's. Builds of an older commit happen in a separate `git worktree` (rule 16).
     - **How many runs:** see rule 13.
   - **Bundle size:** use the Phase 0 method: the gzipped total of the client JS chunks that the built `index.html` for `/` references. Next 16.3 no longer prints First Load JS.
9. **Verify, then report.** Each phase ends with its *Verify* checks and a report. **The report format is in rule 21 (v27).**
10. **Don't stop processes you didn't start**, such as my dev server on port 3000. If a port or a lock file is in use, ask me.
11. **Diagnose-only items stay diagnose-only.** When a task says "report" or "diagnose", don't fix anything in that phase.
12. **Leave the suite green.** At the end of every phase, the full Playwright suite passes. When a phase changes something visually on purpose, update the affected baselines in that same phase and list them in the report.
    - **A test that fails sometimes is a failing test (v27).** Don't push after one lucky green run. Find the cause: fix the app first, and the test only if the test is wrong (say why). Never add retries, raise timeouts without a cause, or skip the test.
13. **Benchmark protocol:**
    - Run benchmarks on a cooled machine, **before** the Playwright suite.
    - Always include the `nowPlayingOpen` control.
    - Measure any older reference commit in the **same session** as the current one; never compare against numbers from an earlier session.
    - **Method (v27).** On this machine, the same build varies by up to ±50% between runs, so one run can't show a few percent.
      - Alternate the two builds (A, B, A, B…): 1 warm-up, then 5 measured runs of each.
      - Report the number of runs, the median and the lowest run.
      - **The budget applies to the counts:** long-task count, Layout count and objects, RecalcStyle element count, and dropped frames. These change much less between runs than times do.
      - **Times are for information.** Report a time only if its median is more than 10% worse.
      - During the runs, no other agent server, build or test run is active. Ask Vipin to stop his port 3000 server first.
14. **Only the reviewer edits this file.** The reviewer is the separate chat where I review your reports. You are the coding agent (Claude Code now, Antigravity before), and you never change `MOTION_PLAN.md`. If something in it is wrong or out of date, say so in your report.
    - **v29:** Vipin is the reviewer. He typed in the coding chat: "I am the reviewer ... So just edit the motion plan". The coding agent wrote v29 (rule 24) on that request. Without such a typed request, this rule stands.
    - **v30:** Vipin typed "you an edit it" (22 Dec 2026). It answered this report item: "`MOTION_PLAN.md` has no rows for PR-41 and PR-42. Rule 5 does not name the `visibility` switch that the shadow layer uses." The coding agent wrote v30 on that request: the rule 5 exception and the two check rows, nothing else.
    - **v31:** Vipin typed "yes" (22 Dec 2026) to this question: "Do you want me to build D for the wide window, with the changed PR-41 and PR-42 lines and a new `desktop-home` screenshot?" The coding agent changed the 1440 text of the PR-41 and PR-42 rows to match those checks, nothing else. It read "you an edit it" (v30) to cover these two rows. That reading is the coding agent's own, not a new request.
    - **v33:** Vipin typed "yes approve all four, you edit the PR-3 plan text" (23 Dec 2026). He typed it after this question: "Change PR-3 so the More playlists may be a sticker shelf: either edit MOTION_PLAN.md line 579 and lines 1118–1120 yourself, or tell me to. Then I change the check at `phone-review.spec.ts:888` to match." Before that he typed "ok i like this" on the picture of More option B (the sticker shelf). The coding agent changed the PR-3 row and item 5 of the More drawer text, nothing else.
    - **v34:** Vipin typed "yes add the three entries to MOTION_PLAN.md" (23 Dec 2026). It answered this question: "Do you want me to add those three entries to `MOTION_PLAN.md`?", about PR-43, PR-44 and PR-45. The coding agent added the three check rows, nothing else.
15. **Spotify: never `localhost`.** Spotify rejects `localhost` as a redirect URI. Over plain HTTP, it accepts only a loopback IP with an explicit port.
    - **Local work:** anything that signs in to Spotify, calls the Web API or loads the Web Playback SDK runs and opens at `http://127.0.0.1:<port>` (or `http://[::1]:<port>`), never at `localhost`. The sign-in cookies are tied to `127.0.0.1`, so the app opened on `localhost` shows "Session expired".
    - **Any other address** (a preview deploy, a tunnel, a phone on Wi-Fi) must use HTTPS, and its callback URL must be registered in the Spotify dashboard.
    - **Mock-mode Playwright** (`localhost:3100`) makes no Spotify calls, so it can stay as it is. PlayerOverlays has behavior that applies only on `localhost`, so report before moving it.
    - The same rule is in `AGENTS.md` (`39c9587`).
16. **One session per repo.** Only one agent session works in `d:\Projects\spotify-wrapper` at a time.
    - **What counts (v28):** an agent chat, for example a Claude Code chat or terminal. The Antigravity editor itself (`agy.exe`) is not a session, because Claude Code runs inside it.
    - **One Claude Code chat for this repo.** On 18 Dec, two chats worked on 8c.4 at the same time. One stopped the other's test run, and one did tasks out of order. If you see a sign of another chat (commits, worktrees or test runs that you didn't make), stop and ask me.
    - **Every new chat gets the prompt together with this file.** A chat that gets only this file must ask me which phase and which task to do. It must not choose by itself.
    - **Before you start**, check for other sessions: `node` or `next` processes you didn't start, and uncommitted changes you didn't make. If you find any, stop and ask me.
    - **Temporary A/B edits and builds of old commits** happen in a separate `git worktree`, never in the shared working tree.
    - **Commits:** stage only the files you changed. Never use `git add -A` or `git commit -a`.
    - **"Stale" processes:** rule 10 applies to processes that look stale or orphaned too. If you didn't start a process, ask before you stop it.
17. **Every issue I report gets a check, and the checks run before every push.**
    - Each issue in "Phone review findings" has an automated check in "Phone review checks". Use the IDs (`PR-1` … `PR-22`, and the named checks such as `PR-keep`) in the test names.
    - **Red, then green:** write the check before the fix. Run it on the current code and show that it fails. Then fix, and show that it passes. Put both results in the report. (v29: both runs happen in the Docker run at the end of the task, rule 24.)
    - **Pre-push hook:** a committed hook runs all the checks of finished phases. A push is blocked until they all pass.
    - **Never** use `git push --no-verify`. Never weaken, skip (`test.skip`, `test.fixme`) or delete a check to make it pass. If a check is wrong, stop and ask me.
    - New issues I report later get a new ID and a check in the same way.
    - **What runs where (v27):**
      - **Pre-push hook (local):** typecheck, lint, Vitest and `@phone-review` on `iphone` and `pixel`. Screenshot checks, PR-keep included, run here. (v28: the hook first changes to the path from `git rev-parse --show-toplevel`, because Vitest fails when it starts from a lower-case `d:\`. Fixed in `650194a`.)
      - **CI (GitHub Actions, from 8c.4):** the full suite on Linux, without screenshot comparisons. CI must be green before a merge to `main`.
    - **A change to a check needs my approval,** written in this file or in a message that I typed. Quote it in the report (rule 21).
18. **Look at every screenshot before you report it.** Open each image and confirm that it shows the page and the state it's supposed to show: a song playing where needed, the page reached, no loading overlay and no "No matches found". If it doesn't, fix the capture and take it again. In 8c, 3 of 7 screenshots showed the wrong page.
19. **UI skills help, but the plan decides.**
    - **Install these four skills at user level** (`-g`, not committed to the repo). Read each `SKILL.md` and any scripts before you install it, because they are third-party code.
      - `web-design-guidelines` (vercel-labs/agent-skills): audits UI code against the Web Interface Guidelines and reports file:line findings.
      - `react-best-practices` (vercel-labs/agent-skills): React and Next.js performance rules.
      - `hallmark` (nutlope/hallmark): **use only `hallmark audit`** (a punch list, no edits). The installed version has no `study` verb. **Never** use its default build verb or `hallmark redesign` on this app.
      - `frontend-design` (anthropics/skills): use it only for new elements (the Snoopy menu, the Now Playing layout, the More morph), inside the app's existing style.
    - **Not used:** `stageshow`. It builds fake product UI for landing pages and docs demos, not app screens. It may be useful later for a demo of the app.
    - **When to use them:**
      - Before writing new UI code, check it against `react-best-practices` and `frontend-design`.
      - At the end of each phase, run `web-design-guidelines` on the changed files and `hallmark audit` on the changed screens. Put the findings in the report as a punch list.
    - **The plan wins:** if a skill's advice conflicts with this plan, a decision of mine, PR-keep or the app's style (the kawaii stickers, the rounded font, the album palette), follow the plan. Report the conflict as a suggestion; don't apply it.
    - **Scope:** fix a finding without asking only if it's inside the current phase and changes no decision. Everything else goes in the report.
20. **Test in a real browser until the result matches.** After each task, before you commit:
    1. **Open the changed screens yourself** in a browser that you drive (Playwright or the Chrome DevTools MCP), on the mock-mode dev server at `http://127.0.0.1:3200` (v29; port 3100 belongs to Playwright's test server, rule 24):
       - sizes 390×844 and 360×740
       - WebKit (iphone) and Chromium (pixel)
       - touch emulation on
    2. **Do what a user does:** tap, scroll, swipe a row, long press, open and close each sheet and menu, use Back and Escape, and switch tabs fast. Also do it once with reduced motion on.
    3. **Take screenshots and look at them** (rule 18). Compare each one with the target: the task text, my decisions in "Phone review 2", the PR checks and PR-keep.
    4. **Read the browser console.** There must be no errors and no React warnings.
    5. **If anything doesn't match, fix it and start again at step 1.** Repeat until it matches, then commit.
    6. **Limit:** after 5 rounds without progress on the same problem, stop and report what you tried, with the screenshots.
    - **Live mode:** for anything that depends on Spotify (search, queue, playback), also test once in live mode on a production build at `http://127.0.0.1:3001`.
    - **Not testable in a browser:** haptics, the installed app, the Android system bars and real thumb reach stay on my phone checklist.
    - **In the report:** for each task, how many rounds it took and what changed between them.
21. **Report format (v27).** The reviewer reads every word, so reports are short and use simple language.
    - **Language:** ASD-STE100 Simplified Technical English.
      - One idea per sentence: at most 20 words for instructions and 25 for descriptions.
      - Active voice and simple words. Use the same term for the same thing every time.
      - Use tables and lists in place of paragraphs where possible.
    - **Length:**
      - Don't repeat this plan or the prompt.
      - Don't list passed checks one by one. Give counts, and list only the failures.
      - Don't paste logs longer than 10 lines. Save them to a file and give the path.
      - Give each fact once.
    - **Order:**
      1. **Status:** one line (phase, done or not, pushed or not, suite passed/failed/skipped).
      2. **Decisions needed:** the question, the options and your recommendation.
      3. **Failures and risks:** ID, what happened, evidence (file:line or test name), next step.
      4. **Didn't match the plan.**
      5. **Decisions taken in dialogs** (rule 22).
      6. **Done:** a table (task, result, rounds).
      7. **Numbers:** tables only.
    - **"Approved"** is used only for a decision in this file or in a message that I typed. Quote it.
22. **Question dialogs (v27).** You may ask me in a question dialog only about a detail inside the current phase.
    - **Never use a dialog** for a change to a check, a PR-keep item, a number or rule in this file, or anything that a phase says to report. Put these in the report as "Decisions needed".
    - **List every dialog answer** in the report under "Decisions taken in dialogs", with the question and my answer. The reviewer then adds it to this file.
    - In 8c.3, two dialog answers changed a check and a cover size without the reviewer. This rule prevents that.
23. **Small commits, pushed as you go (v27).** Commit and push small pieces of work as soon as they are right. Don't wait for the end of the phase.
    - **One commit = one small change:** one task, one fix or one check. Stage only your own files (rule 16).
    - **Push a commit when all of these are true:**
      1. Its task is finished, and its new checks went red → green in the Docker run at the end of the task (rule 24, v29). Until then, commit locally and don't push.
      2. The app builds and works. It isn't half of a change.
      3. The pre-push hook passes. Never use `--no-verify`.
      4. It contains no decision that waits for me.
    - **If the hook fails:** don't push. Find the cause (rule 12). Never run the hook again only to get a green run.
    - **Never push:** temporary A/B edits, experiments, diagnose-only work (rule 11), or anything with secrets.
    - **Only to `feat/mobile-motion`.** Never push to `main`. Never force-push, and never rewrite commits that are already pushed.
    - **When CI exists (8c.4, task 7):** if CI fails after a push, fixing it is the next task, before any new work.
    - **In the report:** list the commits that you pushed, and the ones that you didn't push, with the reason.
24. **Testing pace (v29).** Docker runs are slow: the full suite takes 19–28 min with 1 worker. Build first, then test in Docker once. Vipin typed: "move forward and actually implement the UI in the best way possible. And then at the end of the day, we can actually test it on Docker. And if there are any issues, we can actually implement it in a very fast manner."
    - **While you build:** use fast local checks only. Don't run Docker during the build.
      - typecheck
      - lint on the changed files
      - Vitest on the changed files
      - your own driver scripts against the mock-mode dev server on `http://127.0.0.1:3200` (rule 20)
    - **Run Docker once, at the end of the task.** Several small tasks in one day can share one run at the end of the day.
      1. The new check on the old code, with the fix stashed: it must fail (red).
      2. The same check on the fix: it must pass (green).
      3. The gate.
    - **Match the gate to the change:**
      - A class or CSS change in one component: only the specs that cover it, only on the projects that render it.
      - A change in a shared part (mini player, sheets, navigation, layout): the full suite.
      - New or changed screenshot baselines: the full suite of that project.
    - **Batch small fixes.** Several small fixes in one task get one Docker run at the end, not one run per fix.
    - **Repeat runs** (`--repeat-each=3`) only for new checks that depend on timing (animation, frame counts). Other checks run once.
    - **No re-runs when nothing changed.** If no code or test changed since the last green run, don't run Docker again.
    - **What stays the same:** every fix gets a check that fails on the old code (rule 17), a test that fails sometimes is a failing test (rule 12), and the pre-push hook runs before every push. Never skip the hook.
    - **If the end-of-task run finds a problem:** fix it with local checks, then run only the failed specs again in Docker, plus the gate if the fix touched a shared part.

---

## Decisions already made

Don't swap these out. If one causes a real problem, flag it in your report.

| Job | Choice | Notes |
|---|---|---|
| Component animation engine | `motion` (`motion/react`) | Exit animations, shared-element morphs (`layoutId`) and drag with momentum. Load it via `LazyMotion` and use `m.*` components. |
| Bottom sheets & modals | `@base-ui/react`, used directly: Drawer below `sm`, Dialog at `sm` and up | Loaded lazily, preloaded once the first content renders, with an instant CSS loading shell (5a.1/5a.2). **Don't set up shadcn.** Don't add Vaul. |
| Tab & detail transitions | React `<ViewTransition>` | Already works in the app through Next's bundled React 19.3 canary. Phase 2 bumps `react` and `react-dom` to 19.3.x so Vitest gets the same API. |
| GSAP | **Remove it in Phase 2** | It's used once, and the inline transform it leaves behind traps every fixed overlay (see findings). |
| Animated numbers | `@number-flow/react` | For the FrequenciesSection stats. |
| Haptics | `navigator.vibrate`, feature-detected, Android only | Don't add a library. |
| Not using | Vaul, Rive, Lenis or any smooth-scroll library, Magic UI, shadcn | Keep native momentum scrolling. |
| Upgrade path (ask first) | Silk (`@silk-hq/components`) | Only if Base UI sheets don't feel good enough. |
| CI (v27) | GitHub Actions on Linux, standard runners | The repo is public, so standard runners are free and a ruleset can require the check on `main`. Mock mode only, no secrets. No screenshot comparisons in CI, because the baselines are made on Windows. No speed traces in CI. |

---

## Phase 0 findings (facts later phases rely on)

- **Stack:**
  - Next 16.3.5 (Turbopack).
  - `react` and `react-dom` are 19.2.8 in `package.json`, but the App Router runs Next's bundled React 19.3 canary, which includes `ViewTransition`. `node_modules/react` doesn't have it, so Vitest doesn't either.
  - `@types/react` 19.3.3, Tailwind 4.3.5, npm.
- **No animation, gesture or sheet libraries; no shadcn.** `src/components/ui/` contains only the cursor components.
- **All open and navigation state is local `useState`:**
  - `useMusicNavigation.ts`: `activeTab` and the selected playlist, album and artist IDs
  - `SpotifyPlayerUI.tsx`: `isMobilePlayerOpen`, `showLyrics` and every modal's state
  - `MobileBottomNav.tsx`: `isMoreOpen`
  - `LyricsView.tsx`: `isAddLyricsOpen`
  - `VibesSection.tsx`: `selectedVibeId`
- **NowPlayingPanel** is one always-mounted component that switches between docked (`lg+`) and the mobile sheet with a class toggle. The mobile sheet scrolls itself (`overflow-y-auto`), and QueuePanel has its own inner scroll list.
- **MobileMiniPlayer** is always mounted (z-30), including while the sheet is open.
- **Drags inside the sheet:**
  - ProgressBar: pointer events plus pointer capture, with **no `touch-action`** set
  - Volume: an `<input type="range">`
  - QueuePanel reorder: HTML5 drag-and-drop
- **GSAP** is used only in `MusicWorld.tsx` (the mount entrance) and mocked in `MusicWorldSwitch.test.tsx`. It leaves an inline `transform` on SpotifyPlayerUI's root, which **traps every `position: fixed` overlay** inside that element's stacking context.
- **z-index is ad hoc.** Almost every overlay is z-50, FreeTierNotice (z-40) collides with NowPlayingPanel (z-40), and MemoryEditorModal is z-[100]. FreeTierNotice also sits at `bottom-14` without clearing the mini-player or the safe area.
- **Scrolling:** the root is `h-[100dvh] overflow-clip`, `.mw-content-column` is the page's scroll container, and there's no scroll lock anywhere.
- **PlayerHeader:** a fixed `h-14` plus `pt-[env(safe-area-inset-top)]` shrinks its usable height on notched iPhones.
- **Duplicates:** the same track, album or memory can appear several times on one screen.
- **Cards:**
  - Shared components exist (AlbumCard, ArtistCard, PlaylistCard, MediaRow, MemoryCard), but not every screen uses them.
  - HomeTab uses inline `mw-card` buttons, and PlaylistsTab uses MediaRow with PlaylistCover.
- **Mock mode** works only in dev (`NODE_ENV !== 'production'` and `SPOTIFY_LIVE !== '1'`), and `.env.local` sets `SPOTIFY_LIVE=1`.
- **JS baseline for `/`:** 299.79 kB gzip (1042.59 kB raw) across 11 chunks.
- **Traces:** all four timed out (dev server, live mode, reload at 4× throttle).

## Answers to your Phase 0 questions

1. **Traces:** retry them in Phase 1 against a production build (see rule 8). Dev mode and a reload under 4× throttle are the likely cause of the timeout. For traces (b)–(d), **don't reload**: start the trace on the already-loaded page. If (a) times out again, record it at 2× throttle and say so.
2. **Artwork morph target:** a **new transform-free wrapper around the circular record container**, outside `.vinyl-perspective`, so the mini-player cover turns into the record. Its border radius animates from the cover's rounded corners to a full circle. Don't use the whole stage, or the SoundWaves bars would scale with it.
3. **Branch and Playwright:** yes. Create `feat/mobile-motion`, and run Playwright's `webServer` with `SPOTIFY_LIVE=0` on **its own port (3100)** with `reuseExistingServer: false`, so tests can never hit a live-mode server.

## Phase 1 findings

- **Dev mock mode is incomplete:**
  - The mock cover URL returns 404, so MobileMiniPlayer shows its icon fallback instead of an `<img>`.
  - The proxy route returns `[]` for playlists, recently played, saved tracks, top tracks, top artists and the queue.
  - `/api/memories` returns 401.

  `e2e/helpers/mockRoutes.ts` fills these gaps for Playwright only.
- **`public/sw.js`** intercepts fetches once it activates, so Playwright blocks service workers.
- **`PlayerOverlays.tsx:158`** (`isLocalhost`) causes a hydration mismatch on localhost.
- **Infinite render loop:** `SpotifyPlayerUI.tsx` loops forever (React #185) when `recentTracks` contains `track_mock_*` IDs in live mode.
- **Dev lock:** Next 16's dev lock stops two `next dev` servers sharing `.next` from running at once.
- **Baseline, single runs at 4× throttle:**
  - Opening Now Playing contained a **262.7 ms long task**, with Layout at 144.8 ms and RecalcStyle at 163.7 ms.
  - Five tab switches took **1,965 ms of main-thread time** (about 390 ms each).
  - Opening and closing the More drawer and QueueModal cost **584 ms of RecalcStyle**.
  - Trace (a) ran without auth, so it measured the signed-out Connect screen, not Home.

  Animations added on top of these long tasks will stutter right at their start. Phase 1b finds out where the time goes before any motion work begins.

## Answers to your Phase 1 questions

1. **`src/mocks/`:** yes, fill in dev mock mode in Phase 1b, for the mock branches only. Your own browser checks from Phase 3 on need populated lists and a real cover `<img>` in the mini-player, because the morph depends on it.
2. **Separate build folder:** yes. The Playwright dev server uses its own `.next-e2e` folder (Phase 1b, task 3), so tests and my dev server can run at the same time.

## Phase 1b findings & what they change

- **React rendering is cheap.**
  - Opening Now Playing re-renders only about 5 small components (a few ms in dev); the heavy sibling components are memoized and skip re-rendering.
  - During playback, only MobileMiniPlayer re-renders, from its 1-second progress interval.
  - The un-memoized inline callbacks in SpotifyPlayerUI aren't worth fixing.
- **The cost is browser rendering, not React:**
  - Opening Now Playing still has a ~200 ms long task (trace b, median), mostly style and layout from switching the panel out of `display: none`.
  - Each tab switch pays to mount new content: 200–850 elements restyled, plus the TrackList, TrackRow and MediaRow renders.
- **Background animations cost main-thread time every frame.** About 32–60 elements are restyled per frame (floating notes, orbs, SoundWaves, vinyl, ProgressBar), even when nothing else is happening.
- **CursorProvider and HelloKittyCursor update on pointer events** during these interactions. It's not yet known whether that also happens on touch devices.
- **The React #185 loop** can't be triggered by real Spotify data, so the guard is enough.

**What changes:**
1. **Phase 3 no longer mounts the sheet on open.** Mounting would add React's mount cost on top of an already ~200 ms long task, which delays the start of the animation. Instead, the sheet stays mounted and laid out but invisible, and the cover morph uses a temporary flying copy of the cover (a FLIP clone) instead of `layoutId`.
2. **Phase 5 tries `<Activity>` before adding view transitions**, so revisiting a tab doesn't re-mount it. A view transition can only start after React has rendered the new tab, so render time becomes the delay between tap and animation.
3. **Phase 2 takes over the ambient-layer diet from Phase 6.** It also reports which continuous animations aren't compositor-only and stops cursor work on touch devices, so every later phase has more frame budget.

## Phase 2 findings & answer

- **Results (4× throttle, 3-run medians):**
  - Signed-in load: the longest task dropped from 354.7 to 177.6 ms, and LCP from 1,305 to 1,041 ms.
  - Idle on Home: main-thread time is down 36%, and RecalcStyle is down 51%.
- **The cursor was running a 60fps rAF loop and pointer listeners on touch devices.** Both are now off on phones and unchanged on desktop.
- **Only one animation is truly non-composited:** MobileMiniPlayer's progress hairline, which transitions `width` and causes Layout and Paint every second on every screen. Its fix moves to Phase 3 (task 8).
- **Everything else animates `transform` or `opacity`,** but Chrome still restyles those elements every frame. SoundWaves is the biggest (14 bars), and it only runs while Now Playing is open, so Phase 3 starts it after the open morph lands.
- **Answer to your question about the notes' drop-shadow and the orbs:** no changes for now. They're composited, and their per-frame cost is small since the diet. However, CPU throttling doesn't model a weak phone GPU, and large blur layers are mainly a GPU cost, so that decision waits for Phase 6 task 3 and real-device testing.

## Side-audit findings (run in parallel during Phase 3)

- **Service worker:** `sw.js` stores nothing in Cache Storage, so new code reaches users on their next reload. However:
  - it routes every request through itself, including Spotify API calls, images and POSTs, for no benefit
  - its registration can silently never run
  - installed PWAs pick up new code only when they're relaunched

  → Phase 6, task 6.
- **Session check:**
  - The Connect overlay flashes because the session query's pending state is ignored.
  - Visitors with no session at all end up on "Session expired" instead of Connect.

  → Phase 6, task 4.
- **Navigation:**
  - "Back" is hard-coded: albums and artists return to Search, and playlists to PlaylistsTab.
  - Views never reset or restore their scroll position.
  - Nothing touches browser history, so the Android back gesture very likely leaves the app.
  - MobileBottomNav and SegmentedControl have no indicator element.
  - HeroSlideshow would freeze if it's hidden mid-crossfade under `<Activity>`.

  → Phase 5, rewritten.

## Phase 4 prep findings

- **Base UI 1.9.0 fits, with four caveats the plan now handles:**
  - It only nests sheets that are React descendants of each other. QueueModal and AddToPlaylistModal are siblings today, so one Escape would close both, and both would draw a backdrop.
  - Its scroll lock covers only `<html>` and `<body>`, but this app scrolls inside `.mw-content-column`.
  - Drawer focuses the popup by default, while Dialog focuses the first field when opened with a mouse or keyboard.
  - Drawer registers an Android CloseWatcher, so the back gesture closes it on Chromium. Dialog doesn't.
- **Exit animations would be cut off:** several sheets unmount, or clear their data, the moment they close.
- **Stale state between opens:** QueueModal keeps its tab and search filter, and CreatePlaylistModal sets its fields only when it first mounts.
- **iOS zoom:** two sheets have text fields under 16px, so iOS Safari zooms in when they're focused.
- **Missing dismissal:** MemoryEditor, AddToPlaylist and CreatePlaylist can't be closed with Escape or a backdrop tap today, and QueueModal has no Escape either.
- **Breakpoints:** the More drawer exists below `lg`, while the other sheets switch to dialogs at `sm`.

## Phase 3 findings & answers

- **Results (4× throttle, 3-run medians):**
  - **Idle with the sheet closed (Home, music playing):** main-thread time dropped 80% (2,394 → 486 ms per 10 s), Layout from 182 runs to 1, and Paint by 83%.
  - **Opening Now Playing:** the longest task dropped from 199.7 to 118.4 ms, and Layout from 135.5 to 2.7 ms. Tap to first animated frame is 123 ms (about 31 ms unthrottled), with no long tasks during the morph itself.
  - **First paint:** FCP went from 550 to 560 ms, which is noise, and LCP improved from 1,148 to 1,037 ms.
  - **Bundle:** 320.92 kB gzip, 21 kB more than the baseline because of Motion's features. Phase 6 itemizes it.
- **Remaining tap cost:** about 120 ms at 4×, all inside the click handler. Making the sheet visible forces a style recalc, and then measuring the rectangles forces another. → Phase 4, task 0.
- **Queue reorder on touch:** HTML5 drag-and-drop doesn't work on touch, so the inline QueuePanel can't reorder on phones. Reordering lives in QueueModal's arrow buttons.
- **Answers:**
  1. **First paint:** keep the entrance as it is. FCP's +10 ms is within run-to-run noise, and LCP improved.
  2. **QueueModal baselines:** update them in Phase 4, task 0. The diff is Phase 3's grab handle showing behind the backdrop, which is an intended change. From now on, ground rule 12 applies.

## Phase 4 findings & answers

- **Results:**
  - All seven sheets now run on ResponsiveSheet, with the overlay stack, exit animations and iOS-safe text fields. 548 tests pass, and the Playwright suite is green.
  - Opening Now Playing now takes 95 ms from tap to first frame at 4× throttle, down from 118 ms.
- **Trace (d) got heavier:**

  | Metric | Before | Now |
  |---|---|---|
  | Main thread | 1,398 ms | 2,524 ms |
  | Long tasks | 5 | 9 |
  | Longest task | 184 ms | 211 ms |
  | RecalcStyle | 254 ms | 566 ms |
  | Layout | 223 ms | 109 ms |

  Some of this is expected: the sheets now animate instead of appearing instantly, over a longer trace. But four extra long tasks mean opening and closing a sheet now costs more up front. → Phase 5a, task 0 (measure only).
- **Bundle:** 362 kB gzip, 62 kB more than the baseline. Phase 4 alone added 41 kB, most likely because Base UI is now in the initial load, since every sheet mounts unconditionally. → measured in Phase 5a, task 0; options in Phase 6, task 7.
- **Back gesture:** Base UI drawers close on Android back, top layer only, and nesting works. Dialogs (`sm` and up), Now Playing and Lyrics don't respond to it.
- **Answers:**
  1. **Back gesture for Dialogs, Now Playing and Lyrics:** yes, in Phase 5a, task 3. They use CloseWatcher directly, so they behave the same way as the drawers. History entries are used only for navigation.
  2. **Removing the backdrop blur:** measure it first (the A/B test in Phase 5a, task 0). I'll decide based on the numbers.

## Phase 5a, 5a.1 & 5a.2 findings

- **5a (navigation behavior): done.**
  - Back returns to the view you came from, at the same scroll position, and each tab remembers its own state.
  - The Android back gesture closes the top layer through CloseWatcher, including Dialog-mode sheets, Now Playing and Lyrics; navigation goes back one view; at Home's root, back leaves the app.
  - `phase5a-navigation.spec.ts` covers this, and it passes.
- **5a.1 (sheet performance), ten commits ending at `0081a58`:**
  - **Lazy loading:** Base UI and the modal bodies are lazy-loaded, so the initial JS for `/` is back to ~325 kB gzip.
  - **Smaller first-open cost:** the `--drawer-*` CSS properties are registered ahead of time, so the first open doesn't trigger a full style invalidation.
  - **Less re-rendering:** modal state lives in its own store, and NowPlayingPanel's callbacks are memoized. About 90% fewer components re-render when a sheet opens or closes.
  - **Vibes:** the vibe detail view's nested scroll container was removed.
  - **Results (4× throttle):** More open (repeat) 107 → 64 ms; More close 215 → 84 ms; Queue close 150 → 76 ms; the longest task on load 386 → 291 ms; LCP 1,215 → 976 ms.
  - **Accepted:** closing a sheet still costs about twice what it did before Phase 4 (roughly one frame on a real phone), because of Base UI's own work on close.
  - **Carried to Phase 6:** the longest task on load (291 ms at 4×).
- **5a.2 (fixes after the checks):**
  - **Keyboard containment:** `inert` is back on the background while any overlay is settled open, so there are 0 background Tab stops on every overlay. Now Playing now moves focus into the sheet when it opens, and back to the mini-player when it closes.
  - **Accepted cost:** More open is about 14% slower and Queue close about 15% slower, roughly 4–6 ms on a real phone.
  - **Instant loading shell:** sheet code now preloads right after the first content renders. If a sheet is tapped before its code has arrived, a CSS loading shell appears on the next frame (9–22 ms), and the real sheet takes over without replaying its enter animation. On Slow 4G with a cold cache, the real content arrives in about 760–785 ms.
- **Open items carried into Phase 5b, task 0:**
  - **Double-tap:** once a sheet's code has loaded, a quick double-tap on More opens the drawer and then closes it 26 ms later, because the second tap lands on the backdrop.
  - **Flaky test:** `[iphone-reduced] Pending states: CreatePlaylistModal` timed out once during the full suite while waiting for the More button to settle.
- **Process:** v9 and the targets behind 5a.1 didn't come from me. From now on, ground rule 14 applies.

## Phase 5b findings

- **Done:**
  - Tab switches use `<ViewTransition>`, with a short fade fallback where it isn't supported. The header, mini-player and bottom nav stay still during transitions.
  - Card-to-detail morphs animate the artwork only, from every source card.
  - MobileBottomNav and SegmentedControl have gliding indicators.
  - Lists stagger in on first mount only.
  - Double-tap guards are on the real sheets, and a second tap on the mini-player no longer closes Now Playing.
  - **The flaky test's real cause** was a 20px shift before hydration under reduced motion. It's fixed.
  - ArtistDetail's inner scroll container is gone, so Back restores the scroll position.
  - 568 unit tests pass, and Playwright is green.
- **Bundle:** 333 kB gzip, up 8 kB in Phase 5b.
- **Rapid tab switching does more work in total.** Five rapid switches at 4× throttle: 3,136 ms of main-thread time, 10 long tasks, 656 ms of RecalcStyle and 202 ms of Paint. The longest single task is lower than before (106 ms vs 153 ms). The comparison was against an earlier session's baseline, though, so it isn't conclusive. → Phase 6, task 8 (a same-session A/B) and the real-phone test.
- **Accepted edge case:** closing the More drawer at the exact moment a view transition starts cancels that transition. This only shows a dev-mode console notice, and nothing breaks.

## Phase 6 findings & decisions

- **Done:** NumberFlow stats, the session-check fix, Android haptics, and the service worker fixes. The app is still installable, and `/sw.js` is served with `no-cache`. The suite is green (588 unit tests).
- **Tab switches (task 8),** five rapid switches at 4× throttle, same session:

  | Version | Main thread | Dropped frames | Tap-to-draw |
  |---|---|---|---|
  | Current (view transition on tabs) | 3,015 ms | 39 | 243–470 ms |
  | Without the tab view transition | 2,008 ms | 0 | 76–230 ms |
  | Also without pill glide and staggers | 1,352 ms | 0 | 45–159 ms |

  The view transition is also why WebKit drops taps.
  - **Decision:** remove the view transition from tab switches and use a cheap CSS fade. Keep the pill and the staggers, but rebuild them in CSS so they cost close to the third version. → Phase 7, tasks 1–2.
- **Dropped taps (check 2):** on WebKit, taps on Back buttons, cards and SegmentedControl are lost while any view transition runs. Card-to-detail morphs keep their view transition.
  - **Decision:** put the bottom nav's tap recovery into one shared helper and use it everywhere. → Phase 7, task 3.
- **Startup (task 7):** the first load is 340 kB gzip, 48 kB more than at the end of Phase 2. The extra comes from Motion, NumberFlow and Base UI, plus every tab being imported up front. LCP is better (829 → 422 ms), but startup script and style time grew.
  - **Approved:** lazy-load the non-Home tabs, the detail views and LyricsView, with preloading (this also moves NumberFlow out); make sure Motion's features really load asynchronously; and test mounting the closed Now Playing sheet after first content.
  - **Rejected:** moving the Now Playing sheet behind the first tap, because opening it must stay instant. → Phase 7, tasks 4–5.
- **Blur (task 3):** removing blur changes nothing measurable on desktop. The real cost is on a phone's GPU, and headless Chromium can't show that.
  - **Approved now:** replace the orbs' `blur-[100px]` with radial gradients that look the same. → Phase 7, task 6.
  - **Waits for the phone test:** removing `backdrop-blur` from sheets and bars.
- **Hosting:** `punkrose.fm` doesn't resolve (NXDOMAIN), and there's no hosting config in the repo. The deploy-recovery decision waits until I know where the app is hosted.

## Phone review findings (screenshots 1–10, Android, installed app and Chrome)

1. **Home:** each Recently Played song sits in its own bordered box. That doesn't look good on a phone.
2. **Start screen:** the Hello Kitty image doesn't move. I want a wink, then a smooth change into the app. The status and navigation bars are pink, and they must blend in.
3. **More drawer:** I like the four tiles (Vibes, Library, Frequencies, Recent Plays). The "Your Playlists" list doesn't match their style.
4. **Lyrics:** the lines are too far apart and the text is too heavy for a phone. The "Back to now" button covers a line, and the dimmed lines have low contrast.
5. **Queue:** it opens at half height, so only one song is visible. "1 Tracks" is wrong.
6. **Now Playing:** needs a phone layout, with the controls in easy thumb reach. The header has four crowded pills, the Queue is reachable in three places, and the inline list is cut off.
7. **Mix:** content is cut off on the left and "Play all" on the right. Three icons per row cut the song names to a few letters.
8. **Mix, top:** a card around Daily Birthday Mix makes no sense on a phone. The list scrolls inside the card, inside the scrolling page.
9. **Playlists tab:** the corner shapes don't match the header search bar and the Widget button. The font weights don't suit a phone. "Playlist • Midori(VPN)" repeats on every row. "1 tracks" is wrong.
10. **Playlist page:** **bug:** the songs are missing, and I can't scroll to them. The header card fills the whole screen.

## Phone review 2 (PR-11 to PR-22): findings and my decisions

The screenshots are from the 8a build on my Android phone. Where I answered a question, the answer is the decision. Don't change a decision. If one can't work, stop and ask me.

**Don't change (PR-keep):**
- the mini player
- the bottom navigation bar
- every Snoopy sticker, including the Snoopy image of the new Now Playing button
- the slideshow background of the Home "currently playing" card
- the Daily Birthday Mix title and description, and its Play mix and Re-mix buttons
- the time-range buttons on Listening Profile (their shape and arrangement)
- the four More drawer tiles

**Findings and decisions:**
- **PR-11, Now Playing:**
  - **Findings:** the pink bars waste space (PR-2). Lyrics must leave the top bar. Remove the Up Next section. One Snoopy button holds Queue and Recent.
  - **Decisions:**
    - **Top bar:** Minimize, the "Now Playing" title, Volume and the Queue pill.
    - **New row under the controls:** Lyrics on the left (Apple Music style) and the Snoopy button on the right.
    - **Snoopy:** a tap opens a **radial menu** with Queue and Recent. Each one opens the Queue sheet at full height on its tab.
    - "+ Up Next" and "Clear" move into the Queue sheet.
    - The whole screen gets polished spacing.
- **PR-12, Queue and song rows:**
  - **Findings:**
    - The Queue opens at half height.
    - The rows show no title.
    - "+ Queue" uses text.
    - The time chips look like buttons and overlap Play.
    - The section header and its note sit side by side and both wrap.
    - The footer covers a row.
    - The count is shown twice.
    - The hierarchy is weak.
  - **Decisions:**
    - The Queue opens at full height.
    - **Rows:** no row number and no Play button (a tap on the row plays). Two icons: Add to queue (an icon, no text) and + (Add to playlist). Line 2 is plain text: "Artist · 3:08 · 2h ago".
    - **Scope:** this row style is for **every song list**. It replaces the ⋯ button from 8a.
    - **+ menu:** + opens "Add to playlist", with **Liked Songs as the first item**. This replaces a separate Save action.
- **PR-13, Liked Songs page:**
  - "Play liked songs" is cut off at the right edge. PR-7 missed this, because a parent element hides the overflow.
  - The header search placeholder is cut off on every page ("Search songs, artis").
  - The title and the artist are both heavy and almost the same size.
- **PR-14, Mix:** the song rows are too heavy. The header and its buttons are perfect (PR-keep).
- **PR-15, playlist ⋯ menu:**
  - Add **Add to queue**. It adds the whole playlist at the **end** of the queue, the same as Spotify.
  - Better design: a header with a small cover, the name, "N songs" and Close. Then Add to queue, Edit playlist, a divider, and Delete playlist in red (it keeps its confirmation). Rows at least 48px, with a lighter weight.
- **PR-16, artist page:** the photo is small and sits next to Back, and the name is cut off. 8a's detail header wasn't applied here. Featured Tracks needs the PR-13 row hierarchy.
- **PR-17, Listening Profile:**
  - **Time-range buttons:** "Short term" on line 1 and "~4 weeks" on line 2, smaller and lighter. Keep the shape.
  - **Stats (27, 6, 2):** one row of three tiles, with the number at about 28px and a short label. The shared context goes once, above the row ("From your top 20 tracks").
  - **Tiles:** corners about 12px. Remove the outer box.
- **PR-18, album page:**
  - **Header:** a large centered cover, the full title on up to 2 lines, the artist, and the meta line. (v27: the meta line follows PR-26, with no dots.)
  - **Action row:** the star and ⋯ on the left, and Shuffle and a round Play (at least 56px) on the right.
  - **Rows:** no cover art.
- **PR-19, Home:**
  - **Currently playing card:** it must look harmonious with the page: the same side margins, `--radius-card`, and a smaller title from the type scale. Don't touch the slideshow.
  - **Section headers:** smaller. The stickers stay the same size.
  - **Playlist cards:** consistent and not childish.
  - **Cover rule C:** a 2×2 mosaic of the first four *different* album covers when a playlist has 4 or more different albums. Otherwise, the first album cover. Every card gets the same size, corners and frame. Use this rule everywhere a playlist cover shows.
- **PR-20, feedback:** every action shows a short message with **Undo**.
- **PR-21, transitions:** every move needs a smooth animation: tab switches, opening a detail page and going back, and opening and closing the Queue, the sheets and the menus.
- **PR-22, swipe:** swipe right on any song row adds it to the queue. Swipe left in the Queue's Up Next removes the song. Swipe left anywhere else does nothing.
- **Confetti:** adding a song to Liked Songs (from the + menu, the mini player star or the Now Playing star) plays a cute confetti burst. Removing a song plays none.
- **Long press (my answer to your 8b question):** a long press on any song row opens the **full action menu** (today's `TrackActionsSheet`) with all of its actions, including **Save Memory** and, on my own playlists, **Remove from Playlist**. Spotify uses the same gesture.
- **PR-23, More button morph (8d):**
  - More keeps today's behavior: it opens the drawer with Explore and Library.
  - Only the transition changes, the same idea as Spotify's + turning into ×. While the drawer is open, the ••• icon morphs into ×, and it morphs back when the drawer closes.
  - At rest, the button looks exactly like today (PR-keep). This is **not** a liquid or SVG-filter effect.
- **PR-24, cushion cover shape (8c.1):** the big covers get a "cushion" shape, a rounded square whose four sides bulge gently outward from the middle with smooth curves (close to a superellipse with exponent about 3). It's not a circle and not a blob. I chose it from 4 options (rounded square, squircle, cushion, blob).
- **Snoopy menu (8d):** only **Queue** and **Recent**. Snoopy stays visible while the menu is open, with a small × badge in its corner.
- **Undo for "Added to queue" (my answer, option A):** the Spotify Web API can't remove a song from Spotify's queue. So the song shows in Up Next at once, but the app sends it to Spotify only when the message closes. Undo then cancels the send.

## Review 3 decisions (v27, after the 8c.3 report)

- **Density goal:** compact and tidy, with no extra empty space. The reference is the Spotify phone app. 8c.3 is accepted as "no slowdown".
- **Detail header cover (approved):** the 8c.3 size stays, with the short-screen shrink. v27 adds a minimum (Phase 8c.4, task 5). PR-16/18 now checks this size, not 45%.
- **PR-26, meta line without dots:** the "·" separators in the detail header look machine-made, so the header meta line has no dot separators. The name (owner or artist) is weight 500 in the primary text color, then a 12px space, then the numbers at weight 400 in the secondary color, with commas between them. Examples: **Mock VIPIN**   3 songs, 14 min; **Radiohead**   1997, 12 songs.
- **Song rows keep their dots** ("Artist · 3:08", "Artist · 3:08 · 2h ago"). This is my decision. `hallmark audit` findings about these dots are known, so don't report them again.
- **Fredoka weights:** fix the bug at the root, app-wide, in 8c.4. **The desktop text weights may change (an approved exception to rule 3).** PR-keep items keep their current look.
- **Volume on iPhone (8d):** hide the Volume control when the browser can't change the volume (see Phase 8d).
- **CI:** approved, as in "Decisions already made". It starts after the suite is green.
- **iPhone testing:** I don't have an iPhone. iPhone checks use free cloud devices (see "Real-phone test").

## Review 4 (v28): test decisions, screen sizes and the Spotify comparison

**Decisions (approved by me):**
- **Ambient layer in tests (option A, `4610da7`):** in Playwright's WebKit on my PC, Home ran at about 5 fps because of the two pulsing orbs and the eight floating notes (62 fps without them). That made clicks time out.
  - The shared e2e setup stops the ambient layer **on the WebKit projects only** (`iphone`, `iphone-reduced`), from the test side. The app has no test switch.
  - `pixel` keeps the ambient layer running, and one check there proves that it runs and uses only `transform` and `opacity`.
  - The reduced-motion check removes the test stop first, so it still tests the app's own CSS.
  - Real iPhones most likely draw these layers on the GPU, but that isn't proven. The real-phone test decides whether the app must change (option B).
- **The task 1 gate excludes the tests that hold the 97568b8 checks** (PR-12 album/artist, PR-25 cover minimum and density, PR-26, PR-weight, PR-16/18 cover formula). They are excluded by name, never marked with `test.fail`, `skip` or `fixme`. They turn green in tasks 2–5, and the 8c.4 Verify runs everything.
- **Known, by design:** a tap within 1–2 frames of a dialog appearing is ignored by the double-tap guard. No person taps that fast.
- **iPhone SE:** in the size list at low priority. It is measured and reported, but no check blocks on it.

**Screen sizes (CSS px, v28):**

| Phone | Full screen (installed app) | In the browser, with its toolbars |
|---|---|---|
| iPhone 13 (also 14, 16e) | 390 × 844 | 390 × 664 (Playwright's iPhone 13 profile) |
| iPhone 17, 17 Pro | 402 × 874 | about 402 × 680 (estimate; confirm on a cloud iPhone) |
| iPhone Air | 420 × 912 | — |
| iPhone 17 Pro Max | 440 × 956 | — |
| iPhone SE (low priority) | 375 × 667 | — |
| My Android phone | 360 × 800 (DPR 3) | 360 × 689 (measured in Chrome) |

Most real users open the app in a browser, where the toolbars take about 180–200px of height. Our checks so far use only 740 and 844.

**Spotify comparison (my Android phone, 360 × 800, measured from my screenshots, ±2px):**

| Part | Spotify | Our app (8c.3/8c.4) |
|---|---|---|
| Back and ⋮ | Round 40px icon buttons that float at the top; no text row | A 40px "Back to …" row with a label |
| Playlist cover | About 232px (64% of the width) | 160px at most; 120px at 360 × 740; 96px minimum |
| Album cover | About 248px (69%); Back and ⋮ float over its top corners | Same as playlist |
| Title | About 26–28px, bold | 22px, weight 700 |
| Play button | 48px circle | 56px circle |
| Song rows | 64px, 48px cover, 16px side margin, 12px cover–text gap | 64px, 52px cover |
| Space between sections | About 36px | 20px |
| Songs visible, top of playlist page | **0** (the first row is half visible) | 3 at 360 × 740 |
| Songs visible, top of album page | 3 | 3 at 360 × 740 |
| When scrolled | A sticky 56px bar with Back, the title and Play | No sticky bar |
| Now Playing | Cover about 297px (83%); the current lyric line under the cover; Play/Pause 64px at about 80% of the height; Devices, Share and Queue at about 89% | 8d target |
| Queue | A sheet over about 60% of the screen that still shows 5 rows; the current song first, in green with an equalizer icon; drag handles; Clear and Edit pills; Shuffle, Repeat and Timer tiles; swipe left = red trash, swipe right = green add | 8d target: full height (my decision stays) |
| Meta separators | Uses "•" ("1 save • 2h 13min", "Album • 25 Oct 2019") | PR-26: no dots in the header (my decision stays) |

**What this shows:** at the top of a detail page, our app is already **denser than Spotify**. Spotify feels compact for other reasons: rows that are tight and the same everywhere, a clear text hierarchy, and a header that collapses into a small sticky bar when you scroll. So we don't shrink anything more.

**Spotify ideas (all four approved by me):**
- **P1 → PR-28, Phase 8c.5:** round icon-only Back and ⋮ buttons that float at the top of detail pages, in place of the "Back to …" row. This saves about 40px. The buttons keep an `aria-label` with the destination.
- **P2 → PR-29, Phase 8c.5:** a sticky compact bar on detail pages when you scroll (Back, the title and Play), like Spotify.
- **P3 → PR-30, Phase 8d task 1:** Now Playing shows the current lyric line under the cover.
- **P4 → PR-31, Phase 8d task 3:** the Queue shows the current song first, highlighted, with a small playing icon.

## Phase 8 design references

- **Lists:** Material Design two-line list items are 72dp tall, with 16dp side padding (m1.material.io/components/lists).
- **Touch targets:**
  - Apple: at least 44×44pt (developer.apple.com/design/tips).
  - Android: 48×48dp.
  - WCAG 2.2 SC 2.5.8 (AA): at least 24×24 CSS px (w3.org/WAI/WCAG22/Understanding/target-size-minimum).
- **Contrast:** 4.5:1 for text, 3:1 for large text and UI parts (WCAG 1.4.3 and 1.4.11).
- **Text spacing:** WCAG 1.4.12 requires that content survives line height 1.5, letter spacing 0.12em and word spacing 0.16em (w3.org/WAI/WCAG22/Understanding/text-spacing).
- **Thumb zone:** about 49% of people use their phone one-handed. The bottom and middle of the screen are the easiest to reach, so key actions go there, and rare or destructive actions can sit in menus (Hoober; smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users).
- **Now Playing:** YouTube Music's 2025–26 redesign puts the controls directly under the scrubber and opens the Up Next queue with a swipe up (9to5google.com, Sept 2025 and Apr 2026). Spotify and Apple Music use the same order: artwork, info + like, scrubber, controls, secondary actions.
- **Lyrics:** Apple Music shows full-screen lyrics as typography, with a bright active line and dimmed other lines (blakecrosley.com/guides/design/apple-music).
- **Installed-app colors:** Android builds the splash screen from the manifest's `theme_color`, `background_color` and icon. `theme_color` colors the status bar (web.dev/learn/pwa/web-app-manifest), and changes reach an installed app only when Chrome updates it (web.dev/articles/manifest-updates).
- **Spotify gestures:**
  - Swipe right on a song adds it to the queue, and swipe left in the queue removes it.
  - An Android back swipe was once read as a swipe on the playing bar and skipped a track, so edge swipes need care (androidauthority.com/spotify-shortcuts-gestures-android-3644492).
- **Spotify + button:** Spotify merged the Heart icon and the "Add to playlist" icon into one + button, and Liked Songs is one of its destinations (newsroom.spotify.com, community.spotify.com).
- **Album rows:** Spotify shows track cover art in all views except the album view (newsroom.spotify.com/tag/new-track-rows).
- **Album header:** YouTube Music puts the album art at the top center, with a row of actions below it (androidpolice.com/youtube-music-album-redesign).
- **Playlist covers:** with 1–3 different albums, the playlist shows one album cover. With 4 or more, it shows a grid of four covers (gadgethacks, Spotify 101).
- **iOS volume (v27):** developers report that the Web Playback SDK's volume changes have no effect in iOS browsers; users change the volume with the side buttons (community.spotify.com, "Spotify Web SDK - iOS Safari/Chrome Playback Issues").
- **iOS playback start (v27):** Safari's autoplay rules can block `activateElement()`. Developers report that connecting the player on the first user tap works (community.spotify.com, "Web Playback SDK Playing song directly in browser issues (IOS/Safari)").
- **Playwright baselines (v27):** each baseline file name includes the operating system (`win32`, `linux`), because fonts and anti-aliasing differ. Windows baselines can't be compared on Linux CI.

---

## Phone review checks (rule 17)

**Where they live:**
- **Browser checks:** `e2e/phone-review.spec.ts`, mock mode, projects `iphone` and `pixel`. Each test name starts with its ID and the tag `@phone-review`, for example `PR-5 queue opens full height @phone-review`.
- **Unit checks:** Vitest, next to the code they test.
- **Shared helpers:** `e2e/helpers/layout.ts` (overlap, overflow, target size, contrast and nested-scroll helpers). Write each helper once and use it in all the checks.

**The checks.** Each check runs at 390×844. "Widths" means 360, 390 and 412px.

| ID | Issue | The check must prove |
|---|---|---|
| PR-1 | Home rows in boxes | In Recently Played, every row has no border and no own background (computed style). Row height is 64–72px. Each row has exactly two trailing icon buttons (from 8b; 8a had one), each at least 44×44. |
| PR-2 | Start screen and pink bars | The manifest `theme_color` and `background_color`, the `<meta name="theme-color">` and the launch overlay background are the same color. The overlay is gone 1.2 s after load or sooner. The first content is in the DOM under the overlay, not after it. Under reduced motion, the overlay has no animation. Without `kitty-wink.png`, no wink frames are requested. |
| PR-3 | More drawer playlists | **Since v33 (round 3, the sticker shelf):** under the four tiles (PR-keep) come the title "Your playlists" and one row of sticker cards, "New playlist" first. The row scrolls sideways (`overflow-x: auto`); the page and the drawer do not (`scrollWidth ≤ clientWidth`). Each card is the Home sticker card (`.mw-card.mw-sticker-card`): no card box (transparent background, no border), a sticker cover (`CushionCover sticker`), at least 104px wide and at least 44px tall. Each playlist card shows its name and its song count ("3 songs"). Logout is a round pill under the row, at least 44px tall, with text in the ink color of the title (not pink). Before v33 this row said: each playlist tile and "+ New Playlist" have the same `border-radius`, border, background and padding as the four top tiles (computed style). |
| PR-4 | Lyrics | Lines are left-aligned. Line height is 1.3× the font size or less. The gap between lyric lines is 12–16px. Every inactive line has a contrast of at least 3:1 against the real background (check the pink, yellow and dark palettes). At the end of the lyrics, "Back to now" overlaps no line. With the WCAG 1.4.12 spacing forced, no two lines overlap and no line is clipped. |
| PR-5 | Queue half height | The Queue opens with its top within 64px of the top safe area. At least 6 song rows are fully visible. When scrolled to the end, the footer overlaps no row. The count says "1 track" for one song. |
| PR-6 | Now Playing layout | **v27:** also run it with the iPhone volume case from PR-11. At 360×740 and 390×844, Now Playing doesn't scroll (`scrollHeight ≤ clientHeight`). Play/pause is at least 64px. The main controls and the bottom row are in the bottom half of the screen. The top bar has at most 3 controls. There are exactly two Queue entry points (the top-bar Queue pill and the Snoopy menu) and no inline queue list. Every control is at least 44×44. |
| PR-7 | Overflow and clipping | On every tab and detail page, at all widths: the page and `.mw-content-column` have `scrollWidth ≤ clientWidth`. **From 8b:** every visible element is fully inside the screen horizontally; no text element has `scrollWidth > clientWidth` unless it ends in an ellipsis by design; every input placeholder fits its field. In every song list, each title is at least 50% of its row width, and no row has more than two trailing buttons. |
| PR-8 | Mix top | No element with a border or own background wraps the Daily Birthday Mix section. Inside the content column, no element scrolls by itself (no nested scroll). The search field placeholder fits (its measured text width is less than the field's inner width). |
| PR-9 | Playlists tab | The filter field and "+ New" have the same `border-radius` and height as the header search bar. No row subtitle contains "Playlist •". The gap between the controls and the first row is 24px or less. |
| PR-10 | Playlist songs missing | With a 47-song playlist, at least one song row is visible without scrolling. Scrolling to the end shows song 47. The title shows up to 2 lines. Delete isn't in the main actions row; it is in the `⋯` menu and keeps its confirmation. Also run this on album, artist and vibe pages. |
| PR-plural | "1 tracks" | A Vitest unit test for the plural helper: 0, 1, 2 and 1,000 songs or tracks. A browser check that no page shows "1 tracks" or "1 songs". |
| PR-targets | Small controls | Every visible button, link and input is at least 44×44, or has a documented exception. 8a: Home, Mix, Playlists, a playlist page and More. 8b adds Now Playing, Queue and Lyrics. |
| PR-axe | Accessibility | axe (`@axe-core/playwright`) finds 0 serious or critical problems on the same screens as PR-targets. |
| PR-11 | Now Playing (8d) | **iPhone case (v27):** with an init script that makes `HTMLMediaElement.volume` ignore changes (as iOS does), the top bar has no Volume control, and the Queue pill keeps its position. Otherwise: the top bar has Minimize, Volume and the Queue pill, and no Lyrics. Lyrics is in the left half of the bottom row, and Snoopy is in its right half. No Up Next list, "+ Up Next" or "Clear" on Now Playing. A tap on Snoopy opens a menu of 2 items, each at least 44×44 and fully on screen at 360px. Outside tap, Escape and Back close it. Each item opens the Queue at full height on the right tab. Focus moves into the menu and back to Snoopy. Under reduced motion, the items don't move. The menu has exactly 2 items. While it's open, the Snoopy image is unchanged and the × badge is visible. |
| PR-12 | Song rows and Queue (8b, 8d) | **v27:** "every song list" includes the album and artist pages (8c.4, task 2). In every song list: no row number, no Play button and no ⋯. There are exactly two trailing icon buttons with the `aria-label`s "Add to queue" (Up Next: "Remove from queue") and "Add to playlist". (v28 exception: the current-song row at the top of the Queue has one Play/Pause button, PR-31.) Line 2 has no own background or border. **Queue:** the section title and its note don't share a line, and each count shows once. |
| PR-type | Row hierarchy (8b) | In every song list, the title weight is at least 600 and the line-2 weight is at most 500. Line 2 is smaller than the title, with at least 4.5:1 contrast on the pink, yellow, blue-gray and dark palettes. |
| PR-15 | Playlist menu (8c) | The header shows a cover, the name and "N songs". The actions are, in order: Add to queue, Edit, a divider, then Delete (in red, with confirmation). Rows are at least 48px. Add to queue makes the queue grow by N songs, at its end and in playlist order, and shows a message with Undo. |
| PR-16/18 | Detail headers (8c) | On playlist, album, artist and vibe pages: the cover is centered (within 2px), and its size follows the 8c.4 formula (v27; this replaces "at least 45% of the screen width", approved in Review 3). The artist photo is round. The title is not cut to 1 line (up to 2 lines). In the action row, Play (round, at least 56px) is the rightmost button and Shuffle is next to it. Album page rows have no images. |
| PR-17 | Listening Profile (8c) | Each time-range button has its label and range on two lines, and neither line wraps. At 360px, the three stat tiles share one row (same top), have corners of 12px and have no outer box. |
| PR-19 | Home (8c) | The left and right edges of the currently playing card line up with the section content (±1px). Its radius is `--radius-card`, and its title is at most 22px. The section headers use one size from the type scale. Playlist covers follow rule C (mock data: a 3-album playlist shows one cover, and a 4-album playlist shows a 2×2 grid of 4 different images). Every playlist card has the same cover size. |
| PR-20 | Messages (8b) | Each action (add to queue, add to playlist, save or remove from Liked Songs, remove from queue, add a playlist to the queue) shows exactly one message, in `role="status"`, with Undo. Undo restores the state before the action. The message overlaps neither the mini player nor the navigation, and it's gone after about 4 s. |
| PR-21 | Transitions (8e) | See Phase 8e. |
| PR-22 | Swipe (8b) | With touch events: swipe right on a row adds the song to the queue and shows the message. A swipe that starts within 24px of a screen edge does nothing. A vertical drag still scrolls. Swipe left in Up Next removes the song, and Undo puts it back in the same place. Swipe left elsewhere does nothing. A sideways swipe in the Queue doesn't close the sheet. |
| PR-23 | More button morph (8d) | Closed: the More button matches the PR-keep baseline, with the label "More" and `aria-expanded="false"`. Open (by tap): the icon is in the × state, with the label "Close" and `aria-expanded="true"`. After closing by swipe, backdrop, Escape or Back, the icon returns to •••. The morph animates only `transform` and `opacity` (`getAnimations()`), and nothing animates under reduced motion. |
| PR-longpress | Long press (8b) | Holding a row for about 500 ms without moving opens the action menu with Add to Queue, Add to Playlist and Save Memory, plus Remove from Playlist on my own playlist pages. A move of more than 8px cancels it. A short tap plays. No text selection or native callout appears. Shift+F10 on a focused row opens it. |
| PR-undo-queue | Deferred send (8b) | With the network mocked: after "Add to queue", Up Next shows the song at once, and no `POST /me/player/queue` happens before the message closes. One POST follows after it closes. After Undo, there's no POST at all. A hidden page or a song with less than 10 s left sends at once. A failed POST removes the song and shows the error message. |
| PR-glyphs | Glyphs (8c) | Every character in the visible text of Home, Mix, Playlists, Liked Songs, a playlist page, Queue, Now Playing, More, Lyrics and the messages, and the character `text-overflow: ellipsis` draws, is in the loaded Fredoka font (check against a character list extracted from the font file with fonttools and committed with the test). No emoji in the UI chrome. |
| PR-24 | Cushion cover (8c.1) | See Phase 8c.1. |
| PR-25 | Density (8c.3) | See Phase 8c.3, plus the cover minimum from 8c.4 (v27). |
| PR-26 | Meta line without dots (8c.4) | On the playlist, album, artist and vibe pages, the header meta line contains no "·" or "•". The name part has weight 500, the numbers part weight 400, and the gap between them is 12px (±1). Both parts have at least 4.5:1 contrast on the pink, yellow, blue-gray and dark palettes. Song rows are not part of this check. |
| PR-27 | Home card play badge (8c.4) | On every Home playlist card (phones), the play badge circle plus 2px fits inside the cushion curve (`|x|^2.9 + |y|^2.9 ≤ 1`). Desktop is unchanged. Added in `f5cd09b`, red (1.37) → green, with the two `cushion-home-card` baselines replaced (approved by me). |
| PR-28 | Floating Back and ⋮ (8c.5) | On the playlist, album, artist and vibe pages: there is no "Back to …" text row. A round Back button sits top-left and a round ⋮ button top-right, each with a touch area of at least 44×44 and an `aria-label` (Back: "Back to <destination>"). Neither overlaps the cover at any size in the Review 4 list. Each has at least 3:1 contrast against what is behind it, on the pink, yellow, blue-gray and dark palettes. Back goes to the same view as before (PR-10 and the 5a back checks stay green). The detail header is at least 32px shorter than at the end of 8c.4. |
| PR-29 | Sticky bar (8c.5) | At the top of a detail page, the bar is hidden (`inert`, not in the accessibility tree). After the title scrolls out of view, the bar shows Back, the page title (one line) and Play, each at least 44×44. Its Back and Play do the same as the page's own buttons. Scrolling back up hides it. Showing or hiding it moves no other content (no layout shift). It animates only `transform` and `opacity`, and nothing moves under reduced motion. Its text has at least 4.5:1 contrast on the four palettes. |
| PR-30 | Lyric line on Now Playing (8d) | With mock synced lyrics: a single line under the cover shows the same line that LyricsView marks as current (±1 line while it changes). It changes as the song plays. A tap opens Lyrics. Without synced lyrics, the slot is empty and nothing else moves. A new line causes no layout shift. PR-6 still passes. Nothing moves under reduced motion. While Now Playing is closed, the line doesn't update. |
| PR-31 | Current song in the Queue (8d) | On the Up Next tab, the first row is the current song (the same title as the mini player), with `aria-current="true"`, a small playing icon and a highlighted title (at least 4.5:1 contrast on the four palettes). Its only trailing button is Play/Pause. A swipe on it does nothing. The icon stops while the song is paused and under reduced motion. |
| PR-41 | Home card hover: no box (round 3, v30) | Vipin, 21 Dec 2026: "the hover animation has not been correc[t]". Runs on the `desktop` project only, because hover needs a mouse. **At 390 wide:** hover and keyboard focus lift the cover by 3px. The card itself does not move, and no shadow shows on the card box. After a press that ends outside the card, nothing stays lifted. **At 1440 wide (v31):** the same as at 390, because the card is a sticker at every width. Vipin, 22 Dec 2026: "the shadow should be below the card and not below the rectangular component", and "yes" to the sticker look on the wide window. Before v31 the card box lifted here with its shadow. |
| PR-42 | Home card hover shadow follows the sticker (round 3, v30) | Vipin, 22 Dec 2026: "the hover should be like the frame hover shadow not the container". Runs on the `desktop` project only. **At 390 wide:** at rest the shadow layer has opacity 0 and is hidden. Hover and keyboard focus show it (opacity 1). The layer is inside the cover and comes before the sticker. Its shape is clipped by the cushion, has a fill, has the box of the sticker's lip (±0.5px) and ends above the title. The shadow is a `drop-shadow` that is the same at rest and on hover. Only `opacity` fades; `visibility` is the switch (rule 5). No shadow stays after the mouse leaves or after a press. Under reduced motion, the shadow shows with no transition. **At 1440 wide (v31):** the same facts as at 390. Before v31 the card had no such layer here. **Room (v31):** at 390, 768, 1024, 1280 and 1440 wide the row of cards leaves at least 4px above the sticker for the lift. It leaves at least 12px for the shadow at the left of the first card and, with the row at its end, at the right of the last card. |
| PR-43 | The round 4 look on all screens (round 4b, v34) | Vipin, 23 Dec 2026: "the buttons and the songs arrangement and the list is not updated to the newest UI, and this is the same case in multiple screens of phone itself". The checks read the drawn style, not class names. A sticker cover has a white edge of at least 2px and a small tilt. A cushion sticker button has a white edge of at least 2px and a shadow. **Phones (iphone, pixel, iphone-reduced):** on Home, Mix, Frequencies, Liked Songs, Recent Plays, a vibe page, Search, an artist page and a playlist page, every song row has a sticker cover, and no box is around the rows. The mini player Play/Pause, "Play mix" and the "Play all" on Frequencies are cushion sticker buttons. The covers on Vibes are cushions, as on Home. **Desktop, at 1440, 1280 and 1024 wide:** on Library, Mix, Vibes and Frequencies, the sidebar marks one open page, and that mark is a sticker (white inner edge). No section title is cut, and no button covers one. On Library, Mix and Frequencies, every song row has a sticker cover, and a song title that is cut keeps at least 90px. |
| PR-44 | Escape while Lyrics loads (v34) | Runs on iphone and pixel. In Now Playing, open Lyrics for the first time and press Escape at once, while the Lyrics code still loads. Lyrics closes and does not come back (checked after 1.5 s), and Now Playing stays open. The next Escape closes Now Playing. |
| PR-45 | No outline after a tap on the bottom bar (v34) | Runs on iphone and pixel. After a tap on Playlists and then any key press, the tab has no keyboard outline (`:focus-visible` is false). With the Tab key, the same tab still shows its outline. |
| PR-weight | Font weights (8c.4) | On Home, Mix, Playlists, a playlist page, Now Playing, Queue and More (iphone and pixel), and on desktop Home: for every element with a Tailwind weight class, the computed `font-weight` equals the class value. Every computed weight is a loaded Fredoka face (400, 500, 600 or 700). PR-keep is unchanged. |
| PR-confetti | Confetti (8b) | Saving to Liked Songs from the + menu, the mini player star and the Now Playing star plays the confetti once. It's removed after 1.2 s or sooner. It doesn't play under reduced motion or when a song is removed. |
| PR-keep | Don't-change list (8b on) | Element screenshots (animations disabled), taken before 8b, of the mini player, the bottom navigation, the Snoopy stickers, the Daily Birthday Mix header and buttons, the time-range buttons and the four More tiles, all match. For the Home slideshow: the same image list and timing. |

**Pre-push hook:**
- First look at `package.json` and the repo for a hook tool that is already there (husky, simple-git-hooks, lefthook). If there is one, use it.
- If there is none, don't add a dependency. Commit `.githooks/pre-push` and add `"prepare": "git config core.hooksPath .githooks"` to `package.json`, then run that command once. Use the repo's own package manager.
- **The hook runs, in this order, and stops at the first failure:**
  1. typecheck
  2. lint
  3. Vitest
  4. `playwright test --grep @phone-review` for the `iphone` and `pixel` projects
- The Playwright part uses the mock server on port 3100 (rule 8). It must not use, stop or restart anything on port 3000 (rule 10).
- Report how long the hook takes. If it takes more than 5 minutes, tell me before you make it faster; don't remove checks.
- **CI:** approved in v27. It's built in Phase 8c.4, task 7.

**Checks I do on the phone** (these can't be automated): the bar colors on the installed Android app, how the start animation feels, and the thumb reach in Now Playing. They are in "Real-phone test".

---

## Phase 1 — Test harness + baseline (no app code changes)

**Goal:** "before" screenshots and real performance numbers, with zero changes to app source.

1. Create the branch and commit this file to it.
2. Install `@playwright/test` as a dev dependency, plus the Chromium and WebKit browsers.
3. **`playwright.config.ts`:**
   - `webServer` runs the dev server on port 3100 with `SPOTIFY_LIVE=0`; `baseURL: http://localhost:3100`; `reuseExistingServer: false`.
   - **Projects:** `iphone` (`devices['iPhone 15']`), `pixel` (`devices['Pixel 7']`), `iphone-reduced` (iPhone 15 with `reducedMotion: 'reduce'`) and `desktop` (Chromium, 1440×900).
   - Put the specs in `e2e/`. Make sure Vitest's include pattern **doesn't** pick them up, and add Playwright's output folders to `.gitignore`.
4. **Mock state:** check that mock mode renders a track with cover art, so Now Playing and Lyrics have content. If a deterministic state needs setup, use the existing mock tooling. **Don't modify mock code without asking.**
5. **Baseline `toHaveScreenshot`s:**
   - Home
   - Now Playing open (mobile)
   - More drawer open
   - QueueModal open
   - Lyrics open (mobile)
   - Memories grid
   - Mix
   - desktop Home with the docked panel

   For stable screenshots, wait for `document.fonts.ready` and images, and mask anything that changes on its own: progress bar, timestamps, floating notes, hero slideshow, vinyl and EQ bars.
6. **Traces:** rerun Phase 0's traces (a)–(d), following answer 1 above.
7. **`MOTION_BASELINE.md`:** write one with the trace results, the bundle baseline (299.79 kB gzip, re-measured on this branch) and the screenshot list. Every later phase compares against this file.

**Verify:** `git diff main --stat` touches no files under `src/` (only test config, `e2e/`, `package.json`, the lockfile, `.gitignore` and the two `.md` files). Vitest still passes, and Playwright passes on all four projects.

---

## Phase 1b — Harness fixes & diagnosis (before any motion work)

**Goal:** make the baseline trustworthy, and find out what's actually slow before adding animation on top of it. **Do tasks 1–3 before touching anything under `src/`.**

1. **Commit the trace harness.** If traces (a)–(d) came from an uncommitted script or one-off MCP calls, turn them into a committed script (e.g. under `e2e/perf/`) that runs all four with one command.
   - Use the same auth and proxy fulfillment for **all four**, **including (a)**, so (a) measures the signed-in Home.
   - Use real-looking track IDs that don't trigger the loop described in task 6.
2. **Re-baseline.** Run each trace 3 times on the current production build and record the **median** in `MOTION_BASELINE.md`:
   - main-thread time
   - long-task count and longest task
   - Layout, RecalcStyle and Paint
   - LCP, for trace (a) only

   Keep the Phase 1 single-run numbers in a short "superseded" note.
3. **Separate build folder for E2E.** Have `next.config.ts` read `distDir` from an environment variable (default `.next`), and have Playwright's `webServer` use `.next-e2e`. Add `.next-e2e` to `.gitignore`, and check whether the `include` in `tsconfig.json` needs updating.
4. **Fill dev mock mode** (`src/mocks/` and the mock-only code branches, nothing else):
   - Point the mock cover URLs at local images in `public/`, so MobileMiniPlayer renders a real `<img>`.
   - Make the proxy route's mock branch return fixture data for playlists, recently played, saved tracks, top tracks, top artists and the queue, and make `/api/memories` work in mock mode. Reuse `src/mocks/spotify/fixtures/` (the same data `mockRoutes.ts` uses).
   - **Live-mode code paths must not change.** Add or update Vitest tests that prove it.
   - Remove whatever in `mockRoutes.ts` is now redundant, but keep anything tests need for determinism.
   - **Screenshots must not change.**
5. **Hydration mismatch:** fix `PlayerOverlays.tsx:158` so the server and the client render the same thing (read `isLocalhost` after mount). Then remove its workaround from `stabilizeVisuals`.
6. **Infinite render loop (React #185):** diagnose the `setCurrentTrack` loop in `SpotifyPlayerUI.tsx` and report the root cause.
   - **Check what real data can trigger it:** an unavailable, region-locked or removed track, a local file, a podcast episode, or a `recentTracks` list saved from an earlier session.
   - **If real data can trigger it:** first add a Vitest test that reproduces the loop, then fix it minimally.
   - **If only mock IDs in live mode can trigger it:** add a guard and say so.
7. **Render profile (diagnose only, don't fix).** In dev mock mode, use React's Performance Tracks in a Chrome trace or the React DevTools Profiler. Record each of these:
   - opening Now Playing
   - one tab switch
   - opening the More drawer
   - one second of normal playback

   For each one, report:
   - which components re-rendered, and the top 10 by render time
   - whether the whole SpotifyPlayerUI tree re-renders because the open states live there

   Also report what's behind the RecalcStyle cost in traces (c) and (d): roughly how many elements are affected, and whether `:root` CSS variable changes, `backdrop-filter`, or broad selectors are involved.

**Verify:**
- Playwright screenshots are unchanged, and Vitest passes.
- `MOTION_BASELINE.md` has the 3-run medians.
- `npm run dev` on port 3000 and `npx playwright test` can run at the same time.

---

## Phase 2 — Foundation + layout bug fixes

**Goal:** infrastructure in place, with GSAP's stacking trap and the z-index collisions fixed. Nothing should change visually apart from the specific bug fixes listed here.

1. **Install** `motion` and `@base-ui/react`.
2. **Bump React:** update `react` and `react-dom` to the latest 19.3.x so Vitest gets `ViewTransition`. If npm reports a peer conflict with Next 16.3.5, stop and report. Then run Vitest.
3. **`src/lib/motion/presets.ts`**, typed with Motion's `Transition` type. These values are starting points; all tuning happens in this file.
   ```ts
   export const spring = {
     snappy:  { type: "spring", visualDuration: 0.22, bounce: 0.12 }, // pills, toggles, small UI
     sheet:   { type: "spring", visualDuration: 0.38, bounce: 0.06 }, // sheets, full-screen panels
     playful: { type: "spring", visualDuration: 0.5,  bounce: 0.28 }, // stickers, likes, kawaii accents
   };
   export const exitTween = { type: "tween", duration: 0.2, ease: [0.32, 0.72, 0, 1] };
   export const stagger = { each: 0.04, maxItems: 8 };
   ```
4. **`MotionProvider`** (client component), mounted in `layout.tsx` inside the existing providers. It should:
   - Wrap the app in `LazyMotion`, loading the `domMax` features **asynchronously**, with `strict` on.
   - Wrap that in `MotionConfig reducedMotion="user"`.
   - From here on, use `m.*` components only, never `motion.*`.
5. **Mobile breakpoint hook:** add an SSR-safe hook for `< lg` that causes no hydration mismatch, or reuse one if it already exists.
6. **Remove GSAP:**
   - Rebuild the `MusicWorld.tsx` entrance with Motion: fade in, rise 20px, a spring with a slight overshoot (≈ `visualDuration: 0.6, bounce: 0.2`), and no animation under reduced motion.
   - **After the entrance finishes, SpotifyPlayerUI's root must have computed `transform: none`.** Check this in the browser, because it's what un-traps the fixed overlays.
   - Remove `gsap` from the dependencies and update the mock in `MusicWorldSwitch.test.tsx`.
7. **z-index scale:** define CSS variables in `globals.css`, use them through Tailwind v4 (e.g. `z-(--z-modal)`), and replace the hard-coded z-index values on every overlay and bar:

   | Token | Value | Used by |
   |---|---|---|
   | `--z-content` | 10 | content column |
   | `--z-chrome` | 30 | PlayerHeader, MobileMiniPlayer, MobileBottomNav |
   | `--z-banner` | 35 | FreeTierNotice, Reconnecting/Error pills, SpotifyRestingBanner |
   | `--z-player-sheet` | 40 | mobile NowPlayingPanel |
   | `--z-overlay` | 50 | LyricsView (mobile), More drawer |
   | `--z-modal` | 60 | Queue, MemoryEditor, AddToPlaylist, CreatePlaylist, RemovePlaylist and AddLyrics modals |
   | `--z-popover` | 70 | TrackActionsMenu, VolumePopover |
   | `--z-blocking` | 90 | Connect Spotify / Session Expired modal |

   The cursor stays topmost, as it is now. If a component needs a different order than this table, report it rather than inventing a new level. Include a before → after table for each component in your report.
8. **FreeTierNotice:** position it so it clears the mini-player, the bottom nav and `env(safe-area-inset-bottom)`. Explain how you calculated the offset.
9. **PlayerHeader:** make its total height `56px + env(safe-area-inset-top)`, so the usable area stays 56px on notched iPhones, and confirm the content below is offset by the same amount.
10. **Ambient layer diet** (moved from Phase 6), below `lg`:
    - Cut the floating notes from 25 to about 8.
    - Pause the notes and the orb pulse while Now Playing or LyricsView is open.
    - **Fix the rotation bug:** set each note's random tilt with the CSS `rotate` property instead of `transform: rotate()`, so `animate-float`'s `transform` stops overwriting it.
11. **Non-composited animations (report only, don't fix).** Use DevTools' non-composited animation diagnostics, or Lighthouse's "Avoid non-composited animations" audit. List which continuously running animations cause per-frame main-thread work, and why (the animated property, CSS variables in keyframes, filters, and so on). Check:
    - floating notes
    - orbs
    - SoundWaves bars
    - vinyl spin
    - MobileMiniPlayer's progress hairline
    - ProgressBar
12. **Cursor work on touch devices.** In mobile emulation with touch, check whether CursorProvider or HelloKittyCursor run any state updates or event listeners. If they do, skip that work unless `(hover: hover) and (pointer: fine)` matches. Desktop cursor behavior must not change.

**Verify:**
- Playwright matches the baselines. Only a FreeTierNotice screenshot may change; report it if so.
- Vitest passes, and the root's computed `transform` is `none`.
- Report the bundle change vs. the baseline.
- Re-run trace (a), plus a 10-second idle trace on mobile Home (3-run median each). Report per-frame RecalcStyle before and after task 10.

---

## Phase 3 — Now Playing sheet (the hero interaction)

**Goal:** below `lg`, tapping MobileMiniPlayer opens the full Now Playing sheet while the cover flies up and turns into the spinning record. Dragging the sheet down sends it back. **The animation must start within a frame or two of the tap.**

**Approach (changed in v4 after the Phase 1b profile).** Opening currently costs a ~200 ms long task, mostly style and layout from switching the panel out of `display: none`, and mounting the sheet on open would make that worse. So keep the **single, always-mounted** NowPlayingPanel, and change its closed mobile state from "not displayed" to "laid out but invisible". Opening then needs almost no main-thread work, and the cover morph uses a temporary flying copy of the cover (a FLIP clone) instead of `layoutId`.

0. **Phase 2 follow-up: first paint (measure only).** Motion's `initial` state for the MusicWorld entrance is now in the server HTML, so the app shell stays invisible until hydration. Using the trace harness, measure FCP and LCP for trace (a) (3-run median) on the commit before Phase 2 (`7538a3f`) and on the current commit, and report both. Don't change anything; I'll decide if FCP got notably worse.
1. **Closed state below `lg`:**
   - The sheet keeps its open layout (`fixed inset-0`), but is `visibility: hidden`, `opacity: 0`, `pointer-events: none` and `inert`.
   - **Pause everything inside it while it's closed:** vinyl spin, SoundWaves bars, `.kitty-play-pulse`, the ProgressBar rAF loop and any other loop or timer. Reuse existing pause mechanisms (such as the `.tab-hidden` hook) where possible.
   - **Resume them only after the open morph lands**, not at the tap, and pause them again as soon as closing starts. This keeps the morph's frames free of their per-frame cost.
   - If a track changes while the sheet is closed, skip or pause VinylRecord's sleeve transition.
   - The docked desktop layout (`lg+`) is unchanged.
   - Record a 10-second idle trace with the sheet closed, before and after this change, and report the difference.
2. **Open and close choreography:**
   - The sheet container itself doesn't slide. Its surface fades in (about 150ms).
   - The sections (header, meta, ProgressBar, controls, queue) each rise 12px and fade in, starting after about 80ms with a 40ms stagger.
   - Closing reverses this with `exitTween`.
   - Nothing unmounts, so drive this from `isMobilePlayerOpen` with `m.*` components; `AnimatePresence` isn't needed here.
3. **Cover-to-record morph (FLIP clone):**
   - Add a transform-free wrapper around the circular record container, outside `.vinyl-perspective`. This is the morph target.
   - On open, measure the mini-player cover's rectangle and the record wrapper's rectangle. The sheet is already laid out, so the target rectangle is final.
   - Render a temporary `position: fixed` copy of the cover image at the mini-player's rectangle, in a portal just above `--z-player-sheet`. Hide the mini cover and the real record, then animate the copy to the record's rectangle with `spring.sheet`, using transforms only (`x`, `y`, `scale`).
   - **Don't animate `border-radius`**: it repaints every frame. As the copy lands, crossfade it into the real round record with opacity, then remove the copy.
   - Closing (Minimize button or drag dismissal) runs the same morph in reverse, measured from wherever the record actually is at that moment, including any drag offset.
   - **Interruptions:** a tap mid-animation must reverse smoothly, not jump. Rapid open/close must never leave the copy on screen or the mini cover hidden.
4. **Drag to dismiss:**
   - Add a visible grab handle above the header. Dragging starts **only from the handle and header area**: use `useDragControls` with `dragListener={false}`.
   - Use `drag="y"`. The sheet can't go above its open position and resists elastically downward.
   - Dismiss when the sheet is dragged past about 25% of the viewport height, or released moving down faster than about 500 px/s. Otherwise spring back with `spring.sheet`.
   - While the sheet is dragged, fade the surface in proportion, using motion values rather than React state.
   - On dismissal, run the reverse morph from the dragged position.
   - **Touch handling:** set `touch-action: none` on the handle and on ProgressBar's track, and `overscroll-behavior: contain` on the sheet's scroll areas.
   - **Queue reorder:** check whether HTML5 drag-and-drop works on touch at all. Just report; the arrow buttons are the fallback.
   - The existing Minimize (ChevronDown) button keeps working, using the reverse morph.
5. **Background:** while the sheet is open, make the main column `inert` and stop `.mw-content-column` from scrolling behind it.
6. **Reduced motion:** open and close become a 150ms opacity fade. No flying copy, no stagger. Drag-to-dismiss still works, without spring overshoot.
7. **Desktop (`lg+`):** unchanged. Confirm this.
8. **Mini-player progress hairline** (moved from Phase 6): replace its `width` transition with `transform: scaleX(...)` written directly to the DOM, the way ProgressBar already does. It then runs on the compositor, and the mini-player stops re-rendering every second. The hairline must look the same, including its origin and its rounded ends, if it has any.

**Verify:**
- **Trace (b), 3-run median vs. baseline:** the longest task at the tap should be well below the 199.7 ms baseline. Also report the time from the tap to the first animated frame.
- **Idle trace:** 10 seconds with the sheet closed, before vs. after (from task 1). Also report Layout and Paint on mobile Home before vs. after task 8.
- **During the morph:** report per-frame RecalcStyle and any long task between the tap and the morph landing.
- **If you see jank,** suspect the `backdrop-blur` on MobileMiniPlayer and MobileBottomNav first. Report what you find; don't change it in this phase.
- **Manual checks:**
  - a fast flick down
  - a slow drag released halfway (it should spring back)
  - tapping the mini-player twice quickly, and pressing Minimize mid-open
  - scrubbing the ProgressBar and scrolling the queue (the sheet must not move)
  - resizing across `lg` while the sheet is open
  - a track change while the sheet is closed, then opening it
- **Playwright:** update **only** the Now Playing baselines.
- **Recording:** attach a browser recording of the interaction.

---

## Phase 4 — Sheets & overlays

**Goal:** every bottom sheet and modal animates in and out, can be swiped away on mobile, and never lets the page behind it scroll. Read "Phase 4 prep findings" first.

**Do task 0 first. Then build the shared pieces (tasks 1–3), then migrate one sheet at a time (task 4), committing after each sheet.**

0. **Phase 3 follow-ups:**
   - **QueueModal baselines:** update `queue-modal` for `iphone` and `iphone-reduced`, after confirming that the only diff is Now Playing's grab handle showing behind the backdrop.
   - **Cheaper tap:** in the open handler, measure both rectangles **before** making the sheet visible. The sheet is already laid out, so the measurements are valid. Alternatively, cache the rectangles and refresh them on resize with a ResizeObserver. Either way, the tap shouldn't force a second style and layout pass. Report tap-to-first-frame and the longest task (trace b, 3-run median) before and after.
   - **Inline QueuePanel:** turn off HTML5 `draggable` on touch devices. It can't work there, and reordering lives in QueueModal.

1. **`ResponsiveSheet`:**
   - **Which component:** a Base UI `Drawer` below a breakpoint and a Base UI `Dialog` above it.
     - Put the Drawer inside `Drawer.Viewport`; without it, swipe handling and touch scroll-locking are off.
     - The breakpoint is a prop: `sm` by default, and `lg` for the More drawer, because it belongs to the mobile nav, which exists up to `lg`.
   - **Props:** `open`, `onOpenChange`, `onOpenChangeComplete`, `title`, `children`, and optional `snapPoints`, `initialFocus`, `finalFocus` and `dismissible` (false while a save or delete is in flight). Use the z tokens.
   - **Animation:** enter and exit through `data-starting-style` and `data-ending-style`, using CSS transitions on `transform` and `opacity` only. Use easing `cubic-bezier(0.32, 0.72, 0, 1)`: about 400ms in and about 250ms out. The backdrop fades.
   - **Touch:** give the backdrop `touch-action: none`, and inner scroll areas `overscroll-behavior: contain`.
   - **Text fields:** sheets with text fields wrap their content in `Drawer.VirtualKeyboardProvider`, with a scrollable body.
   - **Fresh state on every open:** keep stateful content (form fields, tabs, search filters) **inside** the popup, so it resets naturally each time the sheet opens. Base UI unmounts popup content after the close animation unless `keepMounted` is set; confirm this in 1.9.0.
2. **Keep content through the exit animation.** Today several sheets are mounted conditionally (`{addingTrackUri && …}`, `{removingPlaylist && …}`, `{editingPlaylist && …}`), and MemoryEditorModal returns `null` as soon as its entity is cleared. Both cut the exit animation off.
   - Mount each sheet unconditionally, with `open={Boolean(x)}`.
   - Add a small shared hook that keeps the last non-null value (track URI, playlist, entity, memory) until `onOpenChangeComplete` reports that closing has finished.
3. **Overlay stack + background lock.** Base UI only nests sheets that are React descendants of each other, and NowPlayingPanel and LyricsView aren't Base UI components at all. Add a small overlay-stack context that records the order of open layers: the Now Playing sheet (from Phase 3), LyricsView and every ResponsiveSheet.
   - **Escape:** window-level Escape handlers (including LyricsView's) act only when their layer is on top, so Escape closes exactly one layer.
   - **Background lock:** while any layer is open, `.mw-content-column` is `inert` and can't scroll. Base UI's scroll lock only covers `<html>` and `<body>`, which don't scroll in this app. Reuse Phase 3's background lock rather than adding a second one.
   - Phase 5's back-gesture task builds on this stack.
4. **Migrate each sheet's shell, simplest first.** Keep each one's content and logic.
   1. **RemovePlaylistModal** proves out the pattern:
      - initial focus on Cancel
      - no dismissal while the delete is pending
      - the playlist name stays visible during the exit animation (task 2)
   2. **More drawer:**
      - Use a Drawer up to `lg`.
      - Make the More button the trigger, so focus returns to it on close.
      - Remove the manual window Escape listener.
      - "New Playlist" closes More and opens CreatePlaylist. Check that the hand-off looks right, and report.
   3. **CreatePlaylistModal** (both new and edit):
      - Keep the form state inside the popup (task 1), so it shows the right playlist each time it opens.
      - Focus Name when opened with a mouse or keyboard. On touch, keep focus on the popup so the keyboard doesn't jump open mid-animation.
      - No dismissal while saving.
      - Extract the form body as a shared `CreatePlaylistForm` for the next step.
   4. **AddToPlaylistModal:**
      - Its switch to the create form happens **inside the same sheet**, using `CreatePlaylistForm`. The title switches between ADD TO PLAYLIST and CREATE PLAYLIST.
      - Focus moves to Name when switching to the form, and back to "Create New Playlist" on cancel.
      - When it's opened from TrackActionsMenu, pass `finalFocus` as a ref to the menu's button, because the clicked menu item unmounts.
   5. **QueueModal:**
      - **Snap points** at half and full height. Pad the popup's bottom the way Base UI's snap-point example does, so the footer stays visible at the half point.
      - **Opening:** sync the tab to `initialTab` on every open (task 1 handles this if the tab state lives in the popup). Don't auto-focus `#queue-search` on touch.
      - **Reorder:** below `sm`, turn off HTML5 `draggable` on the rows, since the up/down buttons are the mobile way to reorder. If anything in the list still fights swipe-to-dismiss, add `data-base-ui-swipe-ignore`.
      - **Nesting:** when AddToPlaylist is opened from the queue, render it **inside** QueueModal's tree so Base UI nests it properly: one Escape, one backdrop, and nested styling on the parent.
   6. **MemoryEditorModal:**
      - Add backdrop-tap and Escape dismissal; it has neither today.
      - Handle the keyboard as in task 1, and focus the note when opened with a mouse or keyboard.
   7. **AddLyricsModal:**
      - Below `sm` it becomes a bottom sheet with a scrollable body and keyboard handling.
      - Escape closes only this sheet, not LyricsView behind it (task 3).
   8. **SyncOffsetControl's modal** (inside LyricsView): migrate it too if that's trivial; otherwise report.
5. **iOS zoom on focus.** iOS Safari zooms the page when a text field with text smaller than 16px gets focus. MemoryEditorModal (14px) and AddLyricsModal (13px) are affected. Check **every** text field in the app, including the header search and the queue search, and make each one at least 16px on touch devices. Report the list.
6. **LyricsView below `lg`:** wrap it in `AnimatePresence`: enter with a 24px rise and fade (`spring.sheet`), exit with `exitTween`. Register it in the overlay stack. Don't change its desktop behavior, its scroll or the "Back to now" logic.
7. **TrackActionsMenu:** give it a fast fade-and-scale in and out (≤150ms) with `AnimatePresence`. VolumePopover already has transitions; leave it alone.
8. **Accessibility & the back gesture:**
   - Every sheet gets a focus trap, Escape to close, focus returning to its trigger, and an accessible title.
   - Base UI drawers register an Android CloseWatcher on Chromium, so the back gesture may already close them. Report what the back gesture does for each layer: drawers, dialogs, Now Playing and Lyrics.
   - **Don't add any history handling yet**; that's Phase 5.
9. **Bottom offset variable:** replace FreeTierNotice's hard-coded `140px` with one CSS variable for the height of the mobile bottom bars (MobileBottomNav, plus MobileMiniPlayer whenever it's shown). The components keep it up to date themselves, for example with a ResizeObserver. Use the variable for every other UI element anchored to the bottom of the screen too. If the mini-player can be hidden (for example, with no track loaded), the offset follows it.

**Verify:**
- **Traces:** open and close the More drawer and QueueModal, and compare with baseline (d).
- **Playwright:** update baselines **only** for the sheets you changed.
- **Manual checks:**
  - **Every sheet:** open it, then close it each way: swipe, close button, backdrop tap and Escape. The exit animation must play with its content still showing.
  - **Keyboard, in WebKit:** Create, AddToPlaylist's create form, MemoryEditor and AddLyrics. No zoom on focus, and the fields stay above the keyboard.
  - **Stacking:** AddToPlaylist from TrackActionsMenu inside Now Playing; AddToPlaylist from the queue; MemoryEditor from Now Playing; AddLyrics inside Lyrics. One Escape closes exactly one layer.
  - **Background:** the page can't scroll or rubber-band behind any open sheet.
  - **Pending states:** Create and Remove can't be dismissed while their request is in flight.

---

## Phase 5a — Navigation behavior: back stack, tab caching, back gesture

Read "Phase 4 findings & answers" and "Side-audit findings" first, and do the tasks in order. Task 0 is measure-only, and task 1 is the foundation for everything after it.

0. **Phase 4 follow-up (measure only, don't change anything):**
   - **Per-interaction breakdown of trace (d).** For each of More open, More close, Now Playing open, Queue open, Queue close and Minimize, report:
     - tap-to-first-frame
     - the longest task
     - what that task is made of: script and React commit, style, layout and paint

     Measure the same interactions on `b2f0479` (before Phase 4's code) and on the current commit. Before Phase 4, More and Queue appeared instantly, so for those compare tap-to-first-visible-frame.
   - **Backdrop blur A/B:** repeat the current-commit measurements with `backdrop-blur-xs` removed from the sheet backdrops, as a temporary local change. Revert it, and don't commit it.
   - **Load cost:** trace (a), 3-run median (FCP, LCP, longest task), compared with Phase 3. Is the larger bundle slowing the first load?
   - **Bundle growth:** which chunks grew in Phase 4, by how much, and whether Base UI is now part of the initial load for `/`.
1. **Navigation stack** (in `useMusicNavigation.ts`). Today "back" is hard-coded: albums and artists always go back to Search, and playlists always go back to PlaylistsTab. New views also open at whatever scroll position the previous view had. Replace this with a small in-memory stack of views:
   - **What each entry records:** the view (tab plus selected IDs), the card that was tapped to open it (Phase 5b needs this for the reverse morph), and `.mw-content-column`'s scroll position when the user left it.
   - **Opening** a detail view pushes an entry and shows the new view scrolled to the top. **Back** pops the entry and restores the previous view and its scroll position.
   - **Switching tabs** with the bottom nav or sidebar: each tab remembers its own last view and scroll position, as native apps do. **Tapping the tab you're already on** returns it to its root view, scrolled to the top.
   - **Highlighting:** while a detail view is open, MobileBottomNav highlights the tab it was opened from. Search (opened from the header) highlights nothing.
   - **Vibes:** VibesSection's local `selectedVibeId` joins the same stack, so the vibe detail's back button behaves like the others.
   - **Transitions:** wrap every navigation update in `startTransition` here, in one place (Phase 5b needs it).
   - **Vitest tests:**
     - opening a view and going back restores the previous view and its scroll position
     - switching tabs keeps each tab's state
     - tapping the active tab again resets it
     - back from an artist opened in Mix returns to Mix
2. **Tab-caching experiment (measure, keep only if it helps):** keep each visited mobile tab mounted inside React `<Activity>`, hidden while it isn't active.
   - **Fix this first:** HeroSlideshow freezes for good if it's hidden in the middle of a crossfade. Its cleanup cancels the fade timer but leaves `isFading` stuck at `true`. Make hiding finish or cancel the crossfade cleanly so the slideshow resumes when shown again, and add a test.
   - **Tab state:** tabs keeping their local state (the open vibe detail, search filters, time ranges) is the intended behavior and matches task 1.
   - **Scroll position:** task 1's per-tab scroll memory takes care of the shared scroll container.
   - **Measure:** trace (c) (3-run median) with and without `<Activity>`: script time per switch, longest task and memory. Keep it only if it clearly helps; otherwise remove it and report the numbers.
3. **Back gesture.** Make this a separate commit so it can be reverted on its own.
   - **Overlays use CloseWatcher, not history.**
     - Base UI drawers already close on the Android back gesture through CloseWatcher.
     - Give Now Playing, LyricsView and the Dialog-mode sheets (`sm` and up) the same behavior: when the overlay stack opens one of them, register a `CloseWatcher` (where the browser supports it), and close that layer when it fires.
     - Create each watcher in the same tap that opens the overlay. Chrome groups watchers created without a fresh user action, and one back press could then close more than one layer.
     - **Don't push history entries for overlays.**
   - **Navigation uses history:**
     - Push a history entry for each forward navigation in the task 1 stack, and pop the stack on `popstate`.
     - Route the in-app back buttons through `history.back()`, so both paths stay in sync.
     - If the browser reports that it already animated a swipe-back (`hasUAVisualTransition` on the popstate event, where supported), skip our own transition.
     - A reload still lands on Home, as it does today.
   - **Rule:** one back press always closes exactly one thing. That's the top overlay if one is open; otherwise it goes back one view; and at the root of Home it leaves the app.
   - **Report** how it behaves in Android Chrome emulation and in WebKit (iOS Safari).

**Verify:**
- **Tests:** Vitest passes, including the new stack tests, and the full Playwright suite is green (ground rule 12).
- **Back behavior:** for each detail type, open it from every source listed in Phase 5b, task 3, and check that back returns to the right view and scroll position. Use both the in-app back button and browser back.
- **Back gesture (Android Chrome emulation):** with More open → closes More; with Queue open over Now Playing → closes Queue only; with Lyrics open → closes Lyrics; in an album opened from Mix → back to Mix; at Home's root → leaves.
- **Report:** the task 0 numbers and the task 2 with/without numbers.

---

## Phase 5b — Navigation animations: transitions, morphs, indicators, lists

0. **Follow-ups from 5a.2 (do these first, each in its own commit):**
   - **Double-tap guard on the real sheets.** Apply the loading shell's guard to the loaded Drawer and Dialog too: ignore backdrop presses on the opening trigger's area during the first ~500 ms after opening. Escape, the close button, back and backdrop taps elsewhere still close the sheet immediately.
   - **Now Playing double-tap.** A second quick tap on the mini-player while Now Playing is opening must not close it. Minimize mid-open still reverses smoothly. Update the Phase 3 test that expected the old behavior.
   - **Flaky test:** find the root cause of the `iphone-reduced` "Pending states: CreatePlaylistModal" timeout. If something is still animating under reduced motion, fix that. Only if the cause really is a test wait, fix the wait. Don't just raise the timeout.
1. **Tab switches with `<ViewTransition>`:**
   - A view transition starts only after React has rendered the new view, so render time is the delay between the tap and the animation.
   - Wrap the keyed view in `.mw-content-column` in `<ViewTransition>`, with a short custom animation defined through CSS view-transition classes: fade plus a 6–8px rise, ≤220ms.
   - Once this works, remove `.mw-view-enter` from the wrapper. Grep before deleting the CSS class.
   - **Navigations started inside Now Playing or Lyrics** (artist or album links): don't run a view transition. A view transition would freeze the sheet's closing animation in its snapshot. Instead, swap the content underneath instantly while the sheet closes, so the closing sheet reveals the new page.
2. **Persistent elements must not flash.** PlayerHeader, MobileMiniPlayer, MobileBottomNav, PaletteBackground and the ambient layer must stay completely still during transitions. Check this with a recording. Fix it either by giving them their own view-transition names or by excluding them, whichever is cleaner, and explain your choice.
3. **Card-to-detail morphs** (sources and targets come from the Phase 5 prep audit):

   | Opens | Sources (tapped card) | Target |
   |---|---|---|
   | Playlist | HomeTab Continue Listening cards; PlaylistCard (MixSection, SearchResults); PlaylistsTab rows (PlaylistCover); MemoryCard | PlaylistHeader's 160px image |
   | Artist | ArtistCard (MixSection, SearchResults); MediaRow circles (FrequenciesSection, VibesSection); MemoryCard | ArtistHeader's round image |
   | Album | AlbumCard (ArtistDetail, SearchResults) | AlbumHeader's image |
   | Vibe | VibesSection grid cards | the vibe detail's 160px cover |

   - **Name only the tapped card** (the Phase 5a stack records it) and the matching header. Never name every card.
   - Some sources are 2×2 collages while the header shows a single image. The default crossfade between the old and new snapshots handles that.
   - Going back morphs into the same card if it's on screen; otherwise it uses the tab fade.
   - **Inner scroll containers:** 5a.1 removed the vibe detail view's (`a85acf3`). Check whether ArtistDetail's inner scroll container causes the same double scrolling or breaks scroll restoration. If it does, fix it the same way, and report.
4. **Indicators:**
   - **MobileBottomNav** has no indicator element today; each button toggles its own background. Add a single pill that glides between items using `layoutId` and `spring.snappy`, following the highlight rules in Phase 5a, task 1. It fades out when nothing is highlighted. Keep the icon scale effect.
   - **SegmentedControl** (used in both MixSection and VibesSection): same approach, with the `layoutId` scoped to each instance (for example with `useId()`) so the two never connect, since both can stay mounted under `<Activity>`.
   - Keep both indicators out of the view transition (see task 2).
5. **Staggered entrances** in HomeTab (Continue Listening, Recently Played), MixSection, the VibesSection grid, MemoriesSection and PlaylistsTab rows:
   - Items rise and fade in using `stagger.each`, for the first `stagger.maxItems` visible items only. Later items appear without animation.
   - Animate **only on a view's first mount**: not when TanStack Query refetches, when the list re-renders, or when a cached tab is shown again.
   - MemoryCard keeps its tilt (`--memory-tilt`): animate a wrapper, not the card itself.
6. **Speed:** keep every navigation transition at or under 250ms. React waits for a running view transition to finish before starting the next one, so **test rapid tab taps specifically** and report whether they feel laggy.

**Verify:**
- **Traces:** five fast tab switches in a row; card → detail → back for a playlist, an artist, an album and a vibe.
- **Tests:** Vitest passes. The full Playwright suite is green, and the `iphone-reduced` project shows no movement.
- **Recording:** attach a browser recording of tab switches and one card-to-detail morph and back.

---

## Phase 6 — Polish, performance budget & ship readiness

1. **FrequenciesSection:** show the stat numbers with `@number-flow/react`, respecting reduced motion.
2. *(The hairline fix moved to Phase 3, task 8.)* Don't change the notes' drop-shadow or the orbs' animation here; task 3 covers the blur cost.
3. **Blur cost:** in a throttled production trace, measure the `blur-[100px]` orbs and the `backdrop-blur` on MobileMiniPlayer, MobileBottomNav, PlayerHeader and the modals. If they're a measurable cost, **propose** cheaper mobile options (a more opaque surface, a smaller radius, a pre-blurred image) but **don't apply them** yet.
4. **Session check and the "Connect Spotify" flash** (the side audit found the cause):
   - **The flash:** SpotifyPlayerUI ignores the session query's pending state, so while `/api/spotify/session` is in flight, `token` is null and the Connect overlay shows. Pass the pending state to PlayerOverlays and show Connect only once the check has finished. Until then, show the normal shell (skeletons are fine).
   - **Second bug:** a visitor with no session at all gets a 401 "No active session", which currently ends in the **"Session expired"** modal. Tell the two cases apart: no session shows Connect, and an expired session shows Session Expired.
   - Add Vitest tests for all three states: checking, signed out and expired. Keep the change minimal, and explain it.
5. **Android haptics:**
   - Add a tiny `haptic()` helper that calls `navigator.vibrate(8)` only when the API exists.
   - Fire it on: Like toggle, a sheet snapping or dismissing, and play/pause. Never fire it on scroll.
   - It does nothing on iOS, and that's expected.
6. **Service worker and deploys.** The side audit found that `sw.js` caches nothing, so new code reaches users when they reload, but there are still problems to fix:
   - **Registration race:** ServiceWorkerRegister registers only inside a `load` listener that's added after hydration, so if `load` has already fired, it never registers or updates. Register immediately when the document has already loaded, and remove the listener on unmount.
   - **Update settings:** register with `updateViaCache: "none"`, serve `/sw.js` with `Cache-Control: no-cache` from `next.config.ts`, and wrap `skipWaiting()` in `event.waitUntil`.
   - **Updates on resume:** check for a new worker when the app returns to the foreground (`visibilitychange`, at most every few minutes), so installed PWAs don't stay on old code until they're relaunched.
   - **Stop routing every request through the worker.** Today it calls `respondWith(fetch(...))` for every request, including Spotify API calls, images, POSTs and `/api`, for no benefit. Don't intercept non-GET, cross-origin, `/api/*` or media requests. Afterwards, confirm Chrome still reports the app as installable (DevTools → Application → Manifest).
   - **Deploys during an open session:** an open session can request JS chunks that a new deploy has removed. Find out where the app is hosted and report it. If it's Vercel, recommend turning on Skew Protection; otherwise, propose a one-time reload when a chunk fails to load. Don't build either until I confirm.
   - Report trace (a) before and after this task.
7. **Bundle and startup** (report only):
   - Base UI is already lazy (5a.1). List the five largest chunks in the initial load for `/` and what's in them.
   - In one session (ground rule 13), measure trace (a) on `fbd3a11` (the end of Phase 2, when the longest task on load was ~178 ms) and on the current commit. Report whether startup got slower since then, and why.
   - **Propose** ways to cut the initial JS and the startup long task, with an estimated saving for each. I'll decide what to apply.
8. **Tab-switch cost A/B** (report only). In one session (ground rule 13), measure trace (c) and `5b-fast-tabs` on three versions:
   1. the current commit
   2. tab switches without `<ViewTransition>` (card morphs still on)
   3. no pill glide and no staggers

   For each version, report per-switch tap-to-first-frame, the long tasks, and dropped frames during the transition. Make versions 2 and 3 temporary local changes: revert them, and don't commit them.

**Verify:**
- Repeat all four baseline traces on a production build, and give me a side-by-side table (baseline vs. now).
- The full Playwright suite passes on all four projects.
- Chrome still reports the app as installable.

---

## Phase 7 — Apply the Phase 6 decisions

Read "Phase 6 findings & decisions" first. Follow ground rules 13 and 16, and commit each task separately.

0. **Reference numbers first (measure only).** Before you change anything, use `measure-detailed.mjs` on the current commit to record traces a, b, c, d and `5b-fast-tabs` (3-run medians): dropped frames, per-tap tap-to-draw and the longest task. Every later task compares against these numbers, measured in this same session.
1. **No view transition on tab switches.**
   - Remove `<ViewTransition>` from tab switches. Use a short CSS fade on the incoming view instead: opacity only, about 150 ms, on the compositor. Under reduced motion, there's no fade.
   - Keep `<ViewTransition>` only for card-to-detail morphs and the matching Back.
   - The header, mini-player and bottom nav still stay completely still.
2. **Cheaper pill and stagger** (keep the look, cut the cost):
   - **MobileBottomNav pill:** a single element that moves with a CSS `transform` transition, positioned by tab index (the bar is an equal-width grid). No `layoutId` and no measuring. Use an easing close to `spring.snappy`, for example a CSS `linear()` spring curve. The pill still fades out when nothing is highlighted.
   - **SegmentedControl:** use the same CSS approach if its items have equal widths. Otherwise keep Motion's `layoutId` there, because it changes rarely. Report your choice.
   - **StaggerItem:** replace the Motion components with one CSS keyframe animation (opacity plus a small rise), delayed with `animation-delay: calc(var(--i) * 40ms)`. Keep the current rules: the first 8 items only, first mount only, and nothing under reduced motion.
   - **Goal:** traces c and `5b-fast-tabs` close to Phase 6's v3 numbers, with 0 dropped frames.
3. **No lost taps on WebKit.**
   - Turn MobileBottomNav's native pointerdown recovery into one shared helper. Use it for the bottom nav, every Back button, the cards that open a detail view, and SegmentedControl.
   - One tap must always cause exactly one action. Extend the navigation-count tests from `24cac50` to cover the new users of the helper.
   - **Verify** with the Check 2 probe: 0 dropped taps on WebKit while a card-to-detail morph runs.
4. **Smaller first load:**
   - Lazy-load the non-Home tabs, the detail views, SearchResults and LyricsView with `next/dynamic`.
   - Preload their chunks after the first content renders, the same way as the sheets.
   - If a tab is opened before its chunk arrives, show a light skeleton for that tab, never a blank screen.
   - This also takes `@number-flow/react` out of the first load, because FrequenciesSection becomes lazy.
   - **Motion's features:** check that LazyMotion's features really load asynchronously, as Phase 2 intended. If the Motion feature runtime is in the initial chunks, fix that.
   - **Not doing:** don't move the Now Playing sheet behind the first tap (Phase 6, proposal 4). Opening it must stay instant.
5. **Mount the closed Now Playing sheet after first content** (experiment):
   - Mount the closed sheet right after the first content renders, instead of at startup, the same way the sheets preload.
   - Keep the change only if trace (a) improves and opening Now Playing stays just as fast once the sheet is mounted (trace b and tap-to-first-frame).
   - If the mini-player is tapped before the sheet is mounted, it must still open. Report the delay.
6. **Glow orbs without blur.**
   - Replace the `blur-[100px]` filter on the two orbs in `MusicWorld.tsx` with radial-gradient circles that look the same. Compare old and new screenshots side by side, and update the affected baselines (ground rule 12).
   - Leave every `backdrop-blur` as it is until the phone test.
7. **Trace (d)'s longest task (report only):** say which interaction in trace (d) produces the 230.8 ms task, and what it's made of.

**Verify:**
- **Same-session before/after table** (task 0 numbers vs. the end of the phase) for traces a, b, c, d and `5b-fast-tabs`: dropped frames, tap-to-draw, longest task and main-thread time.
- **Bundle:** initial JS for `/` vs. `fbd3a11` and vs. Phase 6.
- **Tests:** typecheck, Vitest and the full Playwright suite are all green.

---

## Phase 8a — Mobile UI redesign: lists, tabs and detail pages

Read "Phone review findings" and "Phase 8 design references" first. Phase 8 changes **mobile only** (`< lg`); desktop stays exactly as it is (ground rule 3). Commit each task separately, and keep the brand: the rounded font, the stickers, the kawaii icons and the album palette stay.

**Checks first (rule 17).** Before you change any UI:
- Write the helpers and the checks for PR-1, PR-3, PR-7, PR-8, PR-9, PR-10, PR-plural, PR-targets and PR-axe.
- Run them on the current code and show that they fail (red). Report which ones fail and why.
- Add the pre-push hook. It runs only the checks of this phase. 8b adds its own checks to the hook. Don't push until all 8a checks pass.

0. **Bug first: the songs on a playlist page are missing** (screenshot 10).
   - Reproduce it in mock mode on `iphone` and `pixel` with a long playlist (47 songs).
   - Write a failing Playwright test first, then fix the cause and report it. The likely suspects are the lazy loading, the scroll-container changes or a virtualized list.
   - Check album, artist and vibe detail pages for the same bug.
1. **Mobile design tokens** (one place, `globals.css`, applied below `lg`):
   - **Corner radius:**
     - `--radius-thumb` (about 12px) for covers up to 56px.
     - `--radius-card`: the radius the More drawer's four tiles already use (measure it).
     - `--radius-pill` for **every** input, search field, button, chip and segmented control, the same as the header search bar and the Widget button.
   - **Type scale:** about 6 sizes from 12 to 28px. Use weight 700 for titles only and 500–600 for secondary text; today almost everything is heavy. Keep the current font families. Report a table that maps each old value to its new token.
   - **Spacing:** a 4/8/12/16/24/32 scale. Page side padding is 16px, and the space between sections is 24–32px.
   - **Touch targets:** at least 44×44px for every control; 48px for primary icon buttons.
   - **Contrast:** at least 4.5:1 for text, at least 3:1 for large text (24px, or 18.66px bold) and for UI parts.
     - The palette changes with the album, so check the pink, yellow and dark-album palettes.
     - Where a palette fails, derive the text color from the palette with a contrast check. Don't hard-code new colors.
2. **One shared mobile list row**, used for songs, playlists, albums and artists:
   - **No border and no card around each row.** Rows sit directly on the page surface and are 64–72px tall. Brand character comes from the type, the stickers and the palette, not from a box around every row.
   - **Layout:**
     - 52px cover with `--radius-thumb`.
     - The title on one line with an ellipsis; the subtitle on one line.
     - **One** trailing `⋯` button (44×44).
   - **The `⋯` button** opens the actions in a bottom sheet (`ResponsiveSheet`): add to queue, add to playlist and save. These replace the three icons on each row today, which cut the titles to a few letters.
   - **Behavior:** tapping the row keeps today's behavior, and the press state reuses `.mw-row`.
   - **No inner scroll areas.** Lists scroll with the page. On Home and Mix, show the first 5–10 items plus "See all" or "Show all N".
   - **Use it in:** Home Recently Played, Mix, Playlists tab, playlist, album, artist and vibe details, search results, Library and Recent.
3. **No horizontal overflow** (screenshot 7):
   - Find why the Mix content is cut off on the left and the "Play all" button is cut off on the right, and fix the cause.
   - **Test:** on every tab and detail view at widths 360, 390 and 412px, the page and `.mw-content-column` must have `scrollWidth ≤ clientWidth`.
4. **Home:** Recently Played uses the shared row (screenshot 1). Make the section headers consistent across all tabs.
5. **More drawer** (screenshot 3): keep the four tiles exactly as they are, because I like them.
   - **v33 (round 3, 23 Dec 2026):** the playlists are a sticker shelf: one row of sticker cards that scrolls sideways, "New playlist" first, and under it Logout as a small pill. Vipin typed "ok i like this" on this look. See PR-3.
   - Before v33: render each playlist as a full-width tile using the **same** tile style (radius, border, surface and padding), with its cover in place of the icon, plus the name and the number of songs. "+ New Playlist" gets the same style.
6. **Mix tab** (screenshots 7–8):
   - **No container card around Daily Birthday Mix.** It becomes a header section on the page: the sticker, title and description, then a row with **Play mix** (primary pill) and **Re-mix** (secondary pill). The mix's songs use shared rows: the first 10, plus "Show all 35".
   - **Continue listening:** shared rows.
   - **Top tracks:**
     - The time-range control sits on its own full-width row.
     - "Play all" is a compact button in the section header.
     - Nothing overflows.
   - **Top artists:** a horizontal, snapping row of round avatars (72–88px) with names, inset 16px so nothing is cut off at the edge.
   - **Search field:** the "Search tracks or artists in your mix" field becomes a full-width pill, and its placeholder must fit.
7. **Playlists tab** (screenshot 9):
   - The filter field and the "+ New" button become pills that match the header search bar in height, radius and border.
   - Rows use the shared row, with only "N songs" as the subtitle; drop "Playlist • owner".
   - Remove the gap above the list.
   - **Plurals:** "1 song" / "1 track" everywhere. Use one helper; screenshots 5 and 9 have "1 tracks".
8. **Detail pages** (playlist, album, artist and vibe; screenshot 10). There's no outer card on mobile.
   - **Header, top to bottom:**
     - a 44px back row
     - the cover, centered, about 45% of the screen width
     - the title (up to 2 lines, then an ellipsis)
     - one meta line (owner • N songs • duration)
     - the description
   - **Actions row:** a large round **Play** (56px), **Shuffle**, and a `⋯` menu for Edit and **Delete**. Delete keeps its confirmation, because rare and destructive actions belong in a menu, not in the main row.
   - **The songs start directly under the actions**, using the shared row.

**Verify (8a):**
- **Checks:** every 8a check is green, and the report shows red → green for each. The pre-push hook passes, and you report its run time.
- **Accessibility:** `@axe-core/playwright` is a dev dependency. List any target-size exceptions with a reason.
- **Desktop:** the desktop screenshots don't change.
- **Mobile baselines:** update them, and list each one (ground rule 12).
- **Performance:** in one session (ground rule 13), measure traces c and d before and after, and report anything worse than 10%.
- **Screenshots for my review:** put before/after pairs (390×844) for every screen you changed in the report.

---

## Phase 8b results and performance findings (8b.1–8b.3)

**8b is done and pushed:**
- 38/38 PR checks are green, and PR-keep is unchanged.
- The flaky tests passed 60/60.
- The pre-push hook takes about 3.5–4.5 min (iphone and pixel run in parallel, `--workers=2`).

**Queue diagnosis:**
- Spotify's own queue (Web Playback SDK `next_tracks`) chooses the next song. `removeFromQueue` changes only the local list, and the Web API can't remove a song from Spotify's queue. **So removing a song from Up Next doesn't stop Spotify from playing it.**
- Swipe-to-remove and its Undo are **not built**. **Open decision for me:**
  - A: skip the song when it arrives (my reviewer's recommendation)
  - B: the app controls the whole queue
  - C: no real removal
- "Added to queue" uses the deferred send (works).

**Performance findings. Keep these facts for later phases:**
- **Root CSS variables:** setting a CSS variable on `<html>` (`--mobile-bottom-offset`) made every element's style recalculate. Now it's scoped to the message and the free-tier notice, and written only when the rounded value changes. **Never set frequently changing CSS variables on `html` or `body`.**
- **Motion drag on every row** forced a layout and scroll measurement on mount. Now one delegated gesture handler per list (`useDelegatedRowGestures`) does the work, and the swipe icon is added only during a swipe.
- **SVG sprite** (`<symbol>` + `<use>`) for the row icons: −17% on trace c compared with inline SVG.
- **`content-visibility: auto`** costs more than it saves on short lists. It's used only on lists with more than 20 rows (TrackList, QueueModal).
- **Mix Top tracks** shows 10 rows plus "Show all" (8a rule).
- **The second row icon** costs only about 2.4% of trace c, so the two-icon design stays.
- **Same-session results after 8b.3, compared with 8a:**
  - Trace d is better than 8a (main thread −5.7%, longest task −6.6%, Layout −4.1%).
  - Trace c is still +16% (median) / +13.5% (lowest run), the longest task is 96 → 165 ms, and Layout is +148%.
  - At e1fd75a, the largest layout had the same 246 objects as 8a but took 100 ms instead of 57 ms. Each object got more expensive, so the cause is probably a CSS change in the row. **8b.4 is investigating this.**
- **Measuring:** with the large spread, always report the median **and** the lowest run, with 1 warm-up run plus 5 measured runs.
- **8b.4 root cause:**
  - The `⋯` character (U+22EF) isn't in Fredoka. The first time it rendered (Home → Mix), the browser searched the system fallback fonts (on Windows including Segoe UI Emoji, 12.9 MB): 74.6 ms of text shaping inside Layout.
  - Fixed: the dots are now an SVG (8003d06), and rows use `overflow-x: clip` instead of `overflow: hidden`, so there's no scroll container per row (8b2dc78).
  - **Trace c after 8b.4 vs 8a:** main thread +0.6% (median) / +5.9% (lowest run). The longest task (+12%) and Layout (+14%) are slightly over the target, and I accepted them.
  - The row micro-benchmark shows two more cheap wins, which are 8c task 0:
    - `transition-transform` that is always on: −6.9 ms per 30 rows
    - the inner `.mw-row` div: −12.3 ms per 30 rows
- **Glyph rule (new):** no UI character may be missing from the app font. Missing characters make the browser search system fonts (and on Android the large emoji font), which costs tens of milliseconds the first time.
  - Icons and symbols (`⋯`, `×`, `›`, `✓`, arrows, emoji such as the 🕒 in the Queue tab) are **SVG**.
  - Text uses only characters that Fredoka contains. `text-overflow: ellipsis` and the `·` separator count too.
- **PR-1:** it allows a 0.1px WebKit rounding tolerance (43.9px). It was accepted, but any future change to a check needs my approval first (rule 17).

---

## Phase 8b — Shared fixes: system bars, rows, actions, feedback, swipe

**Before you start:**
- **Flaky tests (rule 12).** Run exactly `npx playwright test --project=iphone --project=iphone-reduced --repeat-each=10 -g "card-to-detail morphs|double-tap|Edit Playlist"`. That's 60 runs, and all 60 must pass. If any fail, fix the cause first (app before test) and run it again.
- Read "Phone review 2".
- **Queue diagnosis (rule 11, diagnose only).** Find out how the next song is chosen: from the app's local queue (the app starts each song itself), or from Spotify's player queue. Then find out whether removing a song from Up Next today really stops Spotify from playing it. Test this with my live account at `http://127.0.0.1:3000`, only if port 3000 is free or I allow it; otherwise, show it from the code.
  - **If removal doesn't stop Spotify from playing the song,** don't build swipe-to-remove (task 7) or the Undo for "Removed from queue" yet. Do the rest of 8b, then report the finding with options.

**Checks first (rule 17):**
- Write PR-2 (bar part), PR-7 (extended), PR-12 (row part), PR-type, PR-20, PR-22, PR-longpress, PR-undo-queue, PR-confetti and PR-keep. Show them red, then add them to the hook.
- **PR-keep:** take its baseline element screenshots **before you change anything**, with animations disabled, and commit them. Never update them in Phase 8 without asking me.

1. **Pink bars (PR-2, part 1). Do this first.**
   - Set the manifest's `theme_color` and `background_color`, and `<meta name="theme-color">`, to the app background, so the status and navigation bars blend in.
   - **Test** whether the installed app on Android follows a `theme-color` meta tag that changes with the palette. If it does, update the tag when the palette changes; if it doesn't, keep the static color. Report which happened.
   - Tell me how to update the installed app on my phone (`about://webapks` → Update, or reinstall).
2. **Row hierarchy (PR-13, PR-14, PR-16).** In the shared row:
   - **Title:** `--text-mobile-base` (16px), weight 600.
   - **Line 2:** `--text-mobile-sm` (14px), weight 400 or 500, in a secondary color with at least 4.5:1 contrast on every palette.
   - **Font weights:** first check which weights of the rounded font are actually loaded. If 400 or 500 isn't, load it (subset, `font-display: swap`) and report the size cost.
3. **Row actions (PR-12, every song list).** This replaces the ⋯ button from 8a task 2.
   - The ⋯ button goes away, but its menu (`TrackActionsSheet`) stays as the **long-press menu** (task 3b), with all of its actions: Add to Queue, Add to Playlist, Save Memory and, on my own playlists, Remove from Playlist.
   - **Two icon buttons:** replace ⋯ with two 44×44 icon buttons: **Add to queue** (a queue icon, no text) and **+** (Add to playlist). Use the icon set the app already uses, and give both an `aria-label`.
   - **Remove** the row numbers and the row Play buttons everywhere. A tap on the row plays, as today.
   - **Line 2 is plain text,** with no chip, background or border:
     - normal lists: "Artist"
     - Up Next: "Artist · 3:08"
     - Recently Played: "Artist · 3:08 · 2h ago"
   - **Title width:** at 360px, the title still gets at least 50% of the row width.
   - Album rows lose their cover in 8c, not here.
3b. **Long press on a song row opens the full action menu** (`TrackActionsSheet`):
   - **Timing:** it opens after about 500 ms of holding without moving, with a short haptic. If the finger moves more than about 8px, the long press cancels, so scrolling and swiping keep working (task 7).
   - **No browser menus:** no text selection and no native callout or context menu on rows (`-webkit-touch-callout: none`, `user-select: none`, prevent `contextmenu` on rows only).
   - **Tap:** a short tap still plays the song.
   - **Keyboard:** the menu also opens with the ContextMenu key or Shift+F10 on a focused row. Screen readers reach it with their own long-press action.
4. **Add to playlist (+) menu.** A bottom sheet (`ResponsiveSheet`):
   - **Contents:** Liked Songs first, with a check when the song is liked. Then my playlists, with covers (rule C) and names.
   - **A tap on a playlist** adds the song, closes the sheet and shows a message (task 6).
   - **A tap on Liked Songs** saves or removes the song.
   - **Don't fetch every playlist** to find out which ones already have the song. Only Liked Songs shows its state.
5. **Confetti** (for saving to Liked Songs from the + menu, the mini player star and the Now Playing star):
   - **Look:** small stars and hearts in the current palette colors burst from the button that was tapped and are gone in about 1 s, with a short haptic.
   - **Performance:**
     - Original shapes only.
     - At most about 24 pieces.
     - Transform and opacity only, with the presets.
     - Load the confetti code only when it's first needed.
     - No long task over 50 ms at 4× CPU.
   - **Reduced motion:** no confetti. The icon only changes to its filled state.
   - **Removing** from Liked Songs plays no confetti.
6. **Messages with Undo (PR-20).**
   - **Where:** one message area just above the mini player, with `role="status"` (polite).
   - **Messages:** "Added to queue", "Added to <playlist>", "Saved to Liked Songs", "Removed from Liked Songs", "Removed from queue", and "Added N songs to queue" (8c).
   - **Undo** reverses exactly that action.
   - **Behavior:**
     - A message shows for about 4 s and stays while it's touched or focused.
     - A new message replaces the old one.
     - A swipe dismisses it.
     - It never covers the mini player or the bottom navigation.
   - **Motion:** transform and opacity with the presets. Under reduced motion, fade only.
   - **Undo for "Added to queue" (deferred send):**
     - The song shows in Up Next **at once**, but `POST /me/player/queue` is sent only when the message closes (about 4 s).
     - Undo cancels the pending send and removes the song from Up Next, so Spotify never gets it.
     - **Send at once instead** when:
       - the current song has less than 10 s left
       - the page is hidden (`visibilitychange`, or `pagehide` with `fetch(..., { keepalive: true })`)
       - another add starts, and the earlier pending adds go first, in order
     - "Added N songs to queue" (8c) works the same way, with all N songs sent in order.
     - **If a send fails,** remove the song from Up Next and show "Couldn't add to queue".
7. **Swipe on song rows (PR-22).**
   - **Every song list:** swipe right adds the song to the queue, with a message and Undo.
   - **Queue, Up Next:** swipe left removes the song, with a message and Undo.
   - **Swipe left anywhere else** does nothing.
   - **While swiping,** an icon shows behind the row. A haptic plays when the swipe passes the threshold (about 1/3 of the row width). Below the threshold, the row springs back.
   - **Android back gesture:** ignore any swipe that **starts within 24px of the left or right screen edge**, so it never conflicts with the back gesture.
   - **Direction lock:** vertical scrolling must work exactly as today, and the row moves sideways only after the gesture is clearly horizontal.
   - **Inside a Base UI sheet,** mark the rows so that a sideways swipe doesn't start the sheet's swipe-to-close (`data-base-ui-swipe-ignore` or the right direction setting). Test it in the Queue.
   - **Reduced motion:** the row doesn't slide back with an animation; the action still works.
   - The two row icons stay as the button alternative to the swipe.
8. **Clipping (PR-13).**
   - Fix "Play liked songs" and the header search placeholder at 360, 390 and 412px. If "Search songs, artists…" can't fit at 360px at the current size, shorten it to "Search".
   - Then fix every other clipping that the extended PR-7 finds, and list them.

**Verify (8b):**
- **Checks:** every check is green, the report shows red → green, and PR-keep is unchanged. Report the hook run time.
- **Performance:** in one session, measure traces c and d, plus a new trace: scroll a 50-row list and swipe 3 rows. Report anything more than 10% worse than after 8a.
- **For my review:** before/after screenshots (390×844) of Liked Songs, Mix, Queue rows, the + menu, a message and the confetti (one frame).
- **When you're done,** ask me before you rebuild and restart `next start` on port 3000, so I can test on my phone. Don't touch cloudflared.

---

## Phase 8c — Pages: detail headers, Home, Listening Profile, playlist menu

Do this only after I've reviewed 8b.

**Checks first:** write PR-15, PR-16/18, PR-17, PR-19 and PR-glyphs, and extend PR-10 with the header check for album and artist pages. Show them red.

0. **Row and glyph cleanups (from 8b.4):**
   - **Row transition:** `transition: transform` applies only while a row springs back after a swipe (add the class at release, remove it at transitionend). It must not stay on every row.
   - **Inner `.mw-row` div:** remove it if the row still looks the same and every check, including PR-keep, stays green. If something depends on it, report what.
   - **Glyph audit (PR-glyphs):** list every UI character that isn't in Fredoka, including emoji such as the 🕒 in the Queue tab. Replace icons and symbols with SVG, and replace text characters with ones that the font has. Report the list and what replaced each one.
   - **Budget:** trace c and trace d may not get worse than at 8b2dc78. Measure both before and after (1 warm-up + 5 runs, median and lowest run).

1. **One detail header for playlist, album, artist and vibe pages (PR-16, PR-18).** This replaces 8a task 8's header.
   - **Back row:** 44px.
   - **Cover:** centered, about 50% of the screen width. Artists get a **round** photo; the others are square with `--radius-card`.
   - **Title:** the full text, up to 2 lines, then an ellipsis. Use `--text-mobile-xl` (22px), weight 700.
   - **Under the title:** the artist (album) or the owner (playlist), at 14px in a secondary color.
   - **Meta line:** for example "Album · 2025 · 17 songs" or "Playlist · 5 songs · 24 min".
   - **Description**, if there is one: 14px, at most 3 lines, with "more".
   - **Action row, the same on every detail page:**
     - **Left:** the page's secondary actions as 44px icon buttons (the star where saving exists, and ⋯).
     - **Right:** Shuffle (a 44px icon button) and Play (round, at least 56px).
2. **Album rows (PR-18):** no cover image in album page rows. Every other list keeps its covers.
3. **Playlist ⋯ menu (PR-15):**
   - **Header:** a small cover (rule C), the name, "N songs" and Close.
   - **Actions:** Add to queue, Edit playlist, a divider, and Delete playlist in red (keeps its confirmation).
   - **Rows:** at least 48px, at a lighter weight.
   - **Add to queue** adds every song at the **end** of the queue in playlist order, then shows "Added N songs to queue" with Undo.
4. **Home (PR-19):**
   - **Currently playing card:** the same side margins as the rest of Home, `--radius-card`, and the title from the type scale (at most `--text-mobile-xl`, 2 lines). The label and the Resume button come from the tokens too. **Don't touch the slideshow** (PR-keep).
   - **Section headers** ("Continue Listening", "Recently Played" and the others): `--text-mobile-lg` (18px) or `--text-mobile-xl` (22px), weight 700. Pick one size for all of them. **The stickers keep their size.**
   - **Playlist cards:**
     - Covers use rule C.
     - Every card gets the same square cover size, `--radius-card` and frame, with no heavy border.
     - The title is `--text-mobile-base`, weight 600, up to 2 lines, and "N songs" is in the secondary style.
     - The Play button on the cover is smaller (about 40px visible, 44px touch area) and sits at the cover's bottom-right corner.
   - **Rule C everywhere:** the same cover component is used for every playlist cover: Home, the Playlists tab, the More drawer, the + menu and the detail header.
5. **Listening Profile (PR-17).** Find the page by its "Listening Profile" heading, and report where it is.
   - **Time-range buttons:** keep the shape and arrangement (PR-keep). Change only the label layout: the main label on line 1 ("Short term") and the range on line 2 ("~4 weeks"), smaller and lighter. Neither line may wrap.
   - **Stats:**
     - One row of three tiles at 360px, with the number at about 28px (keep NumberFlow) and a label of at most 2 lines at 12–13px.
     - The shared context goes once, above the row.
     - The tiles have corners of 12px.
     - Remove the outer box.

**Verify (8c):**
- **Checks:** all green, red → green, and PR-keep is unchanged.
- **Performance:** traces c and d, measured in one session.
- **For my review:** before/after screenshots of the playlist, album, artist and vibe pages, Home, Listening Profile and the playlist menu.
- **When you're done,** ask me before you restart port 3000.

---

## Phase 8c.1 — Cushion cover shape (PR-24)

Do this after the 8c review fixes (search, screenshots, small fixes).

**Checks first:** write PR-24 and show it red.

1. **One shape definition.**
   - **The exact shape (v25, this replaces the earlier numbers):** the superellipse `|x|^2.9 + |y|^2.9 = 1` that I chose from the comparison sketch. As 4 cubic Bézier curves in 0–1 units (at most 0.6% off the true curve):
     `M1,0.5 C1,0.883 0.883,1 0.5,1 C0.117,1 0,0.883 0,0.5 C0,0.117 0.117,0 0.5,0 C0.883,0 1,0.117 1,0.5 Z`
   - Put it in one place, for example a `CushionShape` component or a CSS custom property, so every use is the same.
2. **Apply it to:**
   - the big cover in the detail header (playlist, album, vibe)
   - the Home playlist cards (Continue Listening), including the rule-C mosaic
3. **Don't apply it to:**
   - **The artist photo:** stays round.
   - **Song-row thumbnails (52px):** stay rounded squares.
   - **The More drawer tiles:** PR-keep.
   - The small covers in the + menu and the playlist menu.
4. **How to build it:**
   - Clip the image with the shape. Test both `clip-path: url(#…)` (an SVG `<clipPath clipPathUnits="objectBoundingBox">` mounted once) and `mask-image` with an SVG data URI (`mask-size: 100% 100%`, with the `-webkit-` prefix). Keep the one that renders crisp edges on **both** iphone (WebKit) and pixel. Report which, with zoomed screenshots.
   - **The pink frame** follows the same outline: an SVG overlay with the same path and `vector-effect: non-scaling-stroke`, not a CSS border.
   - **Shadow:** only on the detail header cover, as a `filter: drop-shadow` on the wrapper so it follows the shape. No shadow on the Home cards.
5. **The cover morph (Phase 5b):**
   - The clip uses bounding-box units, so it scales together with the transform during the morph.
   - Where the morph starts from a differently shaped cover (for example a rounded row thumbnail), crossfade the two shapes during the morph with opacity only.
   - No layout shift at the start or end of the morph.

**Check PR-24:**
- **Has the shape:** the detail header cover and the Home playlist cards are clipped by the cushion shape, and the frame follows it.
- **Doesn't have it:** the artist photo stays round, the row thumbnails and the More tiles are unchanged, and PR-keep stays green.
- **Baselines:** new element screenshots of the cushion cover on iphone and pixel (approved as new baselines).
- **Performance:** traces c and d are within ±3% of 8c, and the morph has no extra dropped frames.

---

## Phase 8c.1 results and Phase 8c.2 (fixes before 8d)

**8c.1 results (Claude Code):**
- **PR-24:** green on iphone and pixel. `clip-path: url(#mw-cushion)` was kept (it renders crisp edges on both engines).
- **Clip cost:** the clip costs nothing. The frame's `vector-effect: non-scaling-stroke` costs about +11% on trace c.
- **Fixed in 8c.1:** the detail cover stretched to 195×200 (fixed with `min-h-0`), and the mock search ignored `artist:` filters (fixed).
- **Found:** 21 Phase 1 `baseline.spec` mobile screenshots are out of date since 8c, and the phase4 "iOS zoom guard" and phase5a "back navigation" tests fail on 3 projects. Phase 8c left the full suite red, because the hook runs only `@phone-review` (a rule 12 gap).
- **Found:** the album-palette route fetches **any absolute URL** it receives. The app is public through a tunnel, so that's a server-side request forgery risk.
- **Found:** on WebKit, the flying cover passes behind the Home hero card during the morph (since 8c).
- **Found:** artist page headings ("FEATURED TRACKS", "ALBUMS") are uppercase pink with different indentation.
- **Blocked:** the live test needs `http://127.0.0.1:3001/api/spotify/callback` in the Spotify dashboard and my sign-in.

**Phase 8c.2 — do all of these before 8d, in this order:**
1. **Palette route security.**
   - The route may fetch only: same-origin relative paths, and HTTPS image URLs whose host is on an allowlist of Spotify image hosts. Find the hosts the app really uses (for example `i.scdn.co`, `mosaic.scdn.co`, `image-cdn-*.spotifycdn.com`), and list them in the report.
   - Reject everything else with 400. That includes other hosts, `http:`, IP addresses, `localhost` and redirects to a host that isn't allowed.
   - Add a timeout, a size limit and an `image/*` content-type check.
   - Vitest cases for each rejection, red then green.
2. **PR-keep flake (approved check change).** `loadMobile` waits until the app has hydrated (for example a `data-hydrated` attribute set in a root effect) before any screenshot. Also find why the volume input gets a hydration warning, and fix it in the app if it's an app problem.
3. **Cushion frame.**
   - First try a frame with **no stroke**: a pink layer clipped by the same cushion shape behind the cover, with the cover 1px smaller and clipped by the same shape, so a ring of about 1px shows.
   - **If trace c is within +3% of 8c (e56e831),** keep it.
   - **If not,** use a fixed stroke width (approved, 0.9–1.1px is OK).
   - Update PR-24 to the method you keep (approved).
4. **Exact shape:** use the path in Phase 8c.1 task 1. Make a new comparison sheet against my sketch, and update the PR-24 baselines (approved).
5. **Home cards:** removing the rectangular card border below `lg` is approved.
6. **Full suite green (rule 12).**
   - **The 21 stale `baseline.spec` mobile screenshots:** look at each old/new pair (rule 18). Update a baseline only if every difference comes from an intended 8b–8c.1 change, and list any that don't.
   - **"iOS zoom guard" and "back navigation":** these are probably real regressions. Fix the app first: for example, an input below 16px makes iOS zoom when it gets focus, so check the header search after the PR-13 placeholder fix. Change a test only if it's wrong, and tell me why.
   - **From now on, the full Playwright suite must be green at the end of every phase.** Add it to the pre-push hook if the hook stays under about 6 minutes; otherwise run it at the end of each phase and report it.
7. **Morph layer (WebKit):** the flying cover must stay above every page element during the morph. Use the z-index scale, add a test, and check it on both engines.
8. **Artist page headings:** the same title-case section heading component as the other pages, with the same indentation.
9. **Harness:** commit the dropped-frames morph scenario and a `nowPlayingOpen` control trace into `e2e/perf/`, with one command to run them. Rule 13's `measure-detailed.mjs` and the `nowPlayingOpen` control were never committed.
10. **Live test.** After I add the callback URL, open a **visible** browser at `http://127.0.0.1:3001` and let me sign in there myself. Never ask for or type my password. Then do the live search, queue and playback checks in that session.

**Verify (8c.2):** the full suite is green, PR-keep is stable (run it 10 times on iphone), and traces b, c and d are measured against e56e831 (1 warm-up + 5 runs, median and lowest run). Push through the hook. Then stop and report.

---

## Phase 8c.3 — Density pass (PR-25)

**My feedback (playlist page, 360×740):** the design is nice, but there's too much empty space. The header (Back, cover, title, owner, meta line, description, actions) fills about 80% of the screen, so only **one** song shows above the mini player. The secondary lines are also as large and heavy as body text. Make it **slightly** more compact: tidy, not cramped.

Do this after 8c.2 is green and pushed. **Checks first:** write PR-25 and show it red.

1. **Detail header** (the shared component, so the playlist, album, artist and vibe pages all change):
   - **Back row:** 40px tall with a 44px touch area, and at most 8px below the app header. The label is 15px, weight 500 (today it's about 22px and bold).
   - **Cover:** about 42% of the screen width, at most 160px. Keep the cushion shape. 12px gap to the title.
   - **Title:** `--text-mobile-xl` (22px), weight 700, line height 1.2, at most 2 lines.
   - **One meta line** instead of two (v27: PR-26 replaces the dots): "Mock VIPIN · 3 songs · 14 min". The owner (or the artist, for albums) joins the meta line, and the type word ("Playlist", "Album") is dropped, because the page already shows it. 14px, **weight 400–500**, secondary color, 4px under the title.
   - **Description:** 14px, weight 400, secondary color, at most 2 lines with "more". 4px under the meta line.
   - **Action row:** 12px under the text, and the buttons keep their sizes (44px, Play 56px). At most 8px from the action row to the first song.
2. **Song rows:** 64px tall (they were 68px plus a 4px gap; corrected in v27). The cover, the icons (44px touch area) and the text sizes stay the same.
3. **Section spacing on every mobile page** (Home, Mix, Playlists, Liked Songs, Listening Profile, the detail pages, the Queue):
   - Between sections: 20px (today it's 24–32px).
   - Between a section header and its content: 8px.
   - The page top padding: at most 8px.
   - Put these values in the spacing tokens, not in components.
4. **Don't change:** PR-keep items, touch targets (at least 44px), the type scale for titles, and the cushion shape.

**Check PR-25** (at 360×740 and 390×844, iphone and pixel):
- **Playlist page:** at least **3** whole song rows are visible above the mini player at 360×740, and at least **4** at 390×844, without scrolling.
- **Header:** the detail header (from the back row to the end of the action row) is at most 55% of the viewport height at 390×844.
- **Text:** meta and description lines have weight ≤ 500 and size ≤ 14px.
- **Spacing:** the gap between two sections is 16–24px on Home and Mix.
- **Unchanged:** every touch target is still ≥ 44px, and PR-keep is unchanged.

**Verify (8c.3):**
- **Browser loop (rule 20)** on all changed pages, with before/after screenshots at 390×844 and 360×740.
- **Traces c and d** against the end of 8c.2.
- **The full suite is green.** Update the PR baselines that the spacing changes, and look at each one first (rule 18).

---

## Phase 8c.2 and 8c.3 results (v27)

- **8c.2:** pushed (`92c7a1c..14db0fb`). It was pushed after a green third full run. Runs 1 and 2 failed on tests that later passed (Pending states, PR-axe, PR-24, PR-19, stacking `:185`). Under rule 12 (v27), these count as flaky tests.
- **8c.3:** done, committed and **not pushed**. There are 9 commits; the push range is `14db0fb..b87852a`.
  - PR-25 went from red to green. Detail rows visible at 360×740: playlist, album and artist went from 1 to 3 (with long mock lists).
  - **Speed:** accepted as "no slowdown". The bisect was flat, and the same build varied by up to +51% between rounds.
  - **Cover size:** `min(42vw, 160px, 100svh − 620px)`, which is 120px at 360×740. The size is approved (Review 3). 8c.4 adds a minimum.
- **Full suite at `b87852a`:** 138 passed, 2 failed, 100 skipped (17.5 min). Every skip comes from a fixed project rule.
  - **F1:** `[iphone]` PR-10 (`e2e/phone-review.spec.ts:639`). The tap on "Open artist Radiohead" didn't open the artist page.
  - **F2:** `[pixel]` "Sheet loading shell" (`e2e/phase4-sheets.spec.ts:661`). The shell wasn't visible 100 ms after the tap on More.
  - Each one also fails 1 of 5 runs alone, so the long run isn't the cause.
  - **Stacking tests** (`:133` TrackActionsMenu, `:185` Lyrics) are still intermittent. Symptom: the mini player button never becomes stable.
- **Found:**
  - **R1:** album and artist song rows have no + (Add to playlist) button (`AlbumDetail.tsx:130`, `ArtistDetail.tsx:154`). The PR-12 check misses this.
  - **Fredoka weights:** `.font-pixel { font-weight: 600 }` (`globals.css:126-131`) is outside every cascade layer, so it beats every Tailwind weight class. Every `font-pixel` element renders at 600. 281 class strings in 57 files have a weight class, and 258 of them will change after a root fix. Fredoka loads static weights 400, 500, 600 and 700 through a Google Fonts `@import`; there is no 800 face. The detail header forces its weights with `!` classes (5 places).
  - **Process:** two dialog answers changed a check (PR-16/18) and the cover size without the reviewer. Rule 22 now covers this.
  - **Open, not reproduced:** the WebKit morph problem from 8c.1 (the flying cover passes behind the Home hero card). It moves to the iPhone cloud test.
  - **Live test (8c.2, item 10):** not done. The callbacks for `http://127.0.0.1:3000` and `:3001` are registered, so it only needs my sign-in.

---

## Phase 8c.4 — Green suite, font weights, meta line, CI

Read "Review 3 decisions" and "Phase 8c.2 and 8c.3 results" first. Commit each task separately. Desktop may change **only** in task 3.

**Before you start:**
- Commit this file alone and unedited (rule 14).
- **Rule 16:** an Antigravity process (`agy.exe`) is attached to this repo. Don't stop it. Check whether it is still running, and if it is, ask me before you start.

**Checks first (rule 17):** write PR-26 and PR-weight, extend PR-12 to the album and artist pages, and add the cover-minimum cases to PR-25. Show them red.

1. **Flaky tests (do this first).**
   - **The list:** F1 (PR-10 `[iphone]`), F2 (Sheet loading shell `[pixel]`), stacking `:133` and `:185`, and the 8c.2 flakes: Pending states, PR-axe, PR-24 and PR-19.
   - **Measure first:** run each one with `--repeat-each=20` in the project where it failed. Report the failure rate of each one.
   - **Look for a shared cause first.** Eight different tests failed in four full runs, so one cause may explain several of them. For example, a shared wait helper, a continuous animation, or preload timing.
   - **Where to start looking (not proven):**
     - **F1:** Phase 6 found that WebKit drops taps while a view transition runs, and Phase 7 task 3 added a shared tap-recovery helper. Check whether the search-result artist card uses that helper, and whether a transition runs at the moment of the tap.
     - **F2:** the loading shell shows only when the sheet code hasn't arrived. Check whether the preload can finish before the test delays the chunk.
     - **Stacking:** Playwright calls an element stable when its box stays the same for two animation frames. Check whether a continuous transform animation runs on the mini player or one of its ancestors at that moment, and whether WebKit stops drawing frames.
   - **Fix the app first.** Change a test only if the test is wrong, and say why (rule 12). No retries, no higher timeouts without a cause, no skips.
   - **Gate:** each test in the list passes 20 of 20 with `--repeat-each=20`. Then the full suite passes **two times in a row**.
2. **R1: the + button on album and artist rows.** Extend PR-12 to the album and artist pages (red). Then pass `onAddToPlaylist` to their lists, so every song list has both icons.
3. **Fredoka weights: fix at the root (approved, Review 3).**
   - Move `.font-pixel` into a cascade layer below `utilities` (for example `@layer components`). Elements without a weight class keep 600; elements with a weight class get that weight.
   - Remove the 5 `!` weight classes in `MobileDetailHeader.tsx`.
   - Change the 3 `font-extrabold` classes to `font-bold`, because no 800 face is loaded.
   - **PR-keep doesn't change.** For each PR-keep element whose rendered weight would change, set its weight class to the weight it renders today (600). The PR-keep baselines stay as they are. Don't update them.
   - **Desktop may change** (approved exception to rule 3). Take before/after screenshots of desktop Home, a playlist page, docked Now Playing and one modal. Update the desktop baseline after you look at it.
   - **Mobile:** this finally applies the 8a/8b type scale (titles 700, secondary text 400–500). Update the affected baselines after you look at each one (rules 12 and 18).
   - **PR-weight** goes from red to green.
4. **PR-26: meta line without dots.** In the shared detail header, show the name (owner or artist) at weight 500 in the primary text color, then a 12px space, then the numbers at weight 400 in the secondary color, with commas between the numbers. Examples: playlist "**Mock VIPIN**   3 songs, 14 min"; album "**Radiohead**   1997, 12 songs"; vibe "8 songs, 31 min". The artist page shows its numbers part in the same style. Don't change song rows.
5. **Cover minimum.** The 8c.3 formula has no lower limit. At 360×640 it gives 20px, and in landscape it gives less than zero. Use `clamp(96px, min(42vw, 100svh − 620px), 160px)`. Results: 160px at 390×844, 120px at 360×740, and 96px at 360×640 and in landscape. Add these three sizes to PR-25.
6. **Three audit items (rule 19):**
   - Give the detail header cover `<img>` a width and a height, so the layout doesn't jump while it loads.
   - Give the detail header title `text-wrap: balance`.
   - Change "..." to "…" in the loading text. PR-glyphs must stay green.
7. **CI (only after the task 1 gate passes).**
   - **Workflow:** `.github/workflows/e2e.yml` runs on each push to `feat/mobile-motion` and on each pull request (`pull_request`, never `pull_request_target`). A new push cancels the old run (`concurrency`).
   - **Runner:** `ubuntu-latest`, Node from `.nvmrc` or `package.json`, `npm ci`, and Playwright browsers with their dependencies. Shard the full suite.
   - **No screenshot comparisons in CI:** set `ignoreSnapshots` when `process.env.CI` is set. Screenshot checks stay in the local hook.
   - **Mock mode only:** `SPOTIFY_LIVE=0`, no secrets, and `permissions: contents: read`. The repo is public, so anyone can download the reports and traces. Live mode and Spotify keys must never run in CI.
   - **Output:** merge the shard reports into one HTML report, and upload it together with the traces of failures (`trace: 'retain-on-failure'`). Keep them for 7 days.
   - **No speed traces in CI.**
   - **Typecheck, lint and Vitest** also run in CI, in their own job.
   - **The required check on `main`:** don't change the repo settings yourself. In the report, give me the exact steps for a ruleset that requires the CI jobs before a merge to `main`. I'll set it.
8. **Live test (8c.2, item 10), only when I say that I'm ready.** Open a **visible** browser at `http://127.0.0.1:3001`, and let me sign in myself. Never ask for or type my password. Then do the live search, queue and playback checks.

**Progress (v28, from the reports of 18 Dec):**
- **F1 fixed in the app (`5443e02`):** search keeps the old results until the new ones arrive, and the list has `aria-busy`. Before, a tap could land on a list that was being replaced.
- **F2 fixed in the app (`2f3165f`, corrected in `8a26c1c`):** a repeat tap at the trigger is ignored inside the sheet too, but only until the sheet has settled open. The first version also ignored a real, quick tap on Cancel.
- **The WebKit hang:** the ambient layer made Playwright's WebKit run at about 5 fps (see Review 4). Fixed for tests in `4610da7`. The ambient layer now also stops under reduced motion (`567515f`, rule 6).
- **PR-27 (`f5cd09b`)** and the hook's drive-letter fix (`650194a`) are done.
- **Tasks 2–7:** the old chat's commits (`wip/8c4-tasks`) are reviewed after the gate (option B), with my review notes in `D:\Projects\spotify-wrapper-logs\8c4\handover-and-review-notes.md`.

**Verify (8c.4):**
- **Checks:** all green, red → green for each new check, and PR-keep unchanged (run it 10 times on iphone).
- **Gate:** task 1's 20-of-20 results and two full green runs in a row. For the gate only, the tests that hold the 97568b8 checks are excluded by name (Review 4). The final Verify runs the full suite with nothing excluded.
- **Speed (rule 13 method):** traces c and d against `b87852a`. Task 3 changes text rendering, so report the counts.
- **Push (rule 23):** the 8c.3 commits (`14db0fb..b87852a`) go out with the first push after the task 1 gate passes. Before that gate, the hook can pass or fail by chance (PR-10 is in it), so don't push before it. After the gate, push each finished task as you go. Report the first CI run: green or not, its time, and the link to its report.
- **For my review:** before/after screenshots at 390×844 of a playlist page header (PR-26 and the weights), Home, Mix, Now Playing and the desktop screens from task 3.

---

## Phase 8c.5 — Detail pages: floating buttons and a sticky bar (P1, P2)

Do this only after I've reviewed 8c.4. Read "Review 4" first. Mobile only (`< lg`); desktop doesn't change (rule 3).

**Checks first:** write PR-28 and PR-29. Show them red.

1. **Floating Back and ⋮ (PR-28).** In the shared detail header (playlist, album, artist and vibe pages):
   - **Remove the "Back to …" text row.** The cover, the title and the rest move up.
   - **Back:** a round icon button (an SVG arrow, about 40px visible, 44px touch area) at the top-left of the detail content, 16px from the side. `aria-label` "Back to <destination>". It works exactly like today's Back (the 5a stack, `history.back()`).
   - **⋮:** the same style at the top-right. It opens the same menu as today's ⋯ in the action row, and the ⋯ leaves the action row. Keep its `aria-label`, so PR-15 still finds it.
   - **Look:** a round surface from the palette tokens behind each icon, so the icon has at least 3:1 contrast on every palette. No `backdrop-blur` (it waits for the phone test).
   - **No overlap:** the centered cover leaves room at both sides, so the buttons never cover it. Check this at every size in the Review 4 list.
   - **Keep:** the cover morph (5b), the cushion shape, PR-16/18, PR-25 and PR-26.
2. **Sticky bar (PR-29).**
   - **When:** the bar appears when the page title scrolls out of view, and it hides when the title comes back. Use an `IntersectionObserver` on the title. No scroll listeners, and no layout reads in a frame loop.
   - **Content:** Back (the same action as the floating Back), the page title on one line with an ellipsis, and Play (round, about 40px visible, 44px touch area, the same action as the page's Play).
   - **Place:** at the top of `.mw-content-column`, under the app header. It overlays the content, so showing it moves nothing (no layout shift). Use a token from the z-index scale; if no token fits, report it (rule 7).
   - **Look:** a solid palette surface, the same height as the app header bar or less. No `backdrop-blur`.
   - **Motion:** fade in with a small slide (`transform` and `opacity`, the presets). Under reduced motion, it appears without movement.
   - **While hidden:** `inert` and hidden from screen readers.
   - **Speed:** traces c and d (rule 13 method), plus a scroll trace on the 47-song playlist. Showing and hiding the bar must cause no long task and no new Layout per frame. Never set CSS variables on `html` or `body` for this (8b finding).

**Verify (8c.5):**
- **Checks:** all green, red → green, and PR-keep unchanged.
- **Sizes:** PR-28 at every size in the Review 4 list.
- **For my review:** before/after screenshots of the playlist and album pages at 360 × 689 and 390 × 844, and a recording of a scroll down and back up on a playlist page.

---

## Phase 8d — Player: Now Playing, Snoopy menu, Queue, Lyrics

Do this only after I've reviewed 8c.5.

**Decisions for 8d (defaults; I may still change them before you start):**
- **Removing a song from Up Next (option A):**
  - The app remembers each removed song (by its queue position and URI, so duplicates count correctly).
  - When the Spotify player starts a removed song, the app skips it at once (`nextTrack()`).
  - If the song is still in the 4-second deferred-send window, cancel the send instead, so nothing reaches Spotify.
  - **First measure** how much of the removed song is audible before the skip, on the web player at 4× CPU. If it's more than about 0.5 s, stop and report.
  - With this in place, build swipe-left-to-remove in Up Next and its Undo (PR-22).
- **Lyrics empty states:** keep the music-note icon that replaced the kaomoji in 8c.

0. **Screen-size list (v28; do this first, measure only).**
   - **Sizes:** every size in the Review 4 table, in both columns where a size is given, plus the existing 360 × 740 and 390 × 844. The iPhone SE is low priority: report it, but no check blocks on it.
   - **How:** WebKit projects use `devices['iPhone 15 Pro']` (touch, DPR 3, WebKit) with the viewport changed to each size. Android sizes use the `pixel` settings with the viewport changed.
   - **Measure and report a table:** for the playlist, album, artist and vibe pages, Home, Now Playing and the Queue: whole song rows visible above the mini player, the detail header height, the cover size, and any overflow (PR-7). First add the 20-song queue and vibe e2e mocks (described in task 3, "Test data"), so the counts aren't limited by short mock lists.
   - **Layout checks only:** run PR-6, PR-7, PR-10, PR-16/18 and PR-25 at all these sizes. **No new screenshot baselines:** screenshot checks stay at their current sizes.
   - **Then stop and report.** I set the targets for the browser sizes after I see the numbers (for example, "at least 2 whole songs").
   - **Cloud iPhone:** add a 1-minute script for me: open `whatismyviewport.com` in Safari on an iPhone 17 Pro and note the size, to confirm the estimate.

**Checks first:** write PR-4, PR-5, PR-6 (updated), PR-11, PR-23, PR-30, PR-31 and the Queue part of PR-12. Show them red.

1. **Now Playing layout (PR-11).** From top to bottom:
   - **Top bar:** Minimize ⌄ on the left, the "Now Playing" title, and Volume and the Queue pill on the right. No Lyrics here.
   - **Volume on iPhone (v27, Review 3):**
     - **Test the browser, not the device name.** After mount (never during the server render, so there's no hydration mismatch), set the volume of a test audio element to 0.5 and read it back. If the value isn't 0.5, the browser can't change the volume. iOS always reads back 1.
     - **If it can't:** don't show the Volume control. The Queue pill keeps its position.
     - **Otherwise:** no change.
     - PR-6 and PR-11 have an iPhone case for this (v27).
   - **Artwork:** the vinyl stage, unchanged (SoundWaves, the morph target, the drag handle).
   - **Current lyric line (PR-30, v28):** between the artwork and the track info, like Spotify.
     - **Text:** one line with an ellipsis, from the type scale (16px, weight 600), with at least 4.5:1 contrast on every palette.
     - **Data:** the same synced lyrics and the same current-line timing as LyricsView. Reuse its sync. Don't add a second timer.
     - **Slot:** a fixed height, always there, so nothing moves when lyrics load or a line changes. Without synced lyrics, the slot is empty.
     - **Change:** a short opacity crossfade (at most 200 ms). Under reduced motion, the text changes without animation.
     - **Tap:** opens Lyrics, the same as the Lyrics button.
     - **While Now Playing is closed:** no updates (Phase 3 pause rule).
     - **Fit:** the line counts in the PR-6 fit. On short screens, the artwork shrinks first.
     - **Fonts:** lyric text is content, so it may contain characters that Fredoka doesn't have. Measure the first-render cost of a line with such characters, and report it.
   - **Track info:** the title and artist on the left, and the star and ⋯ on the right, as now.
   - **Progress:** the Snoopy progress bar and the times.
   - **Main controls:** shuffle, previous, play/pause (64–72px), next, repeat.
   - **Bottom row:** **Lyrics** on the left (icon and label) and the **Snoopy button** on the right. Both are at least 48px.
   - **No Up Next section** on Now Playing.
   - **Fit:** spacing comes from the 8a tokens. The screen fits without scrolling at 360×740 and 390×844. On shorter screens, the artwork shrinks first.
   - **Keep:** the Phase 3 morph, drag-to-dismiss and the trace b numbers.
2. **Snoopy radial menu (PR-11).**
   - **Open:** a tap on Snoopy makes two round icon buttons, **Queue** and **Recent**, fan out up and to the left. Each has a small text label, is at least 44×44, and stays fully on screen at 360px.
   - **Motion:** a spring with the presets, transform and opacity only. Under reduced motion, the buttons appear without movement.
   - **Choices:** Queue opens the Queue sheet at full height on Up Next. Recent opens it on Recently Played.
   - **Close:** on an outside tap, Escape, Android back (CloseWatcher, via the overlay stack) and after a choice.
   - **Focus:** on open, it moves to the first item. On close, it goes back to Snoopy.
   - **Accessibility:** Snoopy has `aria-haspopup="menu"` and `aria-expanded`, and the items have `role="menuitem"`.
   - **The Snoopy image doesn't change** (PR-keep). While the menu is open, a small × badge (about 16px visible) scales in at Snoopy's top-right corner and scales out on close. A tap on Snoopy or on the badge closes the menu. Snoopy's touch area stays at least 48px.
   - **Only two items:** Queue and Recent.
3. **Queue (PR-5, PR-12).**
   - **Height:** full height on open, with no half snap point. Swipe down closes it.
   - **Header:** "Queue" and Close. Remove the "50 Recent" pill, so each count shows only once, in its tab.
   - **Tabs:** Up Next (N) and Recently Played (N), in the same segmented style as Listening Profile.
   - **Toolbar:** the search field, plus "+ Up Next" and "Clear" (moved from Now Playing). First report what "+ Up Next" does today.
   - **Section header:** the title on one line, and the note ("history from your Spotify listening") on its own line under it, smaller. Never side by side.
   - **Current song first (PR-31, v28):** on the Up Next tab, the first row is the song that plays now.
     - **Look:** the shared row, with the title in the highlight color of the palette and a small playing icon before it (three bars that move with `transform: scaleY`). This is a new icon; don't change SoundWaves (rule 4).
     - **Button:** one trailing Play/Pause button (44×44), with no Remove or Add icons. A tap on the row does nothing more.
     - **Swipe:** does nothing on this row.
     - **Accessibility:** `aria-current="true"`.
     - **The icon stops** while the song is paused and under reduced motion.
   - **Rows:** the 8b shared row. In Up Next, the Add to queue icon is replaced by a **Remove (×)** icon, because the song is already in the queue. Swipe left removes too (PR-22).
   - **Footer:** it keeps its content, but the list gets enough bottom padding that the footer never covers a row.
   - **Target:** at least 8 rows visible at 390×844.
   - **Spacing (moved from 8c.3, v27):** the Queue uses the 8c.3 section spacing tokens (20px between sections, 8px under a section header).
   - **Test data (v27):** the mock queue has 4 songs and no vibe has 10 or more, so the row counts can't be checked. Add e2e route mocks (in `e2e/helpers/`, not `src/mocks/`) with a 20-song queue and a 20-song vibe, and use them in PR-5 and PR-25.
4. **Lyrics (PR-4).** Lyrics now opens from the bottom-left button.
   - **Text:** left-aligned, with 24px side padding. The size is about 24px, and every line has weight 700 (no weight change between lines, so nothing reflows).
   - **Spacing:** line height about 1.25 inside a lyric line, and 12–16px between lyric lines.
   - **Contrast:**
     - The active line has full contrast and keeps the word-wipe.
     - Every other line keeps **at least 3:1**. No 25% opacity and no blur.
   - **WCAG 1.4.12:** with line height 1.5, letter spacing 0.12em and word spacing 0.16em forced, nothing may clip or overlap.
   - **"Back to now":** it sits above the bottom safe area, and the list has enough bottom padding that the button never covers a line.
   - **Reduced motion:** the auto-scroll jumps instead of animating.
5. **More button morph (PR-23).**
   - **Morph:** while the More drawer is open, the ••• icon morphs into ×. The two outer dots slide to the center and stretch into the two crossed strokes, and the middle dot fades out. On close, it morphs back.
   - **Build:** draw the icon as one small SVG, using transform and opacity only, with a preset spring of about 250 ms.
   - **Driven by the drawer's open state, not by the tap,** so it also runs back on a swipe-down, a backdrop tap, Escape and Android back.
   - **Accessibility:** the label changes from "More" to "Close", and `aria-expanded` follows the state.
   - **Reduced motion:** the icon swaps without animation.
   - **At rest,** the button must match the PR-keep baseline exactly.

**Verify (8d):**
- **Checks:** all green, red → green, and PR-keep is unchanged.
- **Performance:** trace b and the Queue part of trace d, measured in one session with the rule 13 method.
- **For my review:** before/after screenshots and a recording of Now Playing → Snoopy menu → Queue → Lyrics.
- **iPhone cloud check list (for me):** write a short script for each 8d item that only a real iPhone can show (the morph, the Snoopy menu, swipe in the Queue, Lyrics scrolling). One item per 1–2 minute session.
- **When you're done,** ask me before you restart port 3000.

---

## Phase 8e — Motion: transitions and the launch animation

Do this only after I've reviewed 8d.

1. **Transition audit (PR-21). Diagnose only (rule 11).**
   - **Record each move** at 390×844 with 4× CPU throttle:
     - every tab switch
     - opening a playlist, album, artist and vibe page, and going back
     - opening and closing the Queue, the + menu, the playlist menu, More and the Snoopy menu
     - a message appearing
   - **Report a table** with: the move, the animation it has today, its duration, dropped frames and tap-to-draw.
   - **Also confirm** whether the Phase 5b cover morph runs on a production build at that size.
   - Then stop and send me the table.
2. **After I reply, add the missing motion (PR-21).** Transform and opacity only, with the presets:
   - **Tab switches:** the current 150 ms fade, plus an 8px slide in the direction of the tab. At most 200 ms in total. No ViewTransition (Phase 7 decision).
   - **Detail pages:** open = the cover morph, plus the content sliding in 16–24px from the right with a fade. Back = the reverse.
   - **Sheets and menus:** each one has an enter and an exit animation (Base UI starting and ending styles).
   - **Lists:** keep the existing stagger.
   - **z-index (v27, a rule 7 gap):** the page-transition layers use plain numbers for their stacking order. Replace them with tokens from the z-index scale. If no token fits, report it; don't invent a level.
   - **Budgets:**
     - Traces b, c and d are at most 10% worse than after 8d.
     - Tap-to-draw changes by at most 20 ms.
     - Under reduced motion, nothing moves.
3. **Launch animation (PR-2, part 2).**
   - **Hand-off:** Android draws the first splash itself from the manifest, and it can't animate. After it, show an app-drawn launch overlay with the same background and the Hello Kitty image at the same size and position, so the hand-off can't be seen.
   - **Animation:** play a short animation, then fade the overlay out while the app settles in (about 0.6–0.9 s in total).
   - **Limits:** only on a cold start. Never delay the first content: the overlay sits on top while the app loads, and it's removed after at most 1.2 s. Nothing under reduced motion.
   - **Wink:** if `public/splash/kitty-wink.png` exists (same size and position as the current image), play open → wink → open. Without it, play only a small bounce of the existing image. **Don't draw or generate a new pose of the character.**

**Checks:**
- **PR-21:** for each move in the audit, without reduced motion, a transform or opacity animation runs on the new content (`Element.getAnimations()` or Motion's state). With reduced motion, nothing moves.
- **PR-2:** the rest of PR-2 (the overlay timing and the wink rule).

**Verify (8e):**
- **Checks:** all green, and PR-keep is unchanged.
- **Performance:** traces a–d, measured in one session.
- **For my review:** a recording of every move from the audit.

---

## Real-phone test (for me, after Phase 8)

**v27:** I don't have an iPhone, but many users will.
- **Android:** my own phone, with a **production build and my real Spotify account**, in Chrome and as the installed PWA.
- **iPhone:** free cloud devices (BrowserStack Live, TestMu AI, which was LambdaTest, and others).
  - **The free time is very short:** BrowserStack's trial gives about 1 minute per device, and TestMu AI's free plan gives 2-minute sessions. So test **one item per session**, from a written script, and record the screen.
  - **Use mock mode:** tunnel a mock-mode **dev** server (mock mode works only in dev), so no sign-in is needed. Never type my Spotify password on a shared device.
  - **What only an iPhone can show:** the WebKit morph problem (the flying cover), the swipes and the long press, the notch and the bottom safe area, no zoom on text fields, no Volume control in Now Playing, and playback starting on the first tap.

Two ways to reach a build:
- a preview deploy of `feat/mobile-motion`, with its callback URL added to the Spotify app's redirect URIs, or
- an HTTPS tunnel to `next start` on my PC. A plain LAN address won't work for sign-in, because Spotify only accepts HTTPS redirect URIs (apart from `127.0.0.1`).

**Checklist:**
- **Now Playing:** open it, flick it away, drag halfway and let go, Minimize.
- **Sheets:** swipe each one away and tap the backdrop. The keyboard in Create Playlist and Memory Editor must not zoom.
- **Android back:** back through the layers.
- **Navigation:** rapid tab switching (does it feel laggy?), card → detail and back, lists appearing, and scroll position kept on Back.
- **Endurance:** 10 minutes of normal use. Watch for heat, stutter and battery drain.
- **Home idle smoothness with the ambient layer (v28):** leave Home open for 30 seconds while music plays, then scroll. Do the orbs and the notes stutter, or does the page feel slow? Check it on my Android phone and in one cloud iPhone session. This decides whether the app must change (Review 4, option B).
- **Screen size (v28):** on a cloud iPhone 17 Pro, open `whatismyviewport.com` in Safari and note the size.
- **Phase 8 (manual checks):**
  - **PR-2:** after `about://webapks` → Update (or a reinstall), the status and navigation bars match the app, and the change from the start screen to the app can't be seen.
  - **PR-6:** with one hand, I can reach Play, Next, Previous, Lyrics and Queue.
  - Look at each of the 10 screens from my review again.
  - **PR-22:** swipe right on rows in several lists. The Android back gesture must never add a song to the queue.
  - **PR-21:** do all the transitions feel smooth? Confetti and the messages: do they feel right?
  - Look at the screens from review 2 again.

The results decide whether to remove `backdrop-blur` from sheets and bars, and which springs or durations to retune in `presets.ts`.

## After Phase 8 and the phone test

Any tuning from the phone test goes in as a small last commit. Then `feat/mobile-motion` is merged into main and deployed.