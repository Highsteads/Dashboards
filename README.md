# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.114.0 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 34 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.114.0-5856d6" alt="Version 3.114.0">
<img src="https://img.shields.io/badge/Indigo-2025.2-2a2a2e" alt="Indigo 2025.2">
<img src="https://img.shields.io/badge/pages-34-0a84ff" alt="34 pages">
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
- **A page for every room**, built from your Indigo device folders, with its lights, heating, plugs, sensors, doors and cameras, and buttons that check the device really did what you asked.
- **Live camera video** from IP cameras with a video stream, with priority for the camera you select, full screen and an all-camera grid. Slow connections use still pictures, and every tile says how fresh its picture is.
- **The solar and battery picture, and what the house costs to run**, for anyone with a Sigenergy solar and battery system, through my free SigenEnergyManager plugin.
- **Any day replayed** — presence, lights, doors and heating hour by hour, and a chart of anything Indigo has recorded, from the SQL Logger that comes with Indigo.
- **Alerts** when a device or variable changes, or a reading goes above or below a limit, held for as long as you choose and kept to the hours you choose, sent to your phone by Pushover or by email with no page open, or shown as a browser notification.
- **Heating, weather, Wi-Fi, every plug's meter and the Indigo server's own health**, each on a page of its own.
- **A wall-panel mode** for a tablet on the wall: the screen kept awake, back to Home when nobody is using it, and a dim clock at night.
- **A read-only guest link** for a wall tablet or a visitor's phone, which can look round the house but switch nothing.

