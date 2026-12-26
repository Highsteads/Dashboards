---
title: Energy
parent: Every page
nav_order: 3
---


# Energy

<video controls playsinline preload="none" width="860" poster="../video/energy.jpg" aria-label="A film of Energy, part by part" style="max-width:100%;height:auto">
  <source src="../video/energy.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 19. The words are on the screen, and there is music. The amounts are blurred.*

![Energy, in my own house: the battery running the house and selling to the grid, with what comes next, the day's money, the battery's plan and the solar forecast](../screenshots/energy.png)

This page shows what the sun, the battery, the house and the grid are doing now, what happens next, and how today has gone.
The list of sections calls it **Now**, under Energy. The Battery card on Home opens it too.

**It needs my [SigenEnergyManager](https://github.com/Highsteads/SigenEnergyManager) plugin and a Sigenergy system.** That plugin does more than read:
it can charge your battery and sell from it, so read its own guide first. Without it the list leaves this page out, Home has no battery or money cards, and a bookmark opens Home.

Each subject also has a page of its own. [Where the rest of Energy is](#where-the-rest-of-energy-is) lists them.

Two words used here: a **kWh** is the unit electricity is sold in, and the **standing charge** is the fixed charge you pay each day.

## Down the page

**The sentence.** What the battery and the house are doing, until when, and what comes after. For instance: "The
battery is running the house until 2am, then it charges at the cheap rate." Battery plan and Power flow use the same words.
It is red when something is wrong, such as "The mains is off.", and amber when it is worth a look.

- Above it is your tariff in one line, such as "Octopus Flux. Day rate 25p until 4pm, then peak 35p. Selling pays 10p."
- Under it are how full the battery is, how full it should be by then, its lowest point and the next cheap or peak time.
- "About" in front of a time means that it depends on the sun. The other times go by the clock.
- A sale, or a second source of power, is named only from 200 watts, because the meters can be 150 watts out.
- The plan sometimes waits, for a storm warning, a flood hold, a pause or a power cut. The line then says which. See [Battery plan](plan.md#when-there-is-no-plan).

**What needs you.** Amber lines, shown only when there is something to say. They cover a grid event that is on now, a
Saving Session nobody has joined, a storm watch, or late money from Octopus for free hours.
A grid event is a time when Axle pays for power from your battery. A Saving Session and a free hour are offers from Octopus.
Each line opens the page with the detail.

**Power now.** The sun and grid are on the left, the house and battery on the right, each with its power and what it is doing.
Dots run along a line while power moves that way. Under 50 watts counts as nothing.
The line underneath says how long the battery would run the house in a power cut, at the present rate.
**Inside the battery** opens [Battery health](battery.md). When the readings are over half a minute old the dots stop, and the heading gives their time.

**Today and tomorrow.** A solid line shows how full the battery has been since midnight, and dashes show the plan.
The cheap hours and the peak (the dear hours) are pale bands with their prices. A dotted line marks what is kept back.
The lowest and highest points still to come have their times.
Without a plan the card is called **The battery today** and says why. It leads to [Battery plan](plan.md).

**Solar today.** Bars show what the sun has made each hour, and a dashed line the forecast. A line above says
such as "1.8 kWh of the 4.6 expected". It leads to [Solar](solar.md).

**Coming up.** The same list as on [Home](hub.md): when the battery charges, sells and is full, and any grid event, Saving Session or free hour.
It also has the next heating changes, sunrise or sunset, and the best time to start the washing machine. **Show all** gives every heating change.

**Money today.** It shows:

- how much better off you are today than on Octopus's standard tariff with no panels and no battery,
- what electricity has cost so far: what was bought plus the standing charge, less what was sold. It reads "Paid you so far" once sales are bigger,
- what the standard tariff would have cost.

The saving is the same figure as on [Home](hub.md). If the battery holds more or less than at midnight, a line says what that is worth, such as
"Held in the battery, worth £1.20: 7.3 kWh more than at midnight." Lines also say what Octopus still owes for a free hour, and that Axle's payment for a grid event is not in yet.
With no standard price to compare, you see the cost and no saving. The card leads to [Money](money.md).

**Where the house's power came from.** Today's use as one bar, split between the battery, the grid and the sun.
Under it is how much came from your own panels, straight away or through the battery. It also says what the battery took in and what was sold.
No meter counts this split. The plugin works it out.

**Car charger.** Shown only while a car is plugged in or a boost is set, with the mode and boost buttons. A boost is a set amount of charge at full power.
**More** opens [Car charger](charger.md). If the house has sent nothing for a while, the card says when it last knew.
At other times the charger is one of the cards at the foot.

**More about energy.** A card for each other energy page, with one live figure, such as "Lasts until sunrise, with 60% left" on Battery plan.
It is amber or red when that page has something for you to look at.

A part your house does not have is left out: the sun without panels, the battery and plan without a battery, the charger without one.

## Where the rest of Energy is

| To see | Go to |
|---|---|
| The tariff card | The line above the sentence on this page |
| Self-sufficiency today | The share from your own panels, under **Where the house's power came from** |
| The battery's last 24 hours, its health, temperatures and modules, the mains, the inverter, storm watch and power cuts | [Battery health](battery.md) |
| What the battery manager is deciding, whether the battery lasts until sunrise, tonight's charge | [Battery plan](plan.md) |
| Each set of panels, the day against the forecast, how good the forecast has been, the lifetime total and carbon saved | [Solar](solar.md) |
| The flow diagram, half-hourly and daily charts, this week against last, the count against Octopus's | [Energy history](energy-history.md) |
| Through the day | [A usual day](energy-history.md#down-the-page), on Energy history |
| Saving Sessions, free hours and what Octopus owes | [Paid on top](sessions.md), under Money |
| The car charger while no car is plugged in | [Car charger](charger.md) |

An old bookmark to the charger card opens Car charger, or on a guest's device this page. Old Laundry and Carbon bookmarks open this page.

## Where the numbers come from

- The figures and the plan come from SigenEnergyManager, passed on by Dashboards, so the page works away from home too.
- **Where the house's power came from** is worked out half hour by half hour. So a battery filled at noon and sold at 5pm counts as both.
  Just after midnight, or with many half hours missing, it is a best guess from the day's totals.
- **Your own panels' share** treats the battery as a mixture. After a cheap night charge, most of what it gives in the morning counts as bought power.
  If the answer is uncertain you see two figures, "Between 30% and 36%". If they are too far apart the line is left out.
- **The sun still to come** is what the forecast has for the hours left today.
- **Solar today** uses the inverter's hourly readings, kept by Indigo's SQL Logger. Without the logger it uses SigenEnergyManager's half hours.
- **The car charger** is read from Indigo.

The powers, today's figures and the charger are read every 5 seconds. The plan and hourly figures are read every 5 minutes.

## What you can do here

Open the page behind a heading or card, [read a chart](../using.md#reading-a-chart), and set the charger's mode or boost while a car is plugged in.
Nothing else here changes anything. SigenEnergyManager controls the battery.

## Worth knowing

- A guest's device sees the sentence, Power now and the charger without buttons. The rest needs your API key.
- If SigenEnergyManager stops answering, the powers carry on from the battery's device in Indigo while it is fresh.
  Cards with nothing to show go. See [Troubleshooting](../troubleshooting.md#energy-pages).
- [Alert rules](alerts.md) can raise browser notifications while this page is open, but only on an address starting `https://`. See [Away from home](../remote-access.md#notifications-and-install-need-https).
- Use SigenEnergyManager 5.148.0 or later. It prices your use at the rate for each half hour, so the saving is not understated.
