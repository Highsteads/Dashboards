---
title: Energy
parent: Every page
nav_order: 3
---

# Energy — `energy.html`

<video controls playsinline preload="none" width="860" poster="../video/energy.jpg" aria-label="A film of Energy, part by part" style="max-width:100%;height:auto">
  <source src="../video/energy.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 19. The words are on the screen, and there is music. The amounts are blurred.*

![Energy, in my own house: the battery running the house and selling to the grid, with what comes next, the day's money, the battery's plan and the solar forecast](../screenshots/energy.png)

What the sun, the battery, the house and the grid are doing at this moment, what happens next, and how the day has gone.
The list calls it **Now**, under Energy, and the Battery card on Home opens it. **Needs the SigenEnergyManager plugin.**
Without it the list leaves the page out, Home leaves out its battery and money cards, and a bookmark to this page
opens Home instead. The other pages work without it, some with less to show.

It was one long page with everything on it until 3.112.0. Now it holds what matters today, and each subject has a
page of its own. [What left Energy](#what-left-energy-in-31120) says where each part is.

## Down the page

**The sentence.** At the top, what the battery and the house are doing, until when, and what comes after that: "The
battery is running the house until 2am, then it charges at the cheap rate." Battery plan and Power flow say the same thing in the same words.
It is red when something is wrong, such as "The mains is off.", and amber when it is worth a look.
Above it is the tariff in one line, such as "Octopus Flux. Day rate 25p until 4pm, then peak 35p. Selling
pays 10p." Under it are how full the battery is, how full it should be by then, its lowest point and the next cheap or
peak time. A time with "about" in front of it depends on the sun. The others go by the clock.
A sale, or a second source beside the main one, is named only from 200 watts. The meters stray by up to 150 watts from one
reading to the next, and the sentence would turn with them. The figures under Power now have no such limit.
While the plan waits, for a storm warning, a flood hold, a pause or a power cut, the line says for what, and no page
promises what is held back: [Battery plan](plan.md#when-there-is-no-plan) says more.

**What needs you.** Amber lines under the sentence, there only when there is something to say: a grid event that is on now, a
Saving Session that nobody has joined, a storm watch, or money that Octopus owes for free hours and has not paid in time.
Each opens the page that has the detail. What is only coming is under Coming up.

**Power now.** The sun and the grid at the left, the house and the battery at the right, each with its power and one word for what it
is doing. A line joins two of them while power passes from one to the other, and dots run along it that way. Anything under
50 watts counts as nothing. The line underneath says how long the battery would run the house in a power cut, at what the house
uses now, and **Inside the battery** opens [Battery health](battery.md). When the readings are more than half a minute old the dots
stop, and the heading gives their time.

**Today and tomorrow.** How full the battery has been since midnight as a line, and the plan from now as dashes. The cheap hours
and the peak are pale bands with their prices, and the hours under the chart are those at which they begin and end. A dotted line marks what is kept back, and its name is in the key. The lowest and the highest points still to come have
their times beside them. Without a plan the card is called **The battery today**, shows the line so far and says why there is no plan. It leads to
[Battery plan](plan.md).

**Solar today.** What the sun has made in each hour as bars, with the forecast as a dashed line, under a line such as "1.8 kWh of the
4.6 expected". As on [Solar](solar.md), which it leads to, the dashes are the morning's forecast for the hours that are over and the latest one for those to come.

**Coming up.** The same list as on [Home](hub.md): when the battery charges, sells and is full, a grid event, a Saving Session or a free hour, the next
heating changes, sunrise or sunset with the sun still to come, and the best time to start the washing machine. **Show all** gives each
heating change.

**Money today.** How much better off you are today than on Octopus's standard tariff with no panels and no battery, what electricity has cost so
far, and what it would have cost on the standard tariff. The figure is the one on [Home](hub.md). The cost is what was bought, with the standing charge, less what was sold, and it
reads "Paid you so far" once the sales have come to more. When the battery holds more or less than it did at midnight, a line says what that is worth, such as "Held in the battery, worth £1.20:
7.3 kWh more than at midnight." Until Octopus has paid back a free hour, a line says about how much is still to come, and on the day of a grid event that what Axle pays is not in the figure yet. The last line says what was bought and sold, the average
price, and that the standing charge is in both. With no standard price to compare it with, the card gives the cost and no saving. It leads to [Money](money.md).

**Where the house's power came from.** What the house has used since midnight as one bar, with a row each for the battery, the grid and the
sun. Under it is how much of it came from your own panels, straight away or through the battery, then what the battery took
in and what was sold, and last that the split is worked out and that no meter counts it.

**Car charger.** Here only while a car is plugged in or a boost is set, with the mode and boost buttons. **More** opens the
[Car charger](charger.md) page. When nothing has come from the house for a while the card says when it last knew: "At noon the car was charging at 7.2 kW." At any other time the charger is one of the cards at the foot of the page.

**More about energy.** A card for each page that has more, with one live figure or word on it, such as "Lasts until sunrise, with 60%
left" on Battery plan, or "Kettle takes the most, 1.85 kW" on Plugs. It is amber or red when that page has something for you to look at. When the mains comes close to
its voltage limit, as it can while the battery sells, Battery health says so there.

On a phone the parts stand one under another: the sentence, Power now, Coming up, Today and tomorrow, Money today, Solar today, where the
power came from, the charger, and the other pages. A wider screen has two columns.

A part that your house does not have is left out: the sun without panels, the battery and the plan without a battery, the
charger without one.

## What left Energy in 3.112.0

| Before | Now |
|---|---|
| The tariff card | The line above the sentence on this page |
| Self-sufficiency today | The share of your own panels, under **Where the house's power came from** on this page |
| The battery's level over 24 hours, its health, temperatures and modules, the mains voltage and frequency, the inverter, the storm watch and the power cuts | [Battery health](battery.md) |
| What the battery manager is deciding and why, whether the battery lasts until sunrise, tonight's charge | [Battery plan](plan.md) |
| Each set of panels, the running total against the forecast, how good the forecast has been, the lifetime total and the carbon it saved | [Solar](solar.md) |
| The energy flow diagram, the half-hourly and daily charts, this week against last week, and the inverter's count against Octopus's | [Energy history](energy-history.md) |
| Through the day | [A usual day](energy-history.md#down-the-page), on Energy history |
| Saving Sessions, free hours and what Octopus owes | [Paid on top](sessions.md), under Money |
| The car charger, while no car is plugged in | [Car charger](charger.md) |

An old bookmark to the car charger's card opens the Car charger page, or on a guest's device this page with the card on it. The Laundry and Grid Carbon card was removed in 3.69.2, and
old Laundry and Carbon bookmarks open this page.

## Where the numbers come from

SigenEnergyManager's figures come through `sigenApi`, the plugin's own go-between. The browser never has to reach
SigenEnergyManager itself, so the page works away from home as well. The plan is SigenEnergyManager's `/api/plan`,
and the half hours are its own records.

- **Where the house's power came from** starts from the day's own counters. The split between the battery, the grid and the sun is worked out half hour by half
  hour, so a battery that filled at noon and sold at 5pm is counted as doing both. Just after midnight, or when the
  half hours hold less than four fifths of the day, it is a best fit from the totals. No meter counts the split.
- **Your own panels' share** counts the sun that went straight to the house and the sun that came back out of the battery. The
  battery is taken as a mixture: when a night's cheap charge has filled it, most of what it gives in the morning is
  bought power and is not counted as sun. Where the answer is not certain the line gives two figures, "Between 30% and 36%", and where it is wider than that it is
  left out.
- **The sun still to come** is what the hours of the forecast have left by the clock. What has been made and what is to come add up
  to what is expected, here, on Home and on Solar.
- **Solar today** goes by the inverter's meter for each hour, as the Solar page does, from the SQL Logger's record. Without that record it
  uses the half hours.
- **The car charger** is read from Indigo.

## Refresh

- The sentence, the powers and the figures for today, and the car charger, every 5 seconds. The reply brings only what has changed.
- The plan, the half hours and the sun by the hour every 5 minutes.
- What the heating controller has set, for Coming up, every minute. The weather and the washing machine's time every 10 minutes.

## What you can do here

Press a heading's link or a card at the foot to open the page behind it, read a chart ([how](../using.md#reading-a-chart)), and set the car charger's mode or a
boost while a car is plugged in. Nothing else here changes anything. The battery is SigenEnergyManager's to control.

## Worth knowing

- A guest's device sees the sentence, Power now and the charger, without its buttons and with or without a car. The rest needs the key.
- When SigenEnergyManager stops answering, the powers go on from the battery's device in Indigo for as long as that is fresh, and
  the cards with nothing left to show go. [Troubleshooting](../troubleshooting.md#energy-pages) has what the page says.
- Browser notifications for your [alert rules](alerts.md) come up while this page is open, as they do on Home. The other
  pages under Energy do not raise them.
- From SigenEnergyManager 5.148.0 the house's use is priced half hour by half hour at the rate in force when it was used.
  Before that it was priced at the average rate of what was bought, which on a tariff with a cheap window made the saving look
  about half what it was.
