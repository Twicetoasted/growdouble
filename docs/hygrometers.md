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
4. Give it a name and choose the grow area it sits in. In a cabinet with several chambers you can pick the chamber. If it has the cable probe, choose where the probe is too. It can be in a different area or chamber.

The reading then shows at the top of that area on the Plants tab. Tap it for the charts.

## Where the readings show up

- **Plants tab.** Each system shows its space's temperature, humidity and VPD, marked *high* or *low* when VPD is outside the range for its plants. Tap it for the climate page.
- **Climate page.** The range to aim for, a summary of the last 24 hours with lights on and off apart, suggested settings, and charts for a day, week or month with the target range shaded. **Add leaf color** puts the color of the camera boxes in that space underneath, on the same dates. Drag across any chart to read them all at one moment.
- **Camera page.** Under *Color over time*, **Add climate** shows the hygrometer of that box's space on the same dates as the color.
- **Climate tab.** Every grow area with its readings, advice, heaters, humidifiers and exhaust fans.
- **Care tab.** A *Climate* section for every space with a hygrometer. Problems in spaces with plants also appear under *Needs attention*, with when they started, and move to *Back in range* once the last half hour of readings is fine. See [the Care tab](care-tab.md).
- **Color warnings** mention the climate when it may be part of the cause, such as dry air with browning, or cold nights with purpling.

## Targets and settings

GrowDouble aims for the stage most of the plants in a space are at, using common grow-guide ranges for air VPD:

| Stage | VPD | Lights on | Lights off | Humidity |
|---|---|---|---|---|
| Clones | 0.4–0.8 kPa | 72–79 °F | 68–75 °F | 70–85% |
| Seedlings | 0.4–0.8 kPa | 72–79 °F | 68–75 °F | 65–80% |
| Vegetative | 0.8–1.2 kPa | 72–82 °F | 64–75 °F | 55–70% |
| Flowering, weeks 1–5 | 1.0–1.5 kPa | 68–79 °F | 63–72 °F | 45–60% |
| Flowering, week 6 on | 1.2–1.6 kPa | 64–75 °F | 61–70 °F | 35–50% |
| Fruiting | 0.8–1.2 kPa | 70–81 °F | 61–70 °F | 50–70% |

