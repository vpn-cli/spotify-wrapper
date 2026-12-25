# Spotify Studio (`spotify-wrapper`)

A standalone Next.js App Router wrapper for the **Spotify Web API** and **Spotify Web Playback SDK**, featuring PKCE OAuth, a rate-limited & cached server proxy, automatic device recovery, synced LRCLIB lyrics, dynamic album-art palettes, and a clean player UI ready to extend with new features.

## Architecture

- **`src/app/api/spotify/*`**: PKCE OAuth (`login`, `callback`, `session`, `logout`), diagnostics, and `proxy/[...path]` with in-flight GET coalescing, circuit-breaker locks, a 10 s limit for each request, and optional Upstash Redis caching. Requests from other websites are refused (`src/lib/server/sameOrigin.ts`).
- **`src/app/api/memories/*`**: The listener's memories in Neon Postgres. `/api/memories/export` downloads them as a file, and `POST /api/memories/import` takes the same file back.
- **`src/lib/spotifyClient.ts`**: Client-side `proxyFetch` with single-flight token refresh on `401`, concurrency-limited `p-queue` throttling on `429`, `404` playback device recovery, and `403 PREMIUM_REQUIRED` detection.
- **`src/providers/SpotifyPlayerProvider.tsx`**: Singleton Web Playback SDK lifecycle, tab visibility health check, and `account_error` handling.
- **`src/hooks/*` & `src/store/*`**: TanStack Query hooks (`useSpotify`, `useAccountTier`, `usePlaylists`, `usePlaylist`, `useAlbum`, `useArtist`, `useLikedTracks`, `useSearch`) and Zustand stores (`spotifyStore`, `spotifyLockStore`).
- **`src/components/music/*`**: Modular player UI (`SpotifyPlayerUI`, `NowPlayingPanel`, `LyricsView`, `QueueModal`, `PaletteBackground`, `WidgetPlayer`).
- **`src/components/music/playback/queueOrder.ts`**: The queue that the app shows decides which song plays next, and Spotify follows it.
- **`src/components/music/hooks/navigationMemory.ts`**: The address names the screen (`/?screen=mix`, `/?playlist=<id>`), and a refresh keeps it.
- **`public/sw.js` & `public/offline.html`**: The page that shows with no internet. No part of the app itself is saved.

## Getting Started

1. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
2. Set `NEXT_PUBLIC_SPOTIFY_CLIENT_ID` in `.env.local` (and `SPOTIFY_LIVE=1` to use live Spotify instead of local mock mode).
3. In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), add these Redirect URIs:
   - Local dev: `http://127.0.0.1:3000/api/spotify/callback` *(use `127.0.0.1`, not `localhost`)*
   - Production: `https://<your-domain>/api/spotify/callback`
4. Install and run:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://127.0.0.1:3000`.
5. Optional: for memories and saved lyrics, set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to a Neon Postgres database, then make its tables:
   ```bash
   npm run db:migrate
   ```

## Scripts

```bash
npm run dev        # Start local dev server
npm run build      # Production Next.js build
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm test           # Vitest suite
npm run db:generate  # After a change in src/db/schema.ts: write the next file in drizzle/
npm run db:migrate   # Run the files in drizzle/ on the database in .env.local
bash scripts/e2e-docker.sh  # Playwright tests and picture checks, in Playwright's Linux image
```
