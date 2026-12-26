#!/usr/bin/env bash
# The real punkrose-widget.js as a real widget on the Home Screen of Apple's simulator, used with a finger.
# The app Scriptable is only in the App Store, so tools/iphone-widget stands in for it. Maestro is the finger.
# It needs: PHONE, OUT, DRAWN (the notes of the widgets), punkrose in mock mode and the widget lab.
# $1 is the half to run, each on its own Mac: "home-screen" (the three sizes) or "home-network" (the round arrow).
source "$(dirname "${BASH_SOURCE[0]}")/finger.sh"
part=$1
last() { jq -cs --arg f "$1" 'map(select(.family == $f and (.isPreview | not))) | last // {}' "$DRAWN" 2> /dev/null || echo "{}"; }
# drawn <family> <song> <seconds> <what this proves>
drawn() {
  for _ in $(seq "$3"); do last "$1" | grep -qF "$2" && break; sleep 1; done
  note=$(last "$1")
  if grep -qF "$2" <<< "$note" && [ "$(jq -r .fault <<< "$note")" = "" ]; then echo "good  $4 ($(jq -r '"\(.seconds) s, \(.megabytes) MB"' <<< "$note"))"; else bad "$4: $note"; fi
}

: > "$DRAWN"
network good
song "Paper Boats"
key=$(new_key)
song "Paper Boats" # with a widget, the server keeps it
bash "$here/../iphone-widget/build.sh" "$PHONE" "$key" "$LAB/app" || { bad "the copy of Scriptable did not build"; return 1 2> /dev/null || exit 1; }

calm
if [ "$part" = home-screen ]; then
  finger menu
  for look in "0 small" "1 medium" "2 large"; do
    read -r SWIPES NAME <<< "$look"
    finger add-widget SWIPES="$SWIPES" NAME="$NAME"
    drawn "$NAME" "Paper Boats" 40 "the $NAME widget shows the song of punkrose"
    picture "home-$NAME" 4
  done
else
  finger add-widget SWIPES=2 NAME=large
  drawn large "Paper Boats" 40 "the large widget shows the song of punkrose"
  song "Tin Can Telephone" "#1f7f88"
  finger press-refresh
  drawn large "Tin Can Telephone" 40 "the round arrow brings the next song"
  picture home-next-song 4
  network drip
  song "Never Arrives"
  : > "$DRAWN"
  finger press-refresh
  drawn large "Tin Can Telephone" 45 "a network that only drips: the last song stays"
  network cut
  : > "$DRAWN"
  finger press-refresh
  drawn large "Tin Can Telephone" 45 "no answer at all: the last song stays"
  picture home-no-network 4
  network good
  song "Back Again" "#7d5fb8"
  finger press-refresh
  drawn large "Back Again" 40 "the network is back: the new song is there"
  xcrun simctl ui "$PHONE" appearance dark || true
  picture home-dark 6
  xcrun simctl ui "$PHONE" appearance light || true
fi
echo "What the script costs in a real widget:"; jq -r '"  \(.family) \(.width)x\(.height): \(.seconds) s, \(.megabytes) MB"' "$DRAWN" | sort | uniq -c | sort -rn | head -12
