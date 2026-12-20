# Cameras, other ways to run it, and fixes

New here? Start with [the steps in the README](../README.md#set-it-up). This page covers what comes after.

- [The setup guide, step by step](#the-setup-guide-step-by-step)
- [Which cameras work](#which-cameras-work)
- [Finding a camera's address](#finding-a-cameras-address)
- [Measuring height](#measuring-height)
- [Starting by itself after a restart](#starting-by-itself-after-a-restart)
- [Running it on a computer](#running-it-on-a-computer)
- [Installing from a zip](#installing-from-a-zip)
- [Fixes](#fixes)

## The setup guide, step by step

It opens the first time, and stays in the Setup tab. Only step 1 is needed.

1. **Grow areas.** Add a tent, a cabinet or a whole room and type its size in inches, feet or centimeters. For a tent, you can paste the size from its product page. Then add growing systems and lights.
2. **Plants.** Tap an empty spot to add a plant.
3. **Cameras.** Pick the make, type its address, and take a test photo.
4. **Plant boxes.** Draw a box around each plant in the photo, so GrowDouble knows which leaves belong to which plant.
5. **Photo times.** How often, and when your lights are on.
6. **Keep it running.** Stops Android from closing it.
7. **Other devices.** Open it from any phone or computer on your Wi-Fi, with a passcode.
8. **Google Drive.** Optional photo copies. See [google-drive.md](google-drive.md).

## Which cameras work

Any camera that offers **RTSP**. Check before you buy, because many cheap cameras only work with their maker's app.

| Make | RTSP |
|---|---|
| Wyze | Cam v3 and Pan v3, with up-to-date camera firmware and app. For other models, look for RTSP in the camera's Advanced settings. |
| TP-Link Tapo | Most plug-in models. Battery models usually don't have it. |
| Reolink | Most plug-in models. Battery models usually don't have it. |
| Amcrest, Dahua, Hikvision | Most models. |
| Ring, Nest, Blink | No. |

GrowDouble has been used with Wyze cameras. The others follow the makers' usual addresses. If yours works, please open an issue and say so.

## Finding a camera's address

An RTSP address looks like `rtsp://192.168.1.20:554/stream1`.

1. Turn on RTSP in the camera's own app. Some apps ask you to make a separate user name and password for it.
2. If the app shows a full address, copy it into GrowDouble.
3. If not, find the camera's IP address (four numbers, like `192.168.1.20`) in its app under Device info, or in your router's list of devices. Pick the make in GrowDouble, type the number, and it fills in the rest.

That number can change when your router restarts. Most routers can reserve it, often called "DHCP reservation" or "static IP".

## Measuring height

1. Stand a ruler or tape beside the plant's stem, facing the camera.
2. Take a photo, then tap two or more marks on it, such as 0 and 12 inches.
3. Take the ruler away. Don't move the camera after that, or mark it again.

## Starting by itself after a restart

1. Install [Termux:Boot from F-Droid](https://f-droid.org/packages/com.termux.boot/). It must come from the same place as Termux.
2. Open it once, and set its battery use to Unrestricted too.

The installer has already done the rest.

## Running it on a computer

1. Install [Node.js](https://nodejs.org) 18 or later and [ffmpeg](https://ffmpeg.org/download.html).
2. On the GitHub page, press **Code**, then **Download ZIP**, and unpack it.
3. Open a terminal in that folder and run `node server.js`.
4. Open `http://localhost:8790`. The computer has to stay awake for photos.

This way has had less testing than the phone.

## Installing from a zip

If you'd rather not use `git`, download the ZIP from the GitHub page on the phone. Termux can't see your downloads until you let it:

```
termux-setup-storage
```

Tap **Allow**, then:

```
pkg upgrade -y && pkg install -y unzip
unzip -o ~/storage/downloads/growdouble-main.zip -d ~
mv ~/growdouble-main ~/growdouble
bash ~/growdouble/install.sh
```

## Fixes

### Termux says "signal 9"

Android closed it to save resources. This happens from Android 12 on.

- **Android 14 or later:** open Settings, About phone, and tap **Build number** 7 times (on Samsung, it's under Software information). Go back, open **Developer options**, and turn on **Disable child process restrictions**. Restart the phone. Leave Developer options on.
- **Android 12 or 13:** connect the phone to a computer with [adb](https://developer.android.com/tools/adb) and run:

  ```
  adb shell settings put global settings_enable_monitor_phantom_procs false
  ```

### Everything else

| What you see | What to do |
|---|---|
| `Cannot find module ... server.js` | GrowDouble isn't unpacked where the command looks. Run `ls ~` and check there is a `growdouble` folder. |
| `cannot find or open ... .zip` | The zip isn't in Downloads, or Termux can't see your files. Run `termux-setup-storage` and tap Allow. |
| `CANNOT LINK EXECUTABLE`, or a library is missing | Run `bash growdouble/install.sh` again. If it names a library, such as `libjxl`, run `pkg install libjxl`. |
| `dpkg returned an error code` | Run `dpkg --configure -a`, then `bash growdouble/install.sh` again. |
| `Something is already using number 8790` | It's already running in another Termux session. Swipe in from the left edge to see your sessions. |
| The browser can't open the page | Check that Termux is still running it. The address is `http`, not `https`. |
| The camera refused the connection | Turn on RTSP in the camera's own app, and check that its address hasn't changed. |
| The camera refused the username or password | Use the camera's RTSP user name and password, not your account with the maker. |
| Photos stop overnight | Go through [Keep it running](../README.md#4-keep-it-running). |
| Streaked or grey photos | GrowDouble throws these away and tries again. If it happens a lot, the camera's Wi-Fi is weak. |
| Another device can't open it | Both must be on the same Wi-Fi. Guest networks often block this. |
