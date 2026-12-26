# Notifications

GrowDouble can send a phone notification when something in the garden needs attention, through **ntfy**, a free notification app. It sends the same things the app lists under *Needs attention*:

- **Climate:** air too dry or too humid for the plants' stage, cold nights, big day and night swings, mold risk, water condensing. These include what to change on the heater or humidifier.
- **Plant health:** color warnings from the cameras, and plants you marked for attention.
- **Care reminders:** water changes that are due, clones at 14 days or more.
- **App problems:** a hygrometer with no new readings for 30 minutes, or the Android app not reporting for 10.

## Setting it up

1. On the phone you want the notifications on, install **ntfy** from Google Play, F-Droid or the App Store.
2. In GrowDouble, open **Setup**, then **Notifications**. Tap **New** to make a topic, turn on **Send notifications**, and tap **Save**.
3. In the ntfy app, tap **+** and type the same topic.
4. Back in GrowDouble, tap **Send a test**. It should arrive within seconds.

A topic on ntfy.sh works like a password: anyone who knows it can read the messages. Use the long random one GrowDouble makes and don't post it anywhere. Messages only say what needs attention, such as plant names and readings.

To use your own ntfy server or a protected topic, open **Server and access token**. The token is kept on the phone running GrowDouble and never shown again.

## How often

GrowDouble checks every 5 minutes. A problem has to last two checks (about 5 to 10 minutes) before it is sent, so a passing blip doesn't wake you. After that it is sent again only if it lasts longer than the time you choose (12 hours unless you change it). If more than 6 things are new at once, they come as one message.

- **Quiet hours** hold back notifications overnight. Urgent ones (mold risk, too cold, readings stopped) still come through unless you turn that off.
- **Tell me when a problem is fixed** sends a short message when something clears. For a climate problem, that's as soon as the last half hour of readings has held in range, not when the 24-hour warning clears (see [the Care tab](care-tab.md)).
- **Pending:** a problem you mark pending on the Care tab gets no reminders until it's fixed, unless it gets worse.
- **Open GrowDouble when I tap one** works when other devices on your Wi-Fi may open GrowDouble (setup guide, *Other devices*).
- **Send everything current again** forgets what was sent, so the next check sends everything that still needs attention.

Notifications come from GrowDouble running in Termux, or from the Android app's own copy when Termux isn't running, so the phone needs internet access.

## Daily and weekly summaries

In the same section, tick **A daily summary of the garden** and choose a time, or **A weekly roundup** with its day and time. Each summary says, for every area with a hygrometer, its lowest and highest temperature and humidity, its average VPD, and how much of the time the VPD was in the target for its plants' stage. It also lists what needs attention, how many plants are growing, new or finished, the water changes and readings logged, and the electricity cost, if you've entered your devices' watts under Electricity. Summaries come as quiet notifications. **Send today's summary now** sends one straight away, to see how it looks.

## Open GD View instead of the browser

If the phone that gets the notifications has GD View (see `view/README.md`), set **Open it in** to **The GD View app**, under Open GrowDouble when I tap one. Tapping a notification then opens GD View, which opens GrowDouble. Phones without GD View can't open that link, so leave it on The web browser if others use the same topic.
