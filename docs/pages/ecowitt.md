---
title: Weather
parent: Every page
nav_order: 14
---

# Weather

![Weather, at my own house: the temperature outside now and over the day, with the wind, the rain, the sun and the air indoors](../screenshots/ecowitt.png)

What it is like outside now, from your own weather station, with the forecast's words for the day. It is under
**Rooms** in the list.

## What it needs

An Ecowitt weather station (the Ecowitt plugin, or any device with the same states), or a forecast. A forecast
needs an OpenWeatherMap key and your house's position, see [Configuration](../configuration.md). With neither, the
list leaves the page out. The day's chart needs the SQL Logger plugin.

## Down the page

**The sentence.** "11 degrees and dry." or "It is raining, and 11 degrees." It gives what matters most: rain now,
then a day that feels three degrees or more colder or warmer, then gusts of 30 mph or more, else the temperature
and whether it is dry. Below are the forecast's words, the range (until sunset), and sunrise or sunset. A low
battery in a station sensor has a line of its own.

**Outside.** The temperature, what it feels like (when a degree or more different), humidity, dew point and
pressure. "Pressure at the house" means your station has not been told how high it is.

**Wind.** Speed and direction, the gust and today's strongest gust. Under 1 mph it says "Calm".

**Rain.** Today, this week, month and year. While raining there is a rate and this shower, and after it "last"
shower. The week row names the day your station starts its week, such as "Since Sunday".

**Sun.** The UV index, sunrise and sunset, and what your solar panels make now (needs SigenEnergyManager, not on a
guest's device). In the dark it shows the next sunrise. In the week of an equinox it says "about" without
SigenEnergyManager. With no sun sensor, the UV index is the forecast's and says so. Press the panels row for
[Solar](solar.md).

**The day so far.** The temperature since midnight, with a sentence such as "Today it has been between 10 and 12
degrees, coldest at 2:30am."

**Inside and other sensors.** The indoor sensor and any other the Ecowitt plugin has, such as soil, water, leaks
and lightning. One that has found water is red at the top.

**About the station.** Press to open. The station's model, radio, running time and how often it sends, then
sunlight strength, wind direction in degrees and dryness. Every sensor is listed with battery and last heard, and
the small **i** opens all it says.

## When something is missing

| What you see | What it means |
|---|---|
| Last report 40 minutes ago, Offline, Disabled in Indigo | Amber at the top of a card. Its figures are grey and left out of the top sentence |
| The rain gauge is not reporting. | The page never calls a day dry on the word of a silent gauge |
| The weather station last reported at 9:40pm yesterday. | The station has been silent for over half an hour |
| There is no forecast for today just now. | A forecast-only house, just after midnight or when the forecast has stopped |
| From the forecast. This page has found no weather station that it can read. | No Ecowitt station, or a different make. The page shows the forecast only |

A forecast over three hours old is left out. After midnight the old day's is left out too, until the new one is
fetched, usually within an hour.

## What you can do here

Nothing to switch. A guest sees the page without the panels row.

## Worth knowing

- Units are the station's own for temperature. Wind is in miles an hour and rain in millimetres.
- In **About the station**, "Of what this sun could give" compares the panels' output with the sunlight (set
  `arrayKwp` in [Configuration](../configuration.md)). Well below 100% on a clear day points to shade, dirt or a
  stopped group of panels. A full battery or a limit on sending to the grid also lowers it. Above 100% is normal
  in bright broken cloud. It is left out after dark.
- "This shower" starts again after a dry spell, so it differs from today's total.
- A reading of exactly 0.0 that never changes is worth doubting, as a value never written reads as nought.
