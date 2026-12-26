---
title: The whole bill
parent: Every page
nav_order: 42
---


# The whole bill

![The whole bill, in my own house: today, yesterday and the day before, the month so far, the last two weeks, and Octopus's last bill beside this page's figure for it](../screenshots/bill.png)

This page shows what Octopus charges you for electricity and gas, with both standing charges, less what you sold and free hour repayments.
It also shows the bills Octopus has sent.

[Money](money.md) compares with a standard tariff. This page only adds up charges. Without gas on your account, gas lines are left out.
It needs the SigenEnergyManager plugin. Without it, the list leaves it out and a bookmark opens Home. Guests are not offered it.

Words used here: the **standing charge** is the fixed daily charge. A **kWh** is the unit electricity and gas are billed in.
A day is **settled** once Octopus has sent its final figures. A **free hour** is an Octopus offer of free electricity, repaid afterwards.

## Down the page

**The sentence.** Such as "June has come to £41.20 so far, electricity and gas." This is after sales and free hours.
The line under it says what those were, over how many settled days, and your Octopus account balance.
If Octopus has settled nothing for longer than usual, it says since when.

**Day by day.** Today, yesterday and the day before, with each charge and its kWh. The four charges make the bill.
Take off sales and free hours and you get what the day came to. Copied gas says which day it came from.
It also shows how much of each bill sales covered, and which days can still change.

**The month.** The bill before sales and free hours, what they took off, and what is left. After seven settled days it forecasts the month.
Gas has its own line.

**The last 30 days.** A bar for each settled day, bill above the line and sales below. Unsettled days are gaps.

**Electricity, week by week.** The last 7 days beside the 7 before, and a year ago once there is a year of records.

**What Octopus billed.** Your last Octopus bill beside this page's sum for the same days, line by line, with the difference.
Electricity and gas amounts include the standing charge. Earlier bills are folded underneath. This needs SigenEnergyManager 5.156.0 or later.

**How sure is the gas?** Closed until you press it.

## Where the numbers come from

- Days, month and account balance come from SigenEnergyManager, which reads what Octopus has settled.
- With SigenEnergyManager 5.155.0 or later, settled electricity is priced from Octopus's half-hour readings. Earlier versions use your own meter.
- Sales are counted by your own meter at Octopus's price.
- The bills come from your Octopus account.
- The weekly electricity figures are the same record Money uses.

Days and month update every 5 minutes, weeks every 15, and bills hourly. They change only when Octopus settles a day.

## Worth knowing

- Octopus settles a day about a day later. Until then today and yesterday can change.
- **Gas has no live meter.** An unsettled day copies the last settled day's gas. Gas is metered in cubic metres but billed in kWh.
  The conversion moves a little each month, so gas can be slightly out.
- A bill is not a calendar month. Octopus bills from the same day each month.
- **Free hours** are taken off the bill here. Money counts them as paid on top, so the two differ by that for the same month.
- A charge with no price yet has no figure, and no total. It is never shown as nothing.
- Only Octopus is supported. With another supplier no days are settled, and the page says so.
