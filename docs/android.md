# The Android app

> **Experimental.** The app wraps the same server and screens as the Termux version. The build scripts and the app are new and have not been run or tested on a phone yet. Please open an issue with what you find.

It needs a 64-bit ARM phone with Android 7 or later, of any make. Almost every phone sold since 2019 qualifies. It also loads on phones with 16 KB memory pages, which newer phones are moving to.

## Getting an APK from GitHub

The easiest way: open the [latest release](https://github.com/Twicetoasted/growdouble/releases/latest), download the `.apk` file on the phone and open it. Android asks you to allow installs from your browser or files app the first time.

To build one yourself on GitHub instead:

1. Open the **Actions** tab of the repo and choose **Android app**.
2. Press **Run workflow** and wait a few minutes.
3. Open the finished run and download **growdouble-apk**. It is a zip with the APK in it.
4. On the phone, open the APK and allow installs from that source.

## Good to know

- Its data is separate from the Termux version, and it uses number 8791 instead of 8790, so both can run on one phone.
- When GrowDouble is running in Termux, the app opens that copy instead, with your records, and passes it hygrometer readings. See [Hygrometers](hygrometers.md).
- **Moving from Termux:** with GrowDouble running in Termux and the app on the same phone, open the app (it shows Termux's copy), go to Setup and press **Copy everything to the Android app**. Everything moves, photos and camera logins included. Then stop GrowDouble in Termux, close the app, and open it again. Google Drive needs connecting again in setup step 8. From another phone, Download a backup and Bring in a backup moves records but not photos.
- Uninstalling the app deletes its records and photos. Download a backup first.
- Google Drive copies work in the app: rclone is built in. See [Google Drive](google-drive.md).
- If it doesn't start, it shows its own log with a button to copy it.

## Signing it as your own

Without a key, every build is signed with a new test key, and Android won't install one over another. For real releases, make one key and keep it safe:

```
keytool -genkeypair -keystore growdouble.jks -alias growdouble -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 growdouble.jks
```

Add three repository secrets under Settings, Secrets and variables, Actions: `KEYSTORE_BASE64` (the long text), `KEYSTORE_PASS` and `KEY_ALIAS`. If you lose the key, people have to uninstall before they can update.

## Building it yourself

With the Android SDK, NDK and Java installed: `bash android/fetch.sh`, then `bash android/build.sh`. The APK appears in `dist`.

## How it works

`ServerService` is a foreground service in its own process. It unpacks the app's files, loads Node as a library and runs `server.js`. Photos are taken by ffmpeg, which is packed as a native program. `MainActivity` is a web view that opens the server on the same phone and nothing else. `ServerService` keeps the app awake and listening. It starts `NodeService`, this app's own copy of GrowDouble in a process of its own, only when no copy answers on the phone, and starts it again if it stops, waiting longer after each failure. If Node crashes, listening carries on. The log (Setup, About, Show the app's log) is dated and records why Android ended any of the app's processes. `Hygro` listens for hygrometer broadcasts and posts them to `/api/sensor` on both 8791 and 8790.

Node comes ready-made from nodejs-mobile, which builds it for 4 KB memory pages only. `align16k.py` copies each part of that library to the file position that matches its memory address, so it loads with 16 KB pages too, without changing its code, and checks that the memory Android would load is the same as before. ffmpeg's WebP library, which GrowDouble doesn't use, is replaced with small stand-ins (`jni/webp-stub.c`). `check16k.py` stops the build if any library would not load with 16 KB pages.
