# Music World (`spotify-wrapper`) — Complete UI & Animation Structure

This document describes the complete UI hierarchy, layout breakpoints, design tokens, CSS, Motion (`motion/react`) and DOM animation systems, and interactive states of `spotify-wrapper` (`punkrose.fm`).

---

## 1. App Entry & Root Providers

- `src/app/layout.tsx`
  - Wraps app in `QueryProvider` → `SpotifyPlayerProvider` → `CursorProvider` → `MotionProvider`
  - Draws `LaunchOverlay` over the first content (installed app only)
  - Mounts `ServiceWorkerRegister` (`public/sw.js`), `ConnectionNotice` (the toasts "You're offline" and "Back online"), `HelloKittyCursor` (desktop fine-pointer only), `{children}`, and dev-only `SpotifyModeBadge` (`hidden lg:flex fixed bottom-3 right-3`)
  - Viewport configured with `viewportFit: "cover"` for mobile PWA safe areas
- `src/app/page.tsx`
  - Renders `<MusicWorld />`
- `src/components/music/MusicWorld.tsx`
  - Checks `useMusicView().isWidgetView` → if `?view=widget`, renders `<WidgetPlayer />`
  - `<FloatingPlayerHost />` draws the same `WidgetPlayer` in a small window over all programs (Document Picture-in-Picture; the Widget button in PlayerHeader opens it on computers)
  - Otherwise locks outer viewport (`h-[100dvh] max-h-[100dvh] overflow-clip`) and renders:
    - Ambient background layer: 2 blurred orbs (`animate-pulse`, 8s & 12s), retro radial dot grid (`24px`), and 25 randomized floating music notes (`animate-float`, `10–30s`)
    - `<m.main>` with an entrance from `opacity: 0, y: 20` on the `spring.entrance` preset (no entrance under reduced motion)
    - Renders `<SpotifyPlayerUI />`
- `public/offline.html`: the page that the service worker shows when the app cannot load. It copies the look of `StatusCard.tsx`.

### Screens and addresses (`src/components/music/hooks/useMusicNavigation.ts`, `navigationMemory.ts`)

- Each main tab keeps its own stack of open screens. The address names the current one: `/?screen=mix`, `/?screen=vibes&vibe=<id>`, `/?playlist=<id>`, `/?album=<id>`, `/?artist=<id>`, `/?search=<text>`. Home has no name.
- After a refresh, the tab's `sessionStorage` brings back every open screen, so Back works as before.

---

## 2. Responsive Layout Tree (`src/components/music/SpotifyPlayerUI.tsx`)

