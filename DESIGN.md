---
name: punkrose.fm
description: A personal Spotify player with kawaii stickers, a spinning vinyl and colors from each album cover.
colors:
  base-rose: "#C2185B"
  vibrant: "#C2185B"
  on-vibrant: "#FFFFFF"
  dark: "#4E0A24"
  text-muted: "#8A596C"
  muted: "#EAAEC6"
  light: "#F6DCE6"
  bg: "#FAEDF2"
  surface: "#FDF6F8"
typography:
  display:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "2.5rem"
    lineHeight: "2.75rem"
  heading:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "1.75rem"
    lineHeight: "2.25rem"
  title:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "1.25rem"
    lineHeight: "1.75rem"
  body:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: "1.5rem"
  meta:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "0.875rem"
    lineHeight: "1.25rem"
  caption:
    fontFamily: "Fredoka, Quicksand, system-ui, sans-serif"
    fontSize: "0.8125rem"
    lineHeight: "1.125rem"
rounded:
  thumb: "0.75rem"
  card: "1rem"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
components:
  button-primary:
    backgroundColor: "{colors.vibrant}"
    textColor: "{colors.on-vibrant}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.dark}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  card:
    rounded: "{rounded.card}"
  song-row:
    height: "64px"
---

# Design System: punkrose.fm

This file records the app as it is on 20 Dec 2026 (`feat/mobile-motion` at 7237053). Lines that say "Updated 22 Dec 2026" were checked against the code on that date; the rest is from 20 Dec. It describes; it doesn't approve changes. MOTION_PLAN.md decides process and scope. PRODUCT.md holds the product facts.

## Overview

**Creative North Star: "The Sticker-Bombed Record Player"** *(proposed by the agent; Vipin confirms or renames it)*

A music player that someone decorated by hand. The structure is a familiar music app: tabs at the bottom, a mini-player, a full-screen Now Playing sheet. The character comes from three things laid over it: kawaii stickers (Hello Kitty, Snoopy), one rounded typeface everywhere, and a palette taken from the album that is playing. The vinyl record is the centerpiece. It spins while a song plays and flips to a memory on Side B.

This is an app people use, not a page that sells (Impeccable mode: **Operate**). Ambition shows as precision and restraint in the chrome, and as play in a few chosen moments: the like burst, the sleeve slide on a track change, the Snoopy orbit.

**Key Characteristics:**
- One typeface (Fredoka), rounded and friendly, mostly bold.
- Colors follow the album cover; the default is rose.
- Pills and soft corners; 1 px tinted borders instead of heavy shadows.
- Sticker art on key surfaces; the app's own one-color line icons (`src/components/music/icons/`, stroke 2.5) for controls.
- Motion is springy but small, and always optional (reduced motion).

## Colors

One hue at a time, taken from the album cover and mixed with white or black. The values in the frontmatter are the defaults for the rose base (`--base-color: #C2185B`). `PaletteBackground` recomputes them for every track.

