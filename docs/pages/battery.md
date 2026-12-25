---
title: Battery health
parent: Every page
nav_order: 36
---

# Battery health — `battery.html`

![Battery health, in a made-up house: the battery's level over the last 24 hours, then the battery, the mains and the inverter, a word beside each figure](../screenshots/battery.png)

How the battery, the inverter and the mains are, each figure with a word that says whether it is good. Needs SigenEnergyManager. It is under **Energy** in the list of sections, and **Inside the battery** on Energy opens it. Until 3.112.0 most of this was on the Energy page.

Nothing on the page changes what the battery does.

## Down the page

**The sentence.** "The battery is in good health and 85% full." When something needs a person it says that instead: the mains is off, the inverter does not answer or has raised an alarm, the voltage is over its limit, the battery is too hot or too cold, or one module is much warmer or colder than the rest. It is then red or amber. The line under it says how much is stored, and what goes in or out now.

**The last 24 hours.** How full the battery was as a line, with its lowest and its highest marked. Over it are both with their times, and what the battery has taken in and given out today.

**Its health.**

| Row | What it says |
|---|---|
| Condition | How much the battery holds, against when it was new. From 98% it is "as good as new", from 90% "good", from 80% "a little worn", and under that "worn" |
| Temperature | The battery's average, with the lowest and the highest inside it. It is at its best from 10° to 35°, charges more slowly in the cold, and warms itself first below 0° |
| Modules | How many there are, and whether they are evenly warm. It is amber when one stands well apart from the others |
| Holds | How much of it can be used when it is full |

**The inverter.** Whether it answers and when it last did, its alarms, and its temperature, which is amber from 80°.

**The mains.** Whether it is on, the voltage and the frequency. Selling lifts the voltage by a few volts. Up to 3 volts over the limit is amber, because the inverter goes on selling. Further over is red, because it may then stop. The limit comes from SigenEnergyManager. **Selling** is there when you have a tariff that pays for it, and says "Allowed" or "Held back", with the reason: a recent power cut, a storm watch or a pause.

**Power cuts.** How long the battery would run the house if the mains went off now, then the latest five cuts, each with its time and how long it lasted. **Show all** gives the rest, and "None on record." means that there have been none. The last line says whether a grid event or a storm is on the way, and when Axle's feed of grid events could not be read the last time.

**Technical**, closed until you press it: the voltage of the cells, how well the panels' wires are kept from the ground, how far apart the modules' temperatures are, and the size on the battery's label. These have no verdict, because the figure alone does not say whether anything is wrong. Each has a line that says what it is and when it matters.

A figure that the inverter does not send is left out.

## When the readings stop

The sentence says since when, such as "The inverter has not answered since 9:12am.", and turns red after a quarter of an hour. The figures stay, under "The readings below are from 9:12am." In a house with solar and no battery the page has the inverter, the mains and the power cuts, and says that there is no battery.

## Where the numbers come from

SigenEnergyManager's status, which it reads from the inverter, and its half-hourly records for the chart, through the Dashboards plugin. When the inverter was last heard comes from the battery's own device in Indigo. The power cuts are SigenEnergyManager's own list.

## Refresh

The figures every 5 seconds and the chart every 5 minutes. Nothing is asked while the page is out of sight.

## Worth knowing

- How long the battery would last in a cut is worked out at what the house uses at that moment, down to the last 5%, which the inverter keeps. With the oven on it is a short time, and at 3am a long one.
- The cell voltage stays near the same figure through most of a charge, so by itself it says little. It matters if it differs from other days when the battery is as full.
- The figure for the panels' wires is lower in the wet. The maker gives no limit for it. A steady fall over weeks is worth a call to the installer.
