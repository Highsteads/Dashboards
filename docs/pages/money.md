---
title: Money
parent: Every page
nav_order: 41
---

# Money — `money.html`

<video controls playsinline preload="none" width="860" poster="../video/money.jpg" aria-label="A film of Money, part by part" style="max-width:100%;height:auto">
  <source src="../video/money.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 18. The words are on the screen, and there is music. The amounts are blurred.*

![Money, in my own house: what today has cost beside the standard tariff, how the last 30 days add up, and how much of the cost of the panels and battery has come back](../screenshots/money.png)

What electricity has cost, and how much better off the house is with its panels, its battery and its tariff. It took the place of **Cost** and **Savings** in 3.113.0, which had the same figures worked out two ways. An old bookmark, favourite or Home Screen icon of either still opens it, and one of Savings opens it at what has been saved since the first day.

**Better off** always means one thing here: less than the same electricity would have cost on Octopus's standard tariff, Flexible Octopus, with no panels and no battery, its standing charge included. The bills themselves, with the gas, are on [The whole bill](bill.md), and each payment for helping the grid is on [Paid on top](sessions.md).

It needs SigenEnergyManager. Without that plugin the list of sections leaves the page out, and a bookmark to it opens Home. A guest's device is not offered it.

## Down the page

**The sentence.** The last 30 days, whatever you have chosen below: "£62 better off in 30 days: electricity cost £90." Under it is what the same days would have cost on the standard tariff, what you were paid on top for free hours and for helping the grid, and which days are counted.

**Today so far.** How much better off you are today, and the sum it comes from, which you can follow from the first row to the last. It adds up what was bought and at what price, the standing charge and what was sold, which is the cost so far. Then it takes off what the battery holds beyond what it held at midnight, which is paid for and not yet used, and sets what is left against the standard tariff. The last row is the figure you began with, and it is the one on [Home](hub.md) and [Energy](energy.md). In the first minutes after midnight the card waits for the new day's figures. Under it are yesterday, and what the gas has come to this month where there is gas, over the days that Octopus has settled.

**How it adds up.** Pick 30 days, 3 months, this year or everything on record. In the first weeks there are fewer to pick from, because a choice that holds the same days as everything on record is left out. This device remembers your choice. The rows go from the standard tariff down to what electricity really cost, and then take off what was paid on top. The last row is how much better off that leaves you, against the first. Each step changes one thing, so every pound is in exactly one row, and the rows always add up to the penny. Press a row to see what it means.

1. **On the standard tariff.** The electricity the house used, less what is lost as the battery fills and empties (you would not lose it without a battery), every kWh at the standard price, with the daily standing charge.
2. **Solar.** The same use with the panels and no battery. Each half hour the house uses what the panels are making, buys any shortfall at the standard price and sells what is left at the standard export price (Outgoing Octopus). If you have set an export limit in Settings it sells no faster than that, and sun over the limit earns nothing. Where you are paid nothing for what you send out, it earns nothing here either. Half hours smooth out short peaks, so the figure is about right and not to the pound.
3. **Your tariff's prices.** The same energy, half hour by half hour, at the prices you were really on, with their standing charges. In some months this is a plus: the tariff costs a little more until the battery uses its cheap hours.
4. **Battery.** What the meters recorded, at those prices.
5. **Paid on top.** Axle's grid events and monthly top-ups, and what Octopus pays back for free hours.

**Since your first day.** Everything since records began, how much of what the system cost has come back, and when it will have paid for itself at this pace. Beside each other stand what it saves in a year and what the installer's quote promised, for the money and for the sun. The money paid on top has a row of its own, because it is not in the pace.

**Prices.** What a unit costs to buy and pays when you sell it, now and for the rest of the day, by the names of the hours. On Tracker it is today's price and tomorrow's once Octopus has given it. On Agile it is the price now, with a link to [Battery plan](plan.md). Under it are the standing charge and the standard price, and for a few weeks either side of a quarter day that the standard price moves, and from what to what.

**Each month.** How much better off, and what electricity cost. The last four months are there at first and a button shows the rest. A month that is not whole says how many days it has.