```text
SpotifyPlayerUI (w-full h-[100dvh] flex flex-col overflow-hidden)
├── PaletteBackground (2 cross-fading color layers driven by album art vibrant palette)
├── PlayerOverlays (SpotifyRestingBanner, FreeTierNotice, Reconnecting/Error pills, Connect/Session Expired dialog)
├── PlayerHeader (sticky top bar: sticker + search input + Widget button + InstallAppButton)
├── Body (flex flex-1 min-h-0 overflow-hidden)
│   ├── PlayerSidebar (hidden lg:flex, --sidebar-width: 256px / 296px at xl)
│   │   ├── Brand card (StickerIcon "kawaiiCard" + SIDEBAR_CARD_TITLE/SUBTITLE), a taped sticker card (.mw-side-card)
│   │   ├── 7 Nav buttons (/icons/nav/{id}.png): home, playlists, mix, vibes, library, memories, frequencies; the open page has aria-current="page" and is a die-cut sticker
│   │   ├── PlaylistShelf (place="sidebar"): "Your playlists" on tape, grid of 3 sticker covers, "New" first, scrolls
│   │   └── Logout paper pill (LogoutIcon)
│   ├── Main Content Column (.mw-content-column, flex-1 min-w-0 overflow-y-auto)
│   │   └── ViewTransition (keyed by the selected IDs) with a wrapper keyed by activeTab (.mw-tab-fade on a tab switch)
│   │       ├── home → HomeTab (HeroSlideshow / CurrentlyPlayingHero, Continue Listening, Recently Played: song rows on phones, one .mw-panel-rows paper panel on desktop)
│   │       ├── playlists → PlaylistsTab (tape header with the count under it, paper filter + sticker "New" pill, sticker rows, moon Snoopy with a tape note) OR PlaylistDetail (PlaylistHeader + PlaylistTrackList)
│   │       ├── recent → RecentTab (tape title, .mw-song-rows)
│   │       ├── library → LibraryTab (tape title with Snoopy, sticker "Play liked songs", .mw-song-rows)
│   │       ├── mix → MixSection (Daily Birthday Mix with a sticker "Play mix" and a paper "Re-mix", paper search field, then Continue listening, Top tracks, Top Artists and Your Playlists on tape, SegmentedControl)
│   │       ├── frequencies → FrequenciesSection (time-range buttons, 3 taped paper notes with the listening stats, top artists/tracks)
│   │       ├── vibes → VibesSection (genre cards with cushion sticker covers: 2 columns on phones + detail view)
│   │       ├── memories → MemoriesSection (scrapbook MemoryCard grid with tape/pins/clips)
│   │       ├── search → SearchResults (Tracks, Artists, Albums, Playlists on tape, .mw-song-rows)
│   │       ├── album → AlbumDetail (AlbumHeader + AlbumActions + AlbumTrackList)
│   │       └── artist → ArtistDetail (ArtistHeader + top tracks + albums)
│   ├── NowPlayingHost (reads the open state from its own small store, so opening does not draw the page behind it again) → NowPlayingPanel
│   │   ├── Desktop (lg:flex): docked right column (400px / 420px xl / 440px 2xl)
│   │   └── Mobile (< lg): fixed inset-0 z-40 full-screen sheet when isMobileOpen=true. Closes with the Minimize ChevronDown, a drag of the top bar, or a swipe down from any place (`useSwipeDown.ts`; not from the time line or the Snoopy menu). `html[data-sheet-moving]` is set while it moves: the snow, the holiday lights and the waves rest then (`rest.css`)
│   │       ├── Header: Minimize (mobile), "Now Playing", VolumeButton, Lyrics toggle, Queue button
│   │       ├── Artwork stage: SoundWaves (14 EQ bars) + VinylRecord (3D flip + sleeve slide + Snoopy orbit); without a song RestingRecord (`recordParts.tsx`) stands there and all other parts stay
│   │       ├── Track meta: title, artists, LikeButton, TrackActionsMenu
│   │       ├── ProgressBar (GPU scaleX fill + Snoopy scooter thumb)
│   │       ├── PlaybackControls (Shuffle, Prev, Play/Pause, Next, Repeat) on a taped paper strip (.mw-deck); Play is a cushion sticker (.mw-deck-play)
│   │       └── QueueStrip (computers only: Queue and Recent open QueueModal on their part; phones have the Open Queue button)
│   └── LyricsView (overlay: fixed inset-0 z-50 on < lg; covers center content on >= lg)
│       ├── Header: Close button
│       ├── Lyrics content: LyricsLoadingView / LyricsErrorView / LyricLines / LyricsInstrumentalView / LyricsPlainView / LyricsNotFoundView
│       └── "Back to now" floating pill (when manually scrolled)
├── MobileMiniPlayer (lg:hidden, sticky bar above bottom nav: 3px top progress hairline, art, title/artist, Like, cushion sticker Play/Pause; tap opens NowPlayingPanel sheet)
├── MobileBottomNav (lg:hidden, 5-tab bar on white paper: Home, Playlists, Mix, Memories, More; the open tab is a tinted sticker)
├── SeasonLayer (`season/`, loaded only on the holidays: snow 23–31 Dec, the last ten seconds and the fireworks at New Year; SeasonCard stands on Home under the slideshow. The date on the phone decides, `src/lib/season.ts`; `?season=christmas|eve|friend|midnight|newyear|off` shows a look on another day. FriendCard stands over the countdown on one person's phone while a friend far away already has the new year; the friend's own phone shows the name in the fireworks. Both people are known by their login; the friend is a server setting, `NEW_YEAR_FRIEND`)
│   └── More Drawer Sheet (fixed inset-0 z-50 bottom sheet: Vibes, Library, Frequencies, Recent Plays, then PlaylistShelf (place="sheet"): "Your playlists" sticker row that scrolls sideways, "New playlist" first, and the Logout pill)
└── Modals
    ├── QueueModal (bottom-sheet on < sm, centered modal on >= sm; Up Next / Recently Played pill tabs with count chips, QueueNowCard (sticker cover, still record, washi tape), rows in one .mw-panel-rows panel, drag & arrow reorder)
    ├── MemoryEditorModal (bottom-sheet on < sm; note, category, dateLabel)
    └── AddToPlaylistModal / CreatePlaylistModal / RemovePlaylistModal (CreatePlaylistForm, shared by Create, Edit and Add to playlist → New: sticker monogram, pill switch, ruled description with a 300 count)
```

