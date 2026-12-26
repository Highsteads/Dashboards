---
title: Room
parent: Every page
nav_order: 9
---

# Room — `room.html?room=Name`

<video controls playsinline preload="none" width="860" poster="../video/living-room.jpg" aria-label="A film of the Living Room, part by part" style="max-width:100%;height:auto">
  <source src="../video/living-room.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 54. The words are on the screen, and there is music.*

![The Living Room's page in my own house: three lights and the fire on, two radiators, the TV and speakers, the windows and the presence sensors](../screenshots/living-room.png)

Everything in one room: how warm it is, what is on, what is open, and a switch for each thing that has one. One
page serves every room, and the address says which:

```
room.html?room=Living%20Room
```

The Kitchen on a phone, and the Garage, which has its door:

<img src="../screenshots/room-phone.png" width="30%" alt="The Kitchen's page on a phone, in my own house: how warm it is, two lights with their dimmers and the window"> <img src="../screenshots/garage.png" width="66%" alt="The Garage's page in my own house, with the door and its button, the freezer's door, the car's battery and the camera inside">

Open it from a room's card on Home, from Every room or from the Floor plan. The layout described here is new
in 3.110.0.

## Down the page

This is the order on a phone. A tablet has two columns and a wide window three. A group with nothing in it is
left out.

**The rooms.** A row of all the rooms, the one you are in solid blue. Press another to go to it. On a phone the
row moves sideways under your finger. On a wider screen it wraps.

**The sentence.** How warm the room is, then what is on: "18.6° in here. Two lights and the TV are on." A TV
counts as on when its plug says that it draws 20 watts or more, or measures nothing. When something needs you,
that comes instead: "A window is open in here and it is 12.4°.", "Water found.", or "17.5° in here. Two things
are not answering." A room that nothing measures starts with what is on.

The line under it has the rest: the humidity, the heating while it is on, whether the windows and doors are
shut, and whether anybody is there. A presence sensor gives "somebody in the room" or "nobody seen", and a
motion sensor or a camera gives "movement now" or "no movement". Where a room has both kinds, the one that sees
something speaks, and the presence sensor first. The line ends with where the temperature came from, unless the
line is long already. On a phone it leaves that out when a sensor of the room's own gave it and there is
something else to say. The temperature is from the best thing in the room that measures the air: a temperature
sensor, else a presence sensor that has its temperature sampling switched on, with the average where there are
several, else the thermostat on the wall, or the radiator's valve, which often reads a degree or so low. Two or
more of these are never averaged, as they sit in different places, so the line gives each of them. A device that
is off, in error or not heard from is never used.

**One button for the lights.** Where a room has two lights or more. It says **All lights off** when any is on
and **All on** when none is. A fire among the lights goes with them, and then it says **All lamps and fire
off**. A fan among the lights is left as it is, on or off, and has its own switch. On a tablet the button stands
beside the line under the sentence.

**Lights.** Each with what it is doing, "On at 40%" or "On, using 35 W", and its switch. One that dims has a
slider under it. One that changes colour has **Warm white**, **Movie** and **More colours**, which opens the sheet
with the colours. The button that you pressed is red until the lamp shows the colour. If a lamp has not shown it
after a few seconds, its row says "Sent". A fan among the lights stands here as well. In a room with more than
fourteen lights the first twelve are shown, and **Show them** opens the rest.

**Fire.** With Broadlink RF 1.4.0 or later and a power meter on the fire, the row says what the meter shows:
"Heater on, using 1,850 W", "Flame only, using 12 W" or "Off since 9:07pm yesterday". "Did not respond" means that
the fire ignored a press, and "not confirmed" that the meter cannot be read. A fire with no meter shows only the
last thing sent to it.

**Heating.** The same card as on the [Heating](heating.md) page, for this room's radiators: what the room's
sensor reads, what the valve reads and what it is meant to be, with minus and plus to change it. In a room with
no sensor a radiator's card opens with what its valve reads. A radiator's name, which has a small arrow beside
it, opens [its own page](heating.md#a-radiators-own-page). Where the EvoHomeControl plugin runs the heating,
[a change lasts for an hour](heating.md#a-change-for-an-hour), and **Timetable** opens that same page, or the
Heating page where the room has two radiators or more. In any other house that link says **All radiators**, or
**All heating** in a room with only a wall thermostat or a heated floor, and opens the Heating page.

**Windows and doors.** An open one is in red and says since when: "Open since 9:12am". One that is shut says
when its sensor was last heard from: "Shut. Heard 5 minutes ago". A garage door or a gate has a button here,
**Open** or **Close**, or **Open or close** where no sensor says how it stands. The button is red while the door
moves, and stays so until the door's own sensor shows that it has arrived. A lock says how it stands and has no
switch. If that door is one of your favourites, **Door button** goes to it on Home. A door that cannot be read is
never called shut. Once you have chosen on [Night check](nightcheck.md) which windows and doors count, one that
does not count, such as a door between two rooms, may stand open without being red.

**TV and sound.** Each with its switch and what it is using. A TV that draws less than 20 watts is "On standby":
its plug is on, and the TV is not. A speaker draws much the same whether it plays or not, so while the TV is on
standby or off, the sentence at the top does not say that the sound is on. Two or more have one button for all
of them, **All off** or **All on**. If some of them do not do as they were told, it says so: "3 of 5 went off".
A plug among the room's other plugs stands here as well when its name says that it is a TV's and it measures its
power.

**Appliances.** A washing machine or a dryer says "Running", "Door open" or "Idle", what it is using, and how
its last cycle went. One that is switched off at the wall reads "Off since 2:04pm yesterday. Normal when the
machine is off." A fridge or freezer watched by Appliance Monitor has its verdict instead, and a sentence that
sets it beside its usual. If its plug does not answer it is in red, as nobody can then tell that it is cold.

**Plugs**, and other switches such as one for floor heating. Each has its switch, with no button for all of
them, as a freezer or a router could be on one. A fan with speeds is here as well, with its switch, unless you
have put it elsewhere on the Settings page. What [must stay on](settings.md#must-stay-on), such as a freezer,
says so and has no switch. A plug that its own setting holds on, as a Zigbee plug in its metering-only mode is,
says "Stays on" where its switch would be.

**Sensors.** What each sees and its battery, with its temperature and humidity at the right. A presence sensor
sees somebody who sits still or sleeps, so it says "Somebody there" or "Nobody seen". A motion sensor and a
camera say "Movement" or "No movement", and a leak sensor "Wet" or "Dry". A sensor counts as a presence sensor
when its name in Indigo has the word presence or occupancy in it, and not motion, movement or PIR. A battery at
20% or less is in red with "Change it soon". A sensor that has been silent for more than three hours says when
it was last heard, "Nobody seen. Heard 5 hours ago", and its temperature is left out. That is no fault, as it
may have had nothing to report. One that is there for its temperature is in red once it is that old: "Not heard
from since 7am". With more than six sensors in a room, or more than six windows and doors, those that are well
become one line, and **Show them** opens it. One that is open, not answering or low on battery stays in sight,
and so does a door with a button.

**Camera.** Every camera that names this room, as a still that fades into the next. Press one and the Cameras
page opens with that camera large, and live when the connection allows it. Two or more stand side by side under
the rest of the page. A picture over two minutes old says when it is from.

**Air.** An air purifier, with its speed and what it says of the air. Its controls are on the [Air](levoit.md)
page.

## The small i

The *i* on a row opens a sheet about that device. First its plain readings: what it is doing, its battery, when
it was last heard from. Then its name in Indigo, its model and its number. **All readings** and **The full
record** are folded under them. A thing that measures its power has a link, **What it uses and costs**, to
[its own page](meter.md), and a sensor that sends a temperature or a humidity has one, **History**, to its [chart](timeline.md#chart). Press **Close**, or beside the sheet, to go back to the room.

## When something is wrong

- What needs you is red in its row. A lamp, a plug or a sensor that its plugin cannot reach is amber, as it can
  wait. The sentence at the top counts both. A lamp that has only gone quiet, as one switched off at the wall
  does, is neither, and the line under the sentence names it.
  [What the colours mean](../using.md#what-the-colours-mean) has the whole rule.
- A window, a door or a lock that does not answer or reports an error is never called shut or locked, and the
  words at the top say so: "Cannot tell if the left window is shut."
- A press that fails says why in its row, for ten seconds. See
  [Controls, confirmation and the PIN](../using.md#controls-confirmation-and-the-pin).
- If the readings stop, the sentence says "Cannot tell: the readings have stopped.", and the line says when the
  last ones came. See [Live, or out of date](../using.md#live-or-out-of-date).
- A room that is not in the list says so. The row over it has the rooms there are.
- A room with nothing in it says "There is nothing to show in this room yet." Choose its devices on the Settings
  page, under Rooms. If it is not a room, untick its folder there.

## Where the data comes from

| Part | Source |
|---|---|
| Which things are in the room | `rooms.json`, written by the plugin from Indigo's device folders and names, and each room's own settings on the Settings page |
| What they are doing, and the radiators' timetable | the device list that every page shares |
| A boost, a change made by hand and the reason for a setting | the plugin's `evoHomeStatus`, where the EvoHomeControl plugin runs the heating |
| Which windows and doors count | your choice on Night check |
| Warm white and Movie | `config.js`, written by the plugin |

## Refresh

Every 3 seconds. A boost, a change made by hand and the reasons are asked for every 15 seconds. A camera's picture is asked for
every 2 seconds at home, every 3 away from it and every 15 through the Indigo reflector, and fetched only when it
has changed. If you change what is in a room on the Settings page, a page that is open takes it over within a
minute.

## What you can do here

- Switch and dim any light, and give it a colour.
- Turn the room's lights off or on together. The `mainLight` in the [room
  extras](../configuration.md#room-extras) is left out of that.
- Switch the TV and the sound, one by one or together.
- Make a radiator warmer or cooler, a degree at a time.
- Open or close a garage door or a gate.
- Switch a plug.
- Go to another room, to a radiator's own page, to the timetable, or to a camera.

## Worth knowing

- A room with nothing set for it still gets sensible groups. A garage door, an appliance, a TV and the plugs are
  there only once they have been set for the room, on the Settings page.
- A device that is disabled in Indigo has no row. The exceptions are an appliance and a door that have been set
  for the room, which say that they are disabled. Such a door is in red, as nobody can tell how it stands.
- The name of the room is left out of each thing's name, so "Kitchen Ceiling Lights" is "Ceiling Lights" in the
  Kitchen. Its full name is in the sheet behind the *i*.
