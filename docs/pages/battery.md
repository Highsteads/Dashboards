---
title: Battery health
parent: Every page
nav_order: 36
---


# Battery health

![Battery health, in my own house: the battery's level over the last 24 hours, then the battery, the mains, the inverter and the last power cuts](../screenshots/battery.png)

This page shows how the battery, inverter and mains are, with words that say whether each is good. The inverter is the box that joins the panels and battery to your house.
It needs the SigenEnergyManager plugin. It is under **Energy** in the list of sections, and **Inside the battery** on Energy opens it.
Nothing here changes what the battery does. A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** Such as "The battery is in good health and 85% full." It turns red or amber and says so when something needs a person:

- the mains is off, or its voltage is over the limit,
- the inverter does not answer or has raised an alarm,
- the battery is too hot or too cold,
- one of its modules (the stacked battery units) is much warmer or colder than the rest.

The line under it says how much is stored and what is going in or out.

**The last 24 hours.** How full the battery was, with its lowest and highest and their times, and what it took in and gave out today.

**Its health.**

| Row | What it says |
|---|---|
| Condition | How much it holds compared with new. From 98% "as good as new", from 90% "good", from 80% "a little worn", below that "worn" |
| Temperature | The average, lowest and highest, in °C. Best from 10° to 35°. It charges more slowly in the cold and warms itself first below 0° |
| Modules | How many, and whether they are evenly warm. Amber when one stands well apart |
| Holds | How much can be used when full |

**The inverter.** Whether it answers and when it last did, its alarms, and its temperature (amber from 80°).

**The mains.** Whether it is on, and the voltage and frequency. Selling raises the voltage by a few volts.
Up to 3 volts over the limit is amber, and the inverter carries on selling. Further over is red, as it may stop.
**Selling** shows when your tariff pays for it, as "Allowed" or "Held back" with the reason: a recent power cut, a storm watch or a pause.

**Power cuts.** How long the battery would run the house if the mains failed now, then the latest five cuts with times and lengths.
**Show all** gives the rest. "None on record." means none. The last line says if a grid event or storm is coming.
A grid event is a time when Axle pays for power from your battery. The line also says if Axle's list could not be read.

**Technical**, closed until you press it: cell voltage, how well the panel wires are kept from earth, the temperature spread and the label size.
Each has a line saying what it is. They get no verdict, because one figure alone does not show a fault.

A figure the inverter does not send is left out.

## When the readings stop

The sentence says since when, such as "The inverter has not answered since 9:12am.", and turns red after a quarter of an hour.
The old figures stay, under "The readings below are from 9:12am."
With panels and no battery, the page shows the inverter, mains and power cuts, and says there is no battery.

## Where the numbers come from

SigenEnergyManager reads them from the inverter. The time the inverter was last heard comes from the battery's device in Indigo.
Figures are read every 5 seconds and the chart every 5 minutes, while the page is in view.

## Worth knowing

- The power cut time assumes what the house uses now, down to the last 5%, which the inverter keeps. With the oven on it is short.
- The cell voltage barely moves through most of a charge. It matters only if it differs from other days at the same level.
- The panel wire figure falls in wet weather. The maker gives no limit. A steady fall over weeks is worth a call to your installer.
