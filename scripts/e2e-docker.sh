#!/usr/bin/env bash
# Runs Playwright in Playwright's official Linux image (8c.4 decision: the gate, the pre-push hook and CI).
# Usage: scripts/e2e-docker.sh [playwright test arguments]
#   E2E_OUT  results folder (default: test-results/docker). Updated Linux baselines are copied back into e2e/.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if ! docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
  echo "e2e-docker: Docker isn't running. Start Docker Desktop and try again." >&2
  exit 1
fi

# The image version follows @playwright/test in package-lock.json, so no Windows node_modules is needed.
PW_VERSION="$(node -p "require('./package-lock.json').packages['node_modules/@playwright/test'].version")"
IMAGE="mcr.microsoft.com/playwright:v${PW_VERSION}-noble"

OUT="${E2E_OUT:-$ROOT/test-results/docker}"
rm -rf "$OUT"
mkdir -p "$OUT"

# Tracked files plus new files that git doesn't ignore: never .env.local, node_modules or .next*.
git ls-files -co --exclude-standard -z > "$OUT/files.txt"

host_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

# Detached with a name: if the log stream from Docker Desktop drops, the run goes on and `docker wait`
# still returns its real exit code.
NAME="spotify-wrapper-e2e"
docker rm -f "$NAME" >/dev/null 2>&1 || true
MSYS_NO_PATHCONV=1 docker run -d --name "$NAME" --init --ipc=host \
  -v "$(host_path "$ROOT"):/src:ro" \
  -v spotify-wrapper-e2e:/work \
  -v "$(host_path "$OUT"):/out" \
  -e PW_IMAGE_VERSION="$PW_VERSION" \
  "$IMAGE" bash /src/e2e/docker/container-run.sh "$@" >/dev/null
docker logs -f "$NAME" || true
CODE="$(docker wait "$NAME")"
docker rm "$NAME" >/dev/null

if [ -d "$OUT/snapshots/e2e" ]; then
  cp -R "$OUT/snapshots/e2e/." "$ROOT/e2e/"
  echo "e2e-docker: Linux baselines copied into e2e/"
fi

exit "$CODE"
