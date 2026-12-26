---
title: Battery plan
parent: Every page
nav_order: 30
---


# Battery plan

![Battery plan, in my own house: the battery's level until this time tomorrow, what it does next step by step, and what tonight's charge will cost](../screenshots/plan.png)

This page shows what the battery is planned to do over the next day, step by step, and why.
It needs SigenEnergyManager 5.152.0 or later with its Flux strategy switched on, which is for the Octopus Flux tariff.
That plugin can also charge your battery and sell from it.

It is under **Energy** in the list of sections. Energy, Night check, Paid on top, Power flow and Coming up on Home link to it.

SigenEnergyManager makes the plan every five minutes, from the battery level, the sun forecast, your usual use and the prices.
This page only shows it. Nothing here changes what the battery does. A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** What is happening now, until when, and what comes next. The line under it says how full the battery is and should be,
its lowest point, and when it charges and sells. It is amber when the plan takes the battery within three points of what is kept back.
It is red when something is wrong, such as a power cut.

**The battery until this time tomorrow.** A solid line shows how full the battery has been since midnight, and dashes show the plan.
The cheap hours and the peak (the dear hours) are pale bands with their prices. A dotted line marks what is kept back.

- Above the chart is what the plan adds up to: "In these 24 hours: 2 kWh of sun, 27 used in the house, 31 bought, 12 sold."
- Small print under it says from when the plan uses today's prices, and why the plan stops early if it does.
- Times are the house's clock, even on a phone set to another time zone.

**What it does next.** Each step with its times, the battery level at start and end, what it does and why.
The current step begins with **Now**. A level that dips and recovers reads such as "80%, down to 70%, then 78%".
A charge or sale has its price. Power sent to the grid without being a sale says why: a grid event, or spare sun.
A grid event is a time when Axle pays for power from your battery.

**Tonight's charge.** How much will be bought and why: for the house, for what is promised, to sell at the peak, and kept back in case of extra use.
The price and expected cost are under it. From 2am until a little after 5am, if the battery is already full enough, only the next charge's time is shown.

**At sunrise.** Whether the battery lasts until sunrise, and how much should be left. After this morning's sunrise it means tomorrow's.

**What the plan leaves out**, such as a grid event not yet announced.

**In the manager's own words**, closed until you press it. SigenEnergyManager's reasons for its latest decision, with the time.
Read it if you wonder why the battery does what it does.

## When there is no plan

- With the Flux strategy off, or another tariff, the page gives SigenEnergyManager's reason. The chart is called **The battery today** and shows only the past.
- If a new plan fails briefly, such as after a missed reading, the last good plan stays for up to half an hour.
- A plan over 15 minutes old says so. After an hour the sentence says only what is happening now.
- During a storm warning, flood hold, pause or power cut, the plan waits. The page says why, and each held step says "This waits:".
- A **storm warning** holds only the sale. The cheap charge still goes ahead, and what was bought to sell stays in the battery.
  In the cheap hours the page says "The sale waits".
- A **flood hold, pause or power cut** holds the charge too. How much will be bought is unknown, and so is whether the battery lasts until sunrise.
- Just after the mains returns the page says "The plan waits: the mains has only just come back".
- With an older SigenEnergyManager the page says which version it needs.
- With solar panels and no battery, it says there is nothing to plan.

## Where the numbers come from

All of it comes from SigenEnergyManager: its plan, its status and its half-hourly records.
The present state is read every 5 seconds, the plan every minute and the half hours every 5 minutes, while the page is in view.

## Worth knowing

- Octopus sends tomorrow's prices late in the morning. Until then the plan uses today's, which on Flux are nearly always the same.
- For a minute or two after a restart there is only a simpler sum, without the evening sale or tonight's charge.
  If the battery would still last, the page says yes, "even without tonight's charge". If not, it says it does not know yet.
- Versions before 5.154.2 give no figure from sunrise until tomorrow's prices arrive.
- If SigenEnergyManager makes no plan at all, you get the simpler sum, "not counting any charge still to come".
- The plan counts only what is known. A grid event or free hour changes it once booked.
