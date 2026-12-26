---
title: History
parent: Every page
nav_order: 15
---


# History

<video controls playsinline preload="none" width="860" poster="../video/history.jpg" aria-label="A film of History, part by part" style="max-width:100%;height:auto">
  <source src="../video/history.mp4" type="video/mp4">
</video>

*What each part of the page does, in 48 seconds. The words are on the screen, and there is music.*

![History, a day in my own house: presence, lights, doors and heating as rows of bars from midnight, with the battery and the sun under them](../screenshots/timeline.png)

This section shows what the house has recorded. It has five pages in a row at the top:

- **Day**: one day from end to end.
- **Nights**: presence sensors, night by night.
- **Chart**: any recorded reading.
- **Diary**: notable events.
- **[Trips](trips.md)**: a map of each trip.

Day, Nights and Chart need the SQL Logger plugin, which comes with Indigo. The Diary uses Indigo's event log.
Nights also needs a script, and Trips shows only when there is a map. Nothing on these pages switches anything.

Each page opens with a sentence that answers the main question, such as "Five doors and windows were opened today, and seven radiators heated."
If something cannot be read, or is old, that place says so. Each page has its own address, so Back and bookmarks work.
Times and dates are the house's, even if you are in another time zone.

## Day

Drag along a day to see what the house was doing at that moment.

**The sentence** counts doors and windows opened and radiators heated, or lights switched on if you have neither.
The line under it has the battery, the most opened door and anything open since before the day began.
A window open since last week says "1 already open" rather than counting as opened.
If the SQL Logger stopped before the day, it says "Nothing has been recorded since Saturday."
A garage door counts from the moment it moves. A fridge or freezer door has its own bar but is not counted.

**Which day.** Arrows step a day, the box picks any day, and **Today** returns.

**The moment.** The time you are looking at, with what was on, open or heating, plus battery and solar (averaged over five minutes).
A row names up to three, or two and how many more. Press it for all, and **press a name to see its chart**. A past day opens at 11:59pm.

**The bars.** Presence, Lights, Doors & windows, Heating, and Battery with Solar, from midnight to midnight.

- Drag, or use arrow keys, to move the moment.
- Press a row name to see each device, with its times.
- A row for something your house does not have is left out. One you have but did not use says "None today".
- A striped bar means that the last record is over a week old, so the thing may have changed since.
- Battery and solar need SigenEnergyManager, and solar reads "none yet" before the first sun.

On a wall panel, a chosen day or moment returns to now after ten minutes without a touch.
Today is read again every five minutes. If a read fails, the last view stays with a strip saying it is out of date.

## Nights

![Nights, in my own house: when somebody was in the living room and in bedroom 1, over the last seven nights](../screenshots/nights.png)

This shows rooms with more than one presence sensor as timelines, so you can see whether the sensors agreed.
A radar sensor that loses a still body looks just like an empty room. **It needs the `Presence_Watch.py` script.** Without it the page is not listed.

**The sentence** says when somebody was in the bedroom, such as "Last night somebody was in the bedroom from 10:52pm to 7:14am."
The line under it has how long, the breaks, and other rooms. Sensors know only that somebody is there, not who or whether asleep.
The page never says if a night was good or bad. If no sensor sent anything, it says that rather than "nobody".

**The last seven nights** are thin bars at the top. Press one, or use the arrows. Then there is a card for each room, with:

- its watched hours,
- a bar per sensor, a combined bar (green when all see somebody, amber when only some do) and a movement strip,
- **First seen**, **Left the room**, **Somebody there** and **Sensors disagreed**,
- with the script's night figures: **Night began**, **Night ended**, **How long** and **Breaks**,
- times one sensor missed somebody another saw for two minutes or more, naming the three longest,
- **Each sensor**: its occupied time, changes and longest run.

The key is **Somebody seen**, **Not by every sensor** and **Nobody seen**.

**While a night runs**, percentages say "so far", and "Left the room" reads "not yet" while somebody is there.
If the watch ends with somebody still there, it reads "after 8am" (or your end time).

**Night began and Night ended.**

