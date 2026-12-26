#!/usr/bin/env bash
# The finger on Apple's simulator: the open source tester Maestro (maestro.dev). Loaded with `source`.
# It needs PHONE and OUT. When a flow stops, it shows what a finger could have tapped.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/../widget-lab/punkrose.sh"
picture() { sleep "${2:-2}"; xcrun simctl io "$PHONE" screenshot "$OUT/$1.png" 2> /dev/null || true; }
bad() { faults=$((faults + 1)); echo "BAD   $1"; }
# finger <flow> [NAME=value]...
finger() {
  flow=$1; shift; words=(); for pair in "$@"; do words+=(-e "$pair"); done
  if maestro --device "$PHONE" test "${words[@]}" -e OUT="$OUT" "$here/$flow.yaml" > "$OUT/$flow${NAME:+-$NAME}.log" 2>&1; then echo "good  finger: $flow $*"
  else
    bad "finger: $flow $*"; tail -25 "$OUT/$flow${NAME:+-$NAME}.log"
    picture "bad-$faults-$flow" 0
    maestro --device "$PHONE" hierarchy > "$OUT/bad-$faults-$flow.json" 2>&1 || true
    python3 "$here/names.py" "$OUT/bad-$faults-$flow.json"
  fi
}