### Primary
- **Album Vibrant** (`--color-vibrant`, default #C2185B): primary buttons, the active tab, progress fills and key accents. White text on it (`--on-vibrant`) reaches 5.87:1 at the default.

### Neutral
- **Album Ink** (`--color-dark`, base mixed 40% with black, default #4E0A24): body text, icons and focus rings. 13.3:1 on the background.
- **Album Muted Text** (`--color-text-muted`, default #8A596C): secondary text. 4.94:1 on the background.
- **Album Muted** (`--color-muted`, base mixed 35% with white): 1 px borders on cards, rows and secondary buttons.
- **Album Light** (`--color-light`, 15%): soft fills and chips.
- **Album Background** (`--color-bg`, 8%) and **Surface** (`--color-surface`): the page and raised surfaces.

### Named Rules
**The Album Owns the Color Rule.** Color comes from the `var(--color-*)` palette only, never from fixed hex values in components. The pastel set in `@theme` (`--color-pink`, `--color-mint` and the others) has no users in components today. Don't bring it back without Vipin's approval.

**The Border Is Not Enough Rule.** The muted border reaches only 1.62:1 on the background. A border alone must never be the only sign of a state or a control edge (WCAG 1.4.11 asks for 3:1).

## Typography

**Font:** Fredoka (`--font-pixel`), with Quicksand and `system-ui` as fallbacks. Both are self-hosted in `public/fonts/`. The other font tokens in `globals.css` (Baloo 2, Sniglet, DotGothic16, Press Start 2P, Caveat, JetBrains Mono, Nunito) are not loaded, and each has at most one use. Don't build on them.

### Hierarchy
Weights in use: bold (700) by far the most, then medium (500) and semibold (600).
- **Display** (2.5rem / 2.75rem): rare, large hero titles.
- **Heading** (1.75rem / 2.25rem): page and detail titles.
- **Title** (1.25rem / 1.75rem): section headers.
- **Body** (1rem / 1.5rem): running text.
- **Meta** (0.875rem / 1.25rem): song subtitles and secondary lines.
- **Caption** (0.8125rem / 1.125rem): button labels (bold) and small labels. Its 179 uses make it the most common size.
- **Phone sizes:** `--text-mobile-xs` to `--text-mobile-2xl` (12–28 px) on phone-only components.

## Layout

- **Phone (< 1024 px):**
  - a top header (sticker, search);
  - one scrolling content column;
  - a mini-player above a five-tab bottom nav;
  - full-screen sheets for Now Playing, Lyrics and More.
- **Desktop (≥ 1024 px):** a sidebar (256 px, 296 px from `xl`), the content column and a docked Now Playing column (400–440 px).
- **Phone spacing:** the page top is `--space-2`, sections are `--space-5` apart, and a section header sits `--space-2` above its content. Song rows are 64 px (`--mobile-row-height`). The detail cover is `clamp(96px, min(42vw, 100svh − 620px), 160px)`.
- **Spacing scale:** `--space-1` to `--space-8` (4–32 px).
- **Thumb zone:** key actions at the bottom and in the middle; rare or destructive actions in menus.

## Elevation & Depth

Mostly flat, with tonal layers and tinted borders. Shadows are small (`shadow-xs`, `shadow-2xs`) and appear on hover, not at rest.

**Shadow Vocabulary** (updated 22 Dec 2026)
- **Card lift** (`0 10px 24px -4px rgba(0,0,0,0.12), 0 4px 8px -2px rgba(0,0,0,0.06)`): on a `::after` layer of `.mw-card`. Only its opacity animates, on hover and focus. The Home playlist stickers do not use it (PR-41).
- **Cover cushion** (`drop-shadow(0 8px 12px rgb(0 0 0 / 0.12))`): static on the detail-page cover. On the Home playlist stickers it is a layer behind the sticker, at every width. Only its opacity animates, on hover and focus (PR-42).

**Layers:** use the z-index tokens (`--z-content` 10, `--z-chrome` 30, `--z-banner` 35, `--z-player-sheet` 40, `--z-snow` 45, `--z-overlay` 50, `--z-modal` 60, `--z-popover` 70, `--z-blocking` 90). Never plain numbers.

**Film grain:** there is none in this repo. The global lock on a `body::after` grain applies only if one exists. Adding one would be a new look and needs Vipin's approval.

## Shapes

- **Pills** (`rounded-full`, 167 uses): buttons, chips, tabs and the search bar.
- **Soft rectangles:**
  - cards are `--radius-card` (1rem); `rounded-xl` and `rounded-2xl` are common;
  - cover thumbnails are `--radius-thumb` (0.75rem);
  - the vinyl and avatars are circles.
- **Borders:** 1 px in Album Muted; 2 px for emphasis.
- **Stickers:** die-cut PNG art (`StickerIcon`, `public/icons/app/`), placed on top of the shapes, never cropped into them.
- **Snoopy:** three folders: `snoopy-v1` (first sheet), `snoopy-v2` (second sheet) and `snoopy-winter` (winter and holidays). `stickerConfig.ts` says who stands where, and `stickerSrc()` gives the file. Each place keeps its own Snoopy. At a song change another one stands on the sleeve each time (16, and 5 winter ones from December to February). Good news in a message can have one too (`sticker` in `showToast`).

## Components

**Buttons (`.mw-btn-primary`, `.mw-btn-secondary`):** friendly pills.
- 40 px tall on desktop, 44 px on phones; `0 18px` padding; caption type in bold.
- Primary: a cushion sticker in Album Vibrant, with a 3 px white paper edge and a darker lip (round 4b). Secondary: Surface with a muted border.
- `.mw-paper-btn` on a secondary or round button: white paper, a 1 px album ring and a thin lip. It sits beside a sticker button (Re-mix, Shuffle, Back, Logout).
- Hover (fine pointer only): `translateY(-1px)`. Press: `scale(0.98)`. Focus: a 2 px Album Ink outline, offset 2 px. Disabled: 50% opacity, no transform.

**Kitty pills (`.kitty-pill-bounce`, `.kitty-interactive-btn`):** bouncy pills.
- 220 ms on `cubic-bezier(0.34, 1.56, 0.64, 1)`.
- Hover: up 2 px, scale 1.02. Press: down 1 px, scale 0.96, in 80 ms.
- Music controls press to `scale(0.92)`.

**Cards (`.mw-card`):** a soft tile. Updated 22 Dec 2026.
- 1 px muted border, 1rem radius.
- Hover (with a mouse) and keyboard focus (`:focus-visible`): lift 3 px and fade in the card lift. Press: `scale(0.97)`.
- The play button (`.mw-card-play`) fades in on hover and keyboard focus; it is always visible on touch.
- Home playlist cards (`.mw-sticker-card`) draw no box at any width. Their sticker cover lifts 3 px and the cover cushion shadow fades in behind it (PR-41, PR-42). Their play badge is always visible. Their row runs to the edges of the page column, and keyboard focus scrolls a cut card into view (PR-42). The cover fills its cushion (PR-24).

**Song rows (`.mw-row`, `MobileListRow`):** quiet until touched.
- 64 px tall on phones.
- A transparent border, which turns Album Muted with a `--row-hover` fill on hover.
- The row actions are always visible on touch.

**Bottom nav and More drawer:** five tabs (Home, Playlists, Mix, Memories, More). More opens a bottom sheet with four tiles (Vibes, Library, Frequencies, Recent Plays), then "Your playlists" as a sticker shelf: a row of 104px sticker covers that scrolls sideways, "New playlist" first. Logout is a small ink pill with a door icon under it. The desktop sidebar shows the same playlists as a grid of three stickers, with its title on tape and Logout as a paper pill.

**Queue:** the tabs are pills on a soft track, each with its count in a round chip. Up Next starts with a paper card for the song that plays: a sticker cover, a still record that peeks out of the sleeve, and "Now playing" on washi tape. The songs of each tab sit in one paper panel with thin lines between rows. Desktop has the same tabs, card and panels.

**Now Playing controls (round 4):** the five controls sit on a die-cut paper strip (`.mw-deck`): a white face, a 1px album ring and a thicker lower lip, held by a short washi tape. Play is a cushion sticker in Album Vibrant (`.mw-deck-play`): a white paper edge and a darker lip. It keeps its size (64 px on phones, 56 px on desktop) and the `kitty-play-pulse`. The docked desktop panel has the same strip.

**Now Playing without a song:** the same layout with the same heights, so nothing moves when the first song starts. A plain pink record sleeps in the paper box with the arm parked, Snoopy waits at the start of the road, and the five controls and Lyrics rest at 40%. The words are "Nothing playing yet" and "Pick a song and the record wakes up". On a low computer screen (under 900 px) the record box gets lower, as on phones, so the controls and one row of the queue stay on the screen.

**Playlists tab (round 4):** the header with its tape stays, and the count sits under the title. The filter is a white paper pill with a magnifier (`.mw-paper-field`). "New" is a cushion sticker pill, the same shape and height as the header search (PR-9). The list ends with the moon Snoopy and a washi tape note.

**Create and Edit Playlist (round 4):** a tilted sticker beside the name shows its first letter (Edit shows the playlist cover). The name is large; Public is a pill switch (`.mw-switch`, a real checkbox); the description is ruled paper (`.mw-ruled`) with a count to 300. Cancel and Save are pills; Save is a cushion sticker.

**Desktop Home, Recently Played (round 4):** one paper panel with thin lines (`.mw-panel-rows`), as in the Queue. Each row has a small tilted sticker cover (`.mw-mini-sticker`), the title and artist, when it played (from `xl`) and its length. Phones keep their song rows.

**The other screens (round 4b):** Frequencies, Mix, Vibes, Liked Songs, Recent Plays, Search and the detail pages use the same parts.
- **Titles** sit on washi tape (`SectionHeader tape`), most with a small Snoopy. The Daily Birthday Mix title has no tape (PR-keep).
- **Lists** (`.mw-song-rows`): each cover is a small tilted sticker, drawn inside the size of the plain cover (52 px on phones, 48 px on desktop). On phones the rows lie on the page, without a box. On desktop they lie in one paper panel with thin lines (`.mw-song-panel`, `.mw-song-lines`). Artists and playlists in two columns are single paper notes (`.mw-paper-cards`).
- **Listening Profile:** three white paper notes (`.mw-paper-note`), each held by a strip of tape. The time-range buttons above them stay as they were.
- **Vibes:** the genre covers are cushion stickers, as the playlists on Home.
- **Range buttons in Mix and Vibes** (`SegmentedControl`): a white paper strip (`.mw-seg`), with the picked range as a small sticker (`.mw-seg-pill`).
- **Desktop detail pages:** the cover is a photo print, a little crooked (`.mw-photo-print`).
- **Desktop sidebar:** the open page is a die-cut sticker with a white edge and a lower lip. The top card has a strip of tape.
- **1024 to 1279 px:** the middle column is about 320 px wide, so buttons go under the title, detail headers stack, and rows hide their number.

**Signature: the vinyl (`VinylRecord`, `SoundWaves`):**
- The record spins (10 s a turn) only while a song plays, the sheet is open and the page is visible.
- It flips to Side B in 500 ms and slides into its sleeve on a track change.
- 14 EQ bars move with the music. A sleeping Snoopy appears when playback is paused.

**Signature: the like (`LikeButton`):** a star spring, four sparkles and a Snoopy pop (850 ms), plus a short confetti burst.

**Motion tokens:**
- Durations: `--motion-fast` 120 ms, `--motion-base` 180 ms, `--motion-slow` 240 ms, `--motion-burst` 400 ms.
- Easings: `--ease-out` `cubic-bezier(0.2, 0.8, 0.2, 1)`, `--ease-sheet` `cubic-bezier(0.32, 0.72, 0, 1)`.
- Springs in `src/lib/motion/presets.ts`:
  - `snappy` (0.22 s, bounce 0.12): pills and toggles;
  - `sheet` (0.38 s, 0.06): sheets;
  - `playful` (0.5 s, 0.28): stickers and likes;
  - `entrance` (0.6 s, 0.2).
- Tweens: `exitTween`, `popoverIn`/`popoverOut` and `reducedFade`; `stagger` is 40 ms each, at most 8 items.

## Do's and Don'ts

### Do:
- **Do** take every color from `var(--color-*)`, so the screen follows the album.
- **Do** use Fredoka for all text, at the token sizes (`--text-caption` to `--text-display`).
- **Do** give every phone control a touch area of at least 44×44 px.
- **Do** animate only `transform` and `opacity`, with the presets in `src/lib/motion/presets.ts` and the motion tokens.
- **Do** give every animation a reduced-motion path: no movement, or a short opacity fade.
- **Do** pause continuous motion while the page is hidden or the panel is closed.
- **Do** use the z-index tokens for layers.
- **Do** extend the existing press states (`.mw-btn`, `.mw-card`, `.kitty-pill-bounce`) instead of replacing them.

### Don't:
- **Don't** animate `height`, `width`, `top`, `left`, `filter`, `box-shadow` or `backdrop-filter`.
- **Don't** run a loop, a timer or `requestAnimationFrame` while nothing is happening.
- **Don't** set CSS variables on `html` or `body` during an animation (8b finding: it restyles the whole page).
- **Don't** put a view transition on tab switches (Phase 6 decision; tabs use a CSS fade). Card-to-detail morphs keep theirs.
- **Don't** change the existing CSS animations (vinyl spin, flip and sleeve; SoundWaves; the lyrics wipe; LikeButton; `.mw-card` and `.mw-row`; HelloKittyCursor) unless a phase says so (rule 4).
- **Don't** change desktop layouts unless a task says so (rule 3).
- **Don't** use the unused pastel tokens or the unloaded fonts.
- **Don't** apply a new look without Vipin's typed approval. Propose it first.
