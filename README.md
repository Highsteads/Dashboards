# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.109.2 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 29 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.109.2-5856d6" alt="Version 3.109.2">
<img src="https://img.shields.io/badge/Indigo-2025.2-2a2a2e" alt="Indigo 2025.2">
<img src="https://img.shields.io/badge/pages-29-0a84ff" alt="29 pages">
<img src="https://img.shields.io/badge/licence-MIT-8e8e93" alt="MIT licence">

<img src="docs/screenshots/index.png" width="860" alt="Home as it was before 3.109.0 — whether anything needs a look, who is home, the heating, the battery and a strip of named camera pictures">

*The picture shows the layout before 3.109.0.*

The video tour and its downloadable stills also show the layout before 3.109.0, with the Laundry and Grid Carbon card that was removed in 3.69.2. How the pages look now, and how to get about them, is in [Using the dashboards](https://highsteads.github.io/Dashboards/using.html).

**[Watch the five-minute tour](https://highsteads.github.io/Dashboards/#watch-a-five-minute-tour)** · [download the video](https://highsteads.github.io/Dashboards/video/tour.mp4) · [download every page as stills](https://highsteads.github.io/Dashboards/video/dashboards-screenshots.zip)

---

## What it does

This plugin gives [Indigo](https://www.indigodomo.com) a set of web pages for your house, built for an iPad, a phone in your pocket and a laptop on the desk. Indigo's own web server hands them out, so there is no app to install, no cloud account, and nothing leaves the house.

- **Home** says at a glance whether the house is shut, how warm it is and whether anything needs a look, and has a camera and your favourite controls on the first screen. A tablet or a computer also says who is home.
- **One way round on every page**: the same list of sections at the left on a computer and along the foot of the screen on a phone, the same colours with the same meaning, and a line that says whether the readings are live. There is a plain look and a glass one, and both follow the light or dark setting of your device.
- **A page for every room**, built from your Indigo device folders, with lights, sockets, sensors, doors and cameras, and buttons that check the device really did what you asked.
- **Live camera video** from IP cameras with a video stream, with priority for the camera you select, full screen and an all-camera grid. Slow connections use still pictures, and every tile says how fresh its picture is.
- **The solar and battery picture, and what the house costs to run**, for anyone with a Sigenergy solar and battery system, through my free SigenEnergyManager plugin.
- **Any day replayed** — presence, lights, doors and heating hour by hour, and a chart of anything Indigo has recorded, from the SQL Logger that comes with Indigo.
- **Alerts** when a device or variable changes, or a reading goes above or below a limit, held for as long as you choose and kept to the hours you choose, sent to your phone by Pushover or by email with no page open, or shown as a browser notification.
- **Heating, weather, Wi-Fi, every mains meter and the Indigo server's own health**, each on a page of its own.
- **A wall-panel mode** for a tablet on the wall: the screen kept awake, back to Home when nobody is using it, and a dim clock at night.
- **A read-only guest link** for a wall tablet or a visitor's phone, which can look round the house but switch nothing.

Every page is my interpretation of my own house — my rooms, my solar and battery, my washing machine. Yours will be different, so take the ideas that suit your house and leave the rest. Every page, the plugin and the guide were written by Claude from conversation, and [Start with nothing but Claude](https://highsteads.github.io/Dashboards/no-coding-needed.html) shows how to have it build the pages you want without writing a line yourself.

## What it works with

It needs Indigo 2025.2 and nothing else. Each of these adds to it, and a page that needs one that you do not have says so or leaves itself out:

| Add this | And you get |
|---|---|
| **ffmpeg** and **go2rtc**, two free programs installed with Homebrew | The cameras. Both are needed |
| The **SQL Logger** plugin, which comes with Indigo | The History page with its charts, the history on the meter pages, and the past days on the Plugs page |
| My free **SigenEnergyManager** plugin, for any Sigenergy solar and battery system | The Energy, Battery plan, Power flow, Cost and Savings pages, and the battery and solar on Home |
| **EvoHomeControl** | The boost and summer bypass buttons on the Heating page. Temperatures and setpoints work with any thermostat |
| **UniFiHealth** 0.2.0 or later | The Wi-Fi pages |
| The **Pushover** plugin and a Pushover user key | Alerts on your phone. Without it an alert can still go by email |
| An **OpenWeatherMap** key | The day's forecast on Home, with its high and low, sunrise and sunset |
| [Tailscale](https://tailscale.com) | The dashboards, live cameras included, away from home, with nothing opened up to the internet |

## The pages

Twenty-five pages you use, plus four that hold the whole thing together (Every page, Settings, Setup and Guest). Each one has its own page of notes in the guide.

| Page | What it is for |
|---|---|
| **[Home](docs/pages/hub.md)** | The front page: whether the house is shut, anything that needs a look, a camera, your favourites, what is coming up, every room and the battery, and on a tablet or a computer who is home |
| **[Every page and This screen](docs/pages/menu.md)** | Every page in one list, every room, and the choices for the device in your hand |
| **[Night check](docs/pages/nightcheck.md)** | Is the house shut? Every outside window and door, the locks and the garage, with the answer in one line |
| **[Floor plan](docs/pages/floorplan.md)** | The house from above, each room coloured by its lights, open windows and doors, movement and temperature |
| **[Room](docs/pages/room.md)** | One room end to end — lights and sockets with real controls, sensors, cameras and doors |
| **[What's on](docs/pages/active.md)** | Everything that can be switched, across the whole house, with a control on every row and how much of it is on |
| **[Scenes](docs/pages/scenes.md)** | Every Indigo action group as a button, each saying what actually happened |
| **[Energy](docs/pages/energy.md)** | The solar and battery picture. Needs SigenEnergyManager |
| **[Cost](docs/pages/cost.md)** | What the house costs to run, day by day. Needs SigenEnergyManager |
| **[Power flow](docs/pages/flow.md)** | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| **[Battery plan](docs/pages/plan.md)** | What the battery is planned to do over the next day, step by step, and why. Needs SigenEnergyManager |
| **[Savings](docs/pages/savings.md)** | What the solar and battery have saved, step by step, and how far they have paid for themselves. Needs SigenEnergyManager |
| **[Plugs](docs/pages/plugs.md)** | What each plug that measures its own energy costs a day, one by one and all together |
| **[Mains](docs/pages/mains.md)** | Every mains meter and how far each one disagrees with the others |
| **[Meter](docs/pages/meter.md)** | One meter in detail — its live reading, its rank and its history |
| **[History](docs/pages/timeline.md)** | A day replayed, presence night by night, a chart of anything recorded, and the house diary |
| **[Heating](docs/pages/heating.md)** | Every heating zone, its temperature and its setpoint, with controls |
| **[Cameras](docs/pages/cameras.md)** | Live video or fresh stills, selected view or full grid, and full screen |
| **[Recordings](docs/pages/recordings.md)** | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| **[Weather](docs/pages/ecowitt.md)** | The weather station in full |
| **[Air](docs/pages/levoit.md)** | The air purifiers: air quality, fan, mode and filter, with controls. Needs the Levoit plugin |
| **[Health](docs/pages/system-health.md)** | The Indigo Mac's own health, devices in trouble, and what the automation is about to do |
| **[Wi-Fi](docs/pages/wifi.md)** | Every access point and how hard it is working, with [a page for each one](docs/pages/wifi-ap.md). Needs UniFiHealth |
| **[Alerts](docs/pages/alerts.md)** | The alert rules, how each one reaches you, and Indigo's recent errors |
| **[Automation](docs/pages/automation.md)** | Every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger. Variables can be read but not changed |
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
3. Open Home, choose **System** and then **Settings** in the list of sections (on a phone it is under **More**), and on the Rooms card tick the Indigo device folders that are your rooms. Until you do, there are no room pages.
4. Run **Plugins → Dashboards → Test Dashboards Setup**, which checks the lot and writes a line for each check into the Indigo event log.

The [Getting started](https://highsteads.github.io/Dashboards/getting-started.html) page goes through each step, and adding cameras, guest devices and the home-screen app.

## What's new

**3.109.2** (23-Dec-2026) - **Home no longer calls a camera broken because nobody came up the drive in the night.** The list of things to look at says when a motion sensor or a camera has gone quiet. It shared out a sensor's usual day evenly over 24 hours, so one that watches a drive was said to be stuck or offline by four on most mornings. It now goes by what the sensor had usually noticed by the same time of day, and it speaks up only if the sensor had noticed something by then on every day it is compared with. Played over a fortnight of one house's records, 33 sensors, the old rule was wrong 129 times and the new one once. A busy sensor that really stops is still named, usually within a day. One that notices only a few things a day is not judged, because its silence says nothing. The line also counted each visit twice, once as it began and once as it ended, and counts it once now.

**3.109.1** (23-Dec-2026) - **A slip in IndigoSecrets.py no longer stops the plugin, or shows what is on the line.** If a password in that file had lost its quotes, or a quote had been left open, the plugin did not start, and the error in the event log showed the line, password and all. Regenerate Config and the timed scripts that read the file did the same. Now the log says which line to look at and never what is on it, the plugin starts on what Configure holds, and Regenerate Config keeps the logins in use until the line is put right. If you have ever shown somebody a log with that error in it, change that password. **Other ways for a login or a code to be seen are closed as well.** Three are worth knowing about. A device paired with a guest link could ask for the recorded history of a PIN or an Apple Home pairing code, and could read the last message held by an Email+ device that collects mail and the code last typed on a Zigbee alarm keypad: a guest is sent none of these now, and the charts no longer offer a reading named as a PIN, a key or a door code. A camera whose address was typed with a stray % sign in it made the video service complain in words that held the camera's login, and any browser on your network that asked for that picture was sent them: if that has happened to you, change that camera's password. And a login typed into the address of your Indigo server, or into one of Your links, went into a file that the pages read without a key: it is left out now, and Settings refuses a new link that has one. The rest are smaller. A door code in a log line is starred out on Activity and Alerts whoever wrote the line, a device's Meter page hides a password wherever it stands among the settings, and a password in a PostgreSQL address is no longer on psql's command line. If you give out no guest links, keep your logins in Configure and have not put one in an address, there is nothing for you to do.

**3.109.0** (23-Dec-2026) - **A new look, and one way round every page.** This is the first part of a new design, worked out from a review of every page. A list of pages now stands at the left on a computer, a narrow one on a tablet, and a bar at the foot of a phone holds Home, Rooms, Energy, Cameras and More, so the old Home, Top and Menu buttons have gone. Home itself is new. It opens with one sentence, such as "Everything is shut and locked.", or what is not, then how warm it is indoors and out, and anything that needs a look. One camera has a place on the first screen of every device, live where the camera strip was live, and a tap on it opens Cameras with that camera chosen. You say which one in Settings. Your favourites keep their order and do what they did, but if Menu and Rooms are among them Home no longer draws those two, because the list of pages leads to both. Below them come what the battery holds and what today has saved, what is coming up, every room with its temperature and what is on in it, the other cameras, the weather and, on a tablet or a computer, the power in use. The large power picture and the hourly solar chart are on Energy. Every page shares one set of colours and sizes. Solid blue is something switched on or chosen, solid red is a press on its way until the device answers, and pale red is something open or not right. A press is no longer lost when a room, Heating or What's on draws itself again under your finger, and the red note that says a press failed goes away at a tap, with the switch beside it still in reach. A press that the house refuses says why, All off says so when a light stays on, and Power flow when part of the day was not recorded. What's on, like a room, no longer offers a switch for a device that is not answering. When the battery plugin has been restarted, Energy asks again after half a minute, not after half an hour. Delete on Alerts asks first. A guest's screen lists only the pages it may open, and is no longer sent a device's passkey, PIN or pairing code among its readings, so install this if you use the guest link. Glass is still there, as a choice under This screen, and your bookmarks still work. The insides of the other pages are much as they were and follow in the next releases. Three figures read differently: What's on no longer counts a locked door among the things that are on, Savings counts only the grid events that paid, and Cost's Week on week takes Octopus's own figures for the days it has settled, as the totals already did, so a week can come out some pence higher. An average price is left out until something has been bought or sold that day. No other figure has changed.

## Acknowledgements

The Power flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
