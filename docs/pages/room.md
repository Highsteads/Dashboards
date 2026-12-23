---
title: Room
parent: Every page
nav_order: 9
---

# Room — `room.html?room=Name`

![A room page as it was before 3.109.0](../screenshots/living-room.png)

*The picture shows the layout before 3.109.0.*

One template serving every room. Which room it shows comes from the query string:

```
room.html?room=Living%20Room
```

Open it from the room's card on Home, from Every room or from the Floor plan. The small **Rooms** link over
the title goes back to Every room. Sections appear only when the room has something in them. Two of them,
Lights and TV, have a button at the right that switches the whole group, **All on** or **All off**.

## Down the page

**Temperature.** The room's air temperature comes first, from the best thing in the room that
measures it: a temperature sensor in the room, else the presence sensors that have their temperature
sampling switched on (averaged), else the radiator valve, which often reads a degree or so low. Two
or more radiator valves are never averaged, as they sit in different places: each gets its own card,
named from the valve ("Bedroom radiator", "Kitchen radiator" in the Hall). The figure is coloured in
the radiator tiles' four bands: blue under 16°, plain from 16° to 21°, amber from 21° to 24° and red
from 24°. The card says which, gives the humidity where the source has it, and says "heating" while a radiator in
the room calls for heat. A device that is off, in error or not heard from is never used, nor a
presence sensor whose sampling is off (its temperature is an old value), nor a thermostat ticked as
not measuring the room. A room where nothing measures the air has no card.

**Lights.** One card per light: the name, what it is doing ("Off", "On at 40%", or "On, using 35 W" where
it measures its own power), a small *i* that opens what Indigo knows about it, and a switch. A light that
is on has a blue switch on a pale blue card. A dimmer has a brightness slider underneath, and a light that
can change colour has buttons for its scenes (Warm white and Movie by default) and **More colours**, which
opens a full colour picker.

**Fire.** A relay the room extras mark as a fire, the same shape as a light card but kept apart,
because it is switched by RF and never tells the page it has actually lit.

**Fire with a power meter.** With Broadlink RF 1.4.0 or later and a meter set on the fire's relay,
the fire's card reads the meter wherever it sits, Lights included: "Heater on, using 1,450 W" in amber,
"Flame only, using 37 W", "Off", "Turning on…" while a command is on its way, "Did not respond" when the
fire ignored one, and "not confirmed" when the meter cannot be read.

**TV.** The AV group from the room extras, each with its switch, and the power it is using where it
measures it.

**Plugs and sockets.** Plugs from the room extras, a switch each, with no button for the group, as a
freezer or a router could be on one.

**Switches.** On/off devices from the room extras that are not lights, such as a floor-heating
switch: a switch each, with no button for the group, and never counted as a light.

**Movement.** Presence and motion sensors. Each says "Movement" with a blue dot, or "No movement", and when
it was last heard from ("heard 40m ago"). For a sensor that does not say when, it gives the time that its
record last changed ("updated 40m ago"). These are readings and not controls.

**Leaks.** Water sensors, "Dry" or "Wet". A wet one is pale red.

**Appliances.** A power meter paired with an ApplianceMonitor cycle device: live watts, Idle /
Running / Door open, and last-cycle stats, the cost in whole pence under a pound. A fridge or freezer paired with Appliance Monitor's
Fridge or Freezer Monitor shows its status instead (OK, Learning, or a problem in red such as
Running for too long), whether the compressor is running, and a sentence saying how it is doing
against its usual.

**Heating.** The room's radiator zones with the current temperature large, a setpoint stepper, and
the valve state. The same control as the Heating page, scoped to this room.

**Windows and doors.** Contact sensors with their state. An open one is pale red and says for how long
("Open for 12 minutes") from the plugin's own record of when it opened (3.74.0). A sensor not heard from for
longer than its limit reads "Not heard from". The room's temperature and humidity sensors stand in the same
row.

**Doors.** A garage opener or a gate, with a button that says **Press to open** or **Press to close**. After a
press the button is solid red and counts the seconds, until the door's own sensor shows that it has
moved. The tile is plain when the door is shut, pale red when it stands open, pale blue while it moves and
amber when it is stuck part-way. A door that cannot be read says so. It never says "Closed" by guesswork.

**Cameras.** Any camera whose entry names this room, as a still that fades into the next every three seconds,
fetched only when the picture has changed. A camera with no picture says "No picture". Tap one and the
Cameras page opens with that camera large, and live when the connection allows it.

A device that is switched off in Indigo has no tile. A room that is not on the list says so, and gives links
to the rooms there are.

## Where the data comes from

| Part | Source |
|---|---|
| Room membership and section titles | `rooms.json`, with per-room overrides from the Settings page |
| Device state | Indigo `/v2/api` through the shared delta cache |
| Which control each device gets | `capabilities.js` |
| Scene chips and colour presets | `config.js`, written by the plugin |

Classification into lights, motion, radiators and windows is automatic, from Indigo device folders
and names. Where it gets a device wrong, the Settings page has a per-room override.

## Refresh

Every 3 s.

## What you can do here

- Switch and dim any light, and run a light scene from its button.
- Turn the whole lights group on or off (the `mainLight` in the room extras is left out of that),
  or the whole TV group.
- Step a radiator setpoint.
- Open or close a door.
- Open the *i* on any device.

Motion sensors and contact sensors can only be read. Every control checks with the device afterwards,
rather than assuming the command landed. See
[Controls, confirmation and the PIN](../using.md#controls-confirmation-and-the-pin).

## Worth knowing

- A room with nothing set for it still gets sensible sections. A garage door or a gate to open, an appliance, a TV
  and the plugs are there only once they have been set for the room, on the Settings page.
- A missing device state is treated as unknown, never as a match: a sensor that has never reported
  cannot confirm a state it never saw.
- The page says when its readings came, and says so within fifteen seconds of their stopping. See
  [Live, or out of date](../using.md#live-or-out-of-date).
