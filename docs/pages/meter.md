---
title: Meter
parent: Every page
nav_order: 7
---


# Meter

![One meter, in my own house: the fridge-freezer's plug, with what it cost each day for a month, its watts over the last 24 hours, and its volts and current now](../screenshots/meter-detail.png)

This page is for one meter: what it costs, its last 24 hours, what it reads now and how far to trust it.
Open it from a row on [Plugs](plugs.md), a name on [What's on](active.md), or the *i* button in [a room](room.md).
**Plugs**, at the top, goes back to the list as you left it. A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** Such as "Utility Room Fridge-Freezer: under 1 W now.", then its room, whether it is on, when it last spoke and today's cost.
If it does not answer, the sentence says so in red or amber, and the figures below are its last.
A plug quiet because its machine is off reads "Off since Monday at 2:04pm. Normal when the machine is off."

**What it costs.** Today, yesterday, 7 days and 30 days, with a bar a day and a sentence such as "It costs about 48p a day, from 34p to 57p."
A meter with no energy count, or one disabled in Indigo, has no cost and the card says why. It also gives the price used and any plug feeding it.

**The last 24 hours.** Its watts, with least and most. Indigo records only changes, so each reading is held until the next.
A stopped meter's line ends at its last reading. A gap means a meter that sends its mains voltage was silent for over an hour.
Points are averages of a few minutes, so real peaks can be higher. **Set the watts that count as running** opens [Settings](settings.md#what-counts-as-running).

**Now.** Volts, current and power factor (how efficiently it draws power), whichever it sends. Power factor may be worked out. Old or implausible values are left out.

**How far to trust it.** Opens by itself only if something is wrong: the count and watts disagree, or the voltage cannot be right.
Otherwise it shows how far its volts are from the inverter's over seven days, and its last 24 hours of volts.
The inverter is the box joining panels and battery. Neither is calibrated, so this is a gap between two, not an error.
The comparison needs the SigenEnergyManager plugin.

**Energy and condition.** Its own counts, hours powered, temperature and signal, whichever it sends. A figure for an earlier day or month is named as such.

**Which one is this?** Its name, model, address, network name, device number and plugin. Useful to tell two similar plugs apart.

**Every reading it sends** and **How it is set up**. Anything like a password, key or pairing code shows as "(hidden)".

## Where the numbers come from

Readings come from the Indigo device every half minute. Costs are worked out as on [Plugs](plugs.md#where-the-numbers-come-from).
History comes from Indigo's SQL Logger, refreshed every ten minutes.

## What you can do here

Read only. Nothing here switches anything.
