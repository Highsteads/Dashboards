---
title: Car charger
parent: Every page
nav_order: 39
---

# Car charger — `charger.html`

![Car charger, in a made-up house: the car is plugged in and waits for spare sun, with the four charging modes and three sizes of boost](../screenshots/charger.png)

What the car and the charger are doing, with the charger's mode and a boost. It is for a myenergi Zappi that Indigo reads through the Zappi plugin, and does not need SigenEnergyManager. Until 3.112.0 it was a card on the Energy page.

The page is in the list of sections only while you are on it. Open it from the car charger on [Home](hub.md), from the foot of [Energy](energy.md), from the Charger reading on [Power flow](flow.md) or from [Every page](menu.md#every-page). While a car is plugged in or a boost is set, Energy has the buttons as well.

## Down the page

**The sentence.** "No car is plugged in.", "The car is charging at 7.0 kW.", "The car is plugged in and waits for spare sun.", or whatever else is going on. The line under it says which mode the charger is set to and how much has gone in so far. A fault of the charger is red, and a charger that has gone silent is amber.

**How it charges.** Four buttons, with the mode that is set in blue and a line that says what it does:

| Mode | What it does |
|---|---|
| Fast | Charges at full power, wherever the power comes from |
| Eco | Charges all the time: on spare sun, topped up from the grid when there is too little |
| Eco+ | Charges only when enough of the power is spare sun, and waits when there is less. How much is enough is set in the charger, and the page gives it |
| Stopped | Does not charge until another mode is chosen |

**Boost.** Puts 5, 10 or 20 kWh in at full power, whatever the sun is doing. While one is running there is **Stop the boost** instead. A boost works only in Eco or Eco+. If the charger has a boost timer of its own, set in the myenergi app, its times are given here.

**This time.** What has gone into the car since it was plugged in, and when that began.

**The house battery.** Whether the battery is selling to the grid, and whether the car is held back for it. A car in Eco or Eco+ waits while the battery sells, so that it never takes energy that the tariff is paying for, and goes on a few minutes after the sale ends. When nothing is sold it says that the car need not wait. Fast and a boost never wait, and neither does a mode that you choose during the sale. The Zappi plugin does this, and where it is switched off there the page says so.

**About the charger**, closed until you press it: where the readings come from and how fresh they are.

With two chargers each has its own part under its own name, and the sentence is about both.

## After a press

A button is red until the charger itself shows what you asked for, which takes a few seconds. After 45 seconds without that the page says that the charger has not confirmed it. If nothing could be sent, the words under the buttons say why, such as "The Zappi plugin is not running, so nothing was sent." A charger on the [PIN list](../using.md#controls-confirmation-and-the-pin) asks for the PIN.

## When the charger is silent

If myenergi cannot reach the charger, or it has not reported for ten minutes, the page says since when, takes the readings away and switches the buttons off, because an old "charging at 7 kW" is worse than none. With no charger in Indigo the page says that none is set up.

## Where the numbers come from

The charger's own device in Indigo. The Zappi plugin asks myenergi about it once a minute, and more often while a car is plugged in. When this charge began comes from the SQL Logger's record of what has gone in, up to 36 hours back, and is left out without it.

The buttons go through `chargerMode` and `chargerBoost`. Each checks that the device really is a charger, then hands the request to the Zappi plugin's own action. A boost is refused outside Eco and Eco+.

## Refresh

Every 3 seconds.

## Worth knowing

- A guest's device has no page for the charger. The card on Home, a favourite and an old bookmark open [Energy](energy.md) there, with the charger on it and without its buttons.
