---
title: Heating
parent: Every page
nav_order: 10
---

# Heating

<video controls playsinline preload="none" width="860" poster="../video/heating.jpg" aria-label="A film of Heating, part by part" style="max-width:100%;height:auto">
  <source src="../video/heating.mp4" type="video/mp4">
</video>

*What each part of the page does, in 58 seconds. The words are on the screen, and there is music.*

![Heating, in my own house: a card for each radiator, with how warm the room is, what it is meant to be at, what comes next, and minus and plus](../screenshots/heating.png)

Which radiators are heating, how warm each room is, what it should be and what comes next, with minus and plus on
every card.

## What it needs

Thermostats or radiator valves in Indigo. Temperatures and settings work with any thermostat. Timetables come
from the RAMSES ESP plugin. The hour-long change, boost and summer shut-off need the EvoHomeControl plugin. Charts
need the SQL Logger plugin.

## Down the page

This is the order on a phone. A tablet has radiators two by two, and a Mac three across with the rest in a column.

**The sentence.** "Two radiators are heating, in the Dining Room and the Living Room." More than three rooms are counted: "Five
of twelve radiators are heating." During a boost or the summer shut-off it says that instead. The line under it
gives the house's average and the temperature outside, and says if the heating is running lower than the
timetable, as in mild weather or while you are away. Radiators that do not answer are named or counted here.

