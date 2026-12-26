---
title: History
parent: Every page
nav_order: 15
---

# History — `timeline.html`

<video controls playsinline preload="none" width="860" poster="../video/history.jpg" aria-label="A film of History, part by part" style="max-width:100%;height:auto">
  <source src="../video/history.mp4" type="video/mp4">
</video>

*What each part of the page does, in 48 seconds. The words are on the screen, and there is music.*

![History, a day in my own house: presence, lights, doors and heating as rows of bars from midnight, with the battery and the sun under them](../screenshots/timeline.png)

Everything the house has recorded. **History** in the list of sections has five pages, in a row at the top:
**Day** shows one day from end to end, **Nights** the presence sensors night by night, **Chart** draws any
recorded reading, **Diary** lists the notable events, and [Trips](trips.md) has a map of each trip. The first
three need the SQL Logger, which comes with Indigo. The Diary comes from Indigo's event log. Nights is there only with its script,
and Trips only while there is a map to show. None of these pages switches anything.

**Each opens with its answer**: a sentence that says what there is to know, such as "Two doors and windows were
opened today, and three radiators heated.", and a line under it with the next thing worth knowing. When a page
cannot be read, or what it shows is old, that place says so and why.

Until 3.114.0 the first four were one page with four buttons. Each has an address of its own now, so Back goes to the one
you came from, and a link or a reload brings back what you were looking at. The older addresses (Presence, Graphs and
Activity, from before 3.33.0) still work.

```
timeline.html                                  Day, today
timeline.html?date=2027-02-05&at=18:42         Day, that day at 6:42pm
timeline.html?view=nights                      Nights
timeline.html?view=chart&device=123&state=x    Chart, with a device and a reading chosen
timeline.html?view=diary&date=2027-02-05       Diary of that day
```

Times and dates are those of the house's clock, also when you read them from another time zone.

## Day

Drag along a day and the page says what the house was doing at that moment.

**The sentence** says how many doors and windows were opened and how many radiators heated, and in a house
without either how many lights were switched on. The line under it has the battery, the door that was opened most, and any
door or window that has stood open since before the day began. "Opened" and "switched on" count what happened that day: a window open since last week
is not opened today, and the page says "1 already open" beside the count instead. When the SQL Logger stopped before the day began, the
page says "Nothing has been recorded since Saturday." and calls what it still shows the last that was known. A garage door counts among the
doors whether or not a room lists it, from the moment it moves until it is shut. A freezer's or a fridge's door that a room lists keeps its bar and
is not counted: under the row's name it says "4 opened, 1 freezer".

**Which day.** An arrow to go a day back or on, with a box between them to pick any other day, and a **Today** button on any
other day.

**The moment.** The time being looked at, large, with the date and whether it is "now", or "as at" an earlier time if that is as far as the day was
read. Under it is what was going on: which presence sensors saw somebody, and which lights, doors and radiators were on, open or heating,
with the battery and the solar output. A row names up to three, or two and how many more there were. Press the row for all of them, and
**press a name to see its chart**. A past day opens on its last minute, 11:59pm.

**The bars.** One row each for Presence, Lights, Doors & windows and Heating, and one for Battery and Solar,
from midnight to midnight. Drag along them, or use the arrow keys, to move the moment. Press a row's name, such as Lights, and it opens into one bar for each device, with its
times under it, such as "8am to 8:02am, 11:40am to 11:41am", or their total when there are more than six. A kind of thing your
house does not have is left out, and one that it has and did not use that day says "None today". A bar the day began with is hatched once it is more than a week old,
when it most likely means that nothing has been recorded since. The battery is a line and the solar
a filled area, and underneath are the battery's highest and lowest and when there was sun, "Solar from 8:50am to 3pm". How much sun there was at most is on
the Solar page. The Battery and Solar row, and the two figures for the moment, come from the Sigenergy
inverter, so without SigenEnergyManager they are left out and the other rows carry on. From midnight to the first
sun Solar says "none yet". Each
figure is the average of the five minutes you are in and, after them, the last reading until the next
change.

**On a wall panel** a day, or a moment, that somebody left it on goes back to now after ten minutes without a touch.

Data: `timelineDay` with `{"date": "YYYY-MM-DD"}`. The plugin builds the day server-side from the
SQL Logger history, by primary-key range rather than by timestamp: the history database has no index
on its timestamp column, and a timestamp filter would scan the whole table and stall the logger's
own writes. Each lane says how many such things the house has (`has`), so that an empty one is told from one there is no use for. Nothing is drawn or counted past the moment the day was
read. Today is read again every five minutes: a marker at the end moves
on with it, into the new day after midnight, and one you have put somewhere stays there. If a read
fails, the day already shown stays, a strip across the page says that it is out of date, and the card says "as
at" that time instead of "now".

## Nights

![Nights, in my own house: when somebody was in the living room and in bedroom 1, over the last seven nights](../screenshots/nights.png)

