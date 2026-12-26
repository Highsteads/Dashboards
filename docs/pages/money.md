---
title: Money
parent: Every page
nav_order: 41
---


# Money

<video controls playsinline preload="none" width="860" poster="../video/money.jpg" aria-label="A film of Money, part by part" style="max-width:100%;height:auto">
  <source src="../video/money.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 18. The words are on the screen, and there is music. The amounts are blurred.*

![Money, in my own house: what today has cost beside the standard tariff, how the last 30 days add up, and how much of the cost of the panels and battery has come back](../screenshots/money.png)

This page shows what electricity has cost, and how much better off you are with panels, battery and tariff.

**Better off** always means the same thing: less than the same electricity would have cost on Octopus's standard tariff, Flexible Octopus,
with no panels and no battery, and including its standing charge. The **standing charge** is the fixed charge you pay each day.
A **kWh** is the unit electricity is sold in. **Export** means power you send to the grid.

For real bills, including gas, see [The whole bill](bill.md). Payments for helping the grid are on [Paid on top](sessions.md).
The page needs the SigenEnergyManager plugin. Without it, the list leaves it out and a bookmark opens Home. Guests are not offered it.
Old Cost and Savings bookmarks open this page.

## Down the page

**The sentence.** The last 30 days, whatever you pick below, such as "£62 better off in 30 days: electricity cost £90."
Under it are the standard tariff cost, any extra payments and the days counted.

**Today so far.** Today's saving, with the sum behind it row by row:

1. what was bought and at what price, the standing charge, less what was sold, giving the cost so far,
2. less the value of any extra energy now in the battery, which is paid for but not used, or plus the value of what has been taken out since midnight,
3. compared with the standard tariff.

It matches [Home](hub.md) and [Energy](energy.md). Just after midnight it waits for new figures.
Below are yesterday, and this month's gas so far if you have gas, for days Octopus has settled. A day is **settled** once Octopus has sent its final figures.

**How it adds up.** Pick 30 days, 3 months, this year or everything. Choices that would hold the same days are left out, and your choice is remembered.
The rows go from the standard tariff to what you paid, then take off what was paid on top. Press a row for its meaning. Every pound is in just one row, and the last row is how much better off you are than the first.

1. **On the standard tariff.** What the house used, less battery losses, all at standard price, plus the standing charge.
2. **Solar.** The same use with panels but no battery. Spare sun sells at Octopus's standard export price (Outgoing Octopus).
   An export limit set in Settings caps it, and if you are paid nothing for export it earns nothing. It works in half hours, so it is approximate.
3. **Your tariff's prices.** The same energy at the prices you were really on, with their standing charges. In some months this costs a little more.
4. **Battery.** What your meters recorded, at those prices.
5. **Paid on top.** Axle's grid event payments and monthly top-ups, and Octopus's repayment for free hours.

A **grid event** is when Axle pays for power from your battery.

**Since your first day.** Everything since records began, how much of the system's cost has come back, and when it will have paid for itself.
It sets the yearly saving and sun beside your installer's quote. Extra payments have their own row and do not count toward the pace.

**Prices.** What a unit costs to buy and earns to sell, now and later today. On Tracker it shows today's and tomorrow's once published.
On Agile it shows only the price now, which changes every half hour. The standing charge, standard price and coming price changes are there too.

**Each month.** How much better off and what electricity cost. The last four show first. A part month says how many days it has.

**Each day.** Bars for the last 30 days, with a dashed line for the standard tariff. A sentence compares the last 7 days with the 7 before and names the dearest day.
Free hour repayments are mentioned but not in these figures. The whole bill takes them off. **Show as a table** gives the figures.

**More about money.** Links to The whole bill, Paid on top and Plugs.

**How the figures are made.** Five parts, closed until you press them:

- **Week by week**: how much better off each week was, with the sun made. It names the best and poorest days, leaving out grid event money. A free hour repayment counts on the day of the free hour, and a day still waiting is left out.
- **Every month in figures**: bought, standing charge, sold, cost and saving, with a yearly total.
- **Tariff by tariff**: each tariff's days, saving and sun a day.
- **Where the electricity came from**: sun used directly or through the battery, grid used directly or through the battery, and where solar went.
  Energy bought at night and stored counts as grid energy.
- **How this is worked out**: what is counted, left out or estimated, and how far the page is from your real bills.

## The figure for a year

This is a full year, day by day. A day with no record is filled from the day the same distance the other side of 21 December.
The sun is then at the same height, so the same trees shade the roof. Its solar and saving are used.
Failing that, the nearest recorded day within a week is used, then the same date a year earlier.

The page says how much was filled, and whether that makes the figure cautious.
If any day cannot be filled, there is no yearly figure or payback date. A new system waits most of its first year.
Once a full year is recorded it uses the last 365 days.

## Settings

On **Settings**, under **Money**, enter the system cost and start date. You can add your installer's quoted yearly saving, yearly solar and payback,
and the most you may send to the grid in kW. All are optional. Without a cost, the page leaves out payback.

## Where the numbers come from

- **Energy** comes from SigenEnergyManager's daily and half-hourly records. Half hours are scaled to each day's total, so gaps lose nothing.
- **Standard prices** are Octopus's published Flexible and Outgoing Octopus prices for your region. No account is needed.
  If Octopus cannot be reached, the last copy is used and its age is shown.
- **Your prices** are those SigenEnergyManager recorded, plus Octopus's Flux export prices while on Flux.
- **Settled days** use SigenEnergyManager's figure. Other days are priced from your own meter.
- **Extra payments** come from SigenEnergyManager's Axle and free hour records.

Today and prices update every 30 seconds, the history every 15 minutes, and bills hourly. The first sum after a plugin restart takes some seconds.

## Worth knowing

- Each day is rounded to the penny once, so all totals agree.
- If you are paid nothing for export, there is no sold column. That energy reads "sent to the grid".
- An older SigenEnergyManager that sends no half hours leaves out some steps and the sources, and the page says so.
- If SigenEnergyManager stops sending, the last figures stay, with their time, for up to two days. After that the page says they could not be worked out.
- Electricity can look a little cheap. Sales are counted by your own meter, which may read slightly more than Octopus's. The notes say how far apart they are, if there is a bill.
- **Electricity only.** Gas, battery wear and OctoPoints (Octopus's reward points) are not counted.
- Without a standard price, the page gives the cost and why there is no comparison. It never shows a zero saving instead.
- A day whose records do not add up, or has no price, is left out and named.
