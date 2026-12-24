---
title: Savings
parent: Every page
nav_order: 29
---

# Savings — `savings.html`

What the solar panels and battery have saved, worked out step by step from your own meters, against the same house with neither on the standard capped tariff. It is under **Money** in the list of sections, and a link at the foot of the Cost page opens it. It needs SigenEnergyManager 5.146.0 or later.

## Down the page

**What was saved.** The total for the period you pick, which is the last month, three months, this year, or all of it since records began, and how much of the electricity the house used came from its own panels, straight away or through the battery. The page remembers the period you last picked. "This year" is offered once it has a day on record and the records go back further than 1 January.

**Step by step.** Six bars, each starting where the last one ended. Tap a bar to have it explained in words.

1. **No kit.** The electricity the house used, less what was lost in turning power round for the battery (you would not have that without it), every kWh bought at the standard capped price (Flexible Octopus), with its daily standing charge.
2. **Solar.** The same use with the panels and no battery. Each half hour the house uses what the panels are making, buys any shortfall at the standard price and sells what is left at the standard export price (Outgoing Octopus). If you have set an export limit in Settings, it sells no faster than that, and sun over the limit earns nothing. Half hours smooth out short peaks, so the figure is about right and not exact.
3. **Tariff.** That same energy, priced at the tariffs you were really on, half hour by half hour, with their standing charges.
4. **Battery.** What the meters really recorded, at those prices. On a day Octopus has settled, SigenEnergyManager's sum for the settled day is used instead.
5. **Extras.** Money paid for helping the grid: Axle's grid events and monthly top-ups, and Octopus's free-hour credits.
6. **Paid.** What the electricity really cost, or how much it paid you if you ended in credit.

Each step changes one thing, so every pound lands in exactly one bar and the bars always add up to the saving.

**Your own solar, Price per kWh, Paid on top.** How much of the house ran on its own sun, with the figure it would have reached with no battery. What each kWh cost on average, against the standard price. And the money paid on top, with what each part of it was.

**Paying for itself.** How much of what the system cost has come back, and when it should be paid off at this pace. If you have entered what the installer's quote promised, a table sets each promise beside what the system is on course for.

**How the yearly figure is worked out.** It is a full year, day by day. A day on record counts its record. A day with no record (not yet recorded, or left out because it does not add up) is filled from the day the same distance the other side of 21 December, when the sun is at the same height and the same trees shade the roof. It counts the solar that day made and what it saved, at that day's prices, with any money paid on top. If that day has no record either, the nearest to it within a week stands in. If none of those is on record in the last year, the same date a year earlier is used.

The note under the table says how much was filled this way. Days after 21 December filled from autumn ones make a cautious figure, because those weeks are usually sunnier than the ones that mirror them. Autumn days filled from spring ones may put it on the high side. If any day of the year has nothing to stand in for it, the page gives no yearly figure or payback date and says so. A new system waits most of its first year for one. Once a full year is on record, the figure is the last 365 days.

**Week by week.** The saving each week as bars, with the solar made each week as a line, so a poor week shows whether the sky was to blame. A paler bar is a week with fewer than seven days in it, and a week that cost more than it saved goes below the line. Under it, the best and the poorest day, ranked on what each day's energy saved, before any grid payments. A free-hour credit counts for the day of its free hour, and when the best or poorest day had one the sentence says how much of the figure it is. A day still waiting for its credit is left out of this ranking.

**Tariff by tariff.** Each tariff you have been on, its days, what it saved in all and a day, and the solar a day it had to work with.

**Every kWh.** Where the house's electricity came from (solar as it was made, solar through the battery, grid through the battery, grid as it was used) and where the solar went (used straight away, stored, sold). Where the solar went is shown as the meters had it, so that it adds up to what the panels made. The battery system's losses come off the house's figures only, so the solar used straight away is a little more in the second bar than in the first. The battery is treated as a mixed store: energy bought from the grid at night and put in the battery comes out as grid energy, not solar.

**Paid on top, line by line.** Each Axle payment and Octopus free-hour credit, newest first. A free-hour credit is shown on the day of its free hour, with the day it was paid when that is different. That needs a SigenEnergyManager that records the day, and otherwise the day paid is shown. A referral credit from Axle is listed but not counted, because the kit did not earn it, and a payment dated on a day with no usable record is listed but not counted either.

**How this is worked out.** Which days the figures cover, and anything left out or estimated.

## Settings

On the **Settings** page, under **Savings**, enter what the system cost, the date it started working, and, if you have them, the yearly saving, yearly solar and payback the installer's quote promised. You can also give the most you are allowed to send to the grid, in kW. Leave it blank if there is no limit. All of them are optional: without a cost the page leaves out how far it has paid back.

## Where the numbers come from

- **Energy** comes from SigenEnergyManager: its daily records, and its half-hourly records for the half-by-half-hour sums. Each day's half hours are scaled to that day's own totals, so a gap in them loses nothing.
- **Standard prices** are Octopus's own published Flexible Octopus and Outgoing Octopus prices for your region, read from Octopus's public price list (no account needed, only the region letter) and kept for a day. If Octopus cannot be reached, the last copy is used and the page says how old it is. Prices already read are kept, so an earlier day stays priced when Octopus replaces a product.
- **Your prices** are the ones SigenEnergyManager recorded for each half hour, and Octopus's published Flux export bands while you are on Flux.
- **Settled days** use SigenEnergyManager's sum for the day, made once Octopus has settled it. That is not Octopus's own statement, and the two can differ. The page says how close its own sums from the meters came to it on those days, which is a fair guide to the days not settled yet.
- **Axle payments and free-hour credits** come from SigenEnergyManager's records of them.

## Worth knowing

- The house's figure from your meters includes what the battery system loses. The page measures that share from your own half-hourly records (the rise in the house's figure when charging starts or stops in the dark), takes it off, and says how much. It is measured, so say "about", and it is a little less than the figure on [Energy history](energy-history.md). With too little to measure it, nothing is taken off and the page says the saving may be a little high.
- Electricity only: gas is not counted, and nor are battery wear or OctoPoints.
- A day is priced half hour by half hour when its half hours cover at least 20 of its hours. A day with less, or recorded only as a daily total (before SigenEnergyManager kept half-hourly records), is estimated, and the page says how many there are.
- A day with no record at all is not counted, and the page says how many there are.
- A day for which no price can be found is left out of all the money figures, and the page says how many there are.
- A day whose record does not add up, typically one rebuilt from the Sigenergy app with the solar missing, is left out and counted.
- The figures are worked out at most every 15 minutes.
