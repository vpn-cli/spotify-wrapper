#!/usr/bin/env bash
# Signs the file that GitHub built, on the computer that has the key:
#   PUNKROSE_KEY=<key file> PUNKROSE_KEY_PASSWORD_FILE=<file with its password> android/sign.sh <unsigned.apk> <apksigner.jar> <signed.apk>
# Android installs a new version over the old one only when both have the same key. So: never lose it, and never put
# it in this repository, which everybody can read. The site names its fingerprint in public/.well-known/assetlinks.json.
set -euo pipefail
java -jar "$2" sign --ks "$PUNKROSE_KEY" --ks-pass "file:$PUNKROSE_KEY_PASSWORD_FILE" --out "$3" "$1"
rm -f "$3.idsig"
java -jar "$2" verify --print-certs "$3" | grep "SHA-256 digest"
