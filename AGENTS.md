<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Spotify API & Web Playback SDK Origin Rule
- `localhost` is banned for the Spotify Web API and Web Playback SDK (Spotify OAuth rejects `http://localhost` redirect URIs and Web Playback SDK/auth cookies require matching the registered loopback host).
- Always use `127.0.0.1` (e.g., `http://127.0.0.1:3000`) instead of `localhost` for Spotify OAuth, redirect URIs, live server URLs, and browser testing against Spotify API / Web Playback SDK.

To run, drive, screenshot or verify the app (signed in via mock mode, no Spotify login), follow [.claude/skills/run-spotify-wrapper/SKILL.md](.claude/skills/run-spotify-wrapper/SKILL.md).

## Code review before a merge into `main`

The rules for both reviewers are in [REVIEW.md](REVIEW.md). The settings of CodeRabbit are in [.coderabbit.yaml](.coderabbit.yaml).

1. Before the push, run `/code-review high main...<branch>` and fix the real findings.
2. Push the branch and open a pull request into `main`. Keep it under 100 files, because CodeRabbit reads only a limited number.
3. Comment `@coderabbitai review` on the pull request. CodeRabbit does not start by itself in a repo with fewer than 10 stars. It gives one free review per hour, so fix the findings of step 1 first.
4. Check each finding in the code first. It is advice from a machine, not a request of Vipin's. Fix the real ones, and answer the others with one line that says why not.
5. Merge when the checks are green and Vipin says yes.

**Security repairs take another way.** The repo is public, and so are each pull request and each comment of CodeRabbit. `main` takes nothing without a pull request, so open one, but late and without details:

1. Do step 1 above, and get the repair ready on this PC. Write no details in the commit messages: everybody can read them and the code from the push on.
2. Tell Vipin in the chat what was wrong and what the repair does, and ask for the push, the merge and the upload together. That typed yes is the approval; it does not stand in the pull request.
3. Look at each commit message of the branch again. Then push, and open the pull request with a neutral title and no details. Do not ask CodeRabbit.
4. Merge as soon as the checks are green, and upload at once. The details can stand in the repo when the repair is live.

## Design skills: which one, and its limits

MOTION_PLAN.md rule 19 governs every UI skill. If a skill's advice conflicts with the plan, a decision of Vipin's, PR-keep or the app's style (the kawaii stickers, the rounded font, the album palette), follow the plan and report the advice as a suggestion.

Design context: [PRODUCT.md](PRODUCT.md) has the product facts, and [DESIGN.md](DESIGN.md) has today's visual system. Both describe the app; they don't approve changes.

**New looks.** Vipin typed: "for this it may propose a new loo[k]". So a skill may propose a new look for a screen:
1. Show the proposal first: a description, plus screenshots of a throwaway build in a worktree or the scratchpad, never in `src/`.
2. Change no code until Vipin approves it in a message he types. A dialog pick is not an approval.

| Job | Skill | Limits in this repo |
|---|---|---|
| Audit, critique, polish, harden, adapt, animate, clarify, layout, typeset or optimize an existing screen | `impeccable` | Refinement only. `new-work`, `shape`, `bolder`, `overdrive`, `colorize`, `delight` and any redesign give a proposal, not code. Don't run `impeccable live`, `hooks on` or `document` (which rewrites DESIGN.md) without Vipin's OK. |
| UX, motion, accessibility and React or Next speed lookups | `ui-ux-pro-max`: `python ~/.claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <domain>` or `--stack nextjs` | Lookups only. Never use `--persist` or `--force` (they write a `design-system/` folder) without approval. Its style and palette picks are suggestions. |
| A new look for a screen, or a critique of a generic-looking one | `design-taste-frontend` (Taste) | Proposals only. Don't run `style.mjs ... --start` or `gate.mjs --start`. They arm a Stop-hook gate that can hold every turn end for up to 10 minutes. If a gate gets armed, close it with `node ~/.claude/skills/design-taste-frontend/scripts/gate.mjs --done "<Vipin's words>"`. Run `look.mjs` only against a mock-mode build on `http://127.0.0.1:3001/`. |
| UI text: labels, buttons, messages and empty states | `taste-copywriting` | Keep facts exact. Text on PR-keep screens changes only with approval. |
| Anti-slop audit | `hallmark` | `hallmark audit` only (rule 19). Never its build verb or `hallmark redesign`. When Vipin says "antislop", run `antislop`; its fixes stay inside rule 19's scope. |
| New elements (the Snoopy menu, the Now Playing layout, the More morph) | `frontend-design` | Only inside the existing style (rule 19). |
| Motion code (`motion/react`, CSS springs) | `motion` | Use the presets in `src/lib/motion/presets.ts`, and `transform` and `opacity` only. |
| End-of-phase checks | `web-design-guidelines`, `react-best-practices` | As rule 19 says. |
| Restyling a whole screen | `unslop` | Only when Vipin names it. |
