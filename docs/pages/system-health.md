---
title: System health
parent: Every page
nav_order: 19
---

# System health — `system-health.html`

![Health, in my own house: one battery is running low, with the Mac's space and memory, what is coming up, and the schedules and triggers](../screenshots/system-health.png)

Is the server well, is it running out of anything, and is any device in trouble. In the list of sections it is
**Health**, under **System**. Everything on it is worked out on the server, so it works away from home too. A
guest's device is not offered it, and one that opens it is told that the page needs the house's own key, with a link to Home.

## Down the page

**The sentence.** "Everything is running.", or the worst thing found: "One battery is running low.", "2 plugins have
stopped.", "3 things need a look." It is red for a fault and amber for something to look at. The line under it says
what was checked, "Checked: the Mac, 26 plugins and 218 devices." When a part could not be read, the page names it
and says "Everything that could be checked is well.", so it never says that all is well over a check that did not
run. When a plugin that has devices was switched off on purpose it says "Nothing needs a look." instead, since not
everything is running. A Mac that is only busy, with nothing else wrong, is no fault, so the sentence adds "The Mac
is busy." and lists nothing.

**What needs a look.** A row for each thing, the worst first, with the plugin it belongs to and the reason in
words. It is left out when there is nothing in it. After eight rows, **Show all** opens the rest. These are what it
looks for:

| What | When it is listed |
|---|---|
| A plugin | It is switched on and has stopped |
| A device in error | Its plugin reports an error |
| Camera video | There are cameras, and what serves them is not running or keeps stopping |
| Space on the Mac | Amber from 80% full, red from 90% |
| Memory | By macOS's own measure of how short it is, not by the percentage |
| How busy the Mac is | By the last 15 minutes, amber from 0.7 of the load it has cores for and red from one and a half times. One busy minute is nothing, and an amber one is listed only beside something else |
| A device not answering | Its plugin cannot reach it, or it is a door or window sensor that has not been heard from for longer than the time set |
| A low battery | At or below the figure set under Configure at any time in the last two days, unless it has since read 80% or more |
| The history | SQL Logger's file has not been written to for a day or more |
| The setup | A check that a new install needs has failed |

**The Mac.** The space left and the memory in use, each with a bar, then how busy it is, any memory that it keeps on
the disk, and since when it has been up.

**What runs these pages.** The plugin's version, whether the camera video is running, and how many cameras are set
up. The camera video "keeps stopping" when it has stopped within ten minutes of starting five times in a row. The
plugin then tries again every ten minutes, and this clears once it has stayed up for ten.

**Is it set up right?** opens the same checks as **Plugins → Dashboards → Test Dashboards Setup**, each with a word
on what it means and what to do. See [What it checks](#what-the-setup-check-looks-at) below.

**Coming up.** The next eight schedules, each with its time and how long until it runs, by the house's clock and not
your phone's. One whose time went by more than two minutes ago is left out.

**Schedules and triggers.** How many there are and how many are switched off, the same count as on
[Automation](automation.md), so Indigo's own and those set not to show in remote clients are left out. Then three lists that open with a
press: *Watching for problems*, the triggers that act when an error appears in the log, *Switched off*, and *Door
codes*, who holds a front-door keypad code. The digits are taken out on the server and never reach the browser. The
number switched off is worth watching: a trigger that is off is not seen anywhere else until something it should
have caught goes wrong. To switch one on, go to Automation.

**Devices and plugins.** How many devices are set up and how many of them are switched off, then how many more are
[marked not used](../configuration.md#devices-named-not-used) or not set up yet. Under it
are three lists that open with a press: *Quiet, and expected*, *Quiet battery devices*, those not heard from for
longer than the time set, and *Every plugin and its devices*, which says "17 of 19 on" where some are switched off. A
plugin that has crashed reads **Stopped** in red. One switched off on purpose reads **Off**. The devices of a plugin
that is not running are counted there and never said to be answering, because nobody can tell.

**Technical.** Closed until you press it: the Mac's name, the load, the swap, the versions of Indigo, macOS and
Python, the camera service by its own name, and the size of the history and of the biggest files in the Logs folder.

## What is quiet and expected

A device can stop answering without an error in Indigo, or with one that says no more than "unreachable". Some are
listed under *Quiet, and expected*, and are not held against the house:

- **A plug that goes off at the wall with its machine** reads "Off since 6:51am. Normal when the machine
  is off." The page knows it by the **Suppress Offline Alerts** box in Shelly Direct, or by
  [the room's appliances](../configuration.md#room-extras) in Settings. While the machine is running the
  plug counts as not answering like any other, and so does a plug that
  [must stay on](settings.md#must-stay-on).
- **Anything else with that box ticked**, such as a blind on an isolator, reads "No answer since 6:51am.
  Its offline alerts are switched off."
- **Something that has gone out with one of you** reads "Out of contact while someone is away". It is not counted
  even where its plugin puts it in error.

## What the setup check looks at

| On the page | What to do when it needs a look |
|---|---|
| Settings | What was saved could not be read when the plugin started, so every save is refused. The Indigo log names the file: put it right, then restart the plugin |
| The server's address, The server's key | Set it under **Plugins → Dashboards → Configure** |
| The folder of pages | Give the account that runs Indigo the right to write in Indigo's public web folder, then restart the plugin |
| The pages' own settings, The plugin's heartbeat | Restart the Dashboards plugin |
| Camera video | The Indigo log says why. See [When something goes wrong](../troubleshooting.md#cameras) |
| Camera login | Set it under **Plugins → Dashboards → Configure** |
| ffmpeg | Type `brew install ffmpeg` in Terminal |
| Rooms | Tick your rooms' folders under Rooms in [Settings](settings.md) |
| The history | Nothing has been written to the file for a day or more. Check that the SQL Logger plugin is running |

The checks on the cameras are made only when there are some. SigenEnergyManager, the history, Script Ticker and the
companion scripts are extras. A missing one says what is left out without it, and is not counted as a fault. A history
in PostgreSQL is not asked here, so it is neither ticked nor counted: **Plugins → Dashboards → Test History
Connection** asks it. The page
shows no folder, address or key, because the log's own lines have those.

## Where the data comes from

`systemHealth`, one call, worked out on the server, because a browser cannot read the Mac's figures. It returns
the Mac, the files, the devices, the services and the setup check. The schedules and triggers come from
`activityFeed`, built from Indigo's own list of them.

## Refresh

Every 30 seconds, and the schedules and triggers every minute. If an answer does not come, the page keeps what it
had and says since when the house has not answered. After a minute and a half it says so in the sentence.

## What you can do here

Open the lists. Nothing here switches anything.

## Worth knowing

- Memory kept on the disk, which is swap, is the figure to watch on a small Mac, not the memory percentage. Seventy
  per cent of 8 GB with 2.5 GB kept on the disk is a different thing from seventy per cent with none.
- When a Mac is busy and short of memory at once, the one is usually the cause of the other. Every plugin timing out
  at the same time is the Mac, not Indigo.
- A plugin that is switched off and still owns devices leaves a gap that nothing else shows, because the devices keep
  their last known state. *Every plugin and its devices* says how many are switched off, and how many devices they own.
- A quiet battery device is not the same as one that does not answer. A Z-Wave sensor that has nothing to
  report goes quiet, which is why they have a list of their own.
- The history can be in SQLite or in PostgreSQL. Only a SQLite file has a size here.
