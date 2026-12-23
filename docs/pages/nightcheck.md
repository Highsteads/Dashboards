---
title: Night check
parent: Every page
nav_order: 33
---

# Night check — `nightcheck.html`

One page that answers "is the house shut?", for a look before bed or when you are away. It is under **Home** in the list of sections, and the sentence at the top of Home opens it too.

## What it shows

- **The answer, in one line.** "All shut" in green when every window and door counted is shut, every lock is locked and every garage door is down. When something is not, the line is red and names it: "Kitchen Window is open", or "Two things need seeing to" with the two named underneath. An amber "Cannot tell if it is all shut" means nothing is open but at least one sensor cannot be read, and names it.
- **Windows and doors.** Each one, shut or open, with how long it has been open where the plugin knows.
- **Locks.** Locked, unlocked or jammed, or "Did not lock fully" where the lock says so. Read only: the page never locks or unlocks anything.
- **Garage.** A garage door the GarageDoor plugin reports, read from its own door state: shut when closed, and open whenever it is not, including while it moves or is stuck part way.
- **Last seen by the cameras today.** The newest sightings from DahuaEvents camera sensors, each a link that plays the recording from just before.

A sensor that is switched off in Indigo, showing an error, not answering or not heard from for longer than its limit (Settings) says which of those it is, and never "Shut", because a sensor with a flat battery keeps saying its last state for ever.

If the readings themselves stop for more than half a minute, the answer is withdrawn: "Cannot tell: the readings have stopped", with what it last read and when. An "All shut" is never left standing on a wall panel that has lost the house.

## Choosing what counts

Until you choose, the page counts every window and door sensor, every lock and every garage door it can find, and says so. That usually includes things that do not belong: an inside door, a freezer door, the two raw contacts a garage door is built from. Press **Choose what is counted**, tick the windows and doors to the outside, the locks and the garage doors, and press **Save**. The choice is kept in the plugin's settings (key `nightCheck`), so every screen uses it. After that the button reads **Change what is counted**, and **Count everything again** removes the choice. A sensor that the page does not recognise as a window or door is under **Other on/off sensors**, where it can be ticked.

If a chosen device is later deleted, the page says so and no longer says "All shut". Choose again to put the list right.

The settings can also be set in **Settings → Raw JSON**:

```json
"nightCheck": {"openings": [111, 222], "locks": [333], "garages": [444]}
```

Each list holds device ids. The choice is sent only to a screen with the API key, never to a guest.
