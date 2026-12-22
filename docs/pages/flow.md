---
title: Flow
parent: Every page
nav_order: 27
---

# Flow — `flow.html`

The house, live, drawn the way the Sigenergy app draws it: a picture of a house with solar panels, a SigenStor battery, a gateway and a car charger, with power moving between them. Needs SigenEnergyManager; the **Flow** tile sits beside Energy and Cost on the menu and only appears where that plugin is installed.

The picture and the card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, written for Home Assistant and used here with a few small changes under the Apache License 2.0. Dashboards gives it the readings it would have had from Home Assistant, taken from SigenEnergyManager, the Zappi plugin and the weather station. The house in the picture is a generic one, not yours.

## Down the page

**The picture.** Solar and Home above the house, SigenStor (with the battery level) and Grid below it, each with its power now. Lines of light run along the cables in the direction power is moving, faster at higher power, and stop when nothing moves. A light look between sunrise and sunset, a night look the rest of the time.

**The weather**, top left: an icon for the conditions now from OpenWeatherMap, with a moon after dark, and the outdoor temperature from the Ecowitt station. Tap it to open the Weather page. Without an OpenWeatherMap key there is no icon and the picture cannot tell day from night by the sun.

**The car charger**, on the garage wall, only when the Zappi plugin has a charger: the power going into the car and whether a car is plugged in. Tap the AC CHARGER reading to open the car charger card on the Energy page, with its mode and boost buttons. The car's draw is taken off the house figure, so Home shows the house on its own, as the Sigenergy app does. A charger that has not reported for ten minutes shows as not reachable, with no power figure.

**Tap SigenStor** for the battery in plain words: what the battery manager is doing and why, how much charge should be left at dawn, how long the battery would run the house in a power cut at what the house is using now, its health and pack temperatures, and what it has taken in and given out today. It also says when something unusual is going on: a VPP export, a storm warning, or the hold on exports after a power cut. The percentage beside SigenStor opens the card's own battery history instead.

**Tap GRID** for the money side: the price band you are in, what a unit costs to buy and to sell, when that changes and to what, what the house has bought and sold today, whether the supply voltage and frequency are inside their limits, the next free hours you have booked with Octopus and any Saving Session coming, booked or not (three lines at most, up to eight days ahead), and the last power cut. Both pop-ups stay live while open, and leave out anything SigenEnergyManager has not sent rather than guessing. They only show information: nothing on them changes what the battery does.

**Tap SOLAR** for each string: voltage, current, power, what it has made today, and a chart of each string through the day. String names come from SigenEnergyManager.

**Tap HOME** for what is drawing power now: every metered plug and switch in Indigo, highest first, with the share of the house load each one takes and the rest shown as unmeasured. Meters whose name says they measure a whole circuit or the house (mains, grid, solar and the like) are left out, so they do not swamp the list.

**Today's energy**: solar made, grid in and out, battery charged and discharged, and the battery level.

**Battery level**, with the energy stored out of the battery's capacity.

**Power metrics**: the day from midnight, with what supplies the house (solar, battery discharging, grid import) above the line and what uses it (house, battery charging, export, car) below. The rest of the day is a dashed forecast: solar from SigenEnergyManager's forecast, the house from its average at each hour over the last seven days. The lines are steps, because the history is one average per half hour: each average holds as a flat bar rather than sloping to the next, so a stop shows as a stop. Hover or tap for the values at any time. Sunrise and sunset are underneath, the same two times Home shows, from the weather file.

**Energy statistics**: where the energy went over a day, week, month, year or all time, as a diagram from sources on the left to uses on the right. The figures are the records' own totals, and the house's is what the others leave over. How much went from which to which is an estimate. Tap a block to see its split. Where a day's records do not add up, the part nobody can place is shown as not accounted for, and that part of the block has no ribbon. Week, month, year and all time include today so far.

## Where the numbers come from

- **Now:** SigenEnergyManager's status, every five seconds.
- **The chart and the day's statistics:** SigenEnergyManager's half-hourly records, so the history is in half-hour steps, drawn as steps. A record cut short by a restart or midnight is worked out over its own length. The line then follows the live readings for as long as the page is open. Those records go back a week: a day they do not cover from its start is drawn from its daily record instead.
- **Longer statistics:** SigenEnergyManager's daily records, with today's running totals added.
- **Battery in a half hour:** its own charge and discharge figures. Older records without them are worked out from what came in and went out, which ignores battery losses.
- **Strings:** the SQL Logger's per-string history, by the hour.

## Worth knowing

- The charger drawn on the garage wall is too small to tap; tap its reading instead.
- His card asks Home Assistant for things Indigo does not have. A few taps that open Home Assistant's own details windows (a single reading's history) do nothing here.
- The page needs a browser that shows AVIF pictures: iOS 16, macOS 13 Ventura, or a current Chrome, Edge or Firefox. On older systems the readings work but there is no picture.
- When his card gets a new version, the places marked "Changed by Dashboards" in `sigenergy-flow-card.js` have to be carried over to it. The stand-in that feeds it is `sigen-flow-bridge.js`.