Every page is my interpretation of my own house — my rooms, my solar and battery, my washing machine. Yours will be different, so take the ideas that suit your house and leave the rest. Every page, the plugin and the guide were written by Claude from conversation, and [Start with nothing but Claude](https://highsteads.github.io/Dashboards/no-coding-needed.html) shows how to have it build the pages you want without writing a line yourself.

## What it works with

It needs Indigo 2025.2 and nothing else. Each of these adds to it, and a page that needs one that you do not have says so or leaves itself out:

| Add this | And you get |
|---|---|
| **ffmpeg** and **go2rtc**, two free programs installed with Homebrew | The cameras. Both are needed |
| The **SQL Logger** plugin, which comes with Indigo | The History page with its charts, the history of each meter and each radiator, and the past days on the Plugs page |
| My free **SigenEnergyManager** plugin, for any Sigenergy solar and battery system | The Energy, Battery plan, Battery health, Solar, Energy history, Power flow, Money, The whole bill and Paid on top pages, and the battery and solar on Home |
| The **Zappi** plugin, for a myenergi car charger | The Car charger page, and the charger on Home |
| **EvoHomeControl** | A boost, a bypass of the summer shut-off and a change that lasts for an hour, on the Heating page. With version 1.36.0 or later the page also says why a radiator is set as it is. Temperatures and settings work with any thermostat |
| **UniFiHealth** 0.2.0 or later | The Wi-Fi pages |
| The **Pushover** plugin and a Pushover user key | Alerts on your phone. Without it an alert can still go by email |
| A script of your own that saves maps in the `Trip Maps` folder | The Trips page |
| An **OpenWeatherMap** key | The day's forecast on Home and Weather, with its high and low, sunrise and sunset |
| [Tailscale](https://tailscale.com) | The dashboards, live cameras included, away from home, with nothing opened up to the internet |

## The pages

Thirty pages you use, plus four that hold the whole thing together (Every page, Settings, Setup and Guest). Each one has its own page of notes in the guide.

| Page | What it is for |
|---|---|
| **[Home](docs/pages/hub.md)** | The front page: whether the house is shut, anything that needs a look, a camera, your favourites, what is coming up, every room and the battery, and on a tablet or a computer who is home |
| **[Every page and This screen](docs/pages/menu.md)** | Every page in one list, every room live on one page, and the choices for the device in your hand |
| **[Night check](docs/pages/nightcheck.md)** | Is the house shut? The answer in one line, what to do first if it is not, every outside window and door, the locks and the garage, and the lights still on |
| **[Floor plan](docs/pages/floorplan.md)** | Every room with a picture: the house from above, each room with its temperature and what goes on in it, and the same rooms as tiles |
| **[Room](docs/pages/room.md)** | One room: how it stands in a sentence, one button for its lights, then everything in it, with a switch for each thing that has one: lights, heating, windows and doors, TV and sound, plugs, sensors and cameras |
| **[What's on](docs/pages/active.md)** | Which lights are on, what is drawing power, what must stay on, and everything else that can be switched, each in a group of its own |
| **[Scenes](docs/pages/scenes.md)** | Every Indigo action group as a button, room by room, with a door's scenes on the door's own row |
| **[Energy](docs/pages/energy.md)** | What the sun, the battery, the house and the grid are doing now, what happens next, and today's money. Needs SigenEnergyManager |
| **[Battery plan](docs/pages/plan.md)** | What the battery is planned to do over the next day, step by step, and why. Needs SigenEnergyManager |
| **[Battery health](docs/pages/battery.md)** | How the battery, the inverter and the mains are, with a word beside each figure that says whether it is good, and the power cuts. Needs SigenEnergyManager |
| **[Solar](docs/pages/solar.md)** | What the sun has made today against the morning's forecast, tomorrow, and how each set of panels is doing. Needs SigenEnergyManager |
| **[Energy history](docs/pages/energy-history.md)** | Where the energy came from and where it went over a day, a week or a month, and what a usual day looks like. Needs SigenEnergyManager |
| **[Power flow](docs/pages/flow.md)** | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| **[Car charger](docs/pages/charger.md)** | What a myenergi Zappi is doing, with its mode and a boost. Needs the Zappi plugin |
| **[Money](docs/pages/money.md)** | What electricity has cost, how much better off the house is than on the standard tariff, step by step, and how far the system has paid for itself. Needs SigenEnergyManager |
| **[The whole bill](docs/pages/bill.md)** | What Octopus charges, electricity and gas, day by day and month by month, beside the bills it has sent. Needs SigenEnergyManager |
| **[Paid on top](docs/pages/sessions.md)** | Grid events, Saving Sessions and free hours: what is coming, what there is to collect and every payment. Needs SigenEnergyManager |
| **[Plugs](docs/pages/plugs.md)** | What each plug takes now and has cost, one by one and all together, and how far their meters agree |
| **[Meter](docs/pages/meter.md)** | One meter: what it costs, its last 24 hours, what it reads now and how far to trust it |
| **[History](docs/pages/timeline.md)** | What the house did today or on any day, presence night by night, a chart of any reading, and the diary of its locks, doors and leaks |
| **[Trips](docs/pages/trips.md)** | A map of each trip, with where the stops were. Needs a script of your own that saves the maps |
| **[Heating](docs/pages/heating.md)** | Every radiator: how warm the room is, what it is meant to be and what comes next, with minus and plus to change it. Each has its history on a page of its own |
| **[Cameras](docs/pages/cameras.md)** | Live video or fresh stills, selected view or full grid, and full screen |
| **[Recordings](docs/pages/recordings.md)** | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| **[Weather](docs/pages/ecowitt.md)** | What it is like outside in one sentence, then the wind, the rain, the sun and the day so far. Needs an Ecowitt weather station or a forecast |
| **[Air](docs/pages/levoit.md)** | How the air is, and the air purifiers: fan, mode, filter and cost, with controls. Needs the Levoit plugin |
| **[Health](docs/pages/system-health.md)** | The Indigo Mac's own health, devices in trouble, and what the automation is about to do |
| **[Wi-Fi](docs/pages/wifi.md)** | Every access point and how hard it is working, with [a page for each one](docs/pages/wifi-ap.md). Needs UniFiHealth |
| **[Alerts](docs/pages/alerts.md)** | The alert rules, how each one reaches you, and Indigo's recent errors |
| **[Automation](docs/pages/automation.md)** | Every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger. Variables can be read but not changed |
| **[Settings](docs/pages/settings.md)** | Favourites, links, cameras, rooms, scenes, what must stay on and security, set in the browser |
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

**3.114.0** (25-Dec-2026) - **Cameras, History, the house and the air in the new design.** This is the fifth part of it, and seven more pages now open with their answer in one sentence. **Cameras**: whether every camera is answering, how the pictures come and, when they are not live, why. On a computer the other cameras stand beside the large picture, so all of them are on the first screen. **Recordings**: what was seen and what was recorded, for one camera and one day, with an address that can be kept. **History**: Day, Nights, Chart and Diary are pages of their own, and a screen can be set to open on any of them. The garage door now stands with the other doors on the Day, the freezer's no longer counts as a door of the house, and a sensor's sheet has a link to its history. **Floor plan**: the same words as Every room, the names of the rooms whole, and a list of the rooms beside the picture. **Scenes**: each scene in its room, and the two scenes of a door as one row that says how the door stands and offers the press that makes sense. **Weather**: the wind, the rain, the sun and the day so far, with the forecast, and it works with a forecast alone. **Air**: how the air is, with the purifier's controls and what it has cost. A guest's device now sees still pictures of the cameras, which it used to need the key for, and only at home or over Tailscale. The list of your scenes is no longer in the public folder. If Scenes was open during the update, open it once more. What each button sends has not changed.

**3.113.0** (24-Dec-2026) - **Money on one page, and the plugs on another.** This is the fourth part of the new design. Cost and Savings were two long pages that measured two different things. They are now one page called **Money**, with two smaller ones behind it, and every sum on them comes from one set of figures. **Money**: how much better off the house is and what its electricity cost, in one sentence, then today so far, everything since the first day on record, how the saving adds up between the panels, the battery and the tariff, the prices, each month and each day. "Better off" always means against Octopus's standard tariff with no panels and no battery, with the standing charge on both sides. **The whole bill**: electricity and gas together, by the day, the week and the month, with your last bills from Octopus beside what this plugin worked out for the same days. The bills need SigenEnergyManager 5.156.0 or later. **Paid on top**: the old Octopus sessions page, which now also has the Axle grid events, with what is coming, what there is to collect and every payment in one list. **Plugs**: one list of every plug that measures its own energy, with what it takes now and what it has cost today, yesterday, over 7 days and over 30. Mains is part of it, under "Check the meters", and the page of a single meter now begins with what the thing costs. Home, Energy and Money give the same figure for today. Home and Energy used to measure today against your own tariff, so the figure there is a little lower than before. The installer's quote is judged on the panels, the battery and the tariff alone, and what grid events and free hours paid is shown beside it. Settings has a new card that sets from how many watts a thing counts as running, for a television on standby and the like. A guest's device is no longer sent the house's address on the internet or the names of the devices on its Wi-Fi. Your old bookmarks still work.

**3.112.0** (24-Dec-2026) - **Energy in two screens, with a page for each subject behind it.** This is the third part of the new design. Energy was one long page with everything on it. It now holds what matters today, and each subject has a page of its own. **Energy**: what the battery and the house are doing now, until when and what comes next, in one sentence such as "The battery is running the house until 2am, then it charges at the cheap rate." Under it are the power now, the battery's level today and as planned, the sun, what is coming up, today's money and where the house's power came from. At the foot is a card for each of the other pages, with one live figure on it. **Battery plan**: what the battery will do until this time tomorrow, step by step, with the reason for each step, what tonight's charge will cost and whether the battery lasts until sunrise. While the plan waits, for a storm warning, a flood hold, a pause or a power cut, every page says for what, and none promises a sale or a charge that is held back. **Battery health**: the battery, the inverter and the mains, each figure with a word that says whether it is good, and the power cuts. **Solar**: today against the forecast made first thing in the morning, tomorrow, and how each set of panels is doing for its size. SigenEnergyManager makes its forecast again every half hour, so by the afternoon it always agreed with the day so far. This plugin now keeps the first one of each day. **Energy history**: where the energy came from and where it went over a day, two days, a week or a month, what the house uses on a usual day, and this week beside last week. **Octopus sessions**, under Money: the Saving Sessions and free hours that are booked, what is left to book, what Octopus owes and what they have paid. **Car charger**: what a myenergi Zappi is doing, with its mode and a boost. The buttons are on Energy as well while a car is plugged in. A press is red until the charger itself shows it. An hour or a day with no record is an empty space on a chart, and a line under it says how much is missing. It used to be drawn as nought. The share of your own sun counts what comes back out of the battery as sun only as far as the battery was filled by the sun. A minute of Energy brings about 8 KB to a phone, where it brought about 340 KB. The energy pages print in dark words on white paper from a dark screen too. Your old bookmarks still work, and the guide has a table of what went where. The pages need my SigenEnergyManager plugin, but for Car charger, which needs the Zappi plugin.

## Acknowledgements

The Power flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
