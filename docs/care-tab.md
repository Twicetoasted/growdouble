# The Care tab: what needs attention, and how long it took to fix

The **Care** tab lists everything that needs attention: climate problems, leaf color warnings from the cameras, water changes that are due, and clones ready to check. The phone that runs GrowDouble checks every 5 minutes, day and night, whether or not the app is open. It remembers what it finds, so the Care tab can show when each problem started, when it was fixed, and what you changed along the way.

## Needs attention

Each item shows:

- **Problem since:** when the check first found it, and how long it has been going on. A climate problem keeps its start time even when the advice for it changes. For example, *Lower the top of the fan's humidity range* can turn into *the fan isn't keeping up* after you change the fan. Both are the same problem: too humid with the lights on.
- **Latest notification:** when the latest ntfy notification about it went out, and how many have gone out. This shows only if [notifications](notifications.md) are on.
- **Got worse:** shown if a problem you marked pending has become more serious.

The number on the Care tab counts only what's under *Needs attention*.

## Mark pending

When you've done something about a problem and are waiting for it to work, tap **Mark pending**. You can type what you changed, like *Lowered the fan's humidity range to 64–76%*.

- The problem leaves *Needs attention* and moves to **Pending**. It's still tracked, and its readings are still collected.
- Pending shows when you marked it, your note, the setting changes made since the problem began, and what the last half hour of readings says now. For example: *Still out of range: VPD 0.71 kPa now, aiming for 1.0–1.5*.
- No reminder notifications are sent while it's pending.
- If it gets worse (from a warning to an urgent problem), it comes back to *Needs attention* and notifications resume.
- **Not pending** puts it back on the list. **Edit note** changes your note.

## Back in range

Climate warnings are worked out from the last 24 hours: averages with the lights on, the night's highest humidity, and the day's hottest reading. So a warning can stay up for most of a day after the air is already fine. GrowDouble also watches the **last half hour**:

- Once the last half hour has been back in the target range for at least 30 minutes, the problem counts as fixed. It moves to **Back in range**, with the time it came back.
- Night problems (too cold, too humid or condensation with the lights off) can only be checked with the lights off. Daytime problems can only be checked with the lights on. Until then, Pending says when it will check.
- If the readings fall out of range again, the problem returns, and the Care tab notes that it came back.
- If *Tell me when a problem is fixed* is on, the "Fixed" notification goes out as soon as the readings have held, not a day later.

Problems the readings can't show, like a water change or a leaf color warning, count as fixed when the warning goes away.

## Fixed

Problems fixed in the last week, each with:

- when it was fixed, and how long it lasted
- when you marked it pending, and how long it took after that
- the last setting change before it was fixed, and how long it took after that change

## Setting changes

Every change to a heater, humidifier or exhaust fan setting, and to a camera's light times, is logged with its time and place. Several edits to the same device within 10 minutes count as one change. For fans, only the part that changed is shown, like *humidity range 70–85% → 64–76%*. Under each change you'll see:

- **back in range … later:** how long the readings took to recover after this change
- **changed again … before it was fixed:** another change came before the fix, so the time counts from that one
- **not fixed yet, … so far:** the problem is still open
- **started … after this change:** a new problem appeared within 3 hours, which can mean the change went too far
- **No problem was open here then.**

Only changes made in GrowDouble are logged. If you change a controller directly, enter the same setting in GrowDouble too (Climate tab, or the grow area in setup), or say what you did in the pending note.

The history is kept for 60 days. It stays on the phone that runs GrowDouble and is included in its backups.