- **Humidifier.** Add it in the Climate tab, or in step 10 of the setup guide. GrowDouble suggests the humidity to set, worked out from your usual lights-on temperature, rounded to 5% for controllers like the CLOUDFORGE T3's. If its controls can aim for a VPD, it suggests that too. A humidifier only adds moisture, so when the air is too humid the advice is to turn it down and add air flow.
- **Humidifier models.** Under *Where they stand*, choose the model: AC Infinity CLOUDFORGE T3, VIVOSUN AeroStream H05, or another. It sets the size and look in 3D.
- **Humidifier modes.** *Auto: a humidity* and *Auto: a VPD* aim for a target. *Manual* runs at a fixed mist level, and *Cycle* runs so many minutes on, then off. In Manual or Cycle the advice says which level or timing to change, and suggests Auto, which follows the temperature better.
- **Its own probe.** Humidifiers like the H05 steer by their own probe. Open *Its own probe* and type what its screen shows; GrowDouble compares that with the hygrometer and adjusts every suggested setting by the difference.
- **Clones** get targets by age: days 1–5 about 75–85% humidity (VPD 0.4–0.6), days 6–10 about 70–80% (0.6–0.8), day 11 on about 65–75% (0.8–1.0), so they harden off before moving. Age comes from when they went into the cloner, or their start date.
- **Beyond the averages,** the advice also looks at how much the humidity swings, whether VPD has drifted drier or more humid three days running, and the camera color warnings on the plants in that space, read together with the air.
- **Heater.** Suggests the lowest temperature to hold at night.
- **Removing one** added by mistake: tap **Remove** on its card in the Climate tab or setup step 10. **Undo** brings it back for a few seconds.
- **What they're set to now.** In the Climate tab, type in each one's setting: a humidity, a VPD or a temperature, and a humidifier's mist level. The advice then starts from there. It says how far to raise or lower a setting, or that a device is already set right but isn't keeping up (with what to check). **Use this** copies a suggestion into the setting.
- **Both in VPD mode.** A humidifier in VPD mode runs while VPD is above its target, and a heater in VPD mode runs while VPD is below its target, because warm air is drier. If the heater's target is at or above the humidifier's, both can run at once, and GrowDouble suggests targets just inside each end of the range instead.
- **Day and night** come from the light times of a camera that sees the space. Without one, the whole day is judged as lights on.
- **Exhaust fan.** Add an inline fan in setup, under the grow area's *Exhaust fans*: its model (VIVOSUN AeroZesh T4 or T6, or another), whether it pulls through a carbon filter, which chamber it is in, which side it blows out of and how high it hangs. In the Climate tab, set what it does: *Off*, *A fixed speed*, or *Auto: temperature and humidity ranges*.
- **How Auto works.** Like the VIVOSUN GrowHub, Auto has a temperature range and a humidity range. When the air goes above the high end of either range, the fan speeds up toward its *fastest speed*, pulling warm, damp air out. When it drops below the low ends, the fan slows to its *slowest speed*. Type in both ends of each range as your controller shows them. Leave a range empty if you don't use it.
- **Fan suggestions.** GrowDouble suggests both ranges and both speeds for the stage. The top of the humidity range is where VPD falls to the bottom of the stage's range at your usual lights-on temperature; the bottom is where VPD reaches the top. It stays at least 5% above a humidifier's target, so the two don't fight. The temperature range runs from the bottom of the stage's lights-on range to just under its top, and above any heater's setting, so the fan slows down at night and keeps the heat in. The slowest speed is raised to 3–4 when humidity builds with the lights off, and kept low when nights run cold.
- **When to change the fan.** The advice names the range and the end to change:
  - Air too humid: lower the top of the humidity range (or add one if there isn't one).
  - Air too dry: raise the humidity range, or raise its bottom so the fan slows down sooner, or lower the slowest speed.
  - Too hot with the lights on: lower the top of the temperature range.
  - Cold nights: raise the bottom of the temperature range, or lower the slowest speed.
  - Already at its fastest speed and still behind: check the intake, the duct for kinks and how old the carbon filter is.
- **Cabinet chambers.** In a cabinet with several chambers, such as a SuperLocker, each chamber is listed on its own in the Climate tab and in setup step 10, with its own heaters, humidifiers, readings and advice. Add one under a chamber and it belongs to that chamber: inside, it stands on that chamber's floor; outside, its hose comes in at that chamber's height. A device added before 2.15 counts for the chamber at its port's height, or the bottom one if it stands inside, until you choose a chamber for it under *Where they stand*.

## Good to know

- The hygrometer is only listened to, never connected to, so the VIVOSUN app keeps working. If readings stop while the VIVOSUN app is open and connected to it, close the VIVOSUN app.
- **Gaps.** Readings should arrive about once a minute. The app listens much more often while the phone is charging, and starts listening again after 3 minutes without hearing anything. Setup, Hygrometers says whether it is listening and when it last heard one. Readings missed in a gap can't be filled in later, so the charts show a break. If gaps keep happening, set GrowDouble's battery use to Unrestricted, keep it out of Samsung's sleeping apps, and check the signal. Foil tent liners and metal cabinets block a lot of it.
- A reading is kept about once a minute, in `sensors` inside GrowDouble's data folder, one file a day.
- VPD (vapour pressure deficit) is worked out from the air temperature and humidity, the same way the VIVOSUN app does it. It doesn't allow for leaf temperature.
- To show °C instead of °F, or the other way round, use the button under the charts.
- **Correct its readings** adds a fixed amount to new readings, if one hygrometer reads differently from another placed right next to it.
- **Download readings** saves every reading as a spreadsheet (CSV).
- **Forget this one** deletes the hygrometer and all its readings.

## Sending readings from something else

Anything on the same phone can post a reading:

```
curl -X POST http://127.0.0.1:8790/api/sensor -H 'x-growdouble: 1' -H 'content-type: application/json' \
  -d '{"id":"A4C138123456","t":24.1,"h":55,"t2":22.0,"h2":60}'
```

`id` is 12 hex digits (a Bluetooth address works), `t` is °C and `h` is % humidity. `t2` and `h2` are an optional second probe. `rssi` (signal) and `mv` (battery millivolts) are optional too. Readings closer together than 50 seconds are shown but not all kept.
