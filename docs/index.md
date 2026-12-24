---
title: Home
nav_order: 1
---

# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

Browser dashboards for [Indigo Domotics](https://www.indigodomo.com/), built for an iPad, a phone
in your pocket and a laptop on the desk. No app to install, no cloud account, nothing
leaving the house.

<img src="screenshots/index.png" width="860" alt="Home as it was before 3.109.0 — who is home, the heating, the battery, and a strip of live cameras">

*The picture shows the layout before 3.109.0.*

The video tour and its downloadable stills also show the layout before 3.109.0. How the pages look now, and how
to get about them, is in [Using the dashboards](using.md).

## Watch a five-minute tour

<video controls preload="metadata" width="860" poster="video/tour-poster.jpg" style="max-width:100%;height:auto">
  <source src="video/tour.mp4" type="video/mp4">
  <track kind="captions" src="video/tour.vtt" srclang="en" label="English" default>
</video>

A real house, filmed live with every press real: the garage door opening and closing with its
tile changing colour, the cameras, the kitchen and living room lights, the heating, the energy page
and the other pages, ending on a wall of every page. Turn the sound on for the commentary, or use the captions.

**Download:** [the video (MP4, 18 MB)](video/tour.mp4) · [captions (VTT)](video/tour.vtt) · [the poster picture](video/tour-poster.jpg) · [every page as a still picture (ZIP, 19 PNGs, 6 MB)](video/dashboards-screenshots.zip)

Indigo's own web server hands out the pages, so any browser on your home network — or on
[Tailscale](remote-access.md) when you are away — can open them once it has been paired, and the
plugin looks after the camera logins on the Indigo Mac. It works in Chrome, Firefox, Safari, Edge and
any other current browser.

## One house, not a template

**Everything here is my interpretation of my house.** The rooms are mine, the energy pages exist
because I have solar and a battery. Yours will be different, and they should be. Nothing on this site is a shape you
have to fit into — it shows what is possible when you can describe a page and have it built, and
the right way to use it is to take the ideas that suit your house, ignore the rest, and ask for
the pages you actually want.

These pages, the plugin and these docs were built with Claude and Codex from conversation.
Nobody typed the code. If that sounds out of reach, start at
**[Start with nothing but Claude](no-coding-needed.md)** — it assumes you have Indigo, a Claude
subscription and nothing else.

## Where to go next

| If you want to... | Read |
|---|---|
| Have Claude Code do all the setting up for you, with no coding | [Start with nothing but Claude](no-coding-needed.md) |
| Install the plugin, pair a browser and see your first rooms | [Getting started](getting-started.md) |
| Know what moves, what you can tap, and how alerts and the PIN work | [Using the dashboards](using.md) |
| Know what every card and tile on each page means — one page of notes for each of the 34 pages | [Every page](pages/index.md) |
| Understand what goes on behind the scenes, in plain words | [How it works](how-it-works.md) |
| Know what every setting does | [Configuration](configuration.md) |
| Know what each item in the Plugins menu does | [The plugin menu](plugin-menu.md) |
| Set up the cameras, and know what they cost on a slow connection | [Cameras](cameras.md) |
| Use the dashboards away from home, or give a guest a look | [Remote access](remote-access.md) |
| Know what Claude Code and an Indigo MCP server can do with the plugin | [Claude Code and MCP tools](claude-code.md) |
| Sort out a problem | [When something goes wrong](troubleshooting.md) |
| See what changed in each version | [Version history](changelog.md) |
| Read the file names, data sources and tests behind it all | [Technical notes](architecture.md) |

Download the plugin from the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest).
The source is on [GitHub](https://github.com/Highsteads/Dashboards).

## A look around

Every one of these is a real house, captured from a live server. The addresses in them were changed to
examples on the way to the browser, so the pictures do not give the network away.

<img src="screenshots/living-room.png" width="49%" alt="A room page as it was before 3.110.0"> <img src="screenshots/garage.png" width="49%" alt="The garage as it was before 3.110.0, with the door tile">

*The pictures show the layout before 3.110.0.*

**A room, end to end.** Its lights and plugs with a switch each, its heating, its own sensors and
its own cameras. The Garage has the door itself — press Open and the button turns red, and
stays so until the contact sensors show that the door has really moved.

<img src="screenshots/energy.png" width="860" alt="The Energy page as it was before 3.112.0">

*The picture shows the layout before 3.112.0.*

**The sun, the battery, the house and the grid.** Dots run between them in the direction the energy is
going, and turn round when the battery does. The page in the picture had everything on it. Energy now says in a
sentence what is going on and what comes next, with the day's sun and money, and the battery, the solar panels, the
history, the car charger and what is paid on top have [a page each](pages/energy.md#what-left-energy-in-31120).

<img src="screenshots/cost.png" width="860" alt="The Cost page as it was before 3.109.0">

*The picture shows the layout before 3.109.0.*

**What it costs.** What was on that page is two pages since 3.113.0: [Money](pages/money.md) says what electricity cost and how
much better off the house is, and [The whole bill](pages/bill.md) has electricity and gas, standing charges and all.

<img src="screenshots/timeline.png" width="860" alt="The History page, then called Timeline, as it was before 3.109.0">

*The picture shows the layout before 3.109.0.*

**Any day, replayed.** Presence, lights, doors and heating, a row each, with a battery and
solar chart underneath. Drag anywhere along them and the page says what the house was doing at that moment.

<img src="screenshots/cameras.png" width="49%" alt="The Cameras page as it was before 3.65.0"> <img src="screenshots/system-health.png" width="49%" alt="The System health page as it was before 3.109.0">

*The pictures show the layout before 3.109.0.*

**Live video, and the server's own health.** The cameras are real video where the connection is fast enough, and
still pictures where it is not. System health is disk, memory and swap,
load, how long the server has been up, the history database's size, and every device that is in error,
low on battery or has gone quiet.

The rest are on their own pages under [Every page](pages/index.md).

## A note on origins

This started out as a personal plugin built around my own
[ClaudeBridge](https://github.com/Highsteads/ClaudeBridge) MCP, which connects Claude Code directly
to an Indigo server and is what I use day-to-day to develop and maintain it. That said, you are very
welcome to use it with any Indigo MCP setup — it is not tied to ClaudeBridge in any way at runtime.
If you do use Claude Code for plugin development, I would strongly recommend loading
[Simon's Indigo skills](https://github.com/simons-plugins/indigo-claude-skill) at the start of your
session. They bundle the full Indigo SDK reference, lifecycle docs and worked examples in a form
Claude can actually use.
