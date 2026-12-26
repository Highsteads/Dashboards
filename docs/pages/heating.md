---
title: Heating
parent: Every page
nav_order: 10
---

# Heating — `heating.html`

<video controls playsinline preload="none" width="860" poster="../video/heating.jpg" aria-label="A film of Heating, part by part" style="max-width:100%;height:auto">
  <source src="../video/heating.mp4" type="video/mp4">
</video>

*What each part of the page does, in 58 seconds. The words are on the screen, and there is music.*

![Heating, in my own house: a card for each radiator, with how warm the room is, what it is meant to be at, what comes next, and minus and plus](../screenshots/heating.png)

Which radiators are heating, how warm each room is, what it is meant to be at and what comes next, with minus
and plus on every card. Where the EvoHomeControl plugin runs the heating, a change made here lasts for an hour,
and there is a boost as well. The layout described here is new in 3.110.0.

## Down the page

This is the order on a phone. A tablet has the radiators two by two. A Mac has them three across, with the
rest in a column beside them. A part that your house does not have is left out.

**The sentence.** It says who is heating: "Two radiators are heating, in the Hall and the Study." More than
three rooms are counted, not named: "Five of twelve radiators are heating." While a boost runs, or the heating
is off for the summer, it says that instead. The line under it gives the house's average and the temperature
outside, and says so where the heating goes for less than the timetable: in mild weather, while everybody is out, or
while you are away, when it gives what the radiators are held at. The average is Home's, of the rooms with a sensor of their own. Where no room has one, it is of the radiators, and the line
says so. One or two radiators that do not answer, or that have sent no temperature for hours, are named here
too. More than two are counted.

