---
title: Solar
parent: Every page
nav_order: 37
---

# Solar — `solar.html`

![Solar, in my own house in December: the day's sun hour by hour against the forecast, today so far, and the four sets of panels](../screenshots/solar.png)

What the sun has made today against what was forecast, what tomorrow should bring, and how each set of panels is doing. Needs SigenEnergyManager. It is under **Energy** in the list of sections, and the solar card on Energy opens it.

## Down the page

**The sentence.** "3.0 kWh so far, and about 4.6 expected: some sun." Once the day's sun is over it says what the day made and how that compares with the morning's forecast. The line under it has the power now and tomorrow's figure. A dull day, some sun and a bright day are judged by the size of your panels and the length of the day, so that a good day in December is called one. That needs an OpenWeatherMap key, for the times of sunrise and sunset.

**Hour by hour.** What was made in each hour as bars, with the forecast as a dashed line. For the hours that are over the dashes are the morning's forecast, and for those to come the latest one. With two or more sets of panels, **Each set** divides every bar between them and **All together** puts them back. An hour with no record is a gap and not a nought.

**Today against this morning's forecast.** The day's running total as a line, with the forecast's total as dashes. The pale band round them is how far out the forecast usually is. Over it the page says how far ahead or behind the day is, or that it is on the forecast when it is within a tenth of what was forecast by now (or 0.1 kWh, if that is more, and never beyond 0.3 kWh), whether that is within the usual error, and in how many of the daylight hours so far the sun was level with the forecast or above it. Under it is how good the forecast has been over the last days: how far out it was on an average day, and on how many it was too high and too low.

**The sets of panels**, when there is more than one. Each has its name, its size, its power now with a bar for how much of its size that is, what it has made today, and how much that is for each kW of its size, which is the fair way to compare a large set with a small one. A set that gives nothing while the others do is amber. The bars are in the sun's colour, and with **Each set** each takes the colour that it has in the chart.

**Tomorrow.** The forecast, the range that is likely, and how much of it should be spare to sell, with what that is worth.

**Since it was put in.** Everything the panels have made, the carbon dioxide that kept out of the air, and how far it would drive an electric car.

**How the forecast is made**, closed until you press it: how the forecast is turned up or down by what the last weeks really made, the size of the panels, and when the morning's forecast was read.

## The morning's forecast

SigenEnergyManager makes its forecast anew every half hour through the day, and each one knows more of the day than the last. Held against the newest, the sun is always about on forecast. So the Dashboards plugin keeps the first forecast of each day, and the day is measured against that one. It takes it soon after 12:45am, with no page open.

On a day when the plugin first saw a forecast after the sun was up, because the Mac was off in the night, for instance, the page goes by the latest one. The card is then called **Today against the forecast**, and says that the forecast is made anew through the day.

## Where the numbers come from

- **The totals, the powers and the forecast** are SigenEnergyManager's.
- **The hours** come from the SQL Logger's record of the inverter's solar meter. An hour's height is what the meter went up by, and the readings of the sets only decide how it is shared between them. An hour with no readings, and the next one if the meter rose over the gap, is left empty. Without that record the page uses SigenEnergyManager's half hours, and there is no choice between the sets.
- **The carbon** is worked out at 0.207 kg for each kWh, and a grown tree at 21 kg a year.

## Refresh

The power and the totals every 5 seconds, the hours every 5 minutes and the times of sunrise and sunset every half hour.

## Worth knowing

- There is no hour by hour for tomorrow, because SigenEnergyManager's forecast for it is one figure.
- Sets that face different ways and catch different shade make different amounts, so one that makes less is not a fault.
- When SigenEnergyManager or the inverter stops answering, the page keeps today's figures and says what time they are from.
