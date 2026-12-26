---
title: Home
nav_order: 1
---

# Dashboards for Indigo

**Your house on a screen — energy, cameras, heating, every room, and the whole day replayed.**

A set of web pages for [Indigo](https://www.indigodomo.com/), for a phone, an iPad or a computer. There is no app to install and
no cloud account to open.

**Before you install it, read [What you need](what-you-need.md).** In short: a Mac that stays on, Indigo 2025.2 and an Indigo API
key. Cameras, energy and use away from home each need something more, and that page says what, what it costs, and what goes out of
your house.

<img src="screenshots/index.png" width="860" alt="Home, in my own house on Christmas Day: everything is shut and locked, with the battery, the day's money, the favourites, the garage camera live, every room and what is coming up">

How to get about the pages is in [Using the dashboards](using.md).

## Watch what each page does

<video controls playsinline preload="none" width="860" poster="video/overview.jpg" aria-label="A film of the main pages, one after another" style="max-width:100%;height:auto">
  <source src="video/overview.mp4" type="video/mp4">
</video>

The main pages, one after another, in 35 seconds. Then each has a film of its own, at the top of its page here:

- [Home](pages/hub.md), the whole house at a glance
- [A room](pages/room.md), with the lamps, the heating, the TV and the i beside every device
- [Heating](pages/heating.md), and one degree warmer for an hour
- [Night check](pages/nightcheck.md), one look before bed
- [Energy](pages/energy.md), and the battery's plan
- [Money](pages/money.md), and how it adds up
- [Cameras](pages/cameras.md), one large or all the same size
- [History](pages/timeline.md), and a drag along the day

One more shows how the pages fit [an iPhone, an iPad and a Mac](using.md), and what a wider or narrower window changes.

They are films of the real pages of my own house. The presses were acted on a copy, so nothing in the house was
switched, and the amounts of money and the number plates are blurred.

Any up-to-date browser on your home network can open the pages, once it has been paired. Away from home I recommend
[Tailscale](remote-access.md), which does everything. The Indigo Reflector will do for a quick look, but please not for the cameras.

## One house, not a template

**These are the pages of my own house.** The energy pages are there because I have solar panels and a battery. Yours will be different, so take the
ideas that suit you, [add your own with Claude](no-coding-needed.md) and leave the rest.

I built the pages, the plugin and this guide by talking to Claude and Codex, and typed none of the code. If you would like pages of your own that way,
start at [Start with nothing but Claude](no-coding-needed.md). You do not need Claude to use the dashboards.

## Where to go next

| If you want to... | Read |
|---|---|
| Know what you need, what it costs, and what it cannot do | [What you need](what-you-need.md) |
| Have Claude Code or Codex set it up for you | [Let Claude or Codex set it up](set-up-for-me.md) |
| Go through it with Claude a step at a time, with no coding | [Start with nothing but Claude](no-coding-needed.md) |
| Install the plugin, pair a browser and see your first rooms | [Getting started](getting-started.md) |
| Know what moves, what you can tap, and how alerts and the PIN work | [Using the dashboards](using.md) |
| Know what every card and tile on each page means — one page of notes for each of the 34 pages | [Every page](pages/index.md) |
| Understand what goes on behind the scenes, in plain words | [How it works](how-it-works.md) |
| Know what every setting does | [Configuration](configuration.md) |
| Know what each item in the Plugins menu does | [The plugin menu](plugin-menu.md) |
| Set up the cameras, and know what they cost on a slow connection | [Cameras](cameras.md) |
| Use the dashboards away from home, or give a guest a look | [Away from home](remote-access.md) |
| Know what Claude Code and an Indigo MCP server can do with the plugin | [Claude Code and MCP tools](claude-code.md) |
| Sort out a problem | [When something goes wrong](troubleshooting.md) |
| See what changed in each version | [Version history](changelog.md) |
| Read how it is built, if you want to change it | [Technical notes](architecture.md) |

Download the plugin from the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest).
The source is on [GitHub](https://github.com/Highsteads/Dashboards).

## A look around

Every one of these is my own house, just as it was late on Christmas afternoon. The rooms, the names, the money and what
the cameras see are all real, and the pictures were taken a few minutes apart, so a figure can differ a little from one to the next.

<img src="screenshots/living-room.png" width="49%" alt="The Living Room's page in my own house: three lights and the fire on, two radiators, the TV and speakers, the windows and the presence sensors"> <img src="screenshots/garage.png" width="49%" alt="The Garage's page in my own house, with the door and its button, the freezer's door, the car's battery and the camera inside">

**A room, end to end.** Its lights and plugs with a switch each, its heating, its own sensors and
its own cameras. The Garage has the door itself — press Open and the button turns red, and
stays so until the contact sensors show that the door has really moved.

<img src="screenshots/energy.png" width="860" alt="Energy, in my own house: the battery running the house and selling to the grid, with what comes next, the day's money, the battery's plan and the solar forecast">

**The sun, the battery, the house and the grid.** Dots run between them in the direction the energy is
going, and turn round when the battery does. Energy says in a sentence what is going on and what comes next, with the
day's sun and money. The battery, the solar panels, the history, the car charger and what is paid on top have
[a page each](pages/energy.md#where-the-rest-of-energy-is).

<img src="screenshots/money.png" width="860" alt="Money, in my own house: what today has cost beside the standard tariff, how the last 30 days add up, and how much of the cost of the panels and battery has come back">

**What it costs.** [Money](pages/money.md) says what electricity cost and how much better off the house is, and
[The whole bill](pages/bill.md) has electricity and gas, standing charges and all.

<img src="screenshots/timeline.png" width="860" alt="History, a day in my own house: presence, lights, doors and heating as rows of bars from midnight, with the battery and the sun under them">

**Any day, replayed.** Presence, lights, doors and heating, a row each, with a battery and
solar chart underneath. Drag anywhere along them and the page says what the house was doing at that moment.

<img src="screenshots/cameras.png" width="49%" alt="Cameras, in my own house after dark: the garage camera, large, and seven more beside it, six of the eight as live video"> <img src="screenshots/system-health.png" width="49%" alt="Health, in my own house: one battery is running low, with the Mac's space and memory, what is coming up, and the schedules and triggers">

**Live video, and the server's own health.** The cameras are real video where the connection is fast enough, and
still pictures where it is not. System health opens with one sentence, such as "One battery is running low", and
then what is behind it: the Mac's space and memory, a plugin that has stopped, and every device that is in error,
low on battery or does not answer.

The rest are on their own pages under [Every page](pages/index.md).

## How it was built

I built this with Claude Code, connected to Indigo by my own [Claude Bridge](https://github.com/Highsteads/ClaudeBridge) plugin. The dashboards do not need
it to run. If you write plugins with Claude, load [Simon's Indigo skills](https://github.com/simons-plugins/indigo-claude-skill) first, because they
give Claude Indigo's own programming guide and worked examples.
