---
title: System health
parent: Every page
nav_order: 19
---

# System health

![Health, in my own house: one battery is running low, with the Mac's space and memory, what is coming up, and the schedules and triggers](../screenshots/system-health.png)

Is the Mac well, is it running out of anything, and is any device in trouble. In the list it is **Health**, under
**System**. It works away from home too. A guest is not offered it.

## What it needs

A paired browser. The history and companion scripts are extras, and a missing one is not counted as a fault.

## Down the page

**The sentence.** "Everything is running.", or the worst thing found: "One battery is running low.", "2 plugins have
stopped." or "3 things need a look." Red is a fault and amber something to look at. The line under it says what was
checked, such as "Checked: the Mac, 26 plugins and 218 devices." If a part could not be read, it says "Everything that
could be checked is well." and names it. "Nothing needs a look." appears when a plugin with devices was switched off
on purpose. "The Mac is busy." is added when that is all.

**What needs a look.** A row for each, worst first. After eight, **Show all** opens the rest.

| What | When it is listed |
|---|---|
| A plugin | Switched on and stopped |
| A device in error | Its plugin reports an error |
| Camera video | Cameras are set up, but what serves them is not running or keeps stopping |
| Space on the Mac | Amber from 80% full, red from 90% |
| Memory | When macOS says it is short |
| How busy the Mac is | Over the last 15 minutes. One busy minute is nothing |
| A device not answering | Its plugin cannot reach it, or a door or window sensor is silent too long |
| A low battery | At or below the figure set in Configure in the last two days, unless it has since read 80% or more |
| The history | SQL Logger's file not written for a day or more |
| The setup | A needed check has failed |

**The Mac.** Space left and memory in use, how busy it is, memory kept on disk, and how long it has been up.

**What runs these pages.** The plugin's version, whether camera video runs, and the number of cameras. "keeps
stopping" means it stopped within ten minutes of starting, five times in a row. The plugin then tries every ten
minutes.

**Is it set up right?** runs the same checks as **Plugins → Dashboards → Test Dashboards Setup**, each with what it
means. See [below](#what-the-setup-check-looks-at).

**Coming up.** The next eight schedules, with times by the house's clock.

**Schedules and triggers.** How many, and how many are off, as on [Automation](automation.md). Three lists open:
*Watching for problems* (triggers that act on errors in the log), *Switched off*, and *Door codes* (who holds a
front-door keypad code, without the digits). To switch something on, go to Automation.

**Devices and plugins.** How many devices are set up, off, [marked not used](../configuration.md#devices-named-not-used)
or not set up yet. Three lists open: *Quiet, and expected*, *Quiet battery devices* and *Every plugin and its devices*.
A crashed plugin reads **Stopped** in red, and one switched off reads **Off**.

**Technical.** Press to see the Mac's name, load, swap (memory kept on disk), versions, and the size of the history and
largest logs.

## What is quiet and expected

Some devices not answering are not held against the house:

- **A plug off at the wall with its machine**: "Off since 6:51am. Normal when the machine is off." It is known by
  **Suppress Offline Alerts** in Shelly Direct, or by [the room's appliances](../configuration.md#room-extras). While
  the machine runs it counts as not answering, and so does a plug that [must stay on](settings.md#must-stay-on).
- **Anything else with that box ticked**: "No answer since 6:51am. Its offline alerts are switched off."
- **Something gone out with one of you**: "Out of contact while someone is away".

## What the setup check looks at

| On the page | What to do when it needs a look |
|---|---|
| Settings | Saved settings could not be read at start, so every save is refused. The Indigo log names the file. Mend it and restart the plugin |
| The server's address, The server's key | Set in **Plugins → Dashboards → Configure** |
| The folder of pages | Let the account that runs Indigo write in Indigo's public web folder, then restart |
| The pages' own settings, The plugin's heartbeat | Restart the Dashboards plugin |
| Camera video | The Indigo log says why. See [When something goes wrong](../troubleshooting.md#cameras) |
| Camera login | Set in **Configure** |
| ffmpeg | Type `brew install ffmpeg` in Terminal |
| Rooms | Tick your rooms' folders under Rooms in [Settings](settings.md) |
| The history | Check that the SQL Logger plugin is running |

Camera checks happen only when you have cameras. A PostgreSQL history is not checked here: use **Plugins →
Dashboards → Test History Connection**.

## What you can do here

Open the lists. Nothing here switches anything. The page refreshes every 30 seconds, and says if the house stops
answering.

## Worth knowing

- Memory kept on disk matters more than the memory percentage on a small Mac.
- If every plugin times out at once, it is usually the Mac, not Indigo.
- A plugin switched off leaves its devices at their last state, which nothing else shows.
- A quiet battery sensor may simply have had nothing to report.
