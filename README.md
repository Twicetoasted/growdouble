# GrowDouble

**Your garden, doubled: once for real, once in 3D.** GrowDouble turns a spare Android phone into a plant tracker with a live 3D model of your grow. Connect Wi-Fi cameras and it photographs your plants on a schedule, measures their leaf color and height, and updates the model.

No account, no subscription, no cloud.

![The example garden in GrowDouble](docs/images/example.png)

| Build your space | Track every plant | Follow the setup guide |
|---|---|---|
| ![A room built from its size](docs/images/room.png) | ![A plant's page](docs/images/plant.png) | ![The setup guide](docs/images/guide.png) |

- **Any space.** Tents, cabinets and whole rooms, built from the sizes you type in.
- **Any system.** Reservoirs, cloners, pots, rails and flood tables. Add heaters, humidifiers and inline exhaust fans too, inside or ducted in from outside.
- **Every plant.** Stage, moves, clones, notes and heights, with a timeline.
- **Realistic plants.** Cannabis and sweet potatoes in 3D are drawn the way they grow, from their stage, height, days in flower and the camera's leaf color readings.
- **Cameras.** Scheduled photos, leaf color charts, height from a ruler, and timelapses. Open any photo full screen at full resolution to zoom into a leaf, take out the grow lights' tint, see the leaf color map, compare with an earlier photo, and note what you see on the plant's timeline.
- **Care.** Water changes, pH, EC and temperature, with reminders, and a nutrient mixer that works out each dose for your reservoir from your own recipes.
- **What needs attention, and how long it took to fix.** Each problem shows when it started and the latest notification. Mark one pending while a change takes effect. GrowDouble then logs your heater, humidifier, fan and light changes and how long the readings took to come back in range. See [the Care tab](docs/care-tab.md).
- **Climate.** Temperature, humidity and VPD from a Bluetooth hygrometer, charted next to leaf color, with targets for each stage and suggested humidifier, heater and exhaust fan settings (for a fan: a temperature range, a humidity range, and the slowest and fastest speeds). Needs the Android app, see [Hygrometers](docs/hygrometers.md).
- **Notifications.** Phone notifications for climate problems, plant color warnings, care reminders and app problems, plus a daily or weekly summary, through the free ntfy app. See [Notifications](docs/notifications.md).
- **Electricity.** What each area costs to run, and each plant's share, from your devices' watts and your state's average price or your own.
- **Backups.** A backup of your records every day, kept on the phone and copied to Google Drive or the phone's Downloads.

## Get GrowDouble

- **Try the demo first.** [Open the demo](https://twicetoasted.github.io/growdouble/demo/) in any browser, on a phone or a computer. It is the real app with a made-up garden, live-looking hygrometer readings, two cameras and a short tour. Nothing is installed and nothing you change is kept.
- **The Android app.** Download the APK from the [latest release](https://github.com/Twicetoasted/growdouble/releases/latest) and open it on the phone. It runs GrowDouble on its own, with no Termux: cameras, timelapses, Bluetooth hygrometers and Google Drive copies. See [The Android app](docs/android.md).
- **Termux.** Another way to run it on a spare phone, from a terminal.
- **Other Android phones at home.** **GD View** (`gd-view-*.apk` on the release page) opens GrowDouble full screen from its own icon, and finds the phone running it by itself. See [GD View](view/README.md). Follow [Set it up](#set-it-up) below.
- **Away from home.** A tunnel app on the phone that runs GrowDouble, such as Tailscale Funnel, gives it a private `https://` address that always asks for your passcode. See [Open GrowDouble away from home](docs/away-from-home.md).

## What you need

| | |
|---|---|
| **An Android phone that stays home** | Any make, with a 64-bit processor and Android 7 or later. A spare one is ideal, because it has to stay on, plugged in and on your Wi-Fi. Have about 2 GB free. Tested on a Samsung Galaxy S25 Ultra and a Motorola moto g. |
| **The Termux app** | Free. It lets the phone run programs like GrowDouble. Get it from F-Droid, not the Play Store. Step 1 shows how. |
| **Wi-Fi** | The phone and the cameras must be on the same network. |
| **A camera (optional)** | Any Wi-Fi camera with **RTSP**, a common way to share live video. See [which cameras work](docs/setup.md#which-cameras-work). Without one, you can log everything by hand. |
| **A ruler (optional)** | For measuring plant height from photos. |
| **Time** | About 20 minutes, plus a few for each camera. You don't need to know how to code. |

**No Android phone?** GrowDouble also runs on a Windows, Mac or Linux computer that stays on. See [running it on a computer](docs/setup.md#running-it-on-a-computer). An iPhone can't run it, but can open it from your Wi-Fi once it's running.

## Set it up

### 1. Install Termux

1. On the phone, open **[f-droid.org/packages/com.termux](https://f-droid.org/packages/com.termux/)**.
2. Scroll to the version marked **Suggested** and tap **Download APK**.
3. Open the downloaded file. If Android asks, allow your browser to install apps, then tap **Install**.
4. Open Termux. You'll see a black screen with a `$`. That's where you paste commands.

### 2. Install GrowDouble

Copy each line, long-press in Termux, tap **Paste**, then press **Enter**. Wait for the `$` to come back before the next one. If it asks a question, press Enter to accept the default.

```
pkg upgrade -y
```
```
pkg install -y git
```
```
git clone https://github.com/Twicetoasted/growdouble
```
```
bash growdouble/install.sh
```

The last one takes 5 to 10 minutes and ends with **All set**.

### 3. Start it

```
bash growdouble/start.sh
```

Leave Termux open. In the phone's browser, go to **`http://localhost:8790`** and follow the setup guide. To look around first, tap **Look around an example first**.

### 4. Keep it running

Android closes apps to save battery. So that photos don't stop:

1. Open Android's **Settings**, then **Apps**, **Termux**, **Battery**, and choose **Unrestricted**.
2. Keep the phone plugged in, **outside** the tent, away from water and heat. If it has a battery protection setting that stops charging at about 80%, turn it on.
3. If Termux ever shows **signal 9**, see [this fix](docs/setup.md#termux-says-signal-9).

## Day to day

| To | Do this |
|---|---|
| Open it | Go to `http://localhost:8790` on the phone |
| Open it from another device | Choose a passcode in setup step 7. It then shows the address to use. |
| Stop it | In Termux, press **CTRL**, then **C** |
| Start it again | `bash growdouble/start.sh` |
| Update it | Stop it, run `git -C growdouble pull`, then start it again. Your records are kept. |
| Back it up | It backs up every day by itself. To download one, Setup tab, **Download a backup** |

Stuck? See [cameras and fixes](docs/setup.md), or open an [issue](https://github.com/Twicetoasted/growdouble/issues).

## Privacy

- Plants, photos and camera logins stay on the phone that runs it. Nothing is sent anywhere unless you turn on [Google Drive copies](docs/google-drive.md).
- Other devices can't open it until you choose a passcode. Even then, it only works on your own Wi-Fi.
- **Don't open it to the internet.** Traffic isn't encrypted, so don't set up port forwarding to it.
- Other apps on the same phone could also open it, so use a phone you trust.
- Camera addresses show on the camera Settings screen. Skip that screen when you share screenshots or recordings.

Leaf color warnings are hints from simple limits, not a diagnosis.

## License

Free for personal and other noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You can use it, change it and share it, but not sell it or use it for business. For anything commercial, [ask first](https://github.com/Twicetoasted/growdouble/issues).

GrowDouble uses other people's work too, listed in [THIRD_PARTY.md](THIRD_PARTY.md). Those parts keep their own licenses.

<details>
<summary>For developers</summary>

Plain Node with no packages, ffmpeg for the cameras, and [three.js](https://threejs.org) for the 3D view. Run the tests with `node --test`.

| File | What it does |
|---|---|
| `server.js` | Photos on schedule, records, and the web server |
| `lib/garden.js` | Grow areas, sizes and plant spots. Used by the server and the 3D view |
| `lib/analyze.js` | Leaf color and height from a photo |
| `lib/camera.js`, `lib/damage.js` | Taking a photo, and rejecting damaged ones |
| `lib/timelapse.js`, `lib/drive.js`, `lib/advice.js` | Timelapses, Google Drive copies, trend warnings |
| `public/` | The screens |
| `android/` | A standalone Android app. Unfinished and untested, see [docs/android.md](docs/android.md) |

</details>
