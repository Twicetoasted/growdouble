# Hygrometers

GrowDouble can show temperature, humidity and VPD for each grow area, with charts for the last day, week and month. The readings come from a Bluetooth hygrometer.

**Works with:** VIVOSUN AeroLab THB1S, with or without its cable probe. Other models may be added later.

## What you need

- The GrowDouble Android app on the phone that stays near your grow areas (see [The Android app](android.md)). Termux can't use Bluetooth, so the app does the listening.
- The hygrometer within Bluetooth range of that phone. Walls cut the range a lot.

You can keep running GrowDouble in Termux. The app passes each reading to it as well as to its own copy, and opens the Termux copy when it's running, so your records stay where they are.

## Setting it up

1. Open the GrowDouble app and go to **Setup**, then **Hygrometers**.
2. Tap **Allow Bluetooth** and allow **Nearby devices**. On Android 11 and older this is the Location permission, and Location has to be on. GrowDouble never works out where the phone is.
3. Within a minute or two, each hygrometer in range shows up with its reading.
4. Give it a name and choose the grow area it sits in. If it has the cable probe, choose where the probe is too. It can be in a different area, such as a cabinet next to the tent.

The reading then shows at the top of that area on the Plants tab. Tap it for the charts.

## Good to know

- The hygrometer is only listened to, never connected to, so the VIVOSUN app keeps working. If readings stop while the VIVOSUN app is open and connected to it, close the VIVOSUN app.
- A reading is kept about once a minute, in `sensors` inside GrowDouble's data folder, one file a day.
- VPD (vapour pressure deficit) is worked out from the air temperature and humidity, the same way the VIVOSUN app does it. It doesn't allow for leaf temperature.
- To show °C instead of °F, or the other way round, use the button under the charts.
- **Forget this one** deletes the hygrometer and all its readings.

## Sending readings from something else

Anything on the same phone can post a reading:

```
curl -X POST http://127.0.0.1:8790/api/sensor -H 'x-growdouble: 1' -H 'content-type: application/json' \
  -d '{"id":"A4C138123456","t":24.1,"h":55,"t2":22.0,"h2":60}'
```

`id` is 12 hex digits (a Bluetooth address works), `t` is °C and `h` is % humidity. `t2` and `h2` are an optional second probe. `rssi` (signal) and `mv` (battery millivolts) are optional too. Readings closer together than 50 seconds are shown but not all kept.
