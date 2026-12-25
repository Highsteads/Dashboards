---
title: Weather
parent: Every page
nav_order: 14
---

# Weather — `ecowitt.html`

![Weather, in a made-up house: the temperature outside now and over the day, with the wind, the rain, the sun and the air indoors](../screenshots/ecowitt.png)

What it is like outside now, from your own weather station, with the forecast's words for the day. It is under **Rooms** in the list of sections, where there is a weather station (the Ecowitt plugin, or any device with the same states) or a forecast (an OpenWeatherMap key and the house's place, see [Configuration](../configuration.md)). With neither, the list leaves the page out.

## Down the page

**The sentence.** "11 degrees and dry." or "It is raining, and 11 degrees." It gives what matters most and stops: rain falling now, then a day that feels at least three degrees colder or warmer than it is, then gusts of 30 mph or more, and otherwise the temperature and whether it is dry. It is dry when nothing is falling and nothing has fallen today. Under it are the forecast's words for the day, its range, and when the sun rises or sets today. Once the sun has set the range is left out, because by then the station has measured what the day was. A battery that is low in one of the station's sensors has a line of its own there.

**Outside.** The temperature, what it feels like when that is a degree or more away, the humidity, the dew point and the pressure. If your station gives the same figure for its local and its sea-level pressure, it has not been told how high it is, and the page calls the figure "Pressure at the house".

**Wind.** The speed now and where it comes from, in words, then the gust and the strongest gust today. Under 1 mph it says "Calm".

**Rain.** Today's total, then this week, this month and this year. While it is raining there is a row for how fast it is falling, and one for this shower. When it has stopped the shower is called the last one. The row for the week says on which day your station begins its week, as in "Since Sunday", once the page has seen that in the station's own records.

**Sun.** The UV index in a figure and a word, sunrise and sunset, and what the solar panels are making now (not on a guest's device). In the dark, when the UV index is nought, it leads with the next sunrise instead. Tomorrow's is the time that the battery plan goes by, so it is the same here, on Home, on Night check and on [Battery plan](plan.md). Without SigenEnergyManager it is worked out from today's two times, to within a minute. In the week of an equinox that cannot be done, and it says "about". Where the station has no sun sensor the UV index is the forecast's, and says so. Press the row about the panels for [Solar](solar.md). It needs SigenEnergyManager.

**The day so far.** The temperature outside since midnight, with a sentence of the same: "Today it has been between 9 and 12 degrees, coldest at 5am." A day that has hardly moved reads "It has been about 11 degrees so far today.", and its scale is never less than two degrees high. It comes from the SQL Logger, and without that plugin the page has no chart.

**Inside and other sensors.** The station's sensor indoors, and any other sensor the Ecowitt plugin has: soil, water, leaks, lightning, more thermometers. One that has found water is in red at the top.

**About the station.** Closed until you press it. The station's name and model, its radio, how long it has been running and how often it sends, then the instruments' own figures: the strength of the sunlight, the wind's direction in degrees and how dry the air is. Every sensor is listed there with its battery and when it was last heard, and the small **i** beside it opens everything it says.

## When something is missing

| What you see | What it means |
|---|---|
| Last report 40 minutes ago, Offline, Disabled in Indigo | In amber at the top of a card. Its figures are grey, and the sentence at the top of the page leaves them out |
| The rain gauge is not reporting. | The page never calls a day dry on the word of a gauge that is silent |
| The weather station last reported at 9:40pm yesterday. | The whole station has been silent for more than half an hour. The figures below are from then |
| There is no forecast for today just now. | A house with a forecast and no station, just after midnight or when the forecast has stopped coming |
| From the forecast. This page has found no weather station that it can read. | There is no Ecowitt station, or it is one of another make, which the page does not know. The page has the day's words and range, sunrise, sunset and the UV index |

A forecast that is more than three hours old is left out, and so is yesterday's after midnight, but for the sunrise and sunset, until the plugin has fetched the new day's. That takes an hour at most, or longer if a fetch fails.

## Where the data comes from

Indigo devices published by the weather plugin, found by the states they have, read through `/v2/api`. The forecast is `weather.json`, which the plugin fetches from OpenWeatherMap once an hour for Home as well. Tomorrow's sunrise is SigenEnergyManager's, by way of the plugin. What a reading means is in one file, `weather-view.js`, which [Home](hub.md)'s Weather card and [Night check](nightcheck.md) use too, so they cannot disagree. Units are read from the plugin's own unit states. Wind is shown in miles an hour and rain in millimetres, whichever the station sends, and temperatures in the station's own degrees, Celsius or Fahrenheit, as 11.4° on every page. An unrecognised unit shows nothing rather than a wrong number.

## Refresh

Every 3 s. The station itself reports at its own interval, which About the station gives. The chart is asked for every five minutes, the forecast every half hour, and the battery plan's sunrise every five minutes.

## What you can do here

No controls: a weather station has nothing to switch. A guest's device sees the same page without the row about the panels, and a sensor's window does not offer its full record.

## Worth knowing

- **Of what this sun could give**, in About the station, compares the sunlight measured with the power the panels are making (set `arrayKwp` in the configuration). A figure well below 100%
  on a clear day points to shade, dirt or a group of panels that has stopped, rather than to the weather. Two
  other things lower it with nothing wrong: a full battery, and a limit on what you may send to the grid, because
  both hold the panels back. Above 100% is normal in bright broken cloud, when the edge of a cloud throws extra
  light on the panels and not on the station. It is left out after dark, and above 130%, when the sun is too low
  for the station to measure it well.
- "This shower" starts again from nought after a dry spell, so it is not the same as today's total.
- A reading of exactly 0.0 that never changes is worth suspecting. A plugin state that has never
  been written is born at zero, and 0.0 °C is a plausible dew point: this page is how one such
  fault was caught.
