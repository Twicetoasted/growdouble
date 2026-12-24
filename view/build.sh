#!/usr/bin/env bash
# Builds GD View, the small app that opens GrowDouble running on another phone. No Gradle, no downloads.
# Needs Java 11 or later and an Android SDK (ANDROID_HOME) with a platform (34 or later) and build-tools.
# Signs with KEYSTORE, KEYSTORE_PASS and KEY_ALIAS if they are set, otherwise with a test key made on the spot.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD; APP=$(dirname "$HERE"); B=$HERE/build; OUT=${OUT:-$APP/dist}
SDK=${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK folder}
newest() { ls -d $1 2>/dev/null | sort -V | tail -1; }
TOOLS=$(newest "$SDK/build-tools/*")
JAR=${ANDROID_JAR:-$SDK/platforms/android-34/android.jar}; [ -f "$JAR" ] || JAR=$(newest "$SDK/platforms/android-*/android.jar")
NAME=$(python3 -c "import json;print(json.load(open('$HERE/version.json'))['version'])"); CODE=$(python3 -c "a,b='$NAME'.split('.');print(int(a)*100+int(b))")
rm -rf "$B"; mkdir -p "$B/gen" "$B/classes" "$B/apk" "$OUT"
"$TOOLS/aapt2" compile --dir res -o "$B/res.zip"
"$TOOLS/aapt2" link -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$CODE" --version-name "$NAME" --java "$B/gen" -o "$B/all.apk" "$B/res.zip"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$B/classes" $(find java "$B/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 24 --lib "$JAR" --output "$B/apk" $(find "$B/classes" -name '*.class')
(cd "$B/apk" && zip -qr -X "$B/all.apk" .)
"$TOOLS/zipalign" -f -p 4 "$B/all.apk" "$B/aligned.apk"
if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE=$APP/android/test.keystore KEYSTORE_PASS=android KEY_ALIAS=test
  [ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android -alias test \
    -dname "CN=GrowDouble test build" -keyalg RSA -keysize 2048 -validity 10000
fi
export KEYSTORE_PASS
"$TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --ks-key-alias "$KEY_ALIAS" --out "$OUT/gd-view-$NAME.apk" "$B/aligned.apk"
"$TOOLS/apksigner" verify "$OUT/gd-view-$NAME.apk"
echo "Built $OUT/gd-view-$NAME.apk"