**Boost.** See [below](#boost).

**Radiators.** A card for each, heating ones first, then any that cannot be read, then by name. Cards keep their
places for ten seconds after you touch one.

| Figure | What it is |
|---|---|
| In the room | What the room's own sensor reads. "No reading" means it has none just now |
| At radiator | What the valve reads, beside the pipe, so it can differ from the room. "At thermostat" if it is not a valve |
| Meant to be | What the timetable has for this room now |

The last label changes when something else decides it:

- "Set by hand" or "Boosted to".
- "Held at": a sliding door is shut, you are away, it is summer or a boost was cancelled.
- "Warmed to": a warm morning. "Cool to": a thermostat set to cool.
- "Set to": the valve's own setting, for example where there is no timetable.

With a guest in the
room it is the guest timetable, and the card says so.

Below are minus and plus, then what comes next: "Then 21° at 7pm." or "Held until 2:05pm, then 16°." The card may
add:

- **Aiming for 18° while it is mild outside.** EvoHomeControl takes a degree off every timetable above 8 degrees
  outside, and two above 9. It adds a degree with snow forecast.
- **Off while a window is open.** An open window or outside door, a warm day (above 14 degrees) or everybody
  being out keeps the valve off.
- **It is raised at the next check.** The timetable has gone up and EvoHomeControl, which looks every few minutes,
  has not passed it on yet.
- **It has not taken the last setting it was sent.** RAMSES ESP refused it, or the radiator did not show it within
  two minutes.
- **The heating goes by the radiator, which is at 21.4°, so it has stopped for now.** The room reads colder than
  the radiator, and the heating only sees the radiator.
- **Nearly warm enough, so it has stopped for now.** The controller turned it down early.
- **Turned down to 12° for now.** The valve is set lower than the aim and the page has no reason to give.
- **Valve battery at 20%. Change it soon.**
- **Last measured at 4:51am** or **The valve has gone silent.** No temperature for three hours or more. Go and
  look.

A card has no minus and plus where the controller would put your change back, as with an open window or a shut
sliding door. The reasons need EvoHomeControl 1.36.0 or later, and 1.36.1 to say a radiator has not answered.

**Changes ahead.** What changes in the next twelve hours, and in which rooms. The figures are the timetable's, so
a line says how much lower the heating aims in mild weather. Rooms held by a sliding door, a guest or your being
away are left out.

**Floor heating**, or **Other thermostats.** The ones ticked on [Settings](settings.md) as not measuring a room's
air, such as a floor probe. They are not counted in the average. A floor that EvoHomeControl switches on for the
morning says when, and has no minus and plus while off or in those hours.

**Summer shut-off and more.** Folded away: the [summer shut-off](#the-summer-shut-off), a button that writes the
state of the heating into Indigo's log, and the coldest and warmest radiator. It is called **Status and more** or
**About these figures** where those parts do not apply.

## A change for an hour

Minus and plus go one whole degree from what the room is meant to be at. With EvoHomeControl the change holds for
an hour, or the time you chose there, then the room returns to its timetable. A line over the cards says so.
**Without EvoHomeControl the change stays until something else changes it.**

The figure stays red until the thermostat reports it, which can take a minute or two over the radio. The page
looks for up to five minutes. If the thermostat never reports it, the card says what the controller still has,
and the figure goes back. A radiator behind an offline gateway is not sent anything, and its card says why. "Held
until" needs EvoHomeControl 1.29.0 or later.

## Boost

**1 hour** or **2 hours** holds the rooms you chose in EvoHomeControl at 22° for the whole time. An open window or
outside door, or your being away, stops it. A room called Conservatory is also left out while its sliding door is
shut. The card names the rooms. Boost does nothing during the summer shut-off, so there are no buttons then.

The button is red until the controller says the boost runs, then blue. If it does not after about fifteen seconds,
the card says "It was sent, but the heating controller does not show it yet." While it runs, the card says until
when, and why any room is not boosted. A room only counts when its own radiator reports the figure.

**Cancel the boost** (also there when the page cannot tell if one is running) sets every radiator to 12 degrees until its room's timetable next changes (or until midnight
for one figure all day). An open window still comes first. A boost that runs out goes straight back to the
timetable.

The room names need EvoHomeControl 1.36.0 or later. The list while it runs needs 1.26.0, holding the whole time
1.30.0, and Cancel as described 1.23.0.

## The summer shut-off

EvoHomeControl can hold every radiator down for the summer. While it does, the sentence says until when, and the
**Summer shut-off** card comes first. **24 hours** bypasses it, so the normal timetable heats the house for that
long. It does not keep the radiators on. **Cancel the bypass** ends it. Outside the season the fold gives the dates
and has no button (EvoHomeControl 1.36.0 or later). A boost and a bypass can run together, and go on when you
close the page.

## A radiator's own page

Press a radiator's name (with the small arrow) or its "At radiator" figure, here or on a room's page. The row at
the top has every radiator, and **Heating** goes back.

- **Now** is the same card, with how hard the valve asks for heat: "Heating, 60%".
- **Timetable** has today's changes, the current one in bold. Other days are folded. It says when it was last read
  from the heating controller.
- **Temperature** is a chart of the last **6 hours**, **24 hours** or **7 days**. The violet line is what the valve
  read, the dashed amber line what it was set to, and each plum dot a change the controller asked for.
  **Outside temperature** adds the weather sensor. The strip below is amber while heating, grey while not and
  striped where unknown. A sentence says the same.
- **What changed** lists each change, newest first, with the controller's reason. **Show all** adds older ones.
- **Readings** is what the device last said: time, valve setting and opening, humidity and battery.

## What you can do here

- Change any radiator or heating thermostat by a degree at a time.
- Boost the chosen rooms for one or two hours, and cancel it.
- Bypass the summer shut-off for 24 hours, and cancel it.
- Write the heating's state to the Indigo log.

A radiator on the PIN list asks for the PIN once, until the tab is closed. While any radiator is on that list, so do boost,
bypass and the log. A guest can read temperatures and timetables, and change nothing.

## Worth knowing

- **Heating** means the valve asks for heat. It does not show that the boiler is firing or measure the warmth given.
- A radiator silent for over three hours, or not answering, is not said to be heating or not.
- Steps are whole degrees from 8° to 28° (46° to 82° in Fahrenheit).
- A thermostat set to cool has no minus and plus.
- Without the SQL Logger plugin the chart says "No history is kept: the SQL Logger plugin is not running in
  Indigo." A gap means nothing usable was recorded.
