#!/usr/bin/env bash
# Builds punkrose for Android with the tools of the Android SDK only: no Gradle, no libraries.
#   android/build.sh <output.apk> [site]
# The file is signed with a key that is thrown away: good for the emulator, not for a phone. With UNSIGNED=1 it has
# no signature. android/sign.sh signs that one with the real key, which is never on GitHub.
set -euo pipefail
cd "$(dirname "$0")"
OUT=$(realpath -m "${OLDPWD}/$1"); SITE=${2:-https://punkrose.vercel.app}
API=36; TOOLS="$ANDROID_HOME/build-tools/36.0.0"; JAR="$ANDROID_HOME/platforms/android-$API/android.jar"
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK"/{gen/fm/punkrose/widget,classes,dex} "$(dirname "$OUT")"

cp -r res "$WORK/res"
cp ../public/icons/app/icon-512.png "$WORK/res/drawable-nodpi/app_icon.png"
cp ../public/icons/app/icon-maskable-512.png "$WORK/res/drawable-nodpi/app_icon_maskable.png"
node stickers.mjs | python3 -c 'import json, sys; [print(name, file) for name, file in json.load(sys.stdin).items()]' | while read -r name file; do
  cp "../public/stickers/$file" "$WORK/res/drawable-nodpi/sticker_$name.${file##*.}"
done
cp AndroidManifest.xml "$WORK/AndroidManifest.xml"
# Only the test site of the emulator has no https.
[[ $SITE == https://* ]] || sed -i 's/<application/<application android:usesCleartextTraffic="true"/' "$WORK/AndroidManifest.xml"
echo "package fm.punkrose.widget; final class Site { static final String URL = \"$SITE\"; }" > "$WORK/gen/fm/punkrose/widget/Site.java"

"$TOOLS/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
"$TOOLS/aapt2" link -I "$JAR" --manifest "$WORK/AndroidManifest.xml" --java "$WORK/gen" --custom-package fm.punkrose.widget \
  --min-sdk-version 26 --target-sdk-version $API --version-code "${VERSION_CODE:-1}" --version-name "1.${VERSION_CODE:-1}" \
  -o "$WORK/app.apk" "$WORK/res.zip"
javac -Xlint:all,-options,-serial -Werror -source 17 -target 17 -encoding UTF-8 -classpath "$JAR" -d "$WORK/classes" $(find java "$WORK/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 26 --lib "$JAR" --output "$WORK/dex" $(find "$WORK/classes" -name '*.class')
(cd "$WORK/dex" && zip -q "$WORK/app.apk" classes.dex)
"$TOOLS/zipalign" -f 4 "$WORK/app.apk" "$WORK/aligned.apk"
if [[ -n ${UNSIGNED:-} ]]; then
  cp "$WORK/aligned.apk" "$OUT"
else
  keytool -genkeypair -keystore "$WORK/key.p12" -storetype PKCS12 -storepass throwaway -alias test -keyalg RSA -keysize 3072 -validity 3650 -dname "CN=punkrose test" 2>/dev/null
  "$TOOLS/apksigner" sign --ks "$WORK/key.p12" --ks-pass pass:throwaway --out "$OUT" "$WORK/aligned.apk"
  rm -f "$OUT.idsig"
fi
"$TOOLS/aapt2" dump badging "$OUT" | grep -E "^package|^uses-permission|SdkVersion|^application-label:"
ls -l "$OUT"
