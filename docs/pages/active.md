---
title: What's on
parent: Every page
nav_order: 12
---

# What's on

![What's on, in my own house: six lights on indoors and four outside, what draws power now, what must stay on, and three things that are on and drawing nothing](../screenshots/active.png)

Which lights are on, what is drawing power, and everything else that can be switched. Use it when you want to
turn something off and cannot remember which room it is in.

## What it needs

Your Indigo devices. Plugs that measure power make the figures useful. SigenEnergyManager adds the house's total.

## Down the page

This is the order on a phone. A tablet has two columns and a Mac three. An empty part is left out, and each thing
appears once.

**The sentence.** It names the lights on indoors: "Three lights are on: hall, kitchen ceiling and bathroom." More
than four are counted. "Only the outside lights are on." means none inside. The line under it lists what is on
outside, a lamp not answering, and the biggest thing drawing power: "The biggest that is measured is the dehumidifier,
at 184 W." It may add "About 400 W is going to things that do not measure it."

**Should be on.** Appears only when something that [must stay on](settings.md#must-stay-on) is off, such as a
freezer. It is pale red, with **Turn it on**.

**Lights on.** Indoor lights, each with a switch, and a slider if it dims. With two or more there is one button,
such as **Turn these 3 off**. It turns off the lights in this list and nothing else, at one press.

**Outside.** Lights on in places outside (a room named garden, drive, patio, porch, yard, terrace or outside).
Each has its own switch. No button turns them all off, as many are meant to stay on all night. A Garden Room or
Garden Office is a normal room.

**Not answering.** Devices the house cannot reach, with no switch, as a press would go nowhere. Errors are red,
devices the plugin cannot reach amber. A plug switched off at the wall reads "Off since 4:57pm yesterday. Normal
when the machine is off." That is never said of a lamp, a fridge, a freezer or anything that must stay on.

**Using power now.** Anything else drawing a watt or more, biggest first, with a bar and a switch. The first line
reads like "691 W on the 34 that measure it, of the house's 1.09 kW." A fire measured by the Broadlink RF plugin
says "Heater on" or "Flame only". From 500 watts it is always the heater.

**Must stay on.** How many there are and what they use. **Show them** lists each. There are no switches, so a
stray tap cannot turn off a freezer, a server or the network. The link below opens Settings, where you choose
them.

**On, not running.** Switched on but drawing less than a watt, less than you have set as
[running](settings.md#what-counts-as-running), or not measuring. It is headed **Also on** where nothing measures.

**Off.** Everything else that can be switched, set out by room when more than three. Turn things on here.

**The locks.** One line at the foot, "The front door is locked.", which opens [Home](hub.md). An unlocked, jammed
or silent lock is red. No lock can be worked from this page.

Long lists fold behind **Show them**. The name of a device that measures power opens
[its own page](meter.md). Any other name opens its [chart](timeline.md#chart). A guest has neither.

## What a press does

A switch is red until the device shows what you asked for, and pressing again meanwhile sends nothing. If nothing
changes, the row says so in red and the switch goes back. See
[Controls, confirmation and the PIN](../using.md#controls-confirmation-and-the-pin). A row stays where it is while
you use the page. Ten seconds after your last touch it moves to its new part.

## Which things are here

| Thing | Where it goes |
|---|---|
| A light | What is under Lights on a [room's page](room.md). Outside a room: a dimmer, or a switch with a word such as light or lamp in its name, but not a plug |
| A plug or switch | Everything else Indigo can turn on and off |
| A fan | With the other things, not the lights |
| A lamp that cannot say whether it is on | With the other things, as its state is only the last command |
| A relay working a garage door | Not here, if a room's door names it, or the door's own device does |
| A switch with door, gate or garage and then "opener" in its name | Not here, as a stray tap would open the door |
| A geofence | Not here, as a tap would say you had gone out |
| A plug held on by its own setting | "Stays on" in place of a switch |
| A purifier or radio fire that names its plug in its own settings | One row with its plug. While off or unreadable, the plug has its own row |
| A device disabled in Indigo | Not here |

In a sentence, or under a room heading, names are shortened: "Dehumidifier Plug" reads "Dehumidifier".

## Worth knowing

- The total never counts a device that is not answering.
- If a freezer or server is under **Using power now**, tick it under **Must stay on** on Settings.
- If the house has not answered for fifteen seconds, the page speaks of the past: "Three lights were on at
  8:45am". See [Live, or out of date](../using.md#live-or-out-of-date).
- A guest can see the page but cannot switch anything.
