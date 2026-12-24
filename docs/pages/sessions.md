---
title: Octopus sessions
parent: Every page
nav_order: 40
---

# Octopus sessions — `sessions.html`

What Octopus pays for using less at a given hour, and its free hours: what is booked, what is left, what is owed and what they have paid. It is under **Money** in the list of sections. Needs SigenEnergyManager 5.116 or later, and an Octopus account that has joined Saving Sessions. Without the second the page is still there, and says so.

The page shows and does not book. You join a Saving Session and book a free hour in the Octopus app.

## Down the page

**The sentence.** What is on now, what has not been joined yet, or what is booked next: "A Saving Session at 5pm today is not joined yet." The line under it has what comes after that, how many free hours are left to book and how many OctoPoints there are. When a credit for a free hour is late it says so in amber: "Octopus still owes £6.00 for free hours."

**Coming up.** What Octopus has announced or you have booked in the next eight days, each with its times:

- **a Saving Session**, joined or not joined, what each kWh less than usual pays, and what the battery plan has the house buy or sell in it. One that is not joined is amber. If Octopus has no places left in it, the page says that instead,
- **a free hour**, booked, with how much should come in for nothing and how far that fills the battery,
- **any other session**, under Octopus's name for it. The battery is left alone in those.

What the battery will do comes from the [battery plan](plan.md), which looks a day ahead, so a session further off has only its times.

**What you have.**

| Row | What it is |
|---|---|
| Free hours left to book | From the tokens on the account: two buy an hour, and each Saving Session won earns one |
| OctoPoints | How many there are and what they are worth, at eight to the penny |
| Owed for free hours | What Octopus has still to pay back, with a line for each day's free hours: what they were worth, and what has been paid and when |

**The last sessions.** What they were worth in all, then a table with the latest eight: when it was, what the house usually buys or sells at that hour, what it did this time, how much of the difference Octopus counted, what that was worth, and the result. **Show all** gives the rest.

**How they work**, closed until you press it: what a Saving Session, a free hour and OctoPoints are, in plain words.

## Where the numbers come from

They are Octopus's own, read by SigenEnergyManager from your account about once an hour. Only what a free hour used is counted by the inverter at first, until Octopus's meter reading comes a day or two later. SigenEnergyManager looks for the credit for a free hour four times a day, and calls it late after 14 days.

## Refresh

Every minute, and the battery plan every 5 minutes while something is coming up.

## Worth knowing

- The Octopus app also calls a Saving Session a Power Down.
- A session that is missed pays nothing and costs nothing. Joining one cannot be undone.
- Octopus scores a session a few days later, and what it counts can differ a little from the difference between the two figures beside it.
- A free hour is on the bill at first. Octopus pays it back afterwards, as a credit for each hour at the price of the day.
- Free hours cover up to 16 kWh each. It is a good time for the washing machine, the dryer and the dishwasher.
