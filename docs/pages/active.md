---
title: What's on
parent: Every page
nav_order: 12
---

# What's on — `active.html`

![The What's on page as it was before 3.110.0](../screenshots/active.png)

*The picture shows the layout before 3.110.0.*

Which lights are on, what is drawing power, and everything else in the house that can be switched. When you
want to turn something off and cannot remember which room it counts as, this is the page. The layout described
here is new in 3.110.0. Before that it was one list from A to Z, with three filters over it.

## Down the page

This is the order on a phone. A tablet has it in two columns and a Mac in three. A part with nothing in it
is left out, and each thing stands in one part only, so nothing is counted twice.

**The sentence.** It names the lights that are on: "Three lights are on: hall, kitchen ceiling and porch."
More than four are counted, not named: "Nine lights are on." The line under it says what is drawing the
most power now, and which lamp is not answering, if one is not.

**Should be on.** Only there when something that [must stay on](settings.md#must-stay-on) is off, such as a
freezer. It is pale red, with **Turn it on** beside the heading.

**Lights on.** Each with its switch, and a slider if it dims. With two or more there is one button, such as
**Turn these 3 off**, which turns off the lights that are on and nothing else.

**Not answering.** What the house cannot reach has no switch, because a press would go nowhere. A device that
reports an error comes first, in red, with anything that must stay on. One that its plugin cannot reach comes
next, in amber, and then a lamp that has only gone quiet, which has no colour. A plug that has only gone quiet
comes last and reads "Off since 4:57pm yesterday. Normal when the machine is off.", because a plug has no power
of its own when it is switched off at the wall. A lamp, or a thing that must stay on, is never called normal.

**Using power now.** Everything else that is drawing a watt or more, the biggest first, with its watts, a bar to
compare it with the biggest, and its switch. Beside the heading is what the house is drawing where it is
measured: "575 W on the 23 that measure it, of the house's 1.18 kW". The rest of the house's figure is used by
things that do not measure their own power. The first figure also counts the lights and what is always on, where
they measure it, and a line under the list says so. A fire that the Broadlink RF plugin measures says "Heater
on" or "Flame only". The watts are in the row of its plug, so they are counted once.

**Always on.** What must stay on, with the total and, under **Show them**, what each is using. It has no
switches, so that a stray tap cannot turn off a freezer, a server or the network. The link under the list
opens Settings, where you choose what stands here.

**On, using nothing.** Switched on, and drawing less than a watt or not measuring its power. It is headed
**Also on** where nothing in it measures. A switch that is only a setting, such as a geofence or a virtual switch,
is here or under Off, and has no part in any count of power.

**Off.** Everything else that can be switched, with its switch, and a slider if it dims. More than three are
set out by room. This is where you turn things on.

**The locks.** One line at the foot, "The front door is locked.", which opens [Home](hub.md). A lock that is
unlocked, jammed or not answering is in red. No lock can be worked from this page.

Under Always on, On, using nothing and Off, a list of four or more is folded behind **Show them**. One that you
open stays open until you leave the page. In the other parts, of more than fourteen the first twelve are shown
and the rest are folded.

## What a press does

The switch is red until the device shows what you asked for, and pressing it again meanwhile sends nothing.
If the house refuses, or nothing changes, the row says so in red and the switch goes back. The words are in
[Controls, confirmation and the PIN](../using.md#controls-confirmation-and-the-pin).

A row stays where it is while you are at the page, so nothing moves under your finger. A light that you turn
off says "Off" where it stands, and the sentence and the button follow at once. Ten seconds after your last
touch it moves to **Off**. Something that changes by itself while you are there waits in the same way.

## Which things are here

| Thing | Where |
|---|---|
| A light | What stands under Lights on a [room's page](room.md). In no room: a dimmer, or a switch with a word such as light or lamp in its name, but not a plug |
| A plug or a switch | Everything else that Indigo can turn on and off |
| A fan | Among the other things, not the lights, whatever its room says. One with speeds is here too, with its switch |
| A lamp that cannot say whether it is on | Among the other things, as its state is only the last thing sent to it |
| A relay that works a garage door | Not here if a room's door names it (Settings, Rooms, Relays that work it). The button on that room's page opens and closes the door. Nor is the relay that a door's own device names in its settings |
| A switch with door, gate or garage in its name and then the word opener, such as "Garage Door Opener" | Not here, as a stray tap would open the door |
| A device disabled in Indigo | Not here: it cannot be switched |

In a sentence, or under its room's heading, a name is shorter than in Indigo: "Kettle Plug" is "Kettle", and
"Hall Lamp" under Hall is "Lamp". Under Not answering and under On, using nothing the name is whole, because
there it is the plug that is meant and not the kettle. A fire is called without the "On/Off" at the end of its
name, and its plug keeps its whole name, so that the two can be told apart. A screen reader always hears the
whole name.

## Where the numbers come from

| Part | Source |
|---|---|
| Every device | The device list that every page shares, asked for every 3 seconds |
| Which things are lights, and the rooms | `rooms.json`, written by the plugin. It is read again when a room changes |
| Watts | The device's own `powerWatts`, `power`, `curEnergyLevel` or `activePower`, or a meter whose figure is in watts |
| The house's total | SigenEnergyManager's device. Without it, or when it is more than 15 minutes old, the total stands alone |
| What must stay on | `mustStayOn` in `config.js`: what you ticked in Settings, what the plugin can tell by the name, and a meter that has no switch |

## Worth knowing

- The total never counts a device that is not answering, although it keeps its last watts in Indigo.
- If a freezer or a server is under Using power now, tick it in Settings under **Must stay on**. It then
  stands under Always on, without a switch.
- When you come from another page the list is there at once, from the last reading. The locks wait for the
  answer: "Checking the front door."
- If the house has not answered for fifteen seconds, the page speaks of the past: "Three lights were on at
  8:45am". See [Live, or out of date](../using.md#live-or-out-of-date).
- A guest can see the page, and nothing on it can be switched.
