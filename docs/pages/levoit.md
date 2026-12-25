---
title: Air
parent: Every page
nav_order: 26
---

# Air — `levoit.html`

![Air, in a made-up house: the air is excellent, with the purifier's fan, its filter, and the fine dust over the last day](../screenshots/levoit.png)

How the air is, and the Levoit air purifiers that clean it, added to Indigo with the [Levoit Purifier plugin](https://github.com/Highsteads/Levoit). The page finds every purifier by the states that plugin writes, so it shows every purifier on any install. It is under **Rooms** in the list of sections, and only where that plugin is installed.

## Down the page

**The sentence.** "The air is excellent." and under it the fine dust and how the purifier is running, and the filter once it is time to order a new one. With several purifiers it names the room with the worst air: "The air in the landing is moderate. The other two are good." It takes the room from the purifier's name in Indigo, and one that is named after its model goes by that name: "The air by Vital 100S is good." The words are the purifier's own: Excellent, Good, Moderate or Poor. While a purifier is off nothing is measured, so the page says that it is off and what its last reading was.

**The purifier.** Its switch, with when it was last read, then the fine dust (PM2.5) in micrograms in a cubic metre. Below are its settings:

- **Mode.** The purifier's own modes, the current one in blue: Auto, Manual and Sleep on a Core 400S, with Pet as well on a Vital 100S or 200S and Turbo on an Everest Air, and only Manual and Sleep on a Core 200S. Choosing one while the purifier is off switches it on.
- **Fan speed.** The purifier's own speeds, 1 to 4 on a Core 400S, 1 to 3 on a Core 200S or an Everest Air. Choosing a speed puts the purifier in manual mode. While it is in another mode the page says so under the buttons, with the speed it is running at.
- **How it runs in Auto.** Default, Efficient or Quiet, on a purifier that has those settings and while it is in Auto.
- **Child lock** and **Display light**, as switches.

A purifier that you have put under **Must stay on** in Settings has no switch here, as on every other page.

**Filter and cost.** What is left of the filter, as a figure and a grey bar. Below 10% the bar turns amber and the page says it is time to order a new one. Resetting the count after fitting it is an action in Indigo, not a button here, so it cannot be pressed by mistake. Under it, when the purifier's settings in Indigo name the plug it runs from (Levoit Purifier plugin, "Plug it is on"), are what it is using now, and what it has cost today and over the last seven days with the kWh beside each. **What it uses and costs** opens the plug's own page.

**Fine dust.** A chart of the last day or week with a sentence of the same: "Mostly between 1 and 3 in the last day. The most was 14, at 4:48pm." Mostly means nineteen parts in twenty of the time, and it is said when the highest reading stands well above the rest. The line is the average over each half hour, or three and a half hours on the week, and the band behind it runs from the lowest to the highest reading in that time. A time when the purifier was switched off is left empty. **Show as a table** has the figures. It comes from the SQL Logger, so it needs that plugin (it ships with Indigo). The address keeps your choice of day or week.

**Other air sensors.** Any sensor of an Ecowitt weather station that measures fine dust or carbon dioxide, with its figure and unit.

## What the cost goes by

**How this is worked out**, closed until you press it, has the rate and the plug. Every unit is priced at the cheapest of today's prices that SigenEnergyManager publishes, because the purifier runs from the battery and the battery is filled at that rate. On Octopus Flux those are the hours from 2am to 5am. Without published prices the page shows the kWh alone. The figures are the ones the [Plugs](plugs.md) page shows for that plug: each day is priced at that day's rate, a week holding a day with no published price shows its kWh alone, and a plug the Plugs page does not list has none. If the plug has less than a week of history the row says since when. If a day in that time was not recorded, it says how many, and the sum is without them.

## What happens when you press something

Every control except the purifier's own switch goes to the Dashboards plugin, which checks it (only a Levoit purifier, only the modes, speeds and settings that purifier lists) and hands it to the Levoit Purifier plugin's own action. That plugin sends it to VeSync and shows the new setting straight away, holding it while VeSync's own status catches up, which can take a few minutes. The setting the purifier is on shows in blue. A button you press turns red straight away, with "Sent, waiting" under it, and stays red until the purifier shows the change, then turns blue. A switch goes the same way. Pressing the same red button again does nothing more. A red switch can be put back: press it again after a second, and it is sent the other way. If nothing has shown after 45 seconds the red goes and a line in amber says so. VeSync can be slow, and the change appears when it lands. If a press is refused, the control goes back to how it was and the page says why, for five minutes or until you press something there again.

Controls go through the same PIN and guest rules as every other control on the dashboard. While a purifier is not connected to VeSync its controls are greyed out. A guest's device sees how the purifier is set and can change nothing, and it is told nothing of the cost.

## When something is missing

| What you see | What it means |
|---|---|
| The purifier has not reported since 11:29am. | Nothing has been heard of it for half an hour, though nobody has said that it is offline. Its figures and switches are grey and no setting is shown as chosen, but all of them can still be pressed |
| The purifier is not answering. | VeSync cannot reach it, or refused the sign-in, or does not list it any more. The line under it says which, and when it was last heard |
| Waiting for the purifier's first reading. | It has been added and not read yet |
| Disabled in Indigo | Its device is disabled there, and its controls are off |

## Worth knowing

- The modes, speeds and automatic-mode settings come from the lists the Levoit Purifier plugin publishes for each purifier (Dashboards 3.77.0 with Levoit Purifier 1.1.0 or later). Where it publishes none, for example a version of that plugin older than 1.1.0, the page offers Auto, Manual and Sleep with speeds 1 to 4, as it always did. Where that plugin does not know a purifier's model, it lists every mode it knows, Pet and Turbo included, and the page offers all of them.
- Proven here: the Core 400S. Built from the documents, not yet proven: every other model's modes and speeds, taken from the lists the Levoit Purifier plugin gives for that model. If you have one, please say how it behaves at [github.com/Highsteads/Dashboards/issues](https://github.com/Highsteads/Dashboards/issues).
- Readings come from VeSync, refreshed by the Levoit Purifier plugin every minute unless its settings say otherwise, so a number can be up to a minute old. Keep that interval under half an hour: with a longer one the page calls the reading old for part of the time, as it cannot tell a slow check from a plugin that has stopped.
- The page refreshes every three seconds, the cost every two minutes and the chart every five minutes.
