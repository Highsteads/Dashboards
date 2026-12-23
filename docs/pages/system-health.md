---
title: System health
parent: Every page
nav_order: 19
---

# System health — `system-health.html`

![The System health page as it was before 3.109.0](../screenshots/system-health.png)

*The picture shows the layout before 3.109.0.*

Is the server healthy, is it running out of anything, and is any device unwell. In the list of sections it is
**Health**, under **System**. Everything on it is worked out on the server, so it works away from home too.

## Down the page

**The verdict.** A headline — "All systems healthy", "Mostly healthy" or "Needs attention" — with the Mac's
name, the Indigo version and how long it has been running, then a line for each thing found. The rest of the
page gives the detail. A check that failed or could not measure is a finding of its own, such as "Memory could
not be measured", so the headline never says healthy over a check that did not run (3.73.5). The memory
verdict is macOS's own pressure level where it gives one.

**Four figures.** The disk with its free space and a bar, memory as a word such as "Normal" with the gigabytes
and any swap in use under it, the load over the last minute against the number of cores, and how many plugins are
running out of the total, with a note on any that are disabled but still own devices.

**Server.** Two cards. *The Mac* — disk used and free, memory in use (apps, the system and compressed memory
together) with any swap beside it, the three load averages, how long since it started, the Indigo and API
versions, the macOS version and architecture, and the Python version. *Storage* — the SQL history database's size
with a bar showing it against free space, and the advice that clearing out old device history gives the space
back, then "Dashboard services": go2rtc (the camera video service), the plugin's camera proxy, and the number of
cameras configured. go2rtc "keeps stopping" means that it has stopped within ten minutes of starting five times in a
row, and the page says so at the top as well until it has stayed up for ten minutes.

**Devices.** How many are in use, how many are [marked not used](../configuration.md#devices-named-not-used)
and how many of those in use are enabled and off, then *In error*, *Not answering* and
*Low battery* (at or below the figure set
under Configure at any time in the last two days, unless it has since read 80% or more, each with
its plugin and the percentage). Each of the three says so when there is nothing in it. After them
come two lists that open with a press: *Quiet battery
devices*, those not heard from for longer than the time set, and *Plugin by plugin*, every plugin that owns
devices with how many it has. Home uses the same list of low batteries. A plugin that
is enabled and has crashed reads **stopped**, with a red dot. One switched off on purpose reads **disabled**,
with a grey one. The two are kept apart because "enabled" alone stays true for a plugin that has crashed.

A device can stop answering without an error in Indigo, or with one that says no more than "unreachable":
its plugin cannot reach it, and the last reading stays on show. *Not answering* lists these, each with
when it last answered, as [What's on](active.md) does. Some are listed and not held against the house:

- **A plug that goes off at the wall with its machine** reads "Off since 6:51am. Normal when the machine
  is off." The page knows it by the **Suppress Offline Alerts** box in Shelly Direct, or by
  [the room's appliances](../configuration.md#room-extras) in Settings. While the machine is running the
  plug counts as not answering like any other, and so does a plug that
  [must stay on](settings.md#must-stay-on).
- **Anything else with that box ticked**, such as a blind on an isolator, reads "No answer since 6:51am.
  Its offline alerts are switched off."
- **Something that has gone out with one of you** reads "Out of contact while someone is away".

**Automation** (from 3.33.0, when the Activity page retired). A count of schedules, triggers and how
many are switched off, then the schedules coming up with how long until each runs, and three
lists that open with a press: *Watching for problems*, the triggers that act when an error appears in the log,
*Switched off*, and *Door codes*, who holds a front-door keypad code (the digits are taken out on the server and
never reach the browser). The "off"
count is worth watching: a disabled trigger is not seen anywhere else until something it should
have caught goes wrong. To switch one on, go to [Automation](automation.md).

## Where the data comes from

`systemHealth`, one call, computed server-side — a browser cannot read host statistics. It returns
the Mac vitals, the history database size, and the device census. The Automation card comes from
`activityFeed`, built from Indigo's schedule and trigger definitions.

## Refresh

Every 30 s. The Automation card every minute.

## What you can do here

Open the lists. Nothing here switches anything.

## Worth knowing

- Swap in use is the number to watch on a small Mac, not the memory percentage. Seventy per cent of
  8 GB with 2.5 GB swapped is a different situation from seventy per cent with none.
- Load average above the core count means work is queueing for a CPU, and on a Mac already
  swapping it usually shares a root with the memory pressure. Every plugin timing out at once is
  the Mac, not Indigo.
- "With devices but disabled" is there on purpose. A disabled plugin whose devices still exist leaves
  a gap that nothing else shows, because the devices keep their last known state.
- Quiet battery devices are not the same as offline devices. A Z-Wave sensor that has nothing to
  report legitimately goes quiet, which is why they are listed apart from errors, in a list of their own.
