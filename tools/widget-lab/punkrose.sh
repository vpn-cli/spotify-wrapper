#!/usr/bin/env bash
# The other side of the widget tests: a song, a key and the network. Loaded with `source`.
# It needs punkrose in mock mode (APP, port 3000) and the widget lab with REPORT (LAB, port 3210).
APP=${APP:-http://127.0.0.1:3000} LAB=${LAB:-http://127.0.0.1:3210}
faults=0
song() { curl -s -m 60 -o /dev/null -X POST "$APP/api/widget/song" -H 'Content-Type: application/json' -d "{\"id\":\"abc\",\"title\":\"$1\",\"artist\":\"Lake Day\",\"cover\":null,\"colour\":\"${2:-#f585b1}\",\"durationMs\":${LASTS:-240000},\"positionMs\":5000,\"isPlaying\":true}"; }
network() { curl -s -m 20 -X POST "$LAB/network" -d "$1"; echo; }
new_key() { curl -s -m 60 -X POST "$APP/api/widget/key" | sed -E 's/.*"key":"([^"]+)".*/\1/'; }
