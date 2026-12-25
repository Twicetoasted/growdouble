# GD View

A small Android app that opens GrowDouble running on another phone on the same Wi-Fi, full screen, from its own icon. It runs nothing itself, so it's tiny.

- **Finds GrowDouble by itself.** The first time, it looks at every address on this phone's Wi-Fi for GrowDouble (the Android app's port 8791, then Termux's 8790), and remembers what it found. If that phone's address changes, it looks again.
- **Passcode:** asks once for the passcode set in GrowDouble's Setup, under Other devices, and remembers it on this phone.
- **Back** walks back through GrowDouble's menus: the page or tab you were on before, and it closes a full-screen chart or photo. At GrowDouble's first page, press Back twice to close GD View.
- **Away from home.** Type the tunnel's name (like `growdouble.tail1234.ts.net`) as the address; GD View opens it with `https://`. A number address (like `192.168.1.20`) is the phone on your Wi-Fi. See [Open GrowDouble away from home](../docs/away-from-home.md).
- **Switch phones or search again.** In GrowDouble, open **Setup**. The **GD View** section at the top has *Switch phones or search my Wi-Fi*, which opens GD View's own screen to search again or type an address. Back, or *Back to GrowDouble*, returns to GrowDouble.
- Downloads (backups, timelapses, climate files) go to this phone's Downloads.
- **Notifications open GD View:** in GrowDouble's Setup, under Notifications, set **Open it in** to **The GD View app**. Tapping an ntfy notification then opens GD View instead of the browser.
- **Home Screen widget:** touch and hold the Home Screen, choose Widgets, then GD View. It shows the temperature, humidity and VPD of each area, with a green, amber or red dot for whether the air is in its target, and how many things need attention. It updates every 15 minutes while the phone is on your home Wi-Fi, and when you tap ↻. Away from home it keeps the latest it had, with its time.

The phone running GrowDouble needs Other devices turned on in its Setup, with a passcode.

Build: `bash view/build.sh` (see the top of that file). Its icon is the TwiceToasted logo.
