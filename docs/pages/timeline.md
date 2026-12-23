---
title: History
parent: Every page
nav_order: 15
---

# History — `timeline.html`

![The History page, then called Timeline, as it was before 3.109.0](../screenshots/timeline.png)

*The picture shows the layout before 3.109.0.*

Everything the house has recorded, on one page. It was called Timeline until 3.109.0, and its address has
not changed. Four views, picked with the row of buttons beside the title, or under it on a phone:
**Day** shows one day, **Nights** shows the presence sensors night by night, **Chart** draws any
recorded state, and **Diary** lists the notable events. The first three need the SQL Logger. The Diary comes from Indigo's
event log. Until 3.33.0 the last
three were separate pages (Presence, Graphs and Activity). Their old addresses still work and open
the right view.

```
timeline.html                                  Day
timeline.html?view=nights                      Nights
timeline.html?view=chart&device=123&state=x    Chart, with a device already chosen
timeline.html?view=diary                       Diary
```

## Day

Drag along a day and the page says what the house was doing at that moment.

**Day picker.** Two arrows to go a day back or on, with the day beside them, and a **Today** button on any
other day.

**The moment.** The time being looked at, large, with the date and whether it is "now", or "as at" an earlier time if that is as far as the day was
read. Under it is what was going on: how many presence sensors, lights, doors and radiators were active and
which, the battery state of charge and the solar output. A row names four devices and says how many more there
were. **Tap a device name to open it in the Chart view.** A past day opens on its last minute, 11:59pm.

**The bars.** One row each for Presence, Lights, Doors & windows, Heating, and Battery and Solar,
from midnight to midnight. The first four are bars with a count of the devices that were active at some time
that day, such as "23 seen today" or "4 opened". Battery and Solar is a chart: state of charge as a line, solar
as a filled area. An upright line marks the moment you have dragged to, and a row with nothing in it says so in
words. The Battery and Solar row, and the two figures for the moment, come from the Sigenergy
inverter, so without SigenEnergyManager they are left out and the other four rows carry on. Each
figure is the average of the five minutes you are in and, after them, the last reading until the next
change.

Data: `timelineDay` with `{"date": "YYYY-MM-DD"}`. The plugin builds the day server-side from the
SQL Logger history, by primary-key range rather than by timestamp: the history database has no index
on its timestamp column, and a timestamp filter would scan the whole table and stall the logger's
own writes. Changing the date fetches again. Nothing is drawn or counted past the moment the day was
read. Today is read again every five minutes while Day is showing: a marker at the end moves
on with it, into the new day after midnight, and one you have put somewhere stays there. If a read
fails, the day already shown stays, a strip across the page says that it is out of date, and the card says "as
at" that time instead of "now".

## Nights

Rooms with more than one presence sensor, drawn as timelines so you can see not only whether the
room was occupied but whether the sensors agreed about it. It exists because a radar sensor that
quietly loses a motionless body reads exactly like an empty room. **Needs the `Presence_Watch.py`
companion script. The button is hidden when that script is not installed.**

**Night picker** and the key: **Somebody seen**, **Not by every sensor**, **Nobody seen** and **Movement**. Then
**one card per room**, with the hours it is watched, such as "6pm to 11pm". In it are a bar per sensor, a
combined bar (green while every sensor sees somebody, amber while only some of them do), a movement strip, four
figures (First seen, Last clear, Occupied, Disagreed), and a line per sensor with its occupied time, changes and
longest run. Figures about sleep where the script provides them (Settled, Up, In bed, Wakeups). A line for each of
the three longest dropouts of two minutes or more, naming which sensor dropped out and which still saw somebody,
and the last seven nights as thin bars so a bad night stands out. Each hour mark under the bars stands at its own
time.

**While a night runs**, the percentages are of the time so far and say "so far", as does the line
saying the sensors agreed all night, and "Last clear" reads "still there" while the room is
occupied. When the watch ended with someone still in the room it reads "after 8am" (or whatever
time the watch ends).

**Settled and Up.** Settled is the start of the first stay of half an hour or more that begins in
the watch. Until the watch ends the night carries on past any break, however long, if somebody comes
back for a stay of half an hour or more that begins before the watch ends, or within an hour of
leaving. Short visits in between make no difference. After the watch ends it carries on only past a
break of under ten minutes. A break under three minutes is not counted at all. Up is the end of the
last stay kept.

The room is followed until noon, and "after noon" means someone was still there then. While someone
is in the room on a stay that could still count the tile says "still there", and while the room is
clear but they could yet come back it says "too soon to say". So there is never an Up time before
the watch ends. The four numbers are at the top of `Presence_Watch.py`. On the two nights the clocks
change, the lengths are the real time that passed.

**In bed** is Up less Settled. When ten minutes or more of that were spent out of the room, the tile
says so underneath, such as "40m of it out of the room". **Wakeups** are the breaks of three minutes
or more that begin before the watch ends, between Settled and Up. Until Up is known, In bed says "so
far" and counts to the end of the last stay of half an hour or more, and to now only once the present
stay has lasted that long, so it never goes down when a short visit comes to nothing. The wakeups and
the time out of the room are counted the same way.

