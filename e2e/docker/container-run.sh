#!/usr/bin/env bash
# Runs inside Playwright's Linux image (8c.4: all Playwright runs use it). Called by scripts/e2e-docker.sh.
#   /src  the repo, read-only
#   /work a Docker volume: the Linux node_modules and .next-e2e stay here between runs
#   /out  results; files.txt lists the repo files to copy (git ls-files: no .env.local, node_modules or .next*)
# Arguments go to `playwright test`.
set -euo pipefail

APP=/work/app
mkdir -p "$APP"

# A fresh copy of the source each run. The Linux packages and the dev build cache stay.
find "$APP" -mindepth 1 -maxdepth 1 ! -name node_modules ! -name .next-e2e -exec rm -rf {} +
tar -C /src --null --files-from=/out/files.txt --ignore-failed-read -cf - 2>/dev/null | tar -C "$APP" -xf -

# Mock mode only: no env file with secrets may reach the container.
if find "$APP" -maxdepth 1 -name '.env*' ! -name .env.example | grep -q .; then
  echo "e2e-docker: an .env file reached the container; stopping" >&2
  exit 1
fi

cd "$APP"

# Linux packages, installed again only when the lock file changes. --ignore-scripts skips the root
# `prepare` script (there is no .git here); `npm rebuild` still runs the install scripts of the dependencies.
LOCK_HASH="$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ "$(cat node_modules/.e2e-lock-hash 2>/dev/null || true)" != "$LOCK_HASH" ]; then
  echo "e2e-docker: npm ci (package-lock.json changed)"
  npm ci --ignore-scripts --no-audit --no-fund
  npm rebuild
  echo "$LOCK_HASH" > node_modules/.e2e-lock-hash
fi

# The image and the installed @playwright/test must be the same version.
INSTALLED="$(node -p "require('@playwright/test/package.json').version")"
if [ "$INSTALLED" != "$PW_IMAGE_VERSION" ]; then
  echo "e2e-docker: @playwright/test $INSTALLED does not match the image ($PW_IMAGE_VERSION)" >&2
  exit 1
fi

export SPOTIFY_LIVE=0
export PLAYWRIGHT_HTML_OUTPUT_DIR=/out/playwright-report

set +e
npx playwright test --output=/out/test-results "$@"
CODE=$?
set -e

# With --update-snapshots, hand the Linux baselines back to the host (scripts/e2e-docker.sh copies them into e2e/).
for arg in "$@"; do
  case "$arg" in
    -u|--update-snapshots|--update-snapshots=*)
      find e2e -path '*-snapshots/*-linux.png' -print0 | tar --null -T - -cf - | tar -C /out -xf - --one-top-level=snapshots
      break
      ;;
  esac
done

exit "$CODE"
