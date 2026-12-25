---
title: Power flow
parent: Every page
nav_order: 27
---

# Power flow — `flow.html`

![Power flow, in my own house: the card's own picture of a house, with the real power of the panels, the battery, the grid, the charger and the house on it, and the day's totals and chart](../screenshots/flow.png)

The house, live, drawn the way the Sigenergy app draws it: a picture of a house with solar panels, a SigenStor battery, a gateway and a car charger, with power moving between them. Open it from the foot of [Energy](energy.md), or from Every page. It is in the list of sections only while you are on it, and only where SigenEnergyManager is installed, because its figures come from that plugin.

The picture and the card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, written for Home Assistant and used here under the Apache License 2.0, with a few small changes and its words and colours brought into line with the other pages. Dashboards gives it the readings it would have had from Home Assistant, taken from SigenEnergyManager, the Zappi plugin and the weather station. The house in the picture is a generic one, not yours. A house with no battery has no battery reading, but the picture still shows one.

## Down the page

**The sentence.** What the battery and the house are doing, and the battery's level, the same as on Energy.

**The picture.** Solar and House above the house, Battery (with its level) and Grid below it, each with its power now and a word for what it is doing. Lines of light run along the cables in the direction power is moving, faster at higher power, and stop when nothing moves. Under 50 watts counts as nothing, and the reading says "Idle". A light look between sunrise and sunset, a night look the rest of the time. On a small screen, or with large letters, the readings stand under the picture.

**The weather**, top left: an icon for the conditions now from OpenWeatherMap, with a moon after dark, and the outdoor temperature from the Ecowitt station. Tap it to open the Weather page. Without an OpenWeatherMap key there is no icon and the picture cannot tell day from night by the sun.

**The car charger**, on the garage wall, only when the Zappi plugin has a charger: the power going into the car and whether a car is plugged in. Tap the Charger reading to open the [Car charger](charger.md) page, with its mode and boost buttons. The car's draw is taken off the house figure, so House shows the house on its own, as the Sigenergy app does. A charger that has not reported for ten minutes shows as not reachable, with no power figure.

**Tap Battery** for the battery in plain words: what the battery manager is doing, how much charge should be left at sunrise, how long the battery would run the house in a power cut at what the house is using now, its health and temperatures, and what it has taken in and given out today. It also says when something unusual is going on: a grid event, a storm warning, or that nothing is sold for a while after a power cut, and until when if the plan says so. Links under it open Battery plan and Battery health.

**Tap Grid** for the money side: the price band you are in, what a unit costs to buy and to sell, when that changes and to what, what the house has bought and sold today, whether the supply voltage and frequency are inside their limits (amber for up to 3 volts over), the next free hours you have booked with Octopus and any Saving Session coming, booked or not (three lines at most, up to eight days ahead), and the last power cut. Links under it open Money, Battery health and, where there is any, Paid on top. Both windows stay live while open, and leave out anything SigenEnergyManager has not sent rather than guessing. They only show information: nothing on them changes what the battery does.

**Tap Solar** for each set of panels: voltage, current, power, what it has made today, and a chart of each through the day. Their names come from SigenEnergyManager. A link opens [Solar](solar.md).

**Tap House** for what is drawing power now: every metered plug and switch in Indigo, highest first, with the share of the house load each one takes and the rest shown as not metered. Meters whose name says they measure a whole circuit or the house (mains, grid, solar and the like) are left out, so they do not swamp the list. A link opens [Plugs](plugs.md).

**Today**: what the solar made, what was bought from the grid and sold to it, and what went into the battery and came out of it.

**Battery level**, with the energy stored out of the battery's capacity, which opens what the battery has held through the day, and a link to [Battery health](battery.md).

**Power today, in kW**: the day from midnight, with what supplies the house (solar, the battery, what is bought) above the line and what uses it (the house, charging the battery, what is sold, the car) below. The rest of the day is a dashed forecast: solar from SigenEnergyManager's forecast, the house from its average at each hour over the last seven days. The lines are steps, because the history is one average per half hour: each average holds as a flat bar rather than sloping to the next, so a stop shows as a stop. Where nothing was recorded for more than ten minutes the lines stop, and the card says for how long. Hover or tap for the values at any time. Sunrise and sunset are underneath, the same two times Home shows, from the weather file. A link opens [Battery plan](plan.md).

**Where the energy went**, over a day, week, month, year or all time: a diagram from sources on the left to uses on the right. The figures are the records' own totals, and the house's is what the others leave over. How much went from which to which is an estimate. Tap a block to see its share of each. Where a day's records do not add up, the part nobody can place is shown as not accounted for, and that part of the block has no ribbon. Week, month, year and all time include today so far. When the battery's energy was not recorded on some of those days, the card says on how many, because the battery's totals are then short. A link opens [Energy history](energy-history.md).

## Where the numbers come from

- **Now:** SigenEnergyManager's status.
- **The chart and the day's statistics:** SigenEnergyManager's half-hourly records, so the history is in half-hour steps, drawn as steps. A record cut short by a restart or midnight is worked out over its own length. The line then follows the live readings for as long as the page is open. Those records go back a week: a day they do not cover from its start is drawn from its daily record instead.
- **Longer statistics:** SigenEnergyManager's daily records, with today's running totals added.
- **Battery in a half hour:** its own charge and discharge figures. Older records without them are worked out from what came in and went out, which ignores battery losses.
- **Each set of panels:** the SQL Logger's history of it, by the hour.

## Refresh

The picture every 5 seconds, what each plug draws every 10 seconds, the plan and each set's day every 5 minutes, and the weather every 10 minutes. When the readings are more than half a minute old the lights stop, and the page says what time they are from and why.

## Worth knowing

- The charger drawn on the garage wall is too small to tap. Tap its reading instead.
- His card asks Home Assistant for things Indigo does not have. The readings that open Home Assistant's own details windows there (a single reading's history) are not buttons here.
- The page needs a browser that shows AVIF pictures: iOS 16, macOS 13 Ventura, or a current Chrome, Edge or Firefox. On older systems the readings work but there is no picture.
- When his card gets a new version, the places marked "Changed by Dashboards" in `sigenergy-flow-card.js` have to be carried over to it. The stand-in that feeds it is `sigen-flow-bridge.js`, and the look it is given here is in `flow-look.js`.