Rooms with more than one presence sensor, drawn as timelines so you can see not only whether the
room was occupied but whether the sensors agreed about it. It exists because a radar sensor that
quietly loses a motionless body reads exactly like an empty room. **Needs the `Presence_Watch.py`
companion script. Without it the page is not in the list.**

It opens on the newest night with something in it: last night by day, tonight once somebody has been seen. **The sentence** says from when to when
somebody was in the room that somebody sleeps in: "Last night somebody was in the bedroom from 10:52pm to 7:14am." While they are there it says since when, and when nobody
is seen there now, that it is too soon to say whether the night is over. The line has how long that is, the breaks in it, and how long the other rooms
had somebody in them. The sensors know that somebody is in the room, not who, nor whether they are in bed or asleep, so the page does not say so. It never says whether a night was good or bad. When no sensor has sent anything it says that, and not that nobody
was there, and when only some have it says how many.

**The last seven nights** are at the top, a thin bar for each room, so a bad night stands out. Press one to see it, or use the arrows. Then
**one card per room**, with the hours it is watched, such as "6pm to 11pm". In it are a bar per sensor, a
combined bar (green while every sensor sees somebody, amber while only some of them do), a movement strip and four
figures (First seen, Left the room, Somebody there, Sensors disagreed). Where the script works out the night there are four more
(Night began, Night ended, How long, Breaks), and Left the room is there only while it is too soon to say whether the night has ended: after that Night ended gives the time.
Then how many times one sensor missed somebody another could see, for two minutes or more, with a line for each of the three longest that names
which sensor dropped out and which still saw somebody. **Each sensor** opens to its occupied time, changes and longest run. The hour marks under the bars are evenly apart, as many as
there is room for. The key is under the seven nights: **Somebody seen**, **Not by every sensor** and **Nobody seen**.

**While a night runs**, the percentages are of the time so far and say "so far", as does the line
saying that no sensor dropped out, and "Left the room" reads "not yet" while somebody is
there. A room that has emptied since is told with the time it did, "until 8:47pm". When the watch ended with somebody still in the room it reads "after 8am" (or whatever
time the watch ends).

**Night began and Night ended.** The night begins with the first stay of half an hour or more that begins in
the watch. Until the watch ends the night carries on past any break, however long, if somebody comes
back for a stay of half an hour or more that begins before the watch ends, or within an hour of
leaving. Short visits in between make no difference. After the watch ends it carries on only past a
break of under ten minutes. A break under three minutes is not counted at all. The night ends with the end of the
last stay kept.

The room is followed until noon, and "after noon" means somebody was still there then. While somebody
is in the room on a stay that could still count it says "not yet", and while the room is
clear but they could yet come back it says "too soon to say". So there is never a time for Night ended before
the watch ends. The four numbers are at the top of `Presence_Watch.py`. On the two nights the clocks
change, the lengths are the real time that passed.

**How long** is from the one to the other. When nobody was seen for ten minutes or more of that, it
says so underneath, such as "40m of it with nobody seen". **Breaks** are the times of three minutes
or more with nobody seen that begin before the watch ends. A break says that nobody was seen in the room, not that somebody woke. Until the end is known, How long says "so
far" and counts to the end of the last stay of half an hour or more, and to now only once the present
stay has lasted that long, so it never goes down when a short visit comes to nothing. The breaks and
the time with nobody seen are counted the same way.

Data: `presenceData`, which serves what `Presence_Watch.py` writes — a fortnight of occupancy. It
is deliberately not a public file: a record of when the house is empty is not something to publish.
Asked for again every two minutes while the page is open.

- Many radar sensors keep their settings in their own firmware and revert them on a battery
  change. A night that holds at first and then breaks up is adaptive sensitivity switching itself
  back on. `FP300_Config_Watch.py` checks Aqara FP300s for exactly this.
- A sleeping adult's only radar signature is chest movement, so a short absence timer is far too
  short for a bedroom. Two minutes is a good starting point.

## Chart

