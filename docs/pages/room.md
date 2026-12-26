---
title: Room
parent: Every page
nav_order: 9
---

# Room

<video controls playsinline preload="none" width="860" poster="../video/living-room.jpg" aria-label="A film of the Living Room, part by part" style="max-width:100%;height:auto">
  <source src="../video/living-room.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 54. The words are on the screen, and there is music.*

![The Living Room's page in my own house: three lights and the fire on, two radiators, the TV and speakers, the windows and the presence sensors](../screenshots/living-room.png)

Everything in one room: how warm it is, what is on, what is open, and a switch for each thing that has one.
There is one page like this for every room.

The Kitchen on a phone, and the Garage, which has its door:

<img src="../screenshots/room-phone.png" width="30%" alt="The Kitchen's page on a phone, in my own house: how warm it is, two lights with their dimmers and the window"> <img src="../screenshots/garage.png" width="66%" alt="The Garage's page in my own house, with the door and its button, the freezer's door, the car's battery and the camera inside">

Open it from a room's card on Home, from Every room or from the Floor plan.

## What it needs

Your Indigo devices sorted into a folder for each room, and those folders ticked on
[Settings](settings.md). TVs, appliances, plugs and garage doors appear only once set for the room there.

## Down the page

This is the order on a phone. A tablet has two columns and a wide window three. An empty group is left out.

**The rooms.** A row of all rooms, with this one in solid blue. Press another to go there.

**The sentence.** How warm the room is, then what is on: "18.6° in here. Two lights and the TV are on." A TV
counts as on when its plug draws 20 watts or more, or cannot measure. When something needs you, that comes
first: "A window is open in here and it is 12.4°.", "Water found." or "17.5° in here. Two things are not
answering."

The line under it has the humidity, the heating while on, whether windows and doors are shut, and whether
somebody is there. A presence sensor gives "somebody in the room" or "nobody seen". A motion sensor or camera
gives "movement now" or "no movement". It ends with where the temperature came from.

The temperature comes from the best thing that measures the air: a temperature sensor, else a presence sensor
with temperature sampling switched on, else the wall thermostat or the radiator valve. A valve often reads a
degree or so low. A device that is off, in error or silent is never used.

**One button for the lights.** For a room with two or more lights. It says **All on** when none is on, and
**All lights off** when any is. **It goes at one press, with no "are you sure".** A fire whose state
cannot be read back is not counted in choosing between them, so use its own switch to put it out. If a fire is among the lights,
**All on lights the fire as well**, and the other button reads **All lamps and fire off**. A fan among the lights
is left alone. The light you have named as the room's main one in **All the settings as text** (`mainLight`) is
left out.

**Lights.** Each says what it is doing, such as "On at 40%" or "On, using 35 W", and has a switch. A dimmer has
a slider. A colour lamp has **Warm white**, **Movie** and **More colours**. A button is red until the lamp shows
the colour, or says "Sent" after a few seconds. With more than fourteen lights, **Show them** opens the rest.

**Fire.** With Broadlink RF 1.4.0 or later and a power meter on the fire, the row says what the meter shows:
"Heater on, using 1,850 W", "Flame only, using 12 W" or "Off since 9:07pm yesterday". "Did not respond" means
the fire ignored a press. "not confirmed" means the meter cannot be read. A fire with no meter shows only the
last thing sent to it, so check it yourself. A press on its switch turns the real fire on or off.

**Heating.** The same card as on [Heating](heating.md), for this room's radiators, with minus and plus. Press a
radiator's name for [its own page](heating.md#a-radiators-own-page). With the EvoHomeControl plugin,
[a change lasts for an hour](heating.md#a-change-for-an-hour). A link below, **Timetable**, **All radiators** or
**All heating**, opens the fuller page.

**Windows and doors.** An open one is red if [Night check](nightcheck.md) counts it, and in plain colour if not. It says since when: "Open since 9:12am". A shut one says when its
sensor was last heard from: "Shut. Heard 5 minutes ago". A garage door or gate has **Open**, **Close** or
**Open or close** (where no sensor says how it stands). **One press moves the door, with no "are you sure".**
If the garage door's relay is on the PIN list it asks
for the PIN first, but a door that opens by a scene never does. The button is red while the door moves, until its own sensor shows it has arrived. Look before
you press. A lock
says how it stands and has no switch here. If it is a favourite, **Door button** takes you to it on Home. A door
that cannot be read is never called shut.

**TV and sound.** Each with a switch and what it uses. A TV drawing under 20 watts reads "On standby". Two or
more have one button for all, **All off** or **All on**, again with no question. If some do not obey, it says so:
"3 of 5 went off".

**Appliances.** A washer or dryer says "Running", "Door open" or "Idle", its power and how the last cycle went.
A fridge or freezer watched by Appliance Monitor has its verdict instead, and is red if its plug does not
answer.

**Plugs** and other switches. Each has its own switch. There is no button for all of them, as a freezer or router
could be on one. Something that [must stay on](settings.md#must-stay-on) says so and has no switch. A plug that
its own setting holds on says "Stays on".

**Sensors.** What each sees, its battery, temperature and humidity. A presence sensor (with "presence" or
"occupancy" in its name) says "Somebody there" or "Nobody seen". A motion sensor or camera says "Movement" or
"No movement", and a leak sensor "Wet" or "Dry". A battery at 20% or less is red with "Change it soon". A sensor
silent for over three hours says when it was last heard. With many sensors or windows, the well ones fold into
one line, and **Show them** opens it.

**Camera.** A still from each camera given to this room. Press one to open Cameras with it large.

**Air.** An air purifier's speed and air quality. Its controls are on [Air](levoit.md).

## The small i

The *i* on a row opens a sheet about that device: what it is doing, its battery, when it was last heard, its
name in Indigo, model and number. **All readings** and **The full record** are folded beneath. **What it uses
and costs** opens [its own page](meter.md), and **History** opens its [chart](timeline.md#chart).

## When something is wrong

- What needs you is red in its row. A lamp, plug or sensor that cannot be reached is amber, as it can wait. A lock, radiator, fridge, freezer, a window or
  door that counts, or anything that must stay on, is red when it does not answer.
  [What the colours mean](../using.md#what-the-colours-mean) has the whole rule.
- A window, door or lock that does not answer is never called shut or locked: "Cannot tell if the left window is
  shut."
- A press that fails says why in its row for ten seconds. See
  [Controls, confirmation and the PIN](../using.md#controls-confirmation-and-the-pin).
- "Cannot tell: the readings have stopped." comes with the time of the last ones. See
  [Live, or out of date](../using.md#live-or-out-of-date).
- "There is nothing to show in this room yet." Choose its devices on Settings, under Rooms. If it is not a
  room, untick its folder.

## Worth knowing

- Devices disabled in Indigo have no row, except an appliance or door set for the room, which says it is
  disabled.
- The room's name is left out of each thing's name. The full name is in the sheet behind the *i*.
