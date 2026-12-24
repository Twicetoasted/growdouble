# Other people's work in GrowDouble

In the repo:

| Part | License | Where |
|---|---|---|
| three.js r128 and OrbitControls | MIT | `public/vendor/three-LICENSE.txt` |
| Archivo typeface | SIL Open Font License 1.1 | `public/vendor/archivo-LICENSE.txt` |
| Monoton typeface, by Vernon Adams (the Lines title style) | SIL Open Font License 1.1 | `public/vendor/monoton-LICENSE.txt` |

Only in the Android app (downloaded by `android/fetch.sh`, not in the repo):

| Part | License | Source |
|---|---|---|
| Node.js 18.20.4 for Android | MIT, with its own third-party notices | https://github.com/nodejs-mobile/nodejs-mobile |
| ffmpeg and its libraries, including x264 and x265 | GPL, with LGPL and other parts | https://ffmpeg.org, built from https://github.com/termux/termux-packages, packaged at https://github.com/yausername/youtubedl-android (commit d725d5c9) |
| rclone, in the Android app | MIT | https://rclone.org, the release build from https://github.com/rclone/rclone/releases (v1.76.1, linux-arm64) |

ffmpeg runs as its own separate program. If you hand out the APK, the GPL asks you to also offer ffmpeg's source, so keep these links with it.

The hygrometer broadcast layout in `android/java/app/growdouble/Thb1s.java` follows vivosun-thermo-hass by Artem Butusov (MIT, Copyright 2025), https://github.com/sormy/vivosun-thermo-hass. No code was copied.

Notifications are sent to ntfy (https://ntfy.sh, Apache 2.0 and GPLv2), or to a server of your own. Nothing of ntfy's is included.

GrowDouble talks to rclone (MIT) if you install it yourself. It is not included.
