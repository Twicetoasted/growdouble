#!/usr/bin/env bash
# Downloads the ready-made parts of the Android app: Node (from nodejs-mobile), ffmpeg (from youtubedl-android, built by Termux) and rclone (its own Linux build).
# Each file is checked against a known fingerprint. They stay in android/parts, which is not part of the repo.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p parts; cd parts
[ -f node.zip ] || curl -fL --retry 3 -o node.zip https://github.com/nodejs-mobile/nodejs-mobile/releases/download/v18.20.4/nodejs-mobile-v18.20.4-android.zip
AT=d725d5c9a18c3a99a13ee0308bf78275dc310760; J=ffmpeg/src/main/jniLibs/arm64-v8a; L=library/src/main/jniLibs/arm64-v8a
for f in $J/libffmpeg.so $J/libffmpeg.zip.so $L/libpython.zip.so; do
  [ -f "$(basename $f)" ] || curl -fL --retry 3 -o "$(basename $f)" "https://raw.githubusercontent.com/yausername/youtubedl-android/$AT/$f"
done
[ -f rclone.zip ] || curl -fL --retry 3 -o rclone.zip https://github.com/rclone/rclone/releases/download/v1.76.1/rclone-v1.76.1-linux-arm64.zip
sha256sum -c <<'SUMS'
bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af  node.zip
1b8d5c371ea79e6e7a1930b31f2ad6a2731e48d75ceddc9c36dffda6e0092401  libffmpeg.so
4664a895283f9f31786be39b0c484c1f96631f02c7c7f9c70a4a4a2da324a092  libffmpeg.zip.so
7edecb6c9bd3a94456168d44911d8aea9f917bedef90c320a29500d92ac3eb62  libpython.zip.so
3eef4b7ed3f71f9d8c37ab63939caafb35f61441819bb91c53b4ce5c1181c698  rclone.zip
SUMS
rm -rf node ff rclone; mkdir -p node ff/a ff/b rclone
unzip -qoj rclone.zip '*/rclone' -d rclone
unzip -qo node.zip 'bin/arm64-v8a/*' -d node
unzip -qo libffmpeg.zip.so -d ff/a; unzip -qo libpython.zip.so -d ff/b; cp libffmpeg.so ff/
python3 ../pick-libs.py ff/libffmpeg.so ff/fflib ff/a ff/b
