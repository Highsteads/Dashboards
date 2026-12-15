---
title: Night check
parent: Every page
nav_order: 33
---

# Night check — `nightcheck.html`

One page that answers "is the house shut?", for a look before bed or when you are away. The **Night check** tile is on the menu under Right now.

## What it shows

- **The answer, in one line.** "All shut" in green when every window and door counted is shut, every lock is locked and every garage door is down. When something is not, the line names it: "Kitchen Window is open", or "Two things need seeing to" with the two named underneath. Amber "Nothing open that can be seen" means nothing is open but at least one sensor cannot be read, and names it.
- **Windows and doors.** Each one, shut or open, with how long it has been open where the plugin knows.
- **Locks.** Locked, unlocked or jammed. Read only: the page never locks or unlocks anything.
- **Garage.** A garage door the GarageDoor plugin reports, read from its own door state: shut when closed, and open whenever it is not, including while it moves or is stuck part way.
- **Last seen by the cameras today.** The newest sightings from DahuaEvents camera sensors, each a link that plays the recording from just before.

A sensor that is switched off in Indigo, showing an error, not answering or not heard from for longer than its limit (Settings) reads "cannot tell", never shut, because a sensor with a flat battery keeps saying its last state for ever.

## Choosing what counts

Until you choose, the page counts every window and door sensor, every lock and every garage door it can find, and says so. That usually includes things that do not belong: an inside door, a freezer door, the two raw contacts a garage door is built from. Press **Choose what is counted**, tick the windows and doors to the outside, the locks and the garage doors, and press **Save**. The choice is kept in the plugin's settings (key `nightCheck`), so every screen uses it. **Count everything again** removes the choice.

If a chosen device is later deleted, the page says so; choose again to tidy the list.

The settings can also be set in **Settings → Raw JSON**:

```json
"nightCheck": {"openings": [111, 222], "locks": [333], "garages": [444]}
```

Each list holds device ids. The choice is sent only to a screen with the API key, never to a guest.
