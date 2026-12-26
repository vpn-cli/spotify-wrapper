#!/usr/bin/env bash
# punkrose in the real Safari, put on the Home Screen by our own guide, and then used from its icon.
source "$(dirname "${BASH_SOURCE[0]}")/finger.sh"
xcrun simctl status_bar "$PHONE" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 || true
export EYE="${RUNNER_TEMP:-/tmp}/eye"
xcrun swiftc -O "$here/eye.swift" -o "$EYE"
nohup python3 "$here/eye.py" > "$OUT/eye.log" 2>&1 &
echo "      the eye sees Settings: $(curl -s --retry 20 --retry-delay 1 --retry-connrefused -m 150 "http://127.0.0.1:3220/where?text=Settings" || true)"
calm
# On a busy Mac the first start of Safari can take minutes. The tester gives up earlier, so the page is open before it starts.
for _ in $(seq 20); do
  xcrun simctl openurl "$PHONE" "$APP/?season=off" || true
  curl -s -m 100 "http://127.0.0.1:3220/where?text=Continue%20Listening" | grep -q '%' && { echo "good  Safari shows punkrose"; break; }
  sleep 10
done
finger install SITE="$APP/?season=off"
picture installed 3
finger use
echo "What the eye did read:"; tail -40 "$OUT/eye.log" | cut -c1-400
