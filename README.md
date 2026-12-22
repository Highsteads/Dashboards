# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.107.0 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 29 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.107.0-5856d6" alt="Version 3.107.0">
<img src="https://img.shields.io/badge/Indigo-2025.2-2a2a2e" alt="Indigo 2025.2">
<img src="https://img.shields.io/badge/pages-29-0a84ff" alt="29 pages">
<img src="https://img.shields.io/badge/licence-MIT-8e8e93" alt="MIT licence">

<img src="docs/screenshots/index.png" width="860" alt="The hub — whether anything needs a look, who is home, the heating, the battery and a strip of named camera pictures">

*Earlier layout shown above. Camera names, picture ages and the new view controls were added in 3.65.0.*

The video tour and its downloadable stills show the earlier layout, including the Laundry and Grid Carbon card removed in 3.69.2. The current camera controls are described in [the camera guide](https://highsteads.github.io/Dashboards/pages/cameras.html).

**[Watch the five-minute tour](https://highsteads.github.io/Dashboards/#watch-a-five-minute-tour)** · [download the video](https://highsteads.github.io/Dashboards/video/tour.mp4) · [download every page as stills](https://highsteads.github.io/Dashboards/video/dashboards-screenshots.zip)

---

## What it does

This plugin gives [Indigo](https://www.indigodomo.com) a set of web pages for your house, built for an iPad, a phone in your pocket and a laptop on the desk. Indigo's own web server hands them out, so there is no app to install, no cloud account, and nothing leaves the house.

- **A hub page** says at a glance whether anything needs a look, who is home, how the heating is doing, and shows your favourite controls and a strip of camera pictures.
- **A page for every room**, built from your Indigo device folders, with lights, sockets, blinds, sensors, doors and cameras, and buttons that check the device really did what you asked.
- **Live camera video** from IP cameras with a video stream, with priority for the camera you select, full screen and an all-camera grid. Slow connections use still pictures, and every tile says how fresh its picture is.
- **The solar and battery picture, and what the house costs to run**, for anyone with a Sigenergy solar and battery system, through my free SigenEnergyManager plugin.
- **Any day replayed** — presence, lights, doors and heating hour by hour, and a chart of anything Indigo has recorded, from the SQL Logger that comes with Indigo.
- **Alerts** when a device or variable changes, or a reading goes above or below a limit, held for as long as you choose and kept to the hours you choose, sent to your phone by Pushover or by email with no page open, or shown as a browser notification.
- **Heating, weather, Wi-Fi, every mains meter and the Indigo server's own health**, each on a page of its own.
- **A wall-panel mode** for a tablet on the wall: the screen kept awake, back to Home when nobody is using it, and a dim clock at night.
- **A read-only guest link** for a wall tablet or a visitor's phone, which can look at every page but switch nothing.

Every page is my interpretation of my own house — my rooms, my solar and battery, my washing machine. Yours will be different, so take the ideas that suit your house and leave the rest. Every page, the plugin and the guide were written by Claude from conversation, and [Start with nothing but Claude](https://highsteads.github.io/Dashboards/no-coding-needed.html) shows how to have it build the pages you want without writing a line yourself.

## What it works with

It needs Indigo 2025.2 and nothing else. Each of these adds to it, and a page that needs one that you do not have says so or leaves itself out:

| Add this | And you get |
|---|---|
| **ffmpeg** and **go2rtc**, two free programs installed with Homebrew | The cameras. Both are needed |
| The **SQL Logger** plugin, which comes with Indigo | The Timeline, charts, the history on the meter pages, and the past days on the Plugs page |
| My free **SigenEnergyManager** plugin, for any Sigenergy solar and battery system | The Energy and Cost pages, and the hub's energy cards |
| **EvoHomeControl** | The boost and force buttons on the Heating page. Temperatures and setpoints work with any thermostat |
| **UniFiHealth** 0.2.0 or later | The Wi-Fi pages |
| The **Pushover** plugin and a Pushover user key | Alerts on your phone. Without it an alert can still go by email |
| An **OpenWeatherMap** key | Sunset, the day's high and low, UV and conditions on the hub's Weather card |
| [Tailscale](https://tailscale.com) | The dashboards, live cameras included, away from home, with nothing opened up to the internet |

## The pages

Twenty-five pages you use, plus four that hold the whole thing together (the menu, Settings, Setup and Guest). Each one has its own page of notes in the guide.

| Page | What it is for |
|---|---|
| **[Hub](docs/pages/hub.md)** | The front page: whether anything needs a look, who is home, the heating, your favourites, the cameras, the battery and the solar day so far |
| **[Menu](docs/pages/menu.md)** | Every page in one list, with each room as its own entry |
| **[Night check](docs/pages/nightcheck.md)** | Is the house shut? Every outside window and door, the locks and the garage, with the answer in one line |
| **[Floor plan](docs/pages/floorplan.md)** | The house from above, each room coloured by its lights, open windows and doors, movement and temperature |
| **[Room](docs/pages/room.md)** | One room end to end — lights and sockets with real controls, blinds, sensors, cameras and doors |
| **[Active](docs/pages/active.md)** | Everything that is on right now, across the whole house |
| **[Scenes](docs/pages/scenes.md)** | Every Indigo action group as a button, each saying what actually happened |
| **[Energy](docs/pages/energy.md)** | The solar and battery picture. Needs SigenEnergyManager |
| **[Cost](docs/pages/cost.md)** | What the house costs to run, day by day. Needs SigenEnergyManager |
| **[Flow](docs/pages/flow.md)** | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| **[Battery plan](docs/pages/plan.md)** | What the battery is planned to do over the next day, step by step, and why. Needs SigenEnergyManager |
| **[Savings](docs/pages/savings.md)** | What the solar and battery have saved, step by step, and how far they have paid for themselves. Needs SigenEnergyManager |
| **[Plugs](docs/pages/plugs.md)** | What each plug that measures its own energy costs a day, one by one and all together |
| **[Mains](docs/pages/mains.md)** | Every mains meter and how far each one disagrees with the others |
| **[Meter](docs/pages/meter.md)** | One meter in detail — its live reading, its rank and its history |
| **[Timeline](docs/pages/timeline.md)** | A day replayed, presence night by night, a chart of anything recorded, and the house diary |
| **[Heating](docs/pages/heating.md)** | Every heating zone, its temperature and its setpoint, with controls |
| **[Cameras](docs/pages/cameras.md)** | Live video or fresh stills, selected view or full grid, and full screen |
| **[Recordings](docs/pages/recordings.md)** | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| **[Weather](docs/pages/ecowitt.md)** | The weather station in full |
| **[Air](docs/pages/levoit.md)** | The air purifiers: air quality, fan, mode and filter, with controls. Needs the Levoit plugin |
| **[System](docs/pages/system-health.md)** | The Indigo Mac's own health, devices in trouble, and what the automation is about to do |
| **[Wi-Fi](docs/pages/wifi.md)** | Every access point and how hard it is working, with [a page for each one](docs/pages/wifi-ap.md). Needs UniFiHealth |
| **[Alerts](docs/pages/alerts.md)** | The alert rules, how each one reaches you, and Indigo's recent errors |
| **[Automation](docs/pages/automation.md)** | Every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger; variables read only |
| **[Settings](docs/pages/settings.md)** | Favourites, links, cameras, rooms, scenes and security, set in the browser |
| **[Setup](docs/pages/setup.md)** and **[Guest](docs/pages/guest.md)** | Pairing a browser, and pairing a look-only guest device |

## Installing

1. Go to the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest) and download `Dashboards.indigoPlugin.zip`
2. Unzip the downloaded file — you will get `Dashboards.indigoPlugin`
3. Double-click `Dashboards.indigoPlugin` — Indigo will install it automatically

For the cameras, also install ffmpeg and go2rtc on the Indigo Mac, which the [guide](https://highsteads.github.io/Dashboards/getting-started.html) explains.

## Setting it up

1. Open **Plugins → Dashboards → Configure**, fill in **Indigo API Key** with an API key from your Indigo account, add the **Camera User** and **Camera Password** your cameras share if you have cameras (a camera with a different login gets its own under **Camera Logins**), and click **Save**.
2. Pair each phone, tablet or computer once with **Plugins → Dashboards → Generate One-Time Setup Link (+QR)** — open the link on the device, or scan the QR code with its camera, and it is paired with nothing to type.
3. Open the hub, go to the Settings page, and on the Rooms card tick the Indigo device folders that are your rooms. Until you do, there are no room pages.
4. Run **Plugins → Dashboards → Test Dashboards Setup**, which checks the lot and writes a line for each check into the Indigo event log.

The [Getting started](https://highsteads.github.io/Dashboards/getting-started.html) page goes through each step, and adding cameras, guest devices and the home-screen app.

## What's new

**3.107.0** (22-Dec-2026) - **Nine figures that misled, put right.** What a day has saved now counts what the battery holds that it did not hold at midnight, so a morning after a cheap-rate charge no longer reads as a loss of several pounds. It is called Saved today, because the battery and the cheap rate earn most of it in winter and it used to be credited to the sun. The battery at sunrise comes from the plan ahead, in kWh and percent with the time, and often says "not known yet" for an hour or two each morning. The energy flow picture is worked out half hour by half hour, so a day that filled the battery at noon and sold it at five no longer shows energy as lost. On Heating, a radiator that is asking for heat says so even when its room already reads warm enough, and shows how hard it is asking, as in "Calling for heat, 67%". One with an old reading is not said to be calling or not calling. Plugs now lists Z-Wave plugs, switches and dimmers that keep their own energy total, with their last 30 days filled in, and Settings can say that one plug is fed by another, so that Plugs and Mains count that electricity once. On Savings, a day with no record is filled from the day the same distance the other side of 21 December, not from the slowest month so far, so the yearly figure is no longer too low. Timeline's chart works out how long something was on from the time between changes, as in "open 5 times, 5 minutes in all". On its Nights view the time you got up is when the bedroom was left for the day, not when the watch ended, and going out of the room and back to bed no longer ends the night. The battery's part of the saving and the battery at sunrise need SigenEnergyManager 5.154.0 or later, and Nights needs the new Presence_Watch.py from the scripts folder.

**3.106.2** (20-Dec-2026) - **The Synology session stays out of web addresses, and an http address is pointed out.** When a recording plays, the plugin now asks the Synology for it the same way it asks for everything else, with the session id inside the request rather than in the web address, where a proxy or the Synology's own access log could keep it. Playback is unchanged: the Synology answers this request exactly as before, seeking included (measured on Surveillance Station 9.3.0). And if the Synology address in Configure or IndigoSecrets.py starts with http://, the event log now says once that the login crosses the network unprotected and suggests https:// on port 5001.

**3.106.1** (16-Dec-2026) - **Six small things the check of 3.106.0 found, put right.** A window or door sensor whose name happens to contain a word such as leak, water or lock inside another word (Bleak House, Waterloo, Block) is counted again on Night check and the room pages. A door sensor that is not a contact sensor, listed with a room's motion sensors, now reads Open or Closed instead of Motion or Clear. The Floor plan no longer says a device is not reading when it simply has no temperature. One setting the Floor plan does not know no longer hides the whole plan: the rest is drawn and the event log names what was left out. Recordings asks the Synology again every ten minutes for a past day instead of every minute, and the plugin no longer waits on a Synology that has just stopped answering when it signs out at shutdown.

## Acknowledgements

The Flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used unchanged under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt). Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
