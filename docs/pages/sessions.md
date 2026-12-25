---
title: Paid on top
parent: Every page
nav_order: 40
---

# Paid on top — `sessions.html`

![Paid on top, in my own house: what there is to collect, and what was paid for free hours, Saving Sessions and grid events](../screenshots/sessions.png)

What the house is paid over and above selling at the ordinary price: Axle's grid events, and Octopus's Saving Sessions and free hours. What is coming, what there is to collect, and every payment there has been. It is under **Money** in the list of sections, and until 3.113.0 it was called Octopus sessions and had only Octopus's part. An old bookmark still opens it.

It needs SigenEnergyManager 5.116 or later, and an account with Octopus's Saving Sessions, with Axle, or with both. A house with neither has no such page: the plugin takes it out of the lists once SigenEnergyManager's replies have had nothing of the kind for three hours. Hours in which no page asked, or nothing answered, do not count.

The page shows and does not book, and it moves no money. You join a Saving Session, book a free hour and redeem points in the Octopus app, and you withdraw what is at Axle in Axle's.

## Down the page

**The sentence.** What is on now, what has not been joined yet, or what comes next: "A Saving Session at 5pm today is not joined yet." The line under it has what comes after that, and what has been paid on top so far and this month. When a credit for a free hour is late it says so in amber: "Octopus still owes £6.00 for free hours." It also says so when Axle's feed of grid events could not be read the last time, because then one could come without a word. One miss is ordinary, and the next try is some ten minutes later. A Saving Session and a grid event that are on at the same time are both named.

**Coming up.** What has been announced or booked for the next eight days, each with its times:

- **a grid event**, with what the battery does in it and what Axle pays for each kWh. Where you have an Axle account and none is announced, the page says that,
- **a Saving Session**, joined or not joined, what each kWh less than usual pays, and what the battery plan has the house buy or sell in it. One that is not joined is amber. If Octopus has no places left in it, the page says that instead,
- **a free hour**, booked, with how much should come in for nothing and how far that fills the battery,
- **any other session**, under Octopus's name for it. The battery is left alone in those.

What the battery will do comes from the [battery plan](plan.md), which looks a day ahead, so a session further off has only its times.

**To collect.**

| Row | What it is |
|---|---|
| At Axle | What Axle holds for you, whether you can withdraw it yet, and how much you have taken out so far. After a week without new figures from Axle it says how old they are, and when a payment is newer than the balance it says that too. **Not known** in amber means that SigenEnergyManager could not read its own record of Axle's payments |
| OctoPoints | How many there are and what they are worth, at eight to the penny |
| Owed for free hours | What Octopus has still to pay back, with a line for each day that is waited for: what its free hours were worth and what has been paid. When nothing is owed, what Octopus paid last and when |
| Free hours left to book | From the tokens on the account: two buy an hour, and each Saving Session won earns one |

**What was paid.** What the total at the top is made of: Axle's part, with its grid events and its monthly top-ups each by itself, and what came back for free hours. When the line at the top has no room for the total, it is said here. Then a list with the newest eight. **Show all** gives the rest. The buttons above it pick **All**, **Free hours**, **Saving Sessions** or **Grid events**, and only the kinds your house has are there. Each line has when it was, the energy that was paid for, what that was worth and the result. Under Saving Sessions it also has what the house usually buys or sells at that hour and what it did this time.

- An event that Axle has not settled says **Not settled yet** and has no figure. One that was settled at nothing says **Paid nothing**.
- A payment that is in no total says why: a referral credit the solar and battery did not earn, or a day from before the records.
- Money you took out of Axle has a line of its own, **Taken out of Axle**. It is in no total, because it was counted when it was paid.
- A free hour has the day Octopus paid it, however long ago that was.
- The sentence under the list says how Axle's own total comes to the one that is counted here.
- When SigenEnergyManager cannot read its record of Axle's payments, the total is of the free hours alone and says so.
- What a Saving Session pays is in OctoPoints. It is in no total, because it is not money until you redeem it.

**How they work**, closed until you press it: what a grid event, a Saving Session, a free hour and OctoPoints are, in plain words.

## Where the numbers come from

Octopus's part is Octopus's own, read by SigenEnergyManager from your account about once an hour. Only what a free hour used is counted by the inverter at first, until Octopus's meter reading comes a day or two later. SigenEnergyManager looks for the credit for a free hour four times a day, and calls it late after 14 days.

Axle's part is what Axle has settled, from SigenEnergyManager's own ledger. The whole list of payments and the totals are worked out by this plugin with the day's records, and they are the same payments that [Money](money.md) counts.

## Refresh

Octopus's part every minute. The next grid event, Axle's balance and the battery plan every 5 minutes, and the list of payments every 15. The first time after a restart the list can take a minute or so, and the page says that the older payments are being added up. When Axle's part cannot be had the page keeps what it knows and asks again half a minute later. It never says that nothing is paid because a request failed.

## Worth knowing

- Axle pays for each kWh above what it reckons the house would have sold anyway, so the kWh it counts is a little under what left the house. It settles an event three to six days later.
- The Octopus app also calls a Saving Session a Power Down.
- A session that is missed pays nothing and costs nothing. Joining one cannot be undone.
- Octopus scores a session a few days later, and what it counts can differ a little from the difference between the two figures that the list has under **Saving Sessions**.
- A free hour is on the bill at first. Octopus pays it back afterwards, as a credit for each hour at the price of the day.
- Free hours cover up to 16 kWh each. It is a good time for the washing machine, the dryer and the dishwasher.
