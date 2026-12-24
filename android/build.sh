#!/usr/bin/env bash
# Builds the Android app without Gradle. Run fetch.sh first.
# Needs Java 11 or later, python3, zip, and an Android SDK (ANDROID_HOME) with a platform (34 or later), build-tools and the NDK.
# Signs with KEYSTORE, KEYSTORE_PASS and KEY_ALIAS if they are set, otherwise with a test key made on the spot.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD; APP=$(dirname "$HERE"); P=$HERE/parts; B=$HERE/build; OUT=${OUT:-$APP/dist}
SDK=${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK folder}
newest() { ls -d $1 2>/dev/null | sort -V | tail -1; }
TOOLS=$(newest "$SDK/build-tools/*"); NDK=${ANDROID_NDK_HOME:-$(newest "$SDK/ndk/*")}
JAR=${ANDROID_JAR:-$SDK/platforms/android-34/android.jar}; [ -f "$JAR" ] || JAR=$(newest "$SDK/platforms/android-*/android.jar")
VERSION=$(python3 -c "import json;print(json.load(open('$APP/about.json'))['version'])")
CODE=$(python3 -c "a,b=('$VERSION'.split('.')+['0'])[:2];print(int(a)*100+int(b))")
rm -rf "$B"; mkdir -p "$B/gen" "$B/classes" "$B/apk/lib/arm64-v8a" "$B/apk/assets" "$OUT"

# 1. the small launcher that starts Node
CC=$(newest "$NDK/toolchains/llvm/prebuilt/*/bin")/aarch64-linux-android24-clang
"$CC" -O2 -Wall -fPIC -shared -Wl,-z,max-page-size=16384 -Wl,-soname,libgrowdouble.so -Wl,--allow-shlib-undefined \
  -o "$B/apk/lib/arm64-v8a/libgrowdouble.so" jni/growdouble.c "$P/node/bin/arm64-v8a/libnode.so"
cp "$P/ff/libffmpeg.so" "$P/ff/fflib/libc++_shared.so" "$B/apk/lib/arm64-v8a/"
# rclone, for Google Drive. Android only lets an app run programs from its library folder, so it goes there under a library's name.
cp "$P/rclone/rclone" "$B/apk/lib/arm64-v8a/librclone.so"
# Node as made by nodejs-mobile only loads on phones with 4 KB memory pages; this re-lays it out for 16 KB pages too
python3 align16k.py "$P/node/bin/arm64-v8a/libnode.so" "$B/apk/lib/arm64-v8a/libnode.so" --check

# 2. the app's own files, and ffmpeg's libraries. libwebp is swapped for stand-ins: it is unused, and only loads with 4 KB pages.
(cd "$APP" && zip -qr -X "$B/apk/assets/app.zip" server.js about.json lib public)
cp -r "$P/ff/fflib" "$B/fflib"; rm -f "$B/fflib/libsharpyuv.so"
W="-O2 -fPIC -shared -nostdlib -Wl,-z,max-page-size=16384"
"$CC" $W -Wl,-soname,libwebp.so -o "$B/fflib/libwebp.so" jni/webp-stub.c
echo 'int growdouble_webpmux_stub;' > "$B/mux.c"; "$CC" $W -Wl,-soname,libwebpmux.so -o "$B/fflib/libwebpmux.so" "$B/mux.c"
python3 check16k.py "$B/apk/lib/arm64-v8a" "$B/fflib"
(cd "$B/fflib" && zip -qr -X -9 "$B/apk/assets/fflib.zip" .)
cp "$APP/THIRD_PARTY.md" "$B/apk/assets/"

# 3. icon, texts and Java
"$TOOLS/aapt2" compile --dir res -o "$B/res.zip"
"$TOOLS/aapt2" link -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$CODE" --version-name "$VERSION" --java "$B/gen" -o "$B/all.apk" "$B/res.zip"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$B/classes" $(find java "$B/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 24 --lib "$JAR" --output "$B/apk" $(find "$B/classes" -name '*.class')

# 4. put it together, line it up and sign it
(cd "$B/apk" && zip -qr -X "$B/all.apk" .)
"$TOOLS/zipalign" -f -p 4 "$B/all.apk" "$B/aligned.apk"
if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE=$HERE/test.keystore KEYSTORE_PASS=android KEY_ALIAS=test
  [ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android -alias test \
    -dname "CN=GrowDouble test build" -keyalg RSA -keysize 2048 -validity 10000
fi
export KEYSTORE_PASS
NAME=$OUT/growdouble-$VERSION.apk
"$TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --ks-key-alias "$KEY_ALIAS" --out "$NAME" "$B/aligned.apk"
rm -f "$NAME.idsig"
"$TOOLS/apksigner" verify "$NAME"
ls -lh "$NAME"
