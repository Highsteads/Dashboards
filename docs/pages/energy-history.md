---
title: Energy history
parent: Every page
nav_order: 38
---

# Energy history — `energy-history.html`

![Energy history, in a made-up house: where the last 24 hours of energy came from and where it went, a bar for each half hour](../screenshots/energy-history.png)

Where the energy came from and where it went over the last day, two days, week or month, what a usual day looks like, and this week beside last week. Needs SigenEnergyManager. It is under **Energy** in the list of sections.

## Down the page

**The sentence.** "The house used 12 kWh in the last 24 hours, and 33% of it was its own sun." The line under it says what was bought and what was sold. When part of the time has no record it says how much is missing, and when none of it has the sentence is amber.

**24 hours, 48 hours, 7 days, 30 days.** One choice for the sentence and the first chart. It is kept in the page's address, so a bookmark opens on the same one.

**Where it came from and where it went.** Two bars of the same length: what came from the sun, the battery and the grid, and what went to the house, into the battery and out to the grid. What the records cannot place stands at the end of one of them, as "Not accounted for" or "Lost on the way". Under them is the same through the time that you chose, with what came in above the line and what went out below it. A bar is half an hour for 24 and 48 hours, an hour for 7 days and a day for 30 days. On a phone it is an hour for 48 hours and three hours for 7 days, so that a bar can be told from the next. Where nothing was recorded the chart is empty, and a line under it says for how long. For one day in detail, use the link to [History](timeline.md): with 24 hours chosen it opens the day that most of them are in, yesterday until noon.

**A usual day.** What the house uses in each hour of a Monday, of Tuesday to Friday, of a Saturday or of a Sunday, as a dashed line, with today's hours as bars. It opens on today's kind of day. The dashes are the pattern that SigenEnergyManager plans the battery with, worked out from the last 18 weeks, and add up to what it plans for and not to a day that was measured. The sentence says how much that is, and how today compares with it so far. The thin line is the everyday pattern, all the days of the week together, and the words underneath say how that kind of day differs from it. Tuesday to Friday share one pattern because they are too alike to tell apart. A kind of day with fewer than six whole days recorded uses the everyday pattern and says how many it has. It needs SigenEnergyManager 5.122.0 or later, and is left out with an older one.

**This week and last week.** The last seven whole days beside the seven before them, with the difference, and where there is room how much that is in per cent. Once there is a year on record the same week a year ago joins them, taken 364 days back so that the days of the week are the same. It is there once there are 14 days on record.

**The inverter's count against Octopus's**, closed until you press it. What the inverter counted as sold on each day beside what Octopus counted, with the difference and a verdict. A line under the heading says when a day needs a look. Octopus sends its figures a few days late, so the newest days say "not settled yet".

## Where the numbers come from

- **24 hours, 48 hours and 7 days** are SigenEnergyManager's half-hourly records, and **30 days** and the two weeks its daily ones.
- **Its own sun** counts what went straight from the panels to the house and what came back out of the battery, with the battery taken as a mixture of sun and bought power. The page reads four days or a week of half hours for it, because the battery holds the sun of the days before. For 7 days it is often given for the last few days alone, because what the battery held a week ago is not known. For 30 days it is the figure from [Savings](savings.md).
- **A usual day** is SigenEnergyManager's `/api/day-patterns`, and the count against Octopus its `/api/export-sync`.

## Refresh

The half hours every 5 minutes, the days and the usual day every half hour, the count against Octopus every hour. The page asks one thing after another, and what you are waiting for first. When nothing new has come for 12 minutes, or for an hour with 30 days chosen, it says what time the figures are from.

## Worth knowing

- After a stop of up to three hours SigenEnergyManager writes one record for all of that time. The chart spreads it evenly over the hours it covers, and says so.
- "Not known" in the table is a figure that was not recorded on those days. It is never shown as nought.
- The first bar and the last one can be shorter than the rest, because the time runs back from this moment.
