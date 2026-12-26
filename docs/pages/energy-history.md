---
title: Energy history
parent: Every page
nav_order: 38
---


# Energy history

![Energy history, in my own house: where the last 24 hours of energy came from and where it went, a bar for each half hour](../screenshots/energy-history.png)

This page shows where energy came from and went over the last day, two days, week or month.
It also shows a usual day, and this week against last week.
It needs the SigenEnergyManager plugin and is under **Energy** in the list of sections.
A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** Such as "The house used 28 kWh in the last 24 hours, and 11% of it was its own sun."
The line under it says what was bought and sold, and how much time has no record. With no record at all, it is amber.

**24 hours, 48 hours, 7 days, 30 days.** One choice for the sentence and the first chart. A bookmark keeps it.

**Where it came from and where it went.** Two bars: what came from sun, battery and grid, and what went to house, battery and grid.
Anything the records cannot place shows as "Not accounted for" or "Lost on the way".
Under them is a chart through time, with energy in above the line and out below.

- A bar is half an hour for 24 and 48 hours, an hour for 7 days and a day for 30 days.
- On a phone it is an hour for 48 hours and three hours for 7 days.
- Gaps in the records are left empty, with a line saying how long.
- The link to [History](timeline.md) shows one day in detail.

**A usual day.** Your house's usual use each hour on a Monday, a Tuesday to Friday, a Saturday or a Sunday, as dashes. Today's hours are bars.
The dashes are what SigenEnergyManager plans the battery with, from the last 18 weeks. They are not a measured day.
The thin line is the pattern for all days together. A kind of day with fewer than six whole days recorded uses that everyday pattern.
This part needs SigenEnergyManager 5.122.0 or later.

**This week and last week.** The last seven whole days beside the seven before, with the difference.
After a year of records the same week a year ago joins them. It appears once there are 14 days on record.

**The inverter's count against Octopus's**, closed until you press it. What the inverter and Octopus each counted as sold, day by day.
The inverter is the box that joins your panels and battery to the house. A line under the heading flags days that need a look.
Octopus sends figures a few days late, so new days say "not settled yet".

## Where the numbers come from

- **24 hours, 48 hours and 7 days** use SigenEnergyManager's half-hourly records. **30 days** and the weeks use its daily ones.
- **Its own sun** is what went straight from panels to house, plus sun that came back out of the battery.
  The battery is treated as a mixture of sun and bought power. For 7 days the figure often covers only the last few, because older battery contents are unknown.
  For 30 days it is the same figure as on [Money](money.md).
- **A usual day** and the Octopus count come from SigenEnergyManager.

The half hours are read every 5 minutes, the days every half hour and the Octopus count every hour.
If nothing new comes for 12 minutes, or an hour on 30 days, the page says what time the figures are from.

## Worth knowing

- After a stop of up to three hours, SigenEnergyManager writes one record for it. The chart spreads it evenly and says so.
- "Not known" means it was not recorded. It is never shown as nought.
- The first and last bars can be shorter, because time counts back from now.