**Boost.** See [below](#boost).

**Radiators.** A card for each, the ones that are heating first, then any that cannot be read, then by name, with
any that are disabled in Indigo last. The cards keep their places for ten seconds after you touch one, so that
nothing moves under your finger. Each has up to three figures:

| Figure | What it is |
|---|---|
| In the room | What the room's own sensor reads. "No reading" means that the sensor gives none just now. In a room with no sensor the card is without it, and opens with the radiator's or the thermostat's own figure |
| At radiator | What the valve reads, beside the pipe. It can differ from the room by some degrees. Where the reading is not a valve's it says "At thermostat" |
| Meant to be | What the timetable has for this room now |

The last one changes its name when something else decides it: "Set by hand", "Boosted to", "Held at" while a
sliding door is shut, while you are away, for the summer or after a boost was cancelled, "Warmed to" for a warm
morning, "Cool to" on a thermostat that is set to cool, or "Set to", which is the valve's own setting. You see
"Set to" on a thermostat with no timetable, where a boost has not reached, after a change at the heating's own
controller, and while a window is open in a room that would not follow its timetable with the window shut either. In
a room that has a guest, "Meant to be" is the figure of the guest timetable, and the card says so.

Under the figures are minus and plus, then what comes next: "Then 21° at 7pm.", or what holds it now: "Held
until 2:05pm, then 16°." A change of the timetable is only promised where the room will follow it. A room that is
held by its sliding door, or is off because you are away or it is a mild day, has none. A line is added where there
is something to know:

- **Aiming for 18° while it is mild outside.** EvoHomeControl takes a degree off every timetable when it is
  above 8 degrees outside, and two above 9. The room is colder than its timetable has it and is as warm as it
  will be made, so it says "Warm enough" once it is within half a degree of that. The line ends in "and nearly
  there" while the radiator rests within a degree of it, and in "by the figure at the radiator" where the radiator
  reads warmer than the room. With snow on the way a degree is added instead, and a radiator that heats a room
  beyond its timetable says so: "Aiming for 21° while snow is forecast."
- **Off while a window is open.** A rule of the heating controller keeps the valve from its timetable: an open
  window or outside door, a day above 14 degrees outside, or everybody being out. The card then says "Not heating"
  however warm the room is.
- **It is raised at the next check.** The timetable has just gone up, or a radiator that was turned down because it
  was warm enough has cooled to more than a degree below its figure. EvoHomeControl, which looks every few minutes,
  has not passed the new figure on yet. A radiator within a degree of its figure does not say this, because
  EvoHomeControl may leave it as it is.
- **It has not taken the last setting it was sent.** RAMSES ESP refused it, or the radiator has not shown it after
  two minutes. A radiator answers in a few seconds as a rule, and until it does the card goes by the setting that
  it was sent.
- **The heating goes by the radiator, which is at 21.4°, so it has stopped for now.** The room's own sensor reads
  colder than the radiator does, and the heating only sees the radiator.
- **Nearly warm enough, so it has stopped for now.** The radiator is within a degree of its figure, and the
  controller has turned it down early so that the room does not get too warm.
- **Turned down to 12° for now.** The room is colder than what the heating aims for, the heating controller has its
  valve set lower than that, and the page has no reason to give, as in the minutes after somebody turned it down at
  the radiator.
- **Valve battery at 20%. Change it soon.**
- **Last measured at 4:51am**, or **The valve has gone silent.** It has sent no temperature for three hours or
  more, and is one to go and look at.

A card has no minus and plus where the controller would put the change back at its next check, as it does with an
open window or a shut sliding door. The reasons on the cards need EvoHomeControl 1.36.0 or later, and 1.36.1 is the
first that says when a radiator has not answered.

**Changes ahead.** The times in the next twelve hours at which something changes, and which rooms go to what.
Rooms that change to the same figure at the same time share a line. The end of a boost, or of a change made by
hand, is in the list as well, and so are a warm morning that EvoHomeControl gives a room and the midnight at which
the heating goes off for the summer or comes back. A room that does not follow its timetable, because its sliding
door is shut, you are away, a guest has it or it is a mild day, is left out. The figures are the timetable's, so in
mild weather, or while everybody is out, a line under the list says how much lower the heating aims. Of more than ten
lines the first eight are shown and the
rest are folded.

**Floor heating**, or **Other thermostats.** The ones ticked on the [Settings](settings.md) page as not measuring
a room's air, such as a probe under a floor. One with "floor" in its name has its figure called "At the floor".
They are not counted in the average, nor in the coldest and the warmest. The card of a floor that EvoHomeControl
switches on for the morning says when it comes on, to what and until when, and has no minus and plus while it is off
or in those hours.

**Summer shut-off and more.** Folded, as you will seldom want it: the [summer shut-off](#the-summer-shut-off), a
button that writes the state of the heating into Indigo's event log, the coldest and the warmest radiator, and
what the two readings mean. It is called **Status and more** while the summer shut-off is at the top of the page or
out of its season, and **About these figures** on a guest's device and without EvoHomeControl.

## A change for an hour

Minus and plus go one whole degree from what the room is meant to be at, not from what its valve happens to be set
to. With EvoHomeControl the change holds for an hour, or for as long as you have chosen there, and then the room goes
back to its timetable, or to whatever else decides it then, a boost for instance. The line over the cards says so, "A change holds for an hour", and on a wider screen
each card has "For an hour" beside minus and plus. Without EvoHomeControl, the change stays until something else
changes it.

The figure between minus and plus is red until the thermostat itself reports it. That can take a minute or two over the radio, and the
page looks for up to five minutes. If the thermostat never reports it, the card says what the controller still
has, and the figure goes back. A stopped heating plugin takes a command without any error, so a figure is never
shown as set because it was sent. A radiator behind a gateway that is offline is not sent anything, and its card
says why.

"Held until" on a card needs EvoHomeControl 1.29.0 or later. If you have chosen another time than an hour there,
the page knows of it from 1.35.10.

## Boost

**1 hour** or **2 hours** holds the rooms that you chose in EvoHomeControl at 22° for the whole of that time. It
stops only for an open window or outside door, or if you are away. A room called Conservatory is also left out
while its sliding door is shut, as EvoHomeControl does. The card says all of this, and names the rooms. During the
summer shut-off a boost does nothing, so the card says that and has no buttons. The button is
red until the controller says that the boost runs, and then blue. If it has not
said so after about fifteen seconds, the card says "It was sent, but the heating controller does not show it yet."

While it runs, the card says until when and how much time is left. It names the rooms that show 22°, or counts them
where there are more than nine, and gives the others a line with the reason: set by hand, not boosted because a
window is open, sent and not confirmed yet, or no answer. A room counts as boosted when its own radiator reports the
figure, never because it was sent.

**Cancel the boost** is there only while one runs, or when the page cannot tell. It sets every radiator to 12
degrees until its room's timetable next changes, or until midnight in a room with one figure all day, and an open
window still comes first. A boost that runs to its end goes straight back to the timetable.

The rooms beside the buttons, and the summer's words in their place, need EvoHomeControl 1.36.0 or later. With an older one the card says "The chosen
rooms". The list of rooms while a boost runs needs 1.26.0, holding every room for the whole time 1.30.0, and Cancel as
described here 1.23.0.

## The summer shut-off

EvoHomeControl can hold every radiator down for the summer. While it does, the sentence at the top says so and
until when, and the card **Summer shut-off** comes first on the page. Its button, **24 hours**, bypasses the
shut-off: the normal timetable then heats the house for that long. It does not keep the radiators on. While the
bypass runs, the card says until when, and has **Cancel the bypass**.

For the rest of the year nothing is shut off, so there is nothing to bypass. The fold at the end of the page then
gives the dates of the shut-off and has no button. That needs EvoHomeControl 1.36.0 or later. With an older one the
button is in the fold all year.

A boost and a bypass can run together. Both are the controller's own timers, so they go on when you close the
page.

## A radiator's own page

Press a radiator's name, which has a small arrow beside it, or its "At radiator" figure, here or on a room's page.
The row at the top has every radiator, one press away, and the small **Heating** link goes back.

- **Now** is the same card, with how hard the valve asks for heat: "Heating, 60%".
- **Timetable** has today's changes, with the one that is in force now in bold. While a guest has the room none is, as
  the heating goes by the guest timetable instead, and a line says so. An entry that sets the figure the
  room has already is left out, and a day at one figure says "All day". Days that differ are behind a fold. It says
  when the timetable was last read from the heating's own controller.
- **Temperature** is a chart of the last **6 hours**, **24 hours** or **7 days**. The hours under it read "noon",
  "6pm" and "midnight", and over 7 days it has the days instead. The violet line is what the valve read, the
  dashed amber line what it was set to, and each plum dot a change that the controller asked for.
  **Outside temperature** adds the weather sensor. The strip under the chart is amber while it was heating, grey
  while it was not, and striped where that is not known. A sentence says the same in words: how cold and how warm
  it was, how long it heated, and what its valve has been set to since when. For floor heating that records when it is
  switched on, and not when it heats, the strip and the sentence give that.
- **What changed** is a line for each change, the newest first, with the controller's reason: "Set to 12°. 1.5
  degrees over its target." A change that was asked for and that the thermostat then reported is one line. One
  that it has not reported says so. **Show all** adds the ones before the last twelve. The controller calls every
  change without a reason of its own a step of the schedule. The page checks that against the timetable, as it is
  now: "Its timetable went down", "Back to its timetable", or, when it asked for another figure, "Its timetable
  says 20°". A mild day has many of those.
- **Readings** is what the device last said of itself: when it measured, what its valve is set to and how far it
  is open, the humidity and the battery, each only where it says so.

## Where the numbers come from

| Part | Source |
|---|---|
| Temperatures, settings, demand for heat, timetable, battery | Indigo's thermostat devices, in the device list that every page shares |
| Which radiator and which sensor is in which room | `rooms.json` |
| Boost, the bypass, changes made by hand and how long they hold, and what the weather takes off the timetable | `evoHomeStatus`, which reads EvoHomeControl's saved state and its variable `varTempOffset` |
| The reason for each setting, the rooms a boost warms, the summer shut-off's dates and the warm morning | `evoHomeStatus` too, from what EvoHomeControl 1.36.0 writes after each of its checks |
| The buttons for the boost, the bypass and the log | `evoHomeAction`, which passes them to EvoHomeControl |
| A radiator's history | `historyQuery`, from SQL Logger and the controller's log of its decisions |

The timetable is the one that the RAMSES ESP plugin reads. Temperatures and settings work with any thermostat
in Indigo.

## Refresh

The radiators are read every three seconds. The controller is asked about the boost and the bypass every fifteen
seconds, and at once after a press and when you come back to the page. The history is read once a minute. A
radiator that you add, or move to another room, appears without a reload.

When no reading has come for half a minute, the sentence says "Cannot tell: the readings have stopped.", and the
line under it says when the last ones came.

## What you can do here

- Change any radiator, or any thermostat that heats, by a degree at a time.
- Boost the rooms chosen in EvoHomeControl for one or two hours, and cancel it.
- Bypass the summer shut-off for 24 hours, and cancel it.
- Write the state of the heating to the Indigo log.
- Open any radiator's own page.

A radiator on the PIN list (Settings, then Security) asks for the control PIN once a session. While any radiator is
on that list, so do the boost, the bypass and the log. A guest can read the temperatures and the timetable and change
nothing, and has no boost, bypass or log.

## Worth knowing

- **Heating** means that the valve asks for heat. It does not measure the warmth that the radiator gives, and it
  does not show that the boiler is firing. After a setting is turned down, a valve may go on asking for some
  minutes, until it next reports. Home, the floor plan and the room pages use the same rule.
- The heating goes by the figure at the radiator, not by the room's own sensor. A room can be colder than it is meant
  to be while its radiator is warm enough, and the other way round.
- A radiator whose last reading is over three hours old, or that does not answer, is not said to be heating or not
  heating. Nor is a thermostat that reports no demand of any kind.
- The steps are whole degrees, because Indigo's own call takes nothing else, and they go from 8° to 28°. A house
  in Fahrenheit has 46° to 82°. Plus sends nothing at the highest, and minus nothing at the lowest.
- A thermostat that is set to cool says "Cooling" or "Not cooling", and its last figure is "Cool to". It has no
  minus and plus, as those set what a room is heated to. One that is set to both heat and cool is shown by its
  heating.
- A house with one thermostat has one card. Without a timetable there is no list of changes. A house with no
  thermostat has a button that opens Settings.
- The chart needs the SQL Logger plugin. Without it the place of the chart says "No history is kept: the SQL
  Logger plugin is not running in Indigo." Every change is kept, not averaged. A gap means that nothing usable was recorded, which
  for a radio valve is three hours without a report. A device that records a reading only when it changes is drawn
  as a level line in between, and the words under the chart say which kind it is.
- If there is more history than can be read at once, or the controller's record is not complete, the page says so.
  Reasons from the hour that the clocks go back over cannot be placed on the chart, and that is said as well.
