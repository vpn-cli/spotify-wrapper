# Music World (`spotify-wrapper`) — Complete UI & Animation Structure

This document describes the complete UI hierarchy, layout breakpoints, design tokens, CSS/GSAP/DOM animation systems, and interactive states of `spotify-wrapper` (`punkrose.fm`).

---

## 1. App Entry & Root Providers

- `src/app/layout.tsx`
  - Wraps app in `QueryProvider` → `SpotifyPlayerProvider` → `CursorProvider`
  - Mounts `ServiceWorkerRegister` (`public/sw.js`), `HelloKittyCursor` (desktop fine-pointer only), `{children}`, and dev-only `SpotifyModeBadge` (`hidden lg:flex fixed bottom-3 right-3`)
  - Viewport configured with `viewportFit: "cover"` for mobile PWA safe areas
- `src/app/page.tsx`
  - Renders `<MusicWorld />`
- `src/components/music/MusicWorld.tsx`
  - Checks `useMusicView().isWidgetView` → if `?view=widget`, renders `<WidgetPlayer />`
  - Otherwise locks outer viewport (`h-[100dvh] max-h-[100dvh] overflow-clip`) and renders:
    - Ambient background layer: 2 blurred orbs (`animate-pulse`, 8s & 12s), retro radial dot grid (`24px`), and 25 randomized floating music notes (`animate-float`, `10–30s`)
    - `<main ref={containerRef}>` with GSAP mount entrance (`gsap.fromTo(..., { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.1, ease: "back.out(1.2)" })`)
    - Renders `<SpotifyPlayerUI />`

---

## 2. Responsive Layout Tree (`src/components/music/SpotifyPlayerUI.tsx`)

