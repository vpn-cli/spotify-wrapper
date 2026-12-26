#!/usr/bin/env bash
# The finger on Apple's simulator: the open source tester Maestro (maestro.dev). Loaded with `source`.
# It needs PHONE and OUT. When a flow stops, it shows what a finger could have tapped.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=300000 # milliseconds: a busy Mac on GitHub is slow
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/../widget-lab/punkrose.sh"
picture() { sleep "${2:-2}"; xcrun simctl io "$PHONE" screenshot "$OUT/$1.png" 2> /dev/null || true; }
# After its start the iPhone has much to do. Then pages and the tester run out of time, so wait for a calm Mac.
calm() {
  for _ in $(seq 40); do
    load=$(sysctl -n vm.loadavg | awk '{ print int($2) }'); [ "$load" -lt 6 ] && break; sleep 6
  done
  echo "      the load of the Mac: $(sysctl -n vm.loadavg), $(sysctl -n vm.swapusage)"
  ps -Aro %cpu,rss,comm | head -9 | sed 's/^/        /' || true
}
bad() { faults=$((faults + 1)); echo "BAD   $1"; }
# finger <flow> [NAME=value]...
finger() {
  flow=$1; shift; words=(); for pair in "$@"; do words+=(-e "$pair"); done
  log="$OUT/$flow${NAME:+-$NAME}.log"
  if maestro --device "$PHONE" test --test-output-dir "$OUT/$flow${NAME:+-$NAME}" "${words[@]}" "$here/$flow.yaml" > "$log" 2>&1; then echo "good  finger: $flow $*"
  else
    bad "finger: $flow $*"; grep -vE "^\s+at |^$" "$log" | tail -25
    picture "bad-$faults-$flow" 0
    maestro --device "$PHONE" hierarchy > "$OUT/bad-$faults-$flow.json" 2>&1 || true
    python3 "$here/names.py" "$OUT/bad-$faults-$flow.json" || true
  fi
}
