#!/usr/bin/env bash
# punkrose in the real Safari, put on the Home Screen by our own guide, and then used from its icon.
source "$(dirname "${BASH_SOURCE[0]}")/finger.sh"
xcrun simctl status_bar "$PHONE" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 || true
calm
finger install SITE="$APP/?season=off"
picture installed 3
finger use
