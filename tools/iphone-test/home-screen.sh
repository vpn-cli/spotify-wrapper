#!/usr/bin/env bash
# The real punkrose-widget.js as a real widget on the Home Screen of Apple's simulator, used with a finger.
# The app Scriptable is only in the App Store, so tools/iphone-widget stands in for it. Maestro is the finger.
# It needs: PHONE, OUT, DRAWN (the notes of the widgets), punkrose in mock mode and the widget lab.
# $1 is the part to run, each on its own Mac: "home-screen" (the three sizes), "home-network" (the round arrow)
# or "home-buttons" (back, pause, play and next).
source "$(dirname "${BASH_SOURCE[0]}")/finger.sh"
part=$1
last() { jq -cs --arg f "$1" 'map(select(.family == $f and (.isPreview | not))) | last // {}' "$DRAWN" 2> /dev/null || echo "{}"; }
# drawn <family> <song> <seconds> <what this proves>
drawn() {
  for _ in $(seq "$3"); do last "$1" | grep -qF "$2" && break; sleep 1; done
  note=$(last "$1")
  if grep -qF "$2" <<< "$note" && [ "$(jq -r .fault <<< "$note")" = "" ]; then echo "good  $4 ($(jq -r '"\(.seconds) s, \(.megabytes) MB"' <<< "$note"))"; else bad "$4: $note"; fi
}

# Where the buttons are on the screen of an iPhone 17 Pro, for the widget at the top: its corner is at 26 x 90 points.
SMALL_ROSE="40%,26%" BACK="54%,23%" NEXT="79%,23%" ARROW="74%,23%"
refresh() { finger press-button BUTTON="Look for the song again" POINT="$ARROW"; }
# press <button> <point> <family> <words> <what this proves>: one tap, one call to punkrose, and the widget shows the outcome.
taps() { grep -o "a widget sends the tap .*" "$OUT/lab.log" | sort -u | wc -l; } # a tap that is sent again keeps its number
press() {
  before=$(taps); : > "$DRAWN"
  finger press-button BUTTON="$1" POINT="$2"
  drawn "$3" "$4" 45 "$5"
  sent=$(($(taps) - before)); [ "$sent" = 1 ] && echo "good  one tap on $1 is one call" || bad "one tap on $1 sent $sent calls"
}

# The song that punkrose plays now, asked without the network of the phone.
on_server() { curl -s -m 60 -H "Authorization: Bearer $key" "$APP/api/widget/feed" | jq -r '.song.title // ""'; }
# The three invented songs of punkrose, in their order.
after_song() { case $1 in "Lantern Walk") echo "Rain on the Glass" ;; "Rain on the Glass") echo "Two Stops Past Home" ;; *) echo "Lantern Walk" ;; esac; }
# follows <flow> <what this proves>: after a tap on Next, the medium widget shows the song that punkrose really plays.
follows() {
  before=$(taps); old=$(on_server); : > "$DRAWN"
  finger "$1" BUTTON=Next POINT="$NEXT"
  for _ in $(seq 45); do [ "$(taps)" -gt "$before" ] && last medium | grep -qF "$(on_server)" && break; sleep 1; done
  sleep 4 # a late answer of an older tap must not bring an older song back
  sent=$(($(taps) - before)); note=$(last medium); now=$(on_server)
  [ "$sent" = 1 ] && [ "$now" != "$(after_song "$old")" ] && bad "$2: one tap went from $old to $now, and not to $(after_song "$old")"
  # punkrose has three invented songs here, so three taps end at the same one.
  if [ "$sent" -gt 0 ] && { [ "$now" != "$old" ] || [ $((sent % 3)) = 0 ]; } && grep -qF "$now" <<< "$note" && ! grep -qF "try again" <<< "$note"; then echo "good  $2 (calls: $sent)"; else bad "$2: punkrose plays $now, before $old, calls $sent: $note"; fi
}