Data: `presenceData`, which serves what `Presence_Watch.py` writes — a fortnight of occupancy. It
is deliberately not a public file: a record of when the house is empty is not something to publish.
Refreshes every two minutes while the view is open.

- Many radar sensors keep their settings in their own firmware and revert them on a battery
  change. A night that holds at first and then breaks up is adaptive sensitivity switching itself
  back on. `FP300_Config_Watch.py` checks Aqara FP300s for exactly this.
- A sleeping adult's only radar signature is chest movement, so a short absence timer is far too
  short for a bedroom. Two minutes is a good starting point.

## Chart

Pick a device, one of its recorded states and a length of time (6 hours, 24 hours, 7 days or 30 days), and get a
chart: the bucketed average as a line with a lighter band for the lowest and highest in each
bucket, so a spike stays a spike. The strip underneath gives the latest reading with how long ago
it was recorded, and the lowest and highest.

**Settings.** What a radiator is set to, a brightness or a fan speed stays as it is until somebody changes
it, so it is drawn as a square step at each real change, with no lighter band. Temperatures and
power are still drawn as bucketed averages.

**On/off states.** An on/off state is drawn as a step: each slot at the share of it spent on, with
any time on drawn high enough to see. The strip underneath says how often and for how long, such as
"on 12 times, 5 hours 25 minutes in all (23% of the time)", and for a door, window or contact "open
5 times, 5 minutes in all". The scale at the side uses the same words: open and shut for those,
on and off for everything else. The figures are worked out from the time between changes, not from how many
records there were. Time with no record is left out of the total, and said when it is more than a
quarter of an hour: before the device was first recorded, or while the SQL Logger wrote nothing at
all. The plugin takes the logger to have stopped when the busiest history tables, from different
plugins, all go quiet together for 15 minutes or more. It cannot tell that on PostgreSQL, where the
last value is carried across.

**Compare, more readings and Download (3.104.0).** Under the range buttons:

- **Compare with the day before** draws the same reading over the period before, dashed in the
  same colour: the day before for 24 hours, the week before for 7 days, the 30 days before for 30 days,
  the 6 hours before for 6 hours. It is how to set this week against last week.
- **Add a reading** puts up to two more readings on the same chart, from any device, such as a
  bedroom's temperature against the outside temperature. A reading of the same state shares the
  left-hand scale. A different kind gets its own scale on the right, and every on/off reading
  shares one scale, which shows both pairs of words when a door and a lamp are on it together. Remove takes one off again.
- **Download** saves what is drawn as a spreadsheet (a CSV file), one row per moment with a column
  for each reading. With one reading it is the recorded buckets: the average, lowest and highest,
  or for an on/off state the share of each bucket spent on, with a row where a value carried on.

With more than one reading the tooltip shows them all at the moment under your finger, and the
strip under the chart gives each reading's average over the range and its latest, or for a switch
the same times on and time on as it shows on its own. A reading that cannot be read says so there,
and the others are still drawn.

Data: `historyQuery`. The plugin buckets server-side and turns the window into a row-id range
before reading anything, so even a 30-day chart of a busy device stays bounded. The state list
comes from the history table's real columns: a state that has never been logged does not appear,
which is the correct answer rather than a gap. Nor does the copy in words that the logger keeps of some
figures, since it cannot be drawn. Rows are written only on change, so a value holds
until the next one: each bucket carries its last value and when it was recorded, and for an on/off
state the share of it spent on. For the compare, `offsetHours` asks for the same length of window ending
that many hours ago, bounded by row id at both ends. Timestamps are stored in UTC and drawn in local time.

## Diary

The notable lines from the Indigo event log, newest first: each use of a lock and its door codes, the
garage door, leaks and alarms, and plugin restarts. When there is nothing, it says so. Refreshes every
30 seconds while open.

- **How far back.** The whole of today is read from the day's own log file, so what happened before
  breakfast is still there at bedtime. Lines from before midnight stay while they are among Indigo's
  last 500. When the list is not exactly the whole day, the page says how far back it goes, such as
  "Goes back to 6:51pm".
- **A row for each use.** Every time a lock is used, and every time the garage door opens, shuts or
  sticks, there is a row at its own time. Where two plugins report the same lock, one use is still one
  row. Setting a lock's clock is not a use, and is left out.
- **The garage door** is taken from the plugin that has the door (a device with a `doorState`), and only
  when it says that the door is open, shut or stuck. A phone message or a script that mentions the
  garage door is not listed.
- **Any other line** is joined with those of exactly the same words, with a count such as "3 times", so
  the time beside a line is always one at which it was said.

Data: `activityFeed`. The plugin reads the newest 8 MB of the log file, for half a second at most, and
sends the newest 300 rows. That is far more than a usual day: the limits are for a log that a plugin has
flooded. `{"date": "2026-12-20"}` asks for the diary of a day gone by.

The automation list that used to sit beside the diary is now on the
[System health](system-health.md) page, and errors are on [Alerts](alerts.md).

## Worth knowing

- History timestamps are UTC on SQLite while `device.lastChanged` is local, so the server converts.
  A cross-check against another page that looks an hour out in summer is the timezone, not a delay.
- The day boundary is local midnight, not UTC midnight.
- An empty Heating row in August is the correct answer, not a gap in the data.