```text
SpotifyPlayerUI (w-full h-[100dvh] flex flex-col overflow-hidden)
├── PaletteBackground (2 cross-fading color layers driven by album art vibrant palette)
├── PlayerOverlays (SpotifyRestingBanner, FreeTierNotice, Reconnecting/Error pills, Connect/Session Expired modal)
├── PlayerHeader (sticky top bar: sticker + search input + InstallAppButton + Widget/Mode badge)
├── Body (flex flex-1 min-h-0 overflow-hidden)
│   ├── PlayerSidebar (hidden lg:flex, --sidebar-width: 256px / 296px at xl)
│   │   ├── Brand card (StickerIcon "kawaiiCard" + SIDEBAR_CARD_TITLE/SUBTITLE)
│   │   ├── 7 Nav buttons (/icons/nav/{id}.png): home, playlists, mix, vibes, library, memories, frequencies
│   │   ├── "Your Playlists" scrollable MediaRow list + "+" create button
│   │   └── Logout button
│   ├── Main Content Column (.mw-content-column, flex-1 min-w-0 overflow-y-auto)
│   │   └── Tab transition wrapper (.mw-view-enter, keyed by activeTab + selected IDs)
│   │       ├── home → HomeTab (HeroSlideshow / CurrentlyPlayingHero, Continue Listening, Recently Played)
│   │       ├── playlists → PlaylistsTab OR PlaylistDetail (PlaylistHeader + PlaylistTrackList)
│   │       ├── recent → RecentTab
│   │       ├── library → LibraryTab
│   │       ├── mix → MixSection (Daily Birthday Mix, Top Tracks, Top Artists, SegmentedControl)
│   │       ├── frequencies → FrequenciesSection (listening stats + top tracks/artists)
│   │       ├── vibes → VibesSection (genre/mood cards + detail view)
│   │       ├── memories → MemoriesSection (scrapbook MemoryCard grid with tape/pins/clips)
│   │       ├── search → SearchResults
│   │       ├── album → AlbumDetail (AlbumHeader + AlbumActions + AlbumTrackList)
│   │       └── artist → ArtistDetail (ArtistHeader + top tracks + albums)
│   ├── NowPlayingPanel
│   │   ├── Desktop (lg:flex): docked right column (400px / 420px xl / 440px 2xl)
│   │   └── Mobile (< lg): fixed inset-0 z-40 full-screen sheet when isMobileOpen=true (with 40x40 Minimize ChevronDown)
│   │       ├── Header: Minimize (mobile), "Now Playing", VolumeButton, Lyrics toggle, Queue button
│   │       ├── Artwork stage: SoundWaves (14 EQ bars) + VinylRecord (3D flip + sleeve slide + Snoopy orbit)
│   │       ├── Track meta: title, artists, LikeButton, TrackActionsMenu
│   │       ├── ProgressBar (GPU scaleX fill + Snoopy scooter thumb)
│   │       ├── PlaybackControls (Shuffle, Prev, Play/Pause, Next, Repeat)
│   │       └── QueuePanel (.mw-queue-panel-container, Up Next / Recent tabs + drag/arrow reorder)
│   └── LyricsView (overlay: fixed inset-0 z-50 on < lg; covers center content on >= lg)
│       ├── Header: SyncOffsetControl (edit mode), EDIT MODE toggle, Close button
│       ├── Lyrics content: LyricsLoadingView / LyricsErrorView / LyricLines / LyricsInstrumentalView / LyricsPlainView / LyricsNotFoundView
│       └── "Back to now" floating pill (when manually scrolled)
├── MobileMiniPlayer (lg:hidden, sticky bar above bottom nav: 3px top progress hairline, art, title/artist, Like, Play/Pause; tap opens NowPlayingPanel sheet)
├── MobileBottomNav (lg:hidden, 5-tab bar: Home, Playlists, Mix, Memories, More)
│   └── More Drawer Sheet (fixed inset-0 z-50 bottom sheet: Vibes, Library, Frequencies, Recent Plays, Your Playlists + New Playlist, Logout)
└── Modals
    ├── QueueModal (bottom-sheet on < sm, centered modal on >= sm; Up Next / Recently Played, drag & arrow reorder)
    ├── MemoryEditorModal (bottom-sheet on < sm; note, category, dateLabel)
    ├── AddToPlaylistModal / CreatePlaylistModal / RemovePlaylistModal
    └── AddLyricsModal (inside LyricsView)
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
   - `.mw-row`: hover surface + border tint; `.mw-row-action` fades in on hover/focus-within on desktop and stays visible on `< 1024px` / touch.
   - `.mw-nav-item` & `.mw-nav-icon`: icon scales `1.08x` on hover/focus.
   - `.mw-btn`, `.mw-btn-primary`, `.mw-btn-secondary`, `.kitty-interactive-btn`, `.kitty-pill-bounce`, `.kitty-music-control`, `.kitty-play-pulse`: springy hover/press transforms.
   - `.mw-view-enter`: tab/detail entrance (`mw-view-enter` 240ms `translateY(6px -> 0)` + fade).
   - `.mw-memory-card` & `.mw-sticker-bob`: scrapbook tilt (`--memory-tilt`), straightens on hover/focus while sticker gently bobs (`600ms`).
   - `.mw-like-star-spring`, `.mw-like-sparkle-1..4`, `.mw-like-snoopy`: star spring + 4-way sparkles + Snoopy pop (`850ms`) in `LikeButton.tsx`.
   - Reduced-motion media query disables transforms/keyframe loops cleanly.

2. **Now Playing & Vinyl Animations (`src/components/music/now-playing/now-playing.css`)**:
   - **Vinyl Spin**: `.vinyl-spin-running` (`10s linear infinite`), paused when `isPaused`, tab hidden (`.tab-hidden`), or flipped to Side B.
   - **3D Flip (Side A ↔ Side B Memory)**: `.vinyl-perspective` (`1000px`), `.vinyl-flipper` (`500ms cubic-bezier(0.34, 1.25, 0.64, 1)`), `rotateY(180deg)`.
   - **Track Change Sleeve Transition** (`vinylConstants.ts` + `VinylRecord.tsx`):
     - `slide-in` (`500ms`): record slides into sleeve (`translateX(-62%)`), sleeve jacket fades/slides in, Snoopy sticker peeks up from sleeve top (`vinyl-sleeve-peek` `1150ms`).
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

## 4. Known Mobile / Animation Improvement Surfaces

If suggesting or implementing new animations (e.g., Motion / GSAP / CSS):
- **Mobile Sheet Transitions**: `NowPlayingPanel` (`isMobileOpen`), `MobileBottomNav`'s `More` drawer, `LyricsView`, and bottom-sheet modals (`QueueModal`, `MemoryEditorModal`, `PlaylistModals`) currently mount/unmount or toggle classes immediately without spring enter/exit choreography.
- **Mini-Player ↔ Full-Screen Sheet Continuity**: `MobileMiniPlayer` and `NowPlayingPanel` could share layout transitions, drag-to-dismiss gesture on the mobile sheet header/handle, and smoother vinyl entrance.
- **List / Grid Choreography**: `HomeTab`, `MixSection`, `VibesSection`, `MemoriesSection`, and `PlaylistsTab` cards currently enter via a single `.mw-view-enter` wrapper rather than staggered item arrivals or filter/tab indicator glides (`SegmentedControl`, `MobileBottomNav` active pill).
- **Modal & Drawer Backdrop/Sheet Exit**: Currently conditional `{isOpen && ...}` unmounts immediately on close rather than animating exit.
