---
title: Power flow
parent: Every page
nav_order: 27
---


# Power flow

![Power flow, in my own house: the card's own picture of a house, with the real power of the panels, the battery, the grid, the charger and the house on it, and the day's totals and chart](../screenshots/flow.png)

A live picture of a house with panels, battery and car charger, with power moving between them, like the Sigenergy app.
Open it from the foot of [Energy](energy.md), or from Every page. It shows in the list of sections only while you are on it.
It needs the SigenEnergyManager plugin. The house in the picture is a generic one, not yours, and it shows a battery even if you have none.

The picture is the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, written for Home Assistant.
It is used here under the Apache License 2.0, with a few changes. The readings come from SigenEnergyManager, the Zappi plugin and the weather station.
A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** What the battery and house are doing, and the battery level, as on Energy.

**The picture.** Solar, House, Battery and Grid each have their power now and what they are doing.
Lines of light run along the cables the way power moves, faster at higher power. Under 50 watts reads "Idle".
It looks light between sunrise and sunset, and dark otherwise. On a small screen or with large letters, the readings stand under the picture.

**The weather**, top left: an icon for conditions now and the outdoor temperature from your Ecowitt station. Tap it for the Weather page.
Without an OpenWeatherMap key there is no icon, and the picture cannot follow sunrise and sunset.

**The car charger**, on the garage wall, only with the Zappi plugin, which is not published yet. It shows the power going in and whether a car is plugged in.
Tap the Charger reading to open [Car charger](charger.md). The car is taken off the House figure.
A charger silent for ten minutes shows as not reachable.

**Tap Battery** to see what the battery manager is doing and how much should be left at sunrise.
It gives how long it would run the house in a power cut, its health and temperatures, and today's charge in and out.
It also says if something unusual is on, such as a grid event, a storm warning, or selling paused after a power cut.
A grid event is a time when Axle pays for power from your battery. Links open Battery plan and Battery health.

**Tap Grid** for the money side: what a unit costs now and what selling one pays, when it changes, and today's buying and selling.
It shows whether the voltage and frequency are within limits (amber for up to 3 volts over). It lists booked free hours and coming Saving Sessions, three lines at most.
These are Octopus offers. The last power cut is there too. Links open Money, Battery health and, if relevant, Paid on top.

The Battery and Grid windows update while open, show only what has been sent, and change nothing.

**Tap Solar** for each set of panels: volts, amps, power, today's total and a chart of each. A link opens [Solar](solar.md).

**Tap House** for what is using power now: each plug and switch that measures it, biggest first, with the rest shown as not metered.
Meters whose names say they measure a whole circuit or the house are left out. A link opens [Plugs](plugs.md).

**Today**: solar made, bought, sold, and the battery's charge in and out.

**Battery level**, with the stored energy. Tap for the day's level, and a link to [Battery health](battery.md).

**Power today, in kW**: since midnight, with supply above the line and use below. The rest of the day is a dashed forecast.
The house forecast is the average for each hour over the last seven days.
The lines are flat steps, one average per half hour. A gap of over ten minutes is left empty, with its length. Hover or tap for values.
A link opens [Battery plan](plan.md).

**Where the energy went**, over a day, week, month, year or all time: a diagram from sources to uses.
Totals come from the records. How much went from which source to which use is an estimate. Tap a block for its shares.
Anything that does not add up shows as not accounted for. If some days lack battery figures, the card says how many.
A link opens [Energy history](energy-history.md).

## Where the numbers come from

- **Now:** SigenEnergyManager's status.
- **The chart and day figures:** its half-hourly records, which go back a week. Older days use its daily records.
- **Longer totals:** its daily records, plus today so far.
- **Battery in a half hour:** its own charge and discharge figures. Older records without them are worked out from in and out, ignoring battery losses.
- **Each set of panels:** Indigo's SQL Logger, by the hour.

The picture is read every 5 seconds, plugs every 10 seconds, the plan and panel sets every 5 minutes, and weather every 10.
When readings are over half a minute old the lights stop, and the page says why.

## Worth knowing

- The charger on the garage wall is too small to tap. Tap its reading.
- Readings that open Home Assistant's own history windows are not buttons here.
- The picture needs iOS 16, macOS 13 or a current Chrome, Edge or Firefox. On older systems only the readings work.
- For developers: a new card version needs the changes marked "Changed by Dashboards" in `sigenergy-flow-card.js` carried over.