---

## 3. Styling, Tokens & CSS Motion System

### Dynamic Theme Tokens (`src/app/globals.css` + `src/components/music/palette/PaletteBackground.tsx`)
- `PaletteBackground` fetches `/api/album-palette?url=...` for current + next queued track and cross-fades two backdrop layers (`transition-opacity duration-[600ms] ease-in-out`).
- Updates `:root` CSS variables dynamically:
  - `--base-color` (default `#C2185B`)
  - `--color-bg`, `--color-light`, `--color-muted`, `--color-vibrant`, `--color-dark`, `--on-vibrant`, `--color-text-muted`, `--color-surface`
- Motion tokens in `:root`:
  - `--motion-fast: 120ms`
  - `--motion-base: 180ms`
  - `--motion-slow: 240ms`
  - `--motion-burst: 400ms`
  - `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)`

### Key Animation Layers
1. **Shared Micro-Interactions (`src/app/globals.css`)**:
   - `.mw-card`: `translateY(-3px)` + shadow fade-in via `::after` on hover (`(hover: hover)` only) and keyboard focus (`:focus-visible`), `scale(0.97)` press; reveals `.mw-card-play` (`opacity 0 -> 1`, `translateY(4px -> 0)`) on hover and keyboard focus (always visible on touch). No lift stays after a tap or a click (PR-41).
   - `.mw-sticker-card` (Home playlist cards, every width): no box and no `::after`; the sticker cover (`.mw-sticker-card-cover`) lifts 3px and the `.mw-sticker-shadow` layer behind the sticker fades in (opacity only; `visibility` switches it off at rest). Under reduced motion: no lift, and the shadow shows at once (PR-41, PR-42). The row of cards runs to the edges of the page column (negative margins equal to the column padding: 14px, 24px from `sm`). Its padding and scroll padding leave room for the lift and the shadow, and keyboard focus (`:focus-visible`) scrolls a cut card into view (PR-42). The cover fills its cushion: 146px, 170px from `lg` (PR-24).
   - `.mw-row`: hover surface + border tint; `.mw-row-action` fades in on hover/focus-within on desktop and stays visible on `< 1024px` / touch. In `.mw-song-rows` at rest it takes no width, so the title can use the line.
   - `.mw-nav-item` & `.mw-nav-icon`: icon scales `1.08x` on hover/focus.
   - `.mw-btn`, `.mw-btn-primary`, `.mw-btn-secondary`, `.kitty-interactive-btn`, `.kitty-pill-bounce`, `.kitty-music-control`, `.kitty-play-pulse`: springy hover/press transforms.
   - `.mw-tab-fade`: tab switch (150ms fade; on phones also a slide of 8px towards the new tab). Detail screens use the browser's view transitions.
   - `.mw-memory-card` & `.mw-sticker-bob`: scrapbook tilt (`--memory-tilt`), straightens on hover/focus while sticker gently bobs (`600ms`).
   - `.mw-like-star-spring`, `.mw-like-sparkle-1..4`, `.mw-like-snoopy`: star spring + 4-way sparkles + Snoopy pop (`850ms`) in `LikeButton.tsx`.
   - Reduced-motion media query disables transforms/keyframe loops cleanly.

