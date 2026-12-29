# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

**Version:** 3.121.1 | **Author:** CliveS & Claude | **Needs:** Indigo 2025.2

**[Read the full guide](https://highsteads.github.io/Dashboards/)** — setting up, a page of notes for every one of the 36 pages, and what to do when something goes wrong.

<img src="https://img.shields.io/badge/version-3.121.1-5856d6" alt="Version 3.121.1">
<img src="https://img.shields.io/badge/Indigo-2025.2-2a2a2e" alt="Indigo 2025.2">
<img src="https://img.shields.io/badge/pages-36-0a84ff" alt="36 pages">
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

These are the pages of my own house, so yours will be different. Take the ideas that suit you, [add your own with Claude](https://highsteads.github.io/Dashboards/no-coding-needed.html) and leave the rest.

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

**[What you need, in full](https://highsteads.github.io/Dashboards/what-you-need.html)** has the rest: every extra and what it costs, what goes out of your house, who can get in, and what the plugin cannot do. Please read it before you install. One thing to know now: **a guest can see who is in and watch the cameras**, though it cannot switch anything, so give the guest address only to people you would let look round.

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

[Getting started](https://highsteads.github.io/Dashboards/getting-started.html) goes through each step, and [Cameras](https://highsteads.github.io/Dashboards/cameras.html) has the cameras. If you would sooner have it done for you, [paste two sentences into Claude Code or Codex](https://highsteads.github.io/Dashboards/set-up-for-me.html). [Claude can do it](https://highsteads.github.io/Dashboards/no-coding-needed.html), on a paid Claude plan. You do not need Claude to run the dashboards.

## The pages

Thirty-two pages you use, plus four that hold the whole thing together (Every page, Settings, Setup and Guest). Each has its own notes.

| Group | Pages |
|---|---|
| **The house** | [Home](docs/pages/hub.md), [Every page and This screen](docs/pages/menu.md), [Room](docs/pages/room.md), [Floor plan](docs/pages/floorplan.md), [What's on](docs/pages/active.md), [Scenes](docs/pages/scenes.md), [Night check](docs/pages/nightcheck.md) |
| **Heating and air** | [Heating](docs/pages/heating.md), [Weather](docs/pages/ecowitt.md), [Air](docs/pages/levoit.md) |
| **Cameras** | [Cameras](docs/pages/cameras.md), [Recordings](docs/pages/recordings.md) |
| **Energy** | [Energy](docs/pages/energy.md), [Battery plan](docs/pages/plan.md), [Battery health](docs/pages/battery.md), [Solar](docs/pages/solar.md), [Energy history](docs/pages/energy-history.md), [Power flow](docs/pages/flow.md), [Car charger](docs/pages/charger.md) |
| **Money** | [Money](docs/pages/money.md), [The whole bill](docs/pages/bill.md), [Paid on top](docs/pages/sessions.md), [Plugs](docs/pages/plugs.md), [Meter](docs/pages/meter.md) |
| **History** | [History](docs/pages/timeline.md), [Trips](docs/pages/trips.md) |
| **System** | [Health](docs/pages/system-health.md), [Devices](docs/pages/devices.md), [Wi-Fi](docs/pages/wifi.md) with [a page for each access point](docs/pages/wifi-ap.md), [Alerts](docs/pages/alerts.md), [Automation](docs/pages/automation.md), [Event log](docs/pages/eventlog.md), [Settings](docs/pages/settings.md), [Setup](docs/pages/setup.md), [Guest](docs/pages/guest.md) |

## Worth knowing

- It was built for my house and tested there, so other makes of equipment may need some work. I am glad to hear what does and does not.
- It is not an alarm or a safety system.
- Every page, the plugin and this guide were written by Claude from conversation, and I tested them on a real house.

## What's new

**3.121.1** (29-Dec-2026) - **Camera alerts, put right after a second reading.** Pushover could not be unticked on an alert with a camera, because the page refused to save it. It can now, and the camera is kept for when you tick Pushover again. **When the Pushover plugin is stopped or refuses an alert** another sensor on that view may send at once, where before it could be kept quiet for twenty seconds as well. **A picture that fails at the first try** is asked for once more, inside the three seconds an alert will wait for it. If there is still none the log says why, once per half hour. A second sighting is worded as the first one was, a test by email no longer has an empty line about a rule, the camera choice shows as soon as the page opens, and the address that camera links open at can be set without recordings. The checks before 3.121.0 tried the plugin and never pressed the ticks on the page, and those presses are now among the tests.

**3.121.0** (29-Dec-2026) - **See a camera in a Pushover alert.** For a device that turns on, choose a camera on the Alerts page to send a fresh picture and a link to its live view. Several sensors can share one view. The first alert goes straight away, and another for the same view within 20 seconds keeps the phone quiet. If the picture is unavailable, the link still goes. Browser and email alerts keep their recording links.

**3.120.0** (29-Dec-2026) - **Every device on one page.** A new page under System, **Devices**, shows your computers, the network, the big things about the house and the televisions and speakers as cards, with a drawing of each, and whatever needs a look at the top. **Computers** come from Tailscale. A laptop that is asleep is not a fault, it says when it was last heard, but a Mac mini or a NAS that does not answer is one. **A small helper** for another Mac, which the page gives you as one line to paste, adds how busy it is, how full its disk is and how its battery stands. It only reports, its key can do nothing else, and it opens no port. **Running costs** are shown for whatever is on a plug that measures. On a Mac, a card of another Mac opens Apple's Screen Sharing or Terminal, which ask for their own login. The page only reads. A guest cannot open it, and it is not shown over the Indigo Reflector. The guide says how to name things, add your own and leave some out.

## Acknowledgements

The Power flow page's picture and card are the [Sigenergy Flow Card](https://github.com/jyavenard/sigenergy-flow-card) by Jean-Yves Avenard, © 2025-2026, used under the [Apache License 2.0](Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.LICENSE.txt) with a few small changes, each marked in the file. Thank you, Jean-Yves.

## Authors & licence

Vibed into existence by **CliveS**, who knew what he wanted, argued until he got it, and tested it on a real house. Typed at inhuman speed by **Claude** (Anthropic), who mostly did as it was told.

© 2026 CliveS · [MIT licence](LICENSE) — copy it, fork it, bend it, break it, fix it, ship it. If it breaks, you get to keep both pieces.