: > "$DRAWN"
network good
[ "$part" = home-buttons ] && export LASTS=7200000 # the Mac is slow, and the song must not end before the test
song "Paper Boats"
key=$(new_key)
song "Paper Boats" # with a widget, the server keeps it
bash "$here/../iphone-widget/build.sh" "$PHONE" "$key" "$LAB/app" || { bad "the copy of Scriptable did not build"; return 1 2> /dev/null || exit 1; }

nohup python3 "$here/eye.py" > "$OUT/eye.log" 2>&1 & # it sees which size the widget gallery shows
calm
if [ "$part" = home-screen ]; then
  finger menu
  for NAME in small medium large; do
    finger add-widget NAME="$NAME"
    drawn "$NAME" "Paper Boats" 40 "the $NAME widget shows the song of punkrose"
    picture "home-$NAME" 4
  done
elif [ "$part" = home-buttons ]; then
  curl -s -m 60 -o /dev/null "$APP/api/widget/login" # in mock mode this allows the buttons without Spotify
  curl -s -m 60 -H "Authorization: Bearer $key" "$APP/api/widget/feed" | grep -q '"buttons":"on"' || bad "punkrose does not offer the buttons"
  finger add-widget NAME=small
  drawn small "Paper Boats" 40 "the small widget shows the song of punkrose"
  press Pause "$SMALL_ROSE" small "Heard at" "the small widget pauses the music"
  press Play "$SMALL_ROSE" small "Lake Day" "the small widget plays it again"
  picture buttons-small 4
  finger add-widget NAME=medium
  drawn medium "Paper Boats" 40 "the medium widget shows the same song"
  press Next "$NEXT" medium "Rain on the Glass" "next brings the next song"
  picture buttons-next 4
  press Back "$BACK" medium "Lantern Walk" "back brings the song before it"
  network cut
  press Next "$NEXT" medium "try again" "no network: the widget says so"
  drawn medium "Lantern Walk" 5 "no network: the song stays"
  picture buttons-no-network 1
  network good
  press Next "$NEXT" medium "Rain on the Glass" "the network is back: next works again"
  network weak
  follows press-button "a weak network: next needs 4 seconds, and it works"
  [ "$sent" = 1 ] || bad "one tap on a weak network sent $sent calls"
  network lost
  follows press-button "the answer to a tap is lost: the widget still shows the new song"
  [ "$sent" = 1 ] || bad "a lost answer: one tap sent $sent calls, so a song was skipped"
  picture buttons-lost-answer 1
  network hotel
  press Next "$NEXT" medium "try again" "the login page of a hotel: the widget says so"
  network good
  follows press-fast "four quick taps: the widget ends with the song that plays"
  picture buttons-quick-taps 1
else
  finger add-widget NAME=large
  drawn large "Paper Boats" 40 "the large widget shows the song of punkrose"
  song "Tin Can Telephone" "#1f7f88"
  refresh
  drawn large "Tin Can Telephone" 40 "the round arrow brings the next song"
  picture home-next-song 4
  network drip
  song "Never Arrives"
  : > "$DRAWN"
  refresh
  drawn large "Tin Can Telephone" 45 "a network that only drips: the last song stays"
  network cut
  : > "$DRAWN"
  refresh
  drawn large "Tin Can Telephone" 45 "no answer at all: the last song stays"
  picture home-no-network 4
  for look in "hotel the login page of a hotel" "broken an answer that breaks off"; do
    network "${look%% *}"
    : > "$DRAWN"
    refresh
    drawn large "Tin Can Telephone" 45 "${look#* }: the last song stays"
  done
  network good
  song "Back Again" "#7d5fb8"
  refresh
  drawn large "Back Again" 40 "the network is back: the new song is there"
  xcrun simctl ui "$PHONE" appearance dark || true
  picture home-dark 6
  xcrun simctl ui "$PHONE" appearance light || true
fi
echo "What the script costs in a real widget:"; jq -r '"  \(.family) \(.width)x\(.height): \(.seconds) s, \(.megabytes) MB"' "$DRAWN" | sort | uniq -c | sort -rn | head -12
