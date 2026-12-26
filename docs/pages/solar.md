---
title: Solar
parent: Every page
nav_order: 37
---


# Solar

![Solar, in my own house in December: the day's sun hour by hour against the forecast, today so far, and the four sets of panels](../screenshots/solar.png)

This page shows what the sun has made today against the forecast, what tomorrow should bring, and how each set of panels is doing.
It needs the SigenEnergyManager plugin. It is under **Energy** in the list of sections, and the solar card on Energy opens it.
A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** Such as "3.0 kWh so far, and about 4.6 expected: some sun." Once the sun has gone it compares the day with the morning's forecast: "3.3 kWh today, 0.8 more than expected."
The line under it has the power now and tomorrow's figure. The words for a dull, some-sun or bright day allow for your panel size and the length of the day.
That needs an OpenWeatherMap key, for sunrise and sunset times.

**Hour by hour.** Bars show what was made, and dashes the forecast: the morning's for past hours, the latest for hours to come.
With two or more sets of panels, **Each set** splits the bars by set, and **All together** puts them back. An hour with no record is a gap, not nought.

**Today against this morning's forecast.** The day's running total, with the forecast total as dashes. The pale band is how far out the forecast usually is.
The page says whether you are ahead, behind or on forecast, and whether that is within the usual error.
"On forecast" means within a tenth of what was due by now, at least 0.1 kWh and at most 0.3 kWh.
It also says in how many daylight hours the sun was level with the forecast or above, and how good the forecast has been lately.

**The sets of panels**, if you have more than one. Each has its name, size, power now, today's total and total per kW of size.
The last is the fair way to compare a large set with a small one. A set giving nothing while others work is amber.

**Tomorrow.** The forecast, its likely range, and how much should be spare to sell, with what that is worth.

**Since it was put in.** Everything the panels have made, the carbon dioxide saved, and how far that would drive an electric car.

**How the forecast is made**, closed until you press it.

## The morning's forecast

SigenEnergyManager updates its forecast every half hour, and each one knows more about the day.
Against the newest, the sun would always look on forecast. So Dashboards keeps the first forecast of each day, soon after 12:45am.

If the first one was seen after sunrise, perhaps because the Mac was off overnight, the latest is used instead.
The card is then called **Today against the forecast**.

## Where the numbers come from

- **Totals, power and forecast** come from SigenEnergyManager.
- **Hourly figures** come from Indigo's SQL Logger, which records the inverter's solar meter. An hour with no readings is left empty.
  So is the next one if the meter rose across the gap. Without the logger you get SigenEnergyManager's half hours and no split by set.
- **Carbon** is 0.207 kg for each kWh, and a grown tree takes in 21 kg a year.

Power and totals are read every 5 seconds, hours every 5 minutes, and sunrise and sunset every half hour.

## Worth knowing

- There is no hour by hour for tomorrow, because the forecast gives one figure.
- Sets facing different ways or in different shade make different amounts. A smaller total is not a fault.
- If SigenEnergyManager or the inverter stops answering, today's figures stay, with their time.
