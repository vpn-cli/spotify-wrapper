#!/usr/bin/env bash
# Builds the small copy of Scriptable with the real punkrose-widget.js in it, and puts it on the simulator.
#   tools/iphone-widget/build.sh <phone> <widget key> <address of punkrose>
# It changes only the two settings lines, as a person does: the key, and here also the address.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
sed -e "s|^const KEY = \"\";|const KEY = \"$2\";|" -e "s|^const SITE = \"[^\"]*\";|const SITE = \"$3\";|" ../../public/widget/punkrose-widget.js > build/my-script.js
[ "$(diff ../../public/widget/punkrose-widget.js build/my-script.js | grep -c '^>')" = 2 ] || { echo "The settings lines of the script changed"; exit 1; }
xcodegen generate --quiet --spec project.yml
xcodebuild -project ScriptCopy.xcodeproj -scheme ScriptCopy -configuration Debug -destination "id=$1" -derivedDataPath build/made -quiet build
xcrun simctl install "$1" build/made/Build/Products/Debug-iphonesimulator/ScriptCopy.app
