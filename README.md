# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.108.2 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 29 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.108.2-5856d6" alt="Version 3.108.2">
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

**3.108.2** (22-Dec-2026) - **The Tariff and Battery bars on Savings, and four small wordings.** Octopus Tracker has one price a day. For ten days in September the half-hour record held the prices of another tariff that was only being looked at, and Savings used them, so the Tariff bar was £3.89 too small and the Battery bar £3.89 too big. The total saved was right and has not moved. A Tracker day is now priced at its own price. The best day and the poorest now say how much came back "for free electricity", because a day can have two free hours. A step of nothing reads 0p with no minus. On a phone, the note under Tariff by tariff no longer mentions a column that only the wide screen shows. And on Cost, the scale of the running net chart puts the minus before the pound.

**3.108.1** (22-Dec-2026) - **Seven small ones found while checking the last release against the records.** On the Timeline, the solar and battery pills hold the last reading until the next change. They held the average of its five minutes instead, so a day whose last change was to nothing could say 802 W of solar all evening. The Meter page made the same slip. Its "last logged" is now the last reading, and its charts run from 24 hours ago to now with each reading held until the next, so a lamp that has been off all day has a line at nought instead of "not enough history". A meter that has stopped answering, or a lamp that is off and never says so, has no line drawn up to now: the card says what it last read and when. A plug that sends its voltage and was off the network for more than an hour has a gap there. On Flow, the Grid pop-up lists only the free hours you have booked, and calls them free hours: it had called every one on offer booked, by Octopus's code word, and could leave out a later one that was. The blocks in Flow's energy picture show the totals the records hold. A day whose own records do not add up had put energy nobody bought into the month and the year, and now the part nobody can place is shown as not accounted for. A day older than the half-hourly history, or only partly covered by it, is drawn from its daily record: the oldest day used to be drawn from the hours that were left. Plugs no longer lists plugs since removed among those that used nothing. And the ages on Mains and Meter are rounded down like every other age, so an hour and a half is no longer 2 hours.

**3.108.0** (22-Dec-2026) - **The rest of the wrong figures.** A review worked out 320 of the figures on these pages again from the house's own records, and this puts right the ones that were still wrong. **Savings** builds each day from half hours that add up to that day's own totals, takes off what is lost in turning power round for the battery, and counts a free-hour credit on the day of its free hour. **Cost** gives that credit its own line, starts a new month with dashes, and makes no projection until seven days have settled. **Solar by hour** is what the meter counted, the same on Home and Energy. **Home** and **System health** use one rule for a low battery. **Flow** counts today in its week, month and year. **Plugs** marks a meter that disagrees with its own watts, and **Air** shows the same cost as Plugs. **Timeline** no longer says that lamps are still on when the page has been left open. Temperatures are rounded the same way on every page, times are the house's wherever you read them, and a date from another year carries its year. New in Settings, under Savings: the most you may export. Some of these figures need Sigenergy Manager 5.155.0, and UniFi Health 0.15.2 for the WiFi page.

## Acknowledgements

The Flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
