---
title: Cost
parent: Every page
nav_order: 4
---

# Cost — `cost.html`

![The Cost page](../screenshots/cost.png)

The Energy page counts kWh. This one counts pounds, and it counts them the way the bill does:
electricity and gas together, standing charges included. With SigenEnergyManager 5.155.0 or later a
settled day's electricity is priced from Octopus's own half-hour readings. Before that it is priced
from the house's own half-hour record, and the page says so. Gas and unsettled days are close estimates. **Needs the SigenEnergyManager plugin**, whose economics it
reads. Without it the menu drops the tile and a bookmark to this page opens the hub instead.

## Down the page

**Hero.** Saved today, in green: what the day would have cost with everything bought from the grid,
less what it did cost. Solar, the battery and buying at the cheap rate all count. A two-colour bar splits
it into import avoided and export earned, and the two add up to the figure to the penny. With
SigenEnergyManager's newer reply the first part counts what the battery holds against what it held
at midnight, and a line under the bar says how much that is ("Import avoided counts £1.20 for the
7.3 kWh more in the battery than at midnight.", or "Import avoided is after taking off" when the
battery holds less). If the change is not known, or only part of today was recorded, the saving is a
dash and the line says why. Three pills: whether today's bill is covered yet, the month's net
position, and the account balance. The line underneath gives import paid, what a grid-only day would
have cost, net grid for energy only, and the rates in force.

**Bills.** Three day cards — today, yesterday, the day before — each marked provisional or settled.
Every card gives the whole-house total, a bar showing what share of it export covered, electricity
split into unit and standing, gas split the same way, export earned, and the net. The verdict line
is in plain words: behind by an amount, on track and covering by an amount, or short because export
missed the bill. A free hour from Octopus is paid back as a credit. With SigenEnergyManager 5.155.0
or later a card for such a day has a "Free hours credit" line, and its net, cover bar and verdict count
it. A settled day's gas may read "Gas (about)": a meter in cubic metres is turned into kWh by a
factor, and Octopus's own factor changes a little each month. A line with a standing charge only is
not marked. The note under the row explains why provisional days move: gas has no live meter,
so a provisional day estimates it from the latest settled day, and the supplier settles about a day
in arrears.

**This month.** Net position, bill so far with the number of settled days, export so far with the
share of the bill it covers, days self-funded, the projected month net, and the balance. The line under the projection shows the bill, the export
and any free hours credit that make it up. With
SigenEnergyManager 5.155.0 or later any free hours credit is in the net and the cover bar, and the
tile says how much. Until a day of the month has
settled the figures show a dash and the line under the heading says so. There is no projection before
seven settled days. Then two
charts over the last 30 settled days: daily bill against export earnings as paired bars, and the
running net as a line, where above the axis means export has covered the bills.

**Week on week.** Electric bill, export earned and net for the last seven days against the previous
seven and the same week last year, with the percentage change. A week with a free hours credit in it
adds a line for the credit, which is in the net.

**Grid events.** Where the energy plugin takes part in demand-response events: available to
withdraw, lifetime earnings, this month, and earnings from events alone, then every window announced
or settled, newest first, with what it paid and how many kWh it counted. A pending window shows a
dash rather than a guess.

**Rates.** One tile for import and one for export. On a time-of-use tariff such as Octopus Flux
each tile lists every price, cheapest first, with the hours it applies, and marks the one in force
now. On a daily tariff such as Tracker the import tile shows today's rate with tomorrow's and its
direction, and a flat export rate shows as one figure. The export tile also gives tomorrow's
forecast surplus and what it is worth at the midday export price.

**Totals.** Week, month and year, each with days, the amount saved, grid-only cost, electric bill,
export earned, import paid and net grid, with a per-day average under every figure. If a day in the
period could not be priced, the row says so under its label, and its bill and net figures leave that day's
import out. The note
underneath defines each column — worth reading once, because "Saved" is a derived number:
grid-only minus electric bill plus export earned, plus, from SigenEnergyManager 5.155.0, any free
hours credit. These rows count money in and out, not what is in
the battery.

**Calendar months.** Every month of the current year with the same columns, the partial month marked
as such, and a year total. A year selector sits top right. The table follows the current year, so a
page left open over New Year moves on, unless you have picked an earlier one.

## Where the numbers come from

`sigenApi`, the same proxy as the Energy page, reading SigenEnergyManager's economics — which are
themselves built, for settled days, from Octopus's figures (its readings and prices from 5.155.0),
and from the house's own meter for the rest.

## Refresh

Every 30 s for the live hero, hourly for the settled history. The header states the cadence.

## What you can do here

Read it, switch the calendar year, and follow the link back to the Energy page. No controls.

## Worth knowing

- Provisional and settled are not cosmetic. A provisional day's gas is an estimate and will move, a
  settled day will not.
- "Short — export missed the bill" means the day's export earnings did not cover the whole-house
  bill, which on a flat export rate is a statement about the weather rather than the tariff.
- "Grid-only" is the house's own use priced half hour by half hour at the rate in force when it was
  used (SigenEnergyManager 5.148.0 and later; earlier days keep the figure they were recorded with
  unless the half-hour record and the published prices still cover them).
- The Saved column compares against a grid-only counterfactual with the standing charge included, so
  it is not the same figure as "money saved" on any other page. The definitions note is there
  because the four money numbers on this page are all subtly different.
- The two parts under the day's saving add up to it to the penny: the first is the saving less the
  export. When it is negative it keeps its sign (from 3.73.5; it used to be shown as nought) and takes a
  name that fits. It is "More import than a grid-only day" when more was paid for import than the
  grid-only day would have cost, the battery left out. It is "Import and battery" when the battery is what
  decides it: on a winter morning, when the night charge has cost more than a grid-only day so far but is
  still in the battery, or when less was paid and only the fall in the battery takes it below nought.
  With an older SigenEnergyManager, which does not count the battery, the first of those is most
  mornings after a night charge.