2. **Now Playing & Vinyl Animations (`src/components/music/now-playing/now-playing.css`)**:
   - **Vinyl Spin**: `.vinyl-spin-running` (`10s linear infinite`), paused when `isPaused`, tab hidden (`.tab-hidden`), or flipped to Side B.
   - **3D Flip (Side A ↔ Side B Memory)**: `.vinyl-perspective` (`1000px`), `.vinyl-flipper` (`500ms cubic-bezier(0.34, 1.25, 0.64, 1)`), `rotateY(180deg)`.
   - **Track Change Sleeve Transition** (`vinylConstants.ts` + `VinylRecord.tsx`):
     - `slide-in` (`500ms`): record slides into sleeve (`translateX(-62%)`), sleeve jacket fades/slides in, a Snoopy (`songChangeStickers.ts`: the next one each time) peeks up from sleeve top (`vinyl-sleeve-peek` `1150ms`).
     - `slide-out` (`650ms`): updated record slides back to center (`translateX(0)`).
   - **Like Orbit Reaction**: `.vinyl-orbit-rotator` + `.vinyl-sticker-hop` (`4000ms`) orbits Snoopy (`r2c1`) around the center label rim.
   - **SoundWaves (`SoundWaves.tsx`)**: tide waves made of characters on one canvas behind the record (`tideWaves.ts`, timing in `src/lib/motion/presets.ts` → `tide`). About 30 pictures a second while a song plays; the wave height follows the volume, dips (`220ms`) at a track change, and one tall wave runs on Like (`700ms`). One still picture when paused, for reduced motion, on a hidden page and in a closed panel. A sleeping Snoopy sticker shows after 10 s of pause.
   - **ProgressBar (`ProgressBar.tsx`)**: direct DOM `transform: scaleX(...)` + scooter thumb `translateX(...)` (`250ms linear`) driven by `requestAnimationFrame` / playback clock to avoid React re-renders.
   - **VolumePopover**: `.mw-volume-popover-open` / `-closed` (`150ms` scale + opacity + translateY).

3. **Lyrics Animations (`src/components/music/lyrics/lyrics.css` + `useLyricsScroll.ts`)**:
   - Active line word-by-word karaoke wipe: `.lyric-line-active .lyric-word` uses a `260%` background gradient clipped to text (`lyric-word-wipe`), paused via `[data-paused="true"]`.
   - Instrumental interlude dots: `.interlude-dot-1..3` (`8s ease-in-out infinite`).
   - Scroll sync: smooth active-line centering in `useLyricsScroll.ts`, with manual browse override + `"Back to now"` pill.

4. **Hero Slideshow (`HeroSlideshow.tsx` + `SlideLayer.tsx`)**:
   - Cross-fades 34 curated `.webp` slides (`STILL_MS = 60000`, `FADE_MS = 800`, `PRELOAD_LEAD_MS = 15000`), pausing timers when off-screen (`IntersectionObserver`) or tab-hidden.

5. **Custom Hello Kitty Cursor (`src/components/ui/HelloKittyCursor.tsx`)**:
   - Desktop fine-pointer only (`(hover: hover) and (pointer: fine)`).
   - Native CSS cursor swapping (`html[data-kitty="..."]`) with physics reactions, particles (`CursorParticles`), and expressions (`CursorExpressions`).

---

## 4. Rules for New Motion

[MOTION_PLAN.md](./MOTION_PLAN.md) has the rules, the approved choices and the checks. The springs, timings and gesture limits are in `src/lib/motion/presets.ts`.
