#!/usr/bin/env bash
# The way of a song from punkrose to the widget on an iPhone, on a good, a weak and a lost network.
# It needs punkrose in mock mode (APP, port 3000), the widget lab with REPORT (LAB, port 3210), and two functions:
#   open_page <address>   shows a page on the phone
#   picture <name>        takes a picture of its screen
# tools/widget-lab/on-iphone.sh is loaded with `source` by .github/workflows/iphone.yml.
APP=${APP:-http://127.0.0.1:3000} LAB=${LAB:-http://127.0.0.1:3210}
faults=0
song() { curl -s -m 60 -o /dev/null -X POST "$APP/api/widget/song" -H 'Content-Type: application/json' -d "{\"id\":\"abc\",\"title\":\"$1\",\"artist\":\"Lake Day\",\"cover\":null,\"colour\":\"${2:-#f585b1}\",\"durationMs\":240000,\"positionMs\":5000,\"isPlaying\":true}"; }
network() { curl -s -m 20 -X POST "$LAB/network" -d "$1"; echo; }
# Both widgets on the Home Screen, the wide one and the small one.
shows() { [ "$(grep -oF "$1" "$REPORT" 2>/dev/null | wc -l)" -ge 2 ]; }
# seen <song> <seconds> <what this proves>
seen() {
  for _ in $(seq "$2"); do shows "$1" && break; sleep 1; done
  if shows "$1"; then echo "good  $3"; else faults=$((faults + 1)); echo "BAD   $3: the widget shows $(cut -c1-300 "$REPORT" 2>/dev/null)"; fi
}

rm -f "$REPORT"
network good
song "Paper Boats"
key=$(curl -s -m 60 -X POST "$APP/api/widget/key" | sed -E 's/.*"key":"([^"]+)".*/\1/')
song "Paper Boats" # with a widget, the server keeps it
open_page "$LAB/?home&only&report#key=$key"
seen "Paper Boats" 120 "the song of punkrose is on the iPhone"
picture 1-good-network
song "Tin Can Telephone" "#1f7f88"
seen "Tin Can Telephone" 60 "the next song comes too"
network weak
song "Umbrella Weather" "#7d5fb8"
seen "Umbrella Weather" 90 "a weak network: the song needs 4 seconds, and it comes"
picture 2-weak-network
network drip
song "Never Arrives"
rm -f "$REPORT"
seen "Umbrella Weather" 90 "a network that only drips: the widget stops waiting and keeps the last song"
network cut
rm -f "$REPORT"
seen "Umbrella Weather" 90 "no answer at all: the last song stays"
picture 3-no-network
sleep 60 # a long tunnel: many looks without an answer
network good
song "Back Again" "#1f7f88"
seen "Back Again" 60 "the network is back: the new song is there"
picture 4-network-is-back
