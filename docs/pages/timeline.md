---
title: Timeline
parent: Every page
nav_order: 15
---

# Timeline — `timeline.html`

![The Timeline page](../screenshots/timeline.png)

Everything the house has recorded, on one page. Four views, picked with the tabs under the title:
**Day** replays a day, **Nights** shows the presence sensors night by night, **Chart** draws any
recorded state, and **Diary** lists the notable events. Needs the SQL Logger. Until 3.33.0 the last
three were separate pages (Presence, Graphs and Activity). Their old addresses still work and open
the right view.

```
timeline.html                                  Day
timeline.html?view=nights                      Nights
timeline.html?view=chart&device=123&state=x    Chart, with a device already chosen
timeline.html?view=diary                       Diary
```

## Day

Drag along a day and the house tells you what it was doing at that moment.

**Day picker.** Previous and next arrows around the date, with a "Today" button.

**Moment card.** The time being examined, large, with the date and whether it is "now", or "as at" an earlier time if that is as far as the day was
read. Under it,
pills for that instant: how many presence sensors, lights and doors were active and which, the
battery state of charge and the solar output. **Tap a device name to open it in the Chart view.**

**Lanes.** One row per category — Presence, Lights, Doors & windows, Heating, and Battery & solar —
each spanning midnight to midnight. The first four are activity bars with a count of how many
devices were active. Battery and solar is a chart: state of charge as a line, solar as a filled
area. A vertical marker shows where you are scrubbing, and an empty lane says so in words. The
Battery & solar lane, and the battery and solar pills on the moment card, come from the Sigenergy
inverter, so without SigenEnergyManager they are left out and the other four lanes carry on. Each
pill shows the average of the five minutes you are in and, after them, the last reading until the next
change.

Data: `timelineDay` with `{"date": "YYYY-MM-DD"}`. The plugin builds the day server-side from the
SQL Logger history, by primary-key range rather than by timestamp: the history database has no index
on its timestamp column, and a timestamp filter would scan the whole table and stall the logger's
own writes. Changing the date fetches again. Nothing is drawn or counted past the moment the day was
read. Today is read again every five minutes while the Day tab is showing: a marker at the end moves
on with it, into the new day after midnight, and one you have put somewhere stays there. If a read
fails, the day already shown stays, the line at the top says how old it is, and the card says "as
at" that time instead of "now".

## Nights

Rooms with more than one presence sensor, drawn as timelines so you can see not only whether the
room was occupied but whether the sensors agreed about it. It exists because a radar sensor that
quietly loses a motionless body reads exactly like an empty room. **Needs the `Presence_Watch.py`
companion script. The tab is hidden when that script is not installed.**

**Night picker** and the key: all detected, one dropped, clear, movement. Then **one card per
room**: a bar per sensor, a combined bar (green when all agree, amber where one dropped while
another held), a movement strip, four tiles (first seen, last clear, occupied, disagreed), a line
per sensor with its occupied time, changes and longest run. Sleep tiles where the script provides
them (settled, up, in bed, wakeups). A banner per dropout naming which sensor dropped and which
held, and the last seven nights as compact bars so a bad night stands out. Each hour mark under the
bars stands at its own time.

**While a night runs**, the percentages are of the time so far and say "so far", as does the line
saying the sensors agreed all night, and "Last clear" reads "still there" while the room is
occupied. When the watch ended with someone still in the room it reads "after 08:00" (or whatever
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
  change. A night that holds at first and then fragments is adaptive sensitivity switching itself
  back on, `FP300_Config_Watch.py` polices exactly this for Aqara FP300s.
- A sleeping adult's only radar signature is chest movement, so a short absence timer is far too
  short for a bedroom. Two minutes is a good starting point.

## Chart

Pick a device, one of its recorded states and a window (6 h, 24 h, 7 days, 30 days), and get a
chart: the bucketed average as a line with a lighter band for the lowest and highest in each
bucket, so a spike stays a spike. The strip underneath gives the latest reading with how long ago
it was recorded, and the lowest and highest.

**Settings.** A heating setpoint, a brightness or a fan speed stays as it is until somebody changes
it, so it is drawn as a square step at each real change, with no lighter band. Temperatures and
power are still drawn as bucketed averages.

**On/off states.** An on/off state is drawn as a step: each slot at the share of it spent on, with
any time on drawn high enough to see. The strip underneath says how often and for how long, such as
"on 12 times, 5 hours 25 minutes in all (23% of the time)", and for a door, window or contact "open
5 times, 5 minutes in all". The scale at the side uses the same words: open and closed for those,
on and off for everything else. The figures are worked out from the time between changes, not from how many
records there were. Time with no record is left out of the total, and said when it is more than a
quarter of an hour: before the device was first recorded, or while the SQL Logger wrote nothing at
all. The plugin takes the logger to have stopped when the busiest history tables, from different
plugins, all go quiet together for 15 minutes or more. It cannot tell that on PostgreSQL, where the
last value is carried across.

**Compare, more readings and Download (3.104.0).** Under the range buttons:

- **Compare with the day before** draws the same reading over the period before, dashed in the
  same colour: the day before for 24 h, the week before for 7 days, the 30 days before for 30 days,
  the 6 hours before for 6 h. It is how to set this week against last week.
- **Add a reading** puts up to two more readings on the same chart, from any device, such as a
  bedroom's temperature against the outside temperature. A reading of the same state shares the
  left-hand scale; a different kind gets its own scale on the right, and every on/off reading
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
which is the correct answer rather than a gap. Rows are written only on change, so a value holds
until the next one: each bucket carries its last value and when it was recorded, and for an on/off
state the share of it spent on. For the compare, `offsetHours` asks for the same length of window ending
that many hours ago, bounded by row id at both ends. Timestamps are stored in UTC and drawn in local time.

## Diary

The notable lines from the Indigo event log: locks and door codes, doors, leaks and safety events,
plugin restarts. Lines are joined, with a count, only when their words are exactly the same, so
each line shows the time it was said. When there is nothing, it says so, and its empty line is the whole editorial
policy: *"A script talking to itself does not."* Refreshes every 30 seconds while open.

Data: `activityFeed`. The automation list that used to sit beside the diary is now on the
[System health](system-health.md) page, and errors are on [Alerts](alerts.md).

## Worth knowing

- History timestamps are UTC on SQLite while `device.lastChanged` is local, so the server converts.
  A cross-check against another page that looks an hour out in summer is the timezone, not a delay.
- The day boundary is local midnight, not UTC midnight.
- An empty Heating lane in August is the correct answer, not a gap in the data.