- The night starts with the first stay of half an hour or more in the watched hours.
- Breaks under three minutes are ignored.
- Until the watch ends, the night carries on past any break if somebody returns for half an hour or more, starting before the watch ends or within an hour of leaving.
- After the watch ends it carries on only past a break under ten minutes.
- The room is followed until noon.
- While it is too soon to tell, you see "not yet" or "too soon to say".

**How long** runs from start to end, noting any long time with nobody seen. A **break** is three minutes or more with nobody seen. It does not mean somebody woke.
Until the end is known, How long says "so far". On clock-change nights, lengths are real time.

The page updates every two minutes. This record shows when your house is empty, so it is not published openly.

- Many radar sensors reset their settings after a battery change. A night that holds then breaks up may mean adaptive sensitivity is back on.
  `FP300_Config_Watch.py` checks Aqara FP300 sensors for this.
- A sleeping adult shows only chest movement to radar, so use a longer absence timer in a bedroom. Two minutes is a good start.

## Chart

![Chart, in my own house: the kitchen's temperature over the last 24 hours](../screenshots/chart.png)

Pick a device, a reading and a period (6 hours, 24 hours, 7 days or 30 days).
The line is the average, with a paler band from lowest to highest so spikes show.

**The sentence** gives the reading by your name for the device, such as "Hall Radiator is 17.5°."
Under it are the lowest and highest and how long ago it was recorded. Drag, or use arrow keys, for any moment. **Show as a table** lists them all.
Left open, the chart is re-read every five minutes. If that fails it says "Read at 2:08pm, and not since." and tries again every half minute.

**Which readings.** Common ones (temperature, humidity, power, battery, on or off) come first, others under **More readings**.
Word readings, such as a mode, are not offered. Units show where the device gives them.

**Other ways in.** A name on Day, a sensor's panel on a [room](room.md) page, or a name on [What's on](active.md) that does not measure power.
The last five charts are remembered on this device.

**Settings** such as a radiator target, brightness or fan speed are drawn as square steps. **On and off** readings are steps too, with the sentence giving how often and how long,
such as "The hall lamp was on twelve times, 5 hours 25 minutes in all, in the last 24 hours." Doors say open and shut.
Time with no record is left out, and stated if over a quarter of an hour. On a PostgreSQL database it cannot tell that the logger stopped.

**Compare, more readings and Download**, under the range buttons:

- **Compare with the day before** draws the previous period dashed: the day, week, 30 days or 6 hours before.
- **Add a reading** adds up to two more from any device. Same units share a chart, others get their own underneath. **Remove** takes one off.
- **Download** saves a spreadsheet (CSV) with one row per moment, the house's time and the exact time (UTC).

With several readings, each has its own average and latest under the chart. A reading that fails is named, and the rest are drawn.

## Diary

![Diary, in my own house: when the front door was locked and unlocked, and the garage door opened and closed](../screenshots/diary.png)

The notable lines from Indigo's event log, newest first: lock and door code use, the garage door, leaks and alarms.
Plugin starts are folded at the end, such as "Two plugins were started, nine times in all". Today is read every 30 seconds.

**The sentence** puts first any leak, alarm, warning or jammed lock, otherwise the most opened lock.

- **Any day** Indigo still has a log for, using the arrows or box.
- **A long line** shows its first sentence. **The rest of it** opens the others.
- **How far back.** All of today, plus lines from before midnight while among Indigo's last 500.
  If the list is not the whole day, it says how far back it goes.
- **Locks and the garage door** get a row for each use. Two plugins reporting one lock still give one row. Setting a lock's clock is not a use.
- **The garage door** comes from the plugin that runs it, only for open, shut or stuck. Messages that mention it are not listed.
- **Repeated lines** are joined with a count, such as "3 times".

If a plugin floods the log, only the newest part is read. Schedules and triggers are on [Automation](automation.md), and errors on [Alerts](alerts.md). Every line of today is on
[Event log](eventlog.md).

## Worth knowing

- The day starts at local midnight.
- An empty Heating row in summer is normal, not missing data.
