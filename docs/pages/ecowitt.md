---
title: Weather
parent: Every page
nav_order: 14
---

# Weather — `ecowitt.html`

![The Weather page as it was before 3.109.0](../screenshots/ecowitt.png)

*The picture shows the layout before 3.109.0.*

The local weather station rather than a forecast, which is on Home. This page shows what
the kit in the garden is actually measuring, from any weather device that exposes states in Indigo —
an Ecowitt station through the Ecowitt plugin is what it was built on.

## Down the page

One card each, side by side where there is room. All but the last lead with one figure in large type.

**Outside.** The temperature, then humidity, dew point and how dry the air is: the vapour pressure deficit,
which is near nought when the air is damp. What it feels like is added when that is half a degree or more away
from the temperature.

**Wind.** The speed now, with an arrow and the direction it comes from, then the gust and the strongest gust
today.

**Rain.** Today's total, then this shower, this week, this month and this year. While it is raining there is a
row for how fast it is falling.

**Sun.** How strong the sunlight is, in watts for each square metre, then the UV index in a figure and a word, and
what the solar panels are making now. In daylight there is a fourth row, "Of what this sun could give": what the
panels are making as a share of what sunlight of that strength should give (set `arrayKwp` in the configuration).
It is left out after dark, and above 130%, when the sun is too low for the station to measure it well. The two
rows about the panels need SigenEnergyManager and are left out without it, so the card then shows the station's
own readings only.

**Inside.** Indoor temperature, humidity and pressure. If your station gives the same figure for its local and its sea-level pressure, it has not been told how high it is, and the page calls the figure "Pressure at the house".

**About the station.** Its firmware, model, radio frequency, how long it has been running and how often it sends.

Every card has a small **i** that opens the Indigo device behind it.

## Where the data comes from

Indigo devices published by the weather plugin, read through `/v2/api`. Solar output for the
cross-check comes from the energy plugin. Units are read from the plugin's own unit states and
converted from whichever it publishes. An unrecognised unit shows nothing rather than a wrong number.

## Refresh

Every 3 s. The station itself reports at its own interval, which the card About the station gives. A card whose
readings are old has a line in amber at its top, such as "Last report 40 minutes ago", "Offline" or "Disabled in
Indigo". The time beside "Live" moves on only when the readings have really been fetched.

## What you can do here

Press the **i** on any card for everything the station says about it. No controls — a weather station has nothing
to switch.

## Worth knowing

- "Of what this sun could give" compares the sunlight measured with the power made, so a figure well below 100%
  on a clear day points to shade, dirt or a group of panels that has stopped, rather than to the weather. Two
  other things lower it with nothing wrong: a full battery, and a limit on what you may send to the grid, because
  both hold the panels back. Above 100% is normal in bright broken cloud, when the edge of a cloud throws extra
  light on the panels and not on the station.
- "This shower" starts again from nought after a dry spell, so it is not the same as today's total.
- A reading of exactly 0.0 that never changes is worth suspecting. A plugin state that has never
  been written is born at zero, and 0.0 °C is a plausible dew point — this page is how one such
  fault was caught.
