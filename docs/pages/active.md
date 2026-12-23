---
title: What's on
parent: Every page
nav_order: 12
---

# What's on — `active.html`

![The What's on page as it was before 3.109.0](../screenshots/active.png)

*The picture shows the layout before 3.109.0.*

A flat alphabetical list of everything that can be switched, on or off, with a working control on every row.
When you want to turn something off and cannot remember which room it counts as, this is the page.

## Down the page

**All, Lights, Switches.** Three buttons at the top choose what the list holds. A plug counts as a switch,
whatever is plugged into it.

**The sentence.** How many things are on, and the watts being used now by the ones that measure their own:
"34 things are on. The 24 that measure their power are using 581 W." Anything that was on when last heard
and is not answering now is counted apart, and its last watts are left out.

**The list.** One row per device: the name, what it is doing ("On", "Off", "On at 30%", or "On, using 5 W"
where the device measures its own power), and the control on the right. A dimmable device gets a slider and
a switch. A plain relay gets one switch. A lock says "Locked" or "Unlocked". A device that is not answering
says so first, then the last it was heard to say, and its switch waits until it answers again.

## Where the data comes from

Indigo's `/v2/api` through the shared delta cache, with the plugin's `changedSince` endpoint keeping
the traffic down to devices that have actually moved. Which control a device gets is decided by its
capability (`supportsOnState`), never by its name — a guard shaped like a device name silently
disarms itself the day the device is renamed.

## Refresh

Every 3 s.

## What you can do here

Toggle or dim anything in the list. A toggle is confirmed from the device, not assumed: a device
whose communication is disabled, or whose plugin has stopped, swallows a command without an error,
so the page checks back a few seconds later and reverts the switch with a warning if the device
disagrees. Controls honour the PIN where the device is on the protected list, and a guest-paired
browser sees the page read-only.

## Worth knowing

- The watts in the sentence are only those of the devices that measure their power. The house as a whole
  uses more, and that figure is on the [Energy](energy.md) page.
- Some rows are things you would not want to switch off, such as the plug that measures a freezer. Put such
  devices on the PIN list, or hide them from the room pages with the room extras.
- If no update has arrived for fifteen seconds the page says so. See
  [Live, or out of date](../using.md#live-or-out-of-date).