![Chart, in my own house: the kitchen's temperature over the last 24 hours](../screenshots/chart.png)

Pick a device, one of its readings and a length of time (6 hours, 24 hours, 7 days or 30 days), and get a
chart: the average as a line, with a lighter band for the lowest and highest, so a spike stays a spike. The key names the band where it is to be seen beside the line. **The sentence** is the
reading itself, by the name you gave the device: "Hall Radiator is 17.5°." Under it are the lowest and highest, "Between 16.0° and 18.0° in the last 24 hours",
and how long ago it was recorded. A second reading that could not be had is said there in amber, with why. Drag along the chart, or use the arrow keys, for the figure at any moment, and **Show as a table** has them all.

**Left open**, the chart is read again every five minutes, and when you come back to the page. What you chose, and the moment you
are reading on it, stay as they are. When a later reading does not come the chart stays, the sentence says "Read at 2:08pm, and not since."
and why, and the page asks again every half minute.

**Which readings.** The ones people chart (temperature, humidity, power, a battery, whether it is on) come first and
by plain names, the rest under **More readings**. A reading that is kept as words, such as a mode, is not offered, because words cannot be
drawn: it used to be drawn as nought. A figure has a unit where the device gives one.

**Other ways in.** A name on Day, a sensor's sheet on a [room](room.md)'s page, and a name on [What's on](active.md) that does not measure its power all lead to that
device's chart. The page remembers the last five things you charted on this device, and offers them when nothing is chosen.

**Settings.** What a radiator is set to, a brightness or a fan speed stays as it is until somebody changes
it, so it is drawn as a square step at each real change, with no lighter band. Temperatures and
power are still drawn as bucketed averages.

**On/off states.** An on/off state is drawn as a step: each slot at the share of it spent on, with
any time on drawn high enough to see. The sentence says how often and for how long, such as
"The hall lamp was on twelve times, 5 hours 25 minutes in all, in the last 24 hours.", with the share of the time under it. A door, window or contact is "open" where a lamp is "on". The scale at the side uses the same words: open and shut for those,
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
- **Add a reading** puts up to two more readings beside the first, from any device, such as a
  bedroom's temperature against the outside temperature. Readings of the same unit share one chart, each in its own colour. Another
  unit has a chart of its own underneath, over the same hours, so that no line has to be read against
  a second scale. Remove takes one off again.
- **Download** saves what is drawn as a spreadsheet (a CSV file), one row per moment with a column
  for each reading. The first column is the time by the house's clock and the second the exact time (UTC). With one reading it is the recorded buckets: the average, lowest and highest,
  or for an on/off state the share of each bucket spent on, with a row where a value carried on.

With more than one reading, each has a line of its own under the chart with its average over the time and its latest, or for a switch
the same times on and time on as it shows on its own. A reading that cannot be read says so at the top,
and the others are still drawn.

Data: `historyQuery`. The plugin buckets server-side and turns the window into a row-id range
before reading anything, so even a 30-day chart of a busy device stays bounded. The list of readings
comes from the history table's real columns, with what kind each is: one that has never been logged does not appear,
which is the correct answer rather than a gap. Rows are written only on change, so a value holds
until the next one: each bucket carries its last value and when it was recorded, and for an on/off
state the share of it spent on. For the compare, `offsetHours` asks for the same length of window ending
that many hours ago, bounded by row id at both ends. Timestamps are stored in UTC and drawn by the house's clock.

## Diary

![Diary, in my own house: when the front door was locked and unlocked, and the garage door opened and closed](../screenshots/diary.png)

The notable lines from the Indigo event log, newest first: each use of a lock and its door codes, the
garage door, leaks and alarms. Plugins that started are counted, in a fold at the end, "Two plugins were started, nine times in all": a new version is the same plugin. Today is asked for again every
30 seconds.

**The sentence** says what matters most: a leak, an alarm, a warning or a lock that jammed first, else the lock that was opened most and when it last was. When
there was nothing, it says so. Of a lock that jammed and has locked since it says that too, and anything still wrong goes before it. A line that only names a leak, such as a watch that started or a message that was sent, stands in the list and does not lead. A
reminder that the garage door has been open for a while is not counted as another opening.

- **Any day.** The arrows and the box pick any day that Indigo still has a log for. For a day further back it says that no log is
  kept.
- **Nothing twice.** A line's time stands beside it, so it is left out of the words when it is the same one, and so is the name of the plugin that has the lock.
- **A long line** says its first sentence, and **The rest of it** opens the others.
- **How far back.** The whole of today is read from the day's own log file, so what happened before
  breakfast is still there at bedtime. Lines from before midnight stay while they are among Indigo's
  last 500. When the list is not exactly the whole day, the page says how far back it goes, such as
  "This list goes back to 6:51pm on Monday."
- **A row for each use.** Every time a lock is used, and every time the garage door opens, shuts or
  sticks, there is a row at its own time. Where two plugins report the same lock, one use is still one
  row. Setting a lock's clock is not a use, and is left out.
- **The garage door** is taken from the plugin that has the door (a device with a `doorState`), and only
  when it says that the door is open, shut or stuck. A phone message or a script that mentions the
  garage door is not listed.
- **Any other line** is joined with those of exactly the same words, with a count such as "3 times", so
  the time beside a line is always one at which it was said.

Data: `activityFeed`. The plugin reads the newest 8 MB of the log file, for half a second at most, and
sends the newest 300 rows, each with what it counts for (`done`: unlock, lock, relock, jam, open, shut, stuck or none). That is far more than a usual day: the limits are for a log that a plugin has
flooded. `{"date": "2026-12-20"}` asks for the diary of a day gone by.

The automation list that used to sit beside the diary is now on the
[System health](system-health.md) page, and errors are on [Alerts](alerts.md).

## Worth knowing

- History timestamps are UTC on SQLite while `device.lastChanged` is local, so the server converts.
  A cross-check against another page that looks an hour out in summer is the timezone, not a delay.
- The day boundary is local midnight, not UTC midnight.
- An empty Heating row in August is the correct answer, not a gap in the data.
