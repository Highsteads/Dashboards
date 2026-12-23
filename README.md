# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.110.1 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 29 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.110.1-5856d6" alt="Version 3.110.1">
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
- **A page for every room**, built from your Indigo device folders, with its lights, heating, plugs, sensors, doors and cameras, and buttons that check the device really did what you asked.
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
| The **SQL Logger** plugin, which comes with Indigo | The History page with its charts, the history of each meter and each radiator, and the past days on the Plugs page |
| My free **SigenEnergyManager** plugin, for any Sigenergy solar and battery system | The Energy, Battery plan, Power flow, Cost and Savings pages, and the battery and solar on Home |
| **EvoHomeControl** | A boost, a bypass of the summer shut-off and a change that lasts for an hour, on the Heating page. With version 1.36.0 or later the page also says why a radiator is set as it is. Temperatures and settings work with any thermostat |
| **UniFiHealth** 0.2.0 or later | The Wi-Fi pages |
| The **Pushover** plugin and a Pushover user key | Alerts on your phone. Without it an alert can still go by email |
| An **OpenWeatherMap** key | The day's forecast on Home, with its high and low, sunrise and sunset |
| [Tailscale](https://tailscale.com) | The dashboards, live cameras included, away from home, with nothing opened up to the internet |

## The pages

Twenty-five pages you use, plus four that hold the whole thing together (Every page, Settings, Setup and Guest). Each one has its own page of notes in the guide.

| Page | What it is for |
|---|---|
| **[Home](docs/pages/hub.md)** | The front page: whether the house is shut, anything that needs a look, a camera, your favourites, what is coming up, every room and the battery, and on a tablet or a computer who is home |
| **[Every page and This screen](docs/pages/menu.md)** | Every page in one list, every room live on one page, and the choices for the device in your hand |
| **[Night check](docs/pages/nightcheck.md)** | Is the house shut? The answer in one line, what to do first if it is not, every outside window and door, the locks and the garage, and the lights still on |
| **[Floor plan](docs/pages/floorplan.md)** | The house from above, each room coloured by its lights, open windows and doors, movement and temperature |
| **[Room](docs/pages/room.md)** | One room: how it stands in a sentence, one button for its lights, then everything in it, with a switch for each thing that has one: lights, heating, windows and doors, TV and sound, plugs, sensors and cameras |
| **[What's on](docs/pages/active.md)** | Which lights are on, what is drawing power, what must stay on, and everything else that can be switched, each in a group of its own |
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
| **[Heating](docs/pages/heating.md)** | Every radiator: how warm the room is, what it is meant to be and what comes next, with minus and plus to change it. Each has its history on a page of its own |
| **[Cameras](docs/pages/cameras.md)** | Live video or fresh stills, selected view or full grid, and full screen |
| **[Recordings](docs/pages/recordings.md)** | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| **[Weather](docs/pages/ecowitt.md)** | The weather station in full |
| **[Air](docs/pages/levoit.md)** | The air purifiers: air quality, fan, mode and filter, with controls. Needs the Levoit plugin |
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

**3.110.1** (23-Dec-2026) - **The lines on the new pages, read against the house itself.** A line can be true of a plug or a radiator's valve and still mislead about the thing it belongs to. Every line on Home and on the new pages was read beside what one house was really doing, and more than seventy now say what they mean. **Heating** says which rule a radiator is set by, where EvoHomeControl 1.36.0 or later runs the heating: its timetable, what it aims for instead while it is mild or very cold outside, a Boost, a window or an outside door that is open, a sliding door that is shut, or nobody at home. It used to say "Turned down to 12° for now" for all of them. The changes to come, on Heating and on Home, are worked out by the same rules, so the two agree, and in the summer they give the date on which the radiators begin again. The Boost names the rooms it warms, and a heated floor says when it comes on next and shows in its history when it was on. **What's on**, **Night check** and **Every room** list the lights outside by themselves, and the button that turns the lights off leaves those alone. What's on names the biggest thing that is measured and says roughly how much goes to things with no meter. A purifier or a fire that names its plug shares one row with it, a relay that cannot measure is no longer said to use nothing, and a plug that its own setting holds on says "Stays on" and has no switch. **Night check** shows what the cameras saw in the last twelve hours, so the evening is still there after midnight, and tells of a freezer that is off. A lock that a room lists among its lights is no longer one of them, so the button for the lights cannot unlock it. A presence sensor says "Somebody there", and only a movement sensor says movement. **In a room**, the button for the lights leaves a fan alone, and the button for the TV no longer takes a heater with it because the room's name has TV in it. **On Home**, a room's card names a plug only while the thing on it is at work, and says whether a fire is heating or has only its flames on. A low battery is given with its percentage. What a day has cost once something has been sold reads "After sales", not "Paid". A battery that has slowed down or stopped is no longer said to be falling fast, and one that goes on falling after a stop is named again. **On Energy**, a week that filled the battery from the grid says so in place of 0.0%, a day on which the home's use is not known is left out of the week's self-sufficiency, and a supply voltage up to 3 V over the limit is amber, not red. An open page loads itself again when you change what must stay on.

**3.110.0** (23-Dec-2026) - **Rooms, Heating, What's on and Night check in the new look.** This is the second part of the new design. Each of these pages opens with one sentence that answers the question, such as "Five of twelve radiators are heating.", and leaves out a part with nothing in it. **Every room** is live now, with a tile for each room that gives its temperature where something measures it, what is on or open in it and, where there is a movement sensor, when somebody last moved there. A room's card counts what the room's own page does, so a fridge that needs a look, a door left unlocked or a thing that must stay on and is off now turns it red, there and on Home. **A room's own page** says how warm it is, what is on and what is open or not answering, and lists only what the room has, with the other rooms in a row at the top. **Heating** gives each radiator its temperatures by name: in the room, where the room has a sensor, at the radiator, and what it is meant to be. Then comes its next change, where there is a timetable. All the changes of the next twelve hours have a list of their own. A radiator's own page has today's timetable, its chart, and what changed and why. **What's on** lists the lights that are on, with one button to turn them all off, and then what is not answering, what is drawing power, what is always on, what is on and using nothing, and what is off. **Night check** opens with the same sentence as Home and puts what needs doing first, with a button where one can help. When a leak sensor finds water, that sentence says so before anything else. Four things work differently on these pages. The button for a room's lights turns them all off as soon as one of them is on, where it used to turn the rest on. Plus and minus on a radiator start from what the room is meant to be, not from the last figure sent to the valve. A lock says whether it is locked and has no switch, so work it from a door button on Home, which you add in Settings. What must stay on, such as a fridge or a network switch, has no switch in these lists either. Settings has a new list for these, Must stay on, filled in from the names of your devices, and you can tick and untick them. A press is solid red until the device shows it, and when the house refuses it, or nothing changes, the row says so. A press of plus or minus, a colour you choose, or the last move of a dimmer, is no longer lost when you leave the page or lock the phone within a second of it, and a press that comes just as the page moves under your finger is not taken for another control. Where a garage door or a gate opens on a short pulse from a relay, the plugin now switches the relay on and off again itself, so closing the page half way no longer leaves it on. The pages that show your devices open faster, above all away from home. On a line slowed to a weak mobile signal, Home's first tiles came after one second where they had taken three and a half. When you go from one page to another in the same tab, the next one fills in at once from the list of devices that the browser kept, and says "Checking" beside doors, windows and locks until the house has answered. Night check and Floor plan wait for the house. A door, a window or a garage that is shut now says "Shut" on every page, where some said "Closed". With the EvoHomeControl plugin, Home's next heating change no longer leaves out the radiators that the plugin is holding at a figure. Health lists what is not answering and since when. The Diary on History covers the whole of today, where it read only the last 500 lines of the log. After an update of the plugin, Settings and Alerts say so and wait for you, where they could load themselves again in the middle of a change. Every page but Settings says when config.js, the small file with your cameras, favourites and features, did not come, and asks for it again. Before, only Home did both. A page that a bad line breaks off half way says so too, and loads itself again. And a comma left out between two logins in IndigoSecrets.py no longer puts that line in the event log.

**3.109.4** (23-Dec-2026) - **One slow answer no longer holds up everything else.** Indigo hands this plugin one request at a time, so while one is being waited for, every other page and alert waits too. A page whose figures are slow to come asks again each second, and each of those repeats was waited for as well. Now only the first is. With a battery manager that is slow for five seconds just as Energy opens, everything else was held up for four and a half of them, and is now held up for about a sixth of a second. A fault that comes between two questions now reaches the page as well: it could go on asking before, and never learn why.

## Acknowledgements

The Power flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
