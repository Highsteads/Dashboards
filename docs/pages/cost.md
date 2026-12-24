---
title: Cost
parent: Every page
nav_order: 4
---

# Cost — `cost.html`

![The Cost page as it was before 3.109.0](../screenshots/cost.png)

*The picture shows the layout before 3.109.0.*

[Energy](energy.md) says what is going on now, with today's money in one card. This page counts pounds, and it counts them the way the bill does:
electricity and gas together, standing charges included. With SigenEnergyManager 5.155.0 or later a
settled day's electricity is priced from Octopus's own half-hour readings. Before that it is priced
from the house's own half-hour record, and the page says so. Gas and unsettled days are close estimates. **Needs the SigenEnergyManager plugin**, whose economics it
reads. It is under **Money** in the list of sections. Without that plugin the list leaves it out, and a
bookmark to this page opens Home instead.

## Down the page

**Saved today.** What the day would have cost with everything bought from the grid,
less what it did cost. Solar, the battery and buying at the cheap rate all count. A two-colour bar splits
it into what was saved on import and what the export earned, and the two add up to the figure to the penny. With
SigenEnergyManager's newer reply the first part counts what the battery holds against what it held
at midnight, and a line under the bar says how much that is ("Saved on import counts £1.20 for the
7.3 kWh more in the battery than at midnight.", or "Saved on import is after taking off" when the
battery holds less). If the change is not known, or only part of today was recorded, the saving is a
dash and the line says why. Three chips: whether today's bill is covered yet, what the month
has come to after export, and the account balance. The line underneath gives import paid, what a grid-only day would
have cost, net grid for energy only, and the average price paid and earned today.

**Bills.** Three day cards — today, yesterday, the day before — each marked settled or not settled yet.
Every card gives the whole-house total, a bar showing what share of it export covered, electricity
split into unit and standing, gas split the same way, export earned, and the net. The last line
says in plain words what is left to pay after export, or by how much export beat the bill. A free hour from Octopus is paid back as a credit. With SigenEnergyManager 5.155.0
or later a card for such a day has a "Free hours credit" line, and its net, its bar and that last line count
it. A settled day's gas may read "Gas (about)": a meter in cubic metres is turned into kWh by a
factor, and Octopus's own factor changes a little each month. A line with a standing charge only is
not marked. The note under the row explains why a day that is not settled yet can move: gas has no
live meter, so that day takes its gas from the latest settled one and says "Gas (estimated)", and
Octopus settles a day about a day later.

**This month.** Electricity and gas after export, bill so far with the number of settled days, export so far with the
share of the bill it covers, days self-funded, the month at this rate, and the balance. The line under the month at this rate shows the bill, the export
and any free hours credit that make it up. With
SigenEnergyManager 5.155.0 or later any free hours credit is in the net and the cover bar, and the
tile says how much. Until a day of the month has
settled the figures show a dash and the line under the heading says so. The month at this rate waits for
seven settled days. Then two
charts over the last 30 settled days: daily bill against export earnings as paired bars, and the
running net as a line, where above the axis means export has covered the bills.

**Week on week.** Electric bill, export earned and electricity after export for the last seven days against the previous
seven and the same week last year, with how much more or less it was: a percentage, and pounds for the net. A week with a free hours credit in it
adds a line for the credit, which is in the net. A day that Octopus has settled uses its cost and standing charge,
as the totals do, and the others use their own saved prices.

**Grid events.** Where the energy plugin takes part in demand-response events: available to
withdraw, lifetime earnings, this month, and earnings from events alone, then the latest twelve,
announced or settled, newest first, with what each paid and how many kWh it counted. One that has not
settled says so rather than guess.

**Rates.** One tile for import and one for export. On a time-of-use tariff such as Octopus Flux
each tile lists every price, cheapest first, with the hours it applies, and marks the one in force
now. On a daily tariff such as Tracker the import tile shows today's rate with tomorrow's and its
direction, and a flat export rate shows as one figure. The export tile also gives tomorrow's
forecast surplus and what it is worth at the midday export price.

**Totals.** The last seven days, this month and the last 365 days, each with days, the amount saved, grid-only cost, electric bill,
export earned, import paid and net grid, with a per-day average under every figure. If a day in the
period could not be priced, the row says so under its label, and its bill and net figures leave that day's
import out. The note
underneath defines each column — worth reading once, because "Saved" is a derived number:
grid-only minus electric bill plus export earned, plus, from SigenEnergyManager 5.155.0, any free
hours credit. These rows count money in and out, not what is in
the battery.

**Calendar months.** Every month of the current year with the same columns, the month still running
marked "so far", and a year total. With more than one year on record there is a list to choose from. The table follows the current year, so a
page left open over New Year moves on, unless you have picked an earlier one.

## Where the numbers come from

`sigenApi`, the same proxy as the pages under Energy, reading SigenEnergyManager's economics — which are
themselves built, for settled days, from Octopus's figures (its readings and prices from 5.155.0),
and from the house's own meter for the rest.

## Refresh

Every 30 s for today's figures, hourly for the settled history. The line at the top gives the time of the last reading.

## What you can do here

Read it, switch the calendar year, and follow the links to Savings, Plugs and Energy. No controls.

## Worth knowing

- "Not settled yet" matters: that day's gas is an estimate and will move. A settled day will not.
- "To pay after export" is the part of the whole-house bill that the day's export did not cover, which
  on a flat export rate says more about the weather than about the tariff.
- "Grid-only" is the house's own use priced half hour by half hour at the rate in force when it was
  used (SigenEnergyManager 5.148.0 and later, and earlier days keep the figure they were recorded with
  unless the half-hour record and the published prices still cover them).
- The Saved column compares with a day bought wholly from the grid, the standing charge included, so
  it is not the same figure as "money saved" on any other page. The definitions note is there
  because the four money numbers on this page are all subtly different.
- The two parts under the day's saving add up to it to the penny: the first is the saving less the
  export. When it is negative it keeps its sign (from 3.73.5, before which it was shown as nought) and takes a
  name that fits. It is "More import than a grid-only day" when more was paid for import than the
  grid-only day would have cost, the battery left out. It is "Import and battery" when the battery is what
  decides it: on a winter morning, when the night charge has cost more than a grid-only day so far but is
  still in the battery, or when less was paid and only the fall in the battery takes it below nought.
  With an older SigenEnergyManager, which does not count the battery, the first of those is most
  mornings after a night charge.
