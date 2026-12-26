---
title: Air
parent: Every page
nav_order: 26
---

# Air

![Air, in my own house: the air is excellent, with the purifier's fan, its filter, and the fine dust over the last day](../screenshots/levoit.png)

How the air is, and the Levoit air purifiers that clean it. It is under **Rooms** in the list.

## What it needs

The [Levoit Purifier plugin](https://github.com/Highsteads/Levoit), with your purifiers added to Indigo. The page
finds each one by itself. The chart needs the SQL Logger plugin.

## Down the page

**The sentence.** "The air is excellent.", then the fine dust, how the purifier is running, and the filter when it
is time to order one. With several purifiers it names the worst: "The air in the landing is moderate. The other two
are good." The room comes from the purifier's name in Indigo. The words are the purifier's own: Excellent, Good,
Moderate or Poor. While it is off, nothing is measured and the page gives the last reading.

**The purifier.** Its switch, when it was last read, and the fine dust (PM2.5) in micrograms per cubic metre. Then
its settings:

- **Mode.** The purifier's own modes, the current one in blue: Auto, Manual and Sleep on a Core 400S. A Vital 100S or 200S adds Pet, and an
  Everest Air adds Turbo. A Core 200S has only Manual and Sleep. Choosing one while it is
  off switches it on.
- **Fan speed.** 1 to 4 on a Core 400S, 1 to 3 on a Core 200S or Everest Air. Choosing one puts it in manual mode.
- **How it runs in Auto.** Default, Efficient or Quiet, where the purifier has them.
- **Child lock** and **Display light** switches.

A purifier under **Must stay on** has no switch.

**Filter and cost.** What is left of the filter, amber below 10%. To reset the count after fitting a new filter, use
the action in Indigo. There is no button here. If the purifier's settings name the plug it is on (**Plug it is on**),
you also see its power now, and its cost today and over seven days. **What it uses and costs** opens the plug's
page.

**Fine dust.** A chart of the last day or week, with a sentence such as "Mostly between 1 and 3 in the last day. The
most was 14, at 4:48pm." **Show as a table** gives the figures. Gaps are when it was off.

**Other air sensors.** Ecowitt sensors that measure fine dust or carbon dioxide.

**How this is worked out**, pressed to open, gives the rate and plug. Each unit is priced at the cheapest of today's
prices that SigenEnergyManager publishes, as the battery fills at that rate. On Octopus Flux that is 2am to 5am.
Without prices you see the kWh only. The figures match [Plugs](plugs.md).

## What a press does

The button goes red with "Sent, waiting", and turns blue when the purifier shows the change. VeSync, the maker's
service, can be slow. After 45 seconds the red goes and an amber line says nothing has shown. A refused press says
why. While a purifier is not connected to VeSync, its controls are greyed out. Controls obey the PIN, and a guest
can change nothing and sees no cost.

## When something is missing

| What you see | What it means |
|---|---|
| The purifier has not reported since 11:29am. | Nothing heard for half an hour. Figures are grey, but you can still press |
| The purifier is not answering. | VeSync cannot reach it, refused the sign-in or no longer lists it |
| Waiting for the purifier's first reading. | Added and not read yet |
| Disabled in Indigo | Disabled there, and its controls are off |

## Worth knowing

- The modes and speeds come from the Levoit Purifier plugin (version 1.1.0 or later). With an older one, the page
  offers Auto, Manual and Sleep with speeds 1 to 4.
- Proven here: the Core 400S. Other models follow the plugin's lists and are not yet proven. Please report how yours
  behaves at [github.com/Highsteads/Dashboards/issues](https://github.com/Highsteads/Dashboards/issues).
- Readings can be a minute old. Keep the plugin's refresh under half an hour, or the page calls them old.
