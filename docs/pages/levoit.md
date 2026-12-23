---
title: Air
parent: Every page
nav_order: 26
---

# Air — `levoit.html`

Levoit air purifiers, added to Indigo with the [Levoit Purifier plugin](https://github.com/Highsteads/Levoit). The page finds every purifier by the states that plugin writes, so it shows every purifier on any install. It is under **Rooms** in the list of sections, and only where that plugin is installed.

## Down the page

For each purifier:

**The air.** Fine dust (PM2.5) in large type, in micrograms per cubic metre, with the purifier's own verdict beside it: Excellent or Good in green, Moderate in amber, Poor in red. The line under the name says when the purifier was last read, as in "Read just now", or that it is not connected to VeSync. When it is switched off the number is the last reading before it stopped, and the page says so.

**Power.** The switch at the top right of the card turns it on and off, the same as any switch in Indigo.

**Mode.** The purifier's own modes, the current one in blue: Auto, Manual and Sleep on a Core 400S, with Pet as well on a Vital 100S or 200S and Turbo on an Everest Air, and only Manual and Sleep on a Core 200S. In Auto another row, **How it runs in Auto**, chooses how hard it works, Default, Efficient or Quiet, on a purifier that has those settings.

**Fan speed.** The purifier's own speeds, 1 to 4 on a Core 400S, 1 to 3 on a Core 200S or an Everest Air. Choosing a speed puts the purifier in manual mode. While it is in another mode the page says so under the buttons, with the speed it is running at.

**Filter life**, as a figure and a grey bar. Below 10% the bar turns amber and the page says it is time to order a new filter. Resetting the count after fitting one is an action in Indigo, not a button here, so it cannot be pressed by mistake.

**Power and cost**, when the purifier's settings in Indigo name the plug it runs from (Levoit Purifier plugin, "Plug it is on"): what it is drawing now, then what it has cost today and over the last seven days, with the kWh beside each. Every unit is priced at Flux's cheap 2am to 5am rate, because the purifier runs from the battery and the battery is filled at that rate. The page says which rate it used. The rate is the cheapest of today's prices that SigenEnergyManager publishes, so it follows Octopus. Without published prices it shows the kWh alone. The figures are the ones the [Plugs](plugs.md) page shows for that plug: each day is priced at that day's rate, a week holding a day with no published price shows its kWh alone, and a plug the Plugs page does not list has none. The week comes from the SQL Logger. If the plug has less than a week of history the page says since when. If a day in that time was not recorded, it says how many, and the sum is without them.

**Child lock** and **Display light**, as switches.

**Fine dust**, a chart of the last day or week, with the range the readings covered in each slot shaded behind the line. Each point stands at its own time, at the middle of its slot. It comes from the SQL Logger, so it needs that plugin (it ships with Indigo) and fills in as the purifier reports.

## What happens when you press something

Every control except power goes to the Dashboards plugin, which checks it — only a Levoit purifier, only the modes, speeds and settings that purifier lists — and hands it to the Levoit Purifier plugin's own action. That plugin sends it to VeSync and shows the new setting straight away, holding it while VeSync's own status catches up, which can take a few minutes. The setting the purifier is on shows in blue. A button you press turns red straight away, with "Sent, waiting" beside it, and stays red until the purifier shows the change, then turns blue. A switch you flick turns red the same way. Pressing the same red button again does nothing more. If nothing has shown after 45 seconds the page says so. VeSync can be slow, and the change appears when it lands. If a press is refused, the control goes back to how it was and the page says why.

Controls go through the same PIN and guest rules as every other control on the dashboard. While a purifier is not connected to VeSync its controls are greyed out.

## Worth knowing

- The modes, speeds and automatic-mode settings come from the lists the Levoit Purifier plugin publishes for each purifier (Dashboards 3.77.0 with Levoit Purifier 1.1.0 or later). Where it publishes none, for example a version of that plugin older than 1.1.0, the page offers Auto, Manual and Sleep with speeds 1 to 4, as it always did. Where that plugin does not know a purifier's model, it lists every mode it knows, Pet and Turbo included, and the page offers all of them.
- Proven here: the Core 400S. Built from the documents, not yet proven: every other model's modes and speeds, taken from the lists the Levoit Purifier plugin gives for that model. If you have one, please say how it behaves at [github.com/Highsteads/Dashboards/issues](https://github.com/Highsteads/Dashboards/issues).
- Readings come from VeSync, refreshed by the Levoit Purifier plugin every minute unless its settings say otherwise, so a number can be up to a minute old.
- The page refreshes every three seconds, and the chart every five minutes.
- A purifier that is disabled in Indigo reads "Disabled in Indigo" with its controls off (from 3.73.6,
  before which it looked online). A filter life that has never been read shows "Not read yet", not 0%.
