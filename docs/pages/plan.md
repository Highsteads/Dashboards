---
title: Battery plan
parent: Every page
nav_order: 30
---

# Battery plan — `plan.html`

![Battery plan, in a made-up house: the battery's level until this time tomorrow, what it does next step by step, and what tonight's charge will cost](../screenshots/plan.png)

What the battery is planned to do over the next day, step by step, and why. Needs SigenEnergyManager 5.152.0 or later with its Flux strategy switched on. It is under **Energy** in the list of sections, and Energy, Night check, Paid on top, Power flow and Coming up on Home link to it.

The plan is SigenEnergyManager's own. It works it out every five minutes from the battery level, the solar forecast, how the house usually uses electricity and the prices, and this page only shows it. Nothing on the page changes what the battery does.

## Down the page

**The sentence.** What is going on now, until when, and what comes next, in the words that Energy uses. The line under it says how full the battery is and should be, its lowest point, when it charges and when it sells. It is amber when the plan takes the battery to within three points of what is kept back, and red when something is wrong, such as a power cut.

**The battery until this time tomorrow.** How full the battery has been since midnight as a line, and the plan as dashes. The cheap hours and the peak are pale bands with their prices, and the hours under the chart are those at which they begin and end. A dotted line marks what is kept back, and the lowest and highest points to come have their times beside them. Over it is what the plan adds up to: "In these 24 hours: 5 kWh of sun, 12 used in the house, 13 bought, 6 sold." Under it, in small print, is the time from which the plan goes by today's prices, while Octopus has not sent tomorrow's, and why the plan stops early if it does. Hours are the house's clock, so the plan reads the same on a phone set to another time zone.

**What it does next.** Each step with its times, how full the battery is at its start and its end, what it does and why. The step that is on begins with **Now**. A level that goes down and comes up again says so, "80%, down to 70%, then 78%". A charge or a sale has its price. Power that goes to the grid without being a sale says why: a grid event, or spare sun.

**Tonight's charge.** How much will be bought and what it is for, as a short sum: for the house and what is promised, to sell at the peak, kept back in case more is used, and what the house uses meanwhile. Under it are the price and what it should cost. When the plan stops part of the way through the next cheap hours, as it does from 2am until a little after 5am if the battery is already full enough, the card gives only the time at which the next charge begins.

**At sunrise.** Whether the battery lasts until sunrise, and how much should be in it then. Once this morning's sunrise has gone it is tomorrow's, and the time says so.

**What the plan leaves out**, such as a grid event that has not been announced yet, or anything the manager decides by day.

**In the manager's own words**, closed until you press it. SigenEnergyManager's own account of the decision it has just made, the reason for each step and the plan as a whole, with the time it was made. Read it before wondering why the battery does what it does.

## When there is no plan

- With the Flux strategy off, or on another tariff, the page says there is no plan and gives SigenEnergyManager's reason. The chart is then called **The battery today** and shows only what has been.
- When a new plan could not be made for a passing reason, such as a missed reading, the last good plan stays for up to half an hour and the page says why.
- A plan more than 15 minutes old says how old it is. After an hour the sentence no longer goes by it: it says only what is going on now, and the line under it says that the plan is out of date.
- During a storm warning, a flood hold, a pause or a power cut SigenEnergyManager stands aside from its plan. The page says that the plan waits and for what, no step is marked as the one that is on, and each step that is held says "This waits:" and why.
- A **storm warning** holds back only the sale. The cheap charge goes ahead, so tonight's charge stands with its price, and what it buys for the sale stays in the battery while the warning stands. In the cheap hours the page says "The sale waits", because the charge runs as planned.
- A **flood hold, a pause and a power cut** hold back the charge as well. Then how much will be bought is not known, and nor is whether the battery lasts until sunrise. For a few minutes after the mains comes back the page says "The plan waits: the mains has only just come back", until SigenEnergyManager has made its next plan.
- With a SigenEnergyManager older than 5.152.0 the page says which version it needs.
- In a house with solar and no battery the page says that there is none to plan for.

## Where the numbers come from

SigenEnergyManager's `/api/plan` (the same plan it writes to `forward_plan.json`), its status and its half-hourly records, through the Dashboards plugin.

## Refresh

What is going on now every 5 seconds, the plan every minute and the half hours every 5 minutes. Nothing is asked while the page is out of sight.

## Worth knowing

- Octopus sends tomorrow's prices late in the morning. Until then the plan goes by today's, which on Flux are nearly always the same, so the battery at sunrise is there all day.
- For a minute or two after a restart there is no fresh plan, and all that is left is a simpler sum that leaves out the evening sale and tonight's charge. If the battery would last even so, the page says yes, "even without tonight's charge". If not, it says that it is not known yet, and gives the figure only as what it would be without the charge. SigenEnergyManager before 5.154.2 has no figure from sunrise until tomorrow's prices arrive.
- In a house where SigenEnergyManager makes no plan at all the page gives that simpler sum, "not counting any charge still to come", and says no more than that the battery may not last.
- The plan can only count what is known. A grid event or a free hour changes it as soon as it is booked.
