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
# The star must really save the song. When the Mac is stuck, it holds the finger down for up to a minute, and an iPhone
# does not take that for a tap. So a tap counts only at normal speed (4 to 9 seconds with everything around it).
saves() { grep -c 'Mock served: me/library$' "$OUT/app.log" || true; }
star="no tap on the star at normal speed in 4 tries"
for NAME in 1 2 3 4; do
  calm; before=$(saves); finger star
  for _ in $(seq 15); do [ "$(saves)" -gt "$before" ] && break; sleep 1; done
  took=$(find "$OUT/star-$NAME" -name commands.json -exec cat {} + | jq '[.[] | select(.command.tapOnPointV2Command) | .metadata.duration] | last // 0 | . / 1000 | floor' || true)
  [ "$(saves)" -gt "$before" ] && { star=""; echo "good  one tap on the star saves the song (the tap took ${took:-0} s)"; break; }
  [ "${took:-0}" -lt 15 ] && { star="the star did not save the song (the tap took ${took:-0} s)"; break; }
  echo "      the Mac held the finger down for $took s, so this tap does not count"
done
unset NAME
[ -z "$star" ] || bad "$star"
echo "What the eye did read:"; tail -40 "$OUT/eye.log" | cut -c1-400
