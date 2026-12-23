#!/usr/bin/env bash
# After the picture tests on GitHub. Two results are possible:
# - A picture differs from the saved one: the look changed. That is a question, not a broken app, so this
#   gives a notice and the job stays green.
# - A test failed without a different picture: something is broken, so the job fails.
# Usage: pictures-result.sh <test-results folder>
set -euo pipefail
results="${1:-test-results}"
changed=()
broken=()
for dir in "$results"/*/; do
  [ -d "$dir" ] || continue
  # Playwright keeps a folder only for a failed test. A different picture leaves "<name>-diff.png",
  # or only "<name>-actual.png" when its size changed or no picture was saved before.
  if compgen -G "$dir*-actual.png" > /dev/null; then changed+=("$(basename "$dir")"); else broken+=("$(basename "$dir")"); fi
done

if [ ${#broken[@]} -gt 0 ] || [ ${#changed[@]} -eq 0 ]; then
  echo "::error title=Picture tests are broken::These tests failed before they could compare a picture: ${broken[*]:-no result was found}"
  exit 1
fi

echo "::warning title=The look changed (${#changed[@]} pictures). Is this OK?::Open the file \"pictures\" of this run: it holds the old picture, the new one and the difference."
{
  echo "## The look changed: ${#changed[@]} pictures"
  echo "The app is not broken. Compare the old and new pictures in the file **pictures** below."
  printf -- '- %s\n' "${changed[@]}"
} >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
