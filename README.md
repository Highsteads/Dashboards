# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.115.0 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 34 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.115.0-5856d6" alt="Version 3.115.0">
<img src="https://img.shields.io/badge/Indigo-2025.2-2a2a2e" alt="Indigo 2025.2">
<img src="https://img.shields.io/badge/pages-34-0a84ff" alt="34 pages">
<img src="https://img.shields.io/badge/licence-MIT-8e8e93" alt="MIT licence">

<img src="docs/screenshots/index.png" width="860" alt="Home, in my own house on Christmas Day: everything is shut and locked, with the battery, the day's money, the favourites, the garage camera live, every room and what is coming up">

**[Watch what each page does](https://highsteads.github.io/Dashboards/#watch-what-each-page-does)**: the main pages in 35 seconds, then a short film of each. How to get about them is in [Using the dashboards](https://highsteads.github.io/Dashboards/using.html).

---

## What it does

This plugin gives [Indigo](https://www.indigodomo.com) a set of web pages for your house, for a phone, an iPad or a computer. Indigo's own web server hands them out, so there is no app to install and no cloud account to open.

- **See the whole house at a glance:** what is open, what is on, how warm it is, and whether anything needs a look.
- **A page for every room**, with a switch for each light and plug, its heating, its sensors and its cameras. The page checks that the device really did what you asked.
- **Live cameras**, one large or all together.
- **Heating, weather, alerts to your phone, and any past day replayed.**
- **Energy, solar, battery and money**, if you have a Sigenergy system.
- **A guest link** for a wall tablet or a visitor, which can look and switch nothing.

These are the pages of my own house, so yours will be different. Take the ideas that suit you and leave the rest.

## What you need

**You must have**

- a **Mac that stays on**, running **Indigo 2025.2**
- an **Indigo API key**, which is a long code that lets the pages read and switch your devices. Indigo says a key from your Indigo account needs an active Up-to-Date subscription and an activated Reflector, and you can make one of your own on the Mac without either
- a phone, tablet or computer with an up-to-date browser

**You can add**

| For this | You also need |
|---|---|
| Everything away from home | [Tailscale](https://tailscale.com), which is free for personal use |
| Cameras | Network cameras, and two free programs on the Mac, ffmpeg and go2rtc |
| History and charts | The SQL Logger plugin, which comes with Indigo |
| Energy, battery and money | A Sigenergy system and my free [SigenEnergyManager](https://github.com/Highsteads/SigenEnergyManager) plugin, which can also charge your battery and sell from it. The money pages expect Octopus Energy, a British supplier |
| Alerts on your phone | The Pushover plugin and an account. Email works without it, once Indigo can send email |

The plugin shows and switches what is already in Indigo. A device that Indigo cannot see will not appear.

**[What you need, in full](https://highsteads.github.io/Dashboards/what-you-need.html)** has the rest: every extra and what it costs, what goes out of your house, who can get in, and what the plugin cannot do. Please read it before you install. One thing to know now: **any device on your home network can look round the house through the guest page**, though it cannot switch anything, so put visitors on a separate guest Wi-Fi.

## Away from home

**I recommend Tailscale.** It is a free app that joins your phone to your home privately, and everything works over it, live cameras included.

**The Indigo Reflector works too, for a quick look or to switch something. Please do not use it for the cameras.** Everything it carries goes through Indigo's own servers, and they may slow it down or limit it above about 200 MB a day on average. Live video, recordings, trip maps and guest devices do not work over it.

[Away from home](https://highsteads.github.io/Dashboards/remote-access.html) has how to set up both. Never open a port on your router for this.

## Installing

1. Go to the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest) and download `Dashboards.indigoPlugin.zip`
2. Unzip the downloaded file — you will get `Dashboards.indigoPlugin`
3. Double-click `Dashboards.indigoPlugin` — Indigo will install it automatically

## Setting it up

1. Open **Plugins → Dashboards → Configure**, paste your key into **Indigo API Key**, and press **Save**.
2. Choose **Plugins → Dashboards → Generate One-Time Setup Link (+QR)**, which writes a link in Indigo's log. Open it on your phone. Do this once for each device.
3. On Home open **System**, then **Settings**, and under **Rooms** tick the Indigo device folders that are your rooms. Until you do, only folders with common names, such as Kitchen, may appear.
4. Choose **Plugins → Dashboards → Test Dashboards Setup**. It writes a line for each check in Indigo's log.

[Getting started](https://highsteads.github.io/Dashboards/getting-started.html) goes through each step, and [Cameras](https://highsteads.github.io/Dashboards/cameras.html) has the cameras. If you would sooner have it done for you, [Claude can do it](https://highsteads.github.io/Dashboards/no-coding-needed.html), on a paid Claude plan. You do not need Claude to run the dashboards.

## The pages

Thirty pages you use, plus four that hold the whole thing together (Every page, Settings, Setup and Guest). Each has its own notes.

| Group | Pages |
|---|---|
| **The house** | [Home](docs/pages/hub.md), [Every page and This screen](docs/pages/menu.md), [Room](docs/pages/room.md), [Floor plan](docs/pages/floorplan.md), [What's on](docs/pages/active.md), [Scenes](docs/pages/scenes.md), [Night check](docs/pages/nightcheck.md) |
| **Heating and air** | [Heating](docs/pages/heating.md), [Weather](docs/pages/ecowitt.md), [Air](docs/pages/levoit.md) |
| **Cameras** | [Cameras](docs/pages/cameras.md), [Recordings](docs/pages/recordings.md) |
| **Energy** | [Energy](docs/pages/energy.md), [Battery plan](docs/pages/plan.md), [Battery health](docs/pages/battery.md), [Solar](docs/pages/solar.md), [Energy history](docs/pages/energy-history.md), [Power flow](docs/pages/flow.md), [Car charger](docs/pages/charger.md) |
| **Money** | [Money](docs/pages/money.md), [The whole bill](docs/pages/bill.md), [Paid on top](docs/pages/sessions.md), [Plugs](docs/pages/plugs.md), [Meter](docs/pages/meter.md) |
| **History** | [History](docs/pages/timeline.md), [Trips](docs/pages/trips.md) |
| **System** | [Health](docs/pages/system-health.md), [Wi-Fi](docs/pages/wifi.md) with [a page for each access point](docs/pages/wifi-ap.md), [Alerts](docs/pages/alerts.md), [Automation](docs/pages/automation.md), [Settings](docs/pages/settings.md), [Setup](docs/pages/setup.md), [Guest](docs/pages/guest.md) |

## Worth knowing

- It was built for my house and tested there, so other makes of equipment may need some work. I am glad to hear what does and does not.
- It is not an alarm or a safety system.
- Every page, the plugin and this guide were written by Claude from conversation, and I tested them on a real house.

## What's new

**3.115.0** (25-Dec-2026) - **System, Alerts, Settings, and Find.** This is the sixth and last part of the new design. **Find** takes you to any room, light, camera, scene, setting or page by its name. Press Find in the list of pages, or the / key, and type. It only takes you there, it never switches anything. **Text size** is on This screen, and a browser that asks for larger letters, as an iPhone can, gets them without asking. **Health** says first whether anything needs a look, and holds how busy the computer is, the devices that are silent or low, what is coming up, whether the dashboards are set up right and every plugin with its devices. It no longer says that all is well because something has gone quiet. **Wi-Fi** and the page of an access point say how good the connections are in words. **Alerts** has your rules first, then the recent ones and the errors in Indigo's log. **Automation** opens on the schedules, and says in plain words when each runs next. **Settings** is a list of parts, each with its own form in place of the old boxes of text. It asks before you leave with something unsaved, says what is wrong beside the box it is wrong in, and a Save sends only what you changed. What must stay on is kept, even when an old copy of the settings is put back as text. A new browser goes on to the page you asked for once it is paired. A guest is no longer offered Alerts and Wi-Fi, and Reset connection forgets a guest's pass too. Alerts says that a door opens and shuts, not that it turns on and off. The next sunrise is the same time on every page. The look that was called Current is now called Plain. The guide has new pictures of every page. What each control sends has not changed.

**3.114.0** (25-Dec-2026) - **Cameras, History, the house and the air in the new design.** This is the fifth part of it, and seven more pages now open with their answer in one sentence. **Cameras**: whether every camera is answering, how the pictures come and, when they are not live, why. On a computer the other cameras stand beside the large picture, so all of them are on the first screen. **Recordings**: what was seen and what was recorded, for one camera and one day, with an address that can be kept. **History**: Day, Nights, Chart and Diary are pages of their own, and a screen can be set to open on any of them. The garage door now stands with the other doors on the Day, the freezer's no longer counts as a door of the house, and a sensor's sheet has a link to its history. **Floor plan**: the same words as Every room, the names of the rooms whole, and a list of the rooms beside the picture. **Scenes**: each scene in its room, and the two scenes of a door as one row that says how the door stands and offers the press that makes sense. **Weather**: the wind, the rain, the sun and the day so far, with the forecast, and it works with a forecast alone. **Air**: how the air is, with the purifier's controls and what it has cost. A guest's device now sees still pictures of the cameras, which it used to need the key for, and only at home or over Tailscale. The list of your scenes is no longer in the public folder. If Scenes was open during the update, open it once more. What each button sends has not changed.

**3.113.0** (24-Dec-2026) - **Money on one page, and the plugs on another.** This is the fourth part of the new design. Cost and Savings were two long pages that measured two different things. They are now one page called **Money**, with two smaller ones behind it, and every sum on them comes from one set of figures. **Money**: how much better off the house is and what its electricity cost, in one sentence, then today so far, everything since the first day on record, how the saving adds up between the panels, the battery and the tariff, the prices, each month and each day. "Better off" always means against Octopus's standard tariff with no panels and no battery, with the standing charge on both sides. **The whole bill**: electricity and gas together, by the day, the week and the month, with your last bills from Octopus beside what this plugin worked out for the same days. The bills need SigenEnergyManager 5.156.0 or later. **Paid on top**: the old Octopus sessions page, which now also has the Axle grid events, with what is coming, what there is to collect and every payment in one list. **Plugs**: one list of every plug that measures its own energy, with what it takes now and what it has cost today, yesterday, over 7 days and over 30. Mains is part of it, under "Check the meters", and the page of a single meter now begins with what the thing costs. Home, Energy and Money give the same figure for today. Home and Energy used to measure today against your own tariff, so the figure there is a little lower than before. The installer's quote is judged on the panels, the battery and the tariff alone, and what grid events and free hours paid is shown beside it. Settings has a new card that sets from how many watts a thing counts as running, for a television on standby and the like. A guest's device is no longer sent the house's address on the internet or the names of the devices on its Wi-Fi. Your old bookmarks still work.

## Acknowledgements

The Power flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