**Each day.** The last 30 days as bars, with a dashed line for what each would have cost on the standard tariff. The sentence over it sets the last 7 days beside the 7 before and names the dearest day. Where either week had money back for free hours it says how much, because that is not in these figures and The whole bill takes it off. In the first week it says what the days so far came to. **Show as a table** has the figures.

**More about money.** The way to The whole bill, Paid on top and Plugs, each with a word of what is there.

**How the figures are made.** Five parts, closed until you press them:

- **Week by week**: how much better off each week was, with the solar made under it, so a poor week shows whether the sky was to blame. Above them are the best day and the poorest, ranked without the money for grid events. A free-hour credit counts for the day of its free hour, and a day still waiting for one is left out of the ranking.
- **Every month in figures**: what was bought, the standing charge, what was sold, what it cost and how much better off, a row a month with a total for the year. Where there is more than one year you pick it. On a phone each month is written out as a short list.
- **Tariff by tariff**: each tariff you have been on, its days, how much better off you were on it in all and a day, and the solar a day it had to work with.
- **Where the electricity came from**: the sun as it was made, the sun through the battery, the grid through the battery and the grid as it was used, and where the solar went. The battery is taken as a mixed store: energy bought at night and put in it comes out as grid energy.
- **How this is worked out**: which days are counted, what is left out or estimated and why, how the figure for a year is made, and how far this page stands from the bills Octopus has sent.

## The figure for a year

It is a full year, day by day. A day on record counts its record. A day with no record is filled from the day the same distance the other side of 21 December, when the sun is at the same height and the same trees shade the roof. It counts the solar that day made and what it saved, at that day's prices. If that day has no record either, the nearest to it within a week stands in, and if there is none, the same date a year earlier.

The page says how much was filled this way, and whether that makes the figure a cautious one. If any day of the year has nothing to stand in for it, there is no yearly figure and no payback date, and the page says so. A new system waits most of its first year for one. Once a full year is on record it is the last 365 days.

## Settings

On the **Settings** page, under **Money**, enter what the system cost, the date it started working and, if you have them, the yearly saving, yearly solar and payback that the installer's quote promised. You can also give the most you may send to the grid, in kW. All of them are optional: without a cost the page leaves out how far it has paid for itself.

## Where the numbers come from

- **Energy** comes from SigenEnergyManager's daily records and its half-hourly ones. Each day's half hours are scaled to that day's own totals, so a gap in them loses nothing.
- **Standard prices** are Octopus's own published Flexible Octopus and Outgoing Octopus prices for your region, read from its public price list (no account needed, only the region letter) and kept for a day. If Octopus cannot be reached the last copy is used, and the page says how old it is.
- **Your prices** are the ones SigenEnergyManager recorded for each half hour, and Octopus's published Flux export bands while you are on Flux.
- **Settled days** use SigenEnergyManager's sum for the day, made once Octopus has settled it. The others are priced from the house's own meter.
- **What was paid on top** comes from SigenEnergyManager's records of Axle and of the free hours.

## Refresh

Today and the prices every 30 seconds, the record every 15 minutes, and the bills once an hour. The first sum after a restart of the plugin takes some seconds, and today does not wait for it.

## Worth knowing

- **Pennies.** Each day is rounded to the penny once, and every total is the sum of its days, so the months, the steps and the total never differ by a penny.
- **Paid nothing for what you send out.** The page then has no column for what was sold, and calls that energy "sent to the grid".
- **An older SigenEnergyManager.** One that sends no half hours leaves out the steps between the standard tariff and what you paid, and where the electricity came from, and the notes say so.
- **When SigenEnergyManager stops sending.** The last figures stay, with the time they are from, for up to two days, and the page says that nothing has come since. After that it says that the figures could not be worked out.
- **Electricity can come out a little too cheap here.** What was sold is counted by the house's own meter, which can read a little more than Octopus's. The notes say how far apart the two are, where there is a bill to go by.
- **Electricity only.** Gas, battery wear and OctoPoints are not counted.
- **No standard price, no comparison.** Where SigenEnergyManager does not say which region you are in, or Octopus's price list cannot be read, the page says what electricity cost and why there is nothing to compare it with. It never shows a saving of nothing in its place.
- A day whose record does not add up, typically one rebuilt from the Sigenergy app with the solar missing, is left out, and so is a day for which no price can be found. The page names them.
