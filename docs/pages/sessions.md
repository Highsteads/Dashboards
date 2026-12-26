---
title: Paid on top
parent: Every page
nav_order: 40
---


# Paid on top

![Paid on top, in my own house: what there is to collect, and what was paid for free hours, Saving Sessions and grid events](../screenshots/sessions.png)

This page shows money you are paid on top of normal selling: Axle grid events, and Octopus Saving Sessions and free hours.
It shows what is coming, what to collect and what has been paid. It is under **Money** in the list of sections.

It needs SigenEnergyManager 5.116 or later, and an account with Octopus Saving Sessions, Axle or both.
A house with neither has no such page. It is removed after three hours of replies with nothing of the kind.

The page shows only. You join a Saving Session, book a free hour and redeem points in the Octopus app. You withdraw money in Axle's app.

Words used here:

- A **grid event** is when Axle pays you for power from your battery.
- A **Saving Session** (the Octopus app also says Power Down) pays you in points for using less than usual.
- A **free hour** is an hour of free electricity from Octopus, repaid to you afterwards.
- **OctoPoints** are Octopus's reward points.
- A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** What is on now, not yet joined, or next, such as "A Saving Session at 5pm today is not joined yet."
Under it is what follows, and what has been paid on top so far and this month.
Amber lines warn that Octopus owes you for free hours, or that Axle's list of events could not be read.
One miss is normal, and it retries in about ten minutes.

**Coming up.** The next eight days:

- **grid events**, with what the battery will do and what Axle pays per kWh,
- **Saving Sessions**, joined or not (amber if not, or a note if full), with the rate per kWh and what the plan buys or sells,
- **free hours**, booked, with how much should come in and how far it fills the battery,
- **other sessions**, under Octopus's name. The battery is left alone for these.

The [battery plan](plan.md) looks only a day ahead, so later sessions show just their times.

**To collect.**

| Row | What it is |
|---|---|
| At Axle | What Axle holds for you, whether you can withdraw it, and how much you have taken. It says if the figure is over a week old or out of date. **Not known** in amber means the record could not be read |
| OctoPoints | How many, and what they are worth, at eight to the penny |
| Owed for free hours | What Octopus still has to repay, day by day. When nothing is owed, its last payment |
| Free hours left to book | From your tokens: two buy an hour, and each Saving Session won earns one |

**What was paid.** The total, split into Axle grid events, Axle monthly top-ups and free hour repayments, then the newest eight entries.
**Show all** gives the rest. Buttons filter by **All**, **Free hours**, **Saving Sessions** or **Grid events**.
Each entry has the date, energy paid for, its value and result. Saving Sessions also show your usual and actual use.

- **Not settled yet** means Axle has not decided. **Paid nothing** means it settled at zero.
- A payment left out of the totals says why, such as a referral credit or a date before the records.
- **Taken out of Axle** is in no total, because it was counted when paid.
- A free hour shows the day Octopus paid it.
- A line explains how Axle's own total matches the one here.
- If Axle's record cannot be read, the total is free hours only and says so.
- Saving Session pay is in OctoPoints, so it is not counted as money until redeemed.

**How they work**, closed until you press it.

## Where the numbers come from

- **Octopus:** read by SigenEnergyManager from your account about hourly. At first a free hour's use comes from your inverter, the box that joins panels and battery to the house.
  Octopus's reading follows a day or two later. Credits are checked four times a day and called late after 14 days.
- **Axle:** what Axle has settled, from SigenEnergyManager's record. [Money](money.md) counts the same payments.

Octopus figures update every minute, Axle's balance and the plan every 5, the payment list every 15.
After a restart the list may take a minute. If Axle cannot be reached, the page keeps what it knows and tries again soon.

## Worth knowing

- Axle pays for each kWh above what it thinks you would have sold anyway, so its count is a little lower. It settles three to six days later.
- A missed session pays and costs nothing. Joining one cannot be undone.
- Octopus scores a session days later, and its count may differ a little from the two figures shown.
- A free hour is on the bill at first, then repaid as a credit at that day's price.
- Each free hour covers up to 16 kWh, a good time for the washing machine, dryer or dishwasher.
