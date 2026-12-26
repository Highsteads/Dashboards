---
title: Car charger
parent: Every page
nav_order: 39
---


# Car charger

![Car charger, in my own house: no car is plugged in, with the four charging modes and three sizes of boost](../screenshots/charger.png)

This page shows what your car and charger are doing, and lets you set the charger's mode or a boost.
It is for a myenergi Zappi charger read by my Zappi plugin. **That plugin is not published yet, so for now nobody else can use this page.**
It does not need SigenEnergyManager. A **kWh** is the unit electricity is sold in.

It shows in the list of sections only while you are on it. Open it from the charger on [Home](hub.md), the foot of [Energy](energy.md),
the Charger reading on [Power flow](flow.md), or [Every page](menu.md#every-page). While a car is plugged in or a boost is set, Energy has the buttons too.

## Down the page

**The sentence.** Such as "No car is plugged in." or "The car is charging at 7.0 kW." The line under it gives the mode and how much has gone in.
A charger fault is red, and a silent charger is amber.

**How it charges.** Four buttons, with the current mode in blue:

| Mode | What it does |
|---|---|
| Fast | Charges at full power from the sun, the battery or the grid |
| Eco | Charges all the time, on spare sun, topped up from the grid |
| Eco+ | Charges only when enough of the power is spare sun. The amount is set in the charger, and the page shows it |
| Stopped | Does not charge until you pick another mode |

**Boost.** Adds 5, 10 or 20 kWh at full power, whatever the sun is doing. It works only in Eco or Eco+.
While one runs you see **Stop the boost**. Boost times set in the myenergi app show here.

**This time.** How much has gone into the car since it was plugged in, and when that began.

**The house battery.** Whether the battery is selling to the grid and the car is held back for it.
In Eco and Eco+ the car waits during a sale, so it never takes energy you are being paid for, and starts again a few minutes after.
Fast and boosts never wait, and nor does a mode you pick during the sale. The Zappi plugin does this, and the page says if it is switched off there.

**About the charger**, closed until you press it: where readings come from and how fresh they are.

With two chargers, each has its own part.

## After a press

A button stays red until the charger shows what you asked, which takes a few seconds. After 45 seconds the page says it has not confirmed.
If nothing was sent, the words under the buttons say why, such as "The Zappi plugin is not running, so nothing was sent."
A charger on the [PIN list](../using.md#controls-confirmation-and-the-pin) asks for the PIN.

## When the charger is silent

If the charger cannot be reached or is silent for ten minutes, the page says since when, hides the readings and switches the buttons off.
With no charger in Indigo, the page says none is set up.

## Where the numbers come from

The charger's device in Indigo. The Zappi plugin asks myenergi every minute, more often with a car plugged in.
The start time of this charge needs Indigo's SQL Logger, and looks back up to 36 hours. The page updates every 3 seconds.

## Worth knowing

- A guest's device has no charger page. Its links open [Energy](energy.md), showing the charger without buttons.
