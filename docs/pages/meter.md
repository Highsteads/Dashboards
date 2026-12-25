---
title: Meter
parent: Every page
nav_order: 7
---

# Meter — `meter.html?id=N`

One meter: what it costs, what it has done in the last 24 hours, what it reads now and how far to trust it. A row on [Plugs](plugs.md) opens it, and so do a name on [What's on](active.md) and the sheet behind the *i* in [a room](room.md). The number in the address is the Indigo device id:

```
meter.html?id=123456
```

![One meter, in my own house: the fridge-freezer's plug, with what it cost each day for a month, its watts over the last 24 hours, and its volts and current now](../screenshots/meter-detail.png)

**Plugs**, at the top, goes back to the list. If you came from there it is as you left it, with the figure you chose and the rows you opened.

## Down the page

**The sentence.** "Kettle: 1.85 kW now.", then its room, whether it is switched on, when it last spoke and what it has cost today. When it does not answer, the sentence says that instead, in red or in amber, and that every figure below is the last it sent. When the plugin itself has not answered for three minutes it says "when last read", and the time. A plug that has only gone quiet because its machine is off is not a fault, and reads as it does on What's on: "Off since Monday at 2:04pm. Normal when the machine is off."

**What it costs.** Today, yesterday, the last 7 days and the last 30, with the kWh, and a bar for each day under a sentence such as "It costs about 48p a day, from 34p to 57p." A meter that keeps no count of its energy has no cost, and nothing is added up for one that is disabled in Indigo. The card says which. Under the bars it gives the price the costs go by and any day that has none, and says when its records begin, and which plug it is fed through.

**The last 24 hours.** Its watts, with the least and the most. The house's records keep a value only when it changes, so each reading is held until the next one. The line runs on to now only when the last reading is one of now: when the meter has stopped, or is a lamp switched off that never sends a nought, it stops at the last reading and gives the time. Mains voltage is never still for long, so a meter that sends it and logs neither figure for over an hour was not reporting, and the line has a gap there. Each point is an average of a few minutes, so a kettle's peak can be higher than the line, and the page says so when it is. The link under it, **Set the watts that count as running**, goes to [Settings](settings.md#what-counts-as-running).

**Now.** Its volts, current and power factor, only those that it sends. The power factor may be worked out from the other three. A voltage that it has not sent for over a week is not shown, and a current of nought beside a load that is plainly drawing is left out. With none of the three to show, this part is not there.

**How far to trust it.** Open by itself only when something is wrong: its counter and its watts disagree, or its voltage cannot be right. Otherwise, how far its volts are from the inverter's on average over seven days, and its volts over the last 24 hours. Neither instrument is calibrated, so that is a distance between two of them and not an error. When it stopped sending its volts too long ago to compare, it says when, and what the last one was. The comparison needs SigenEnergyManager.

**Energy and condition.** Its own counts, how long it has been powered, its temperature and its signal, whichever of those it sends. When a plug says that its figure is for an earlier day or month, the line names it.

**Which one is this?** Its name in Indigo, model, address, network name, device id and the plugin that drives it. Two plugs with names alike never share an address, nor a lifetime total or the time they have been powered.

**Every reading it sends**, and **How it is set up**, with the settings of its own plugin. In both, anything that looks like a password, a key or a pairing code is named and shown as "(hidden)".

## Where the numbers come from

The readings come from the Indigo device as it is now, every half minute. The costs are those of [Plugs](plugs.md#where-the-numbers-come-from), and the history is the SQL Logger's, asked for again every ten minutes.

## What you can do here

Read. Nothing here is switched.
