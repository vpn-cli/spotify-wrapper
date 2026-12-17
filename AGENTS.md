<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Spotify API & Web Playback SDK Origin Rule
- `localhost` is banned for the Spotify Web API and Web Playback SDK (Spotify OAuth rejects `http://localhost` redirect URIs and Web Playback SDK/auth cookies require matching the registered loopback host).
- Always use `127.0.0.1` (e.g., `http://127.0.0.1:3000`) instead of `localhost` for Spotify OAuth, redirect URIs, live server URLs, and browser testing against Spotify API / Web Playback SDK.

To run, drive, screenshot or verify the app (signed in via mock mode, no Spotify login), follow [.claude/skills/run-spotify-wrapper/SKILL.md](.claude/skills/run-spotify-wrapper/SKILL.md).
