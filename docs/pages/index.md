---
title: Every page
nav_order: 5
has_children: true
---

# Every page

Twenty-five pages you use, plus four that hold the whole thing together. Every one is a plain HTML
file, and those that show readings get them from Indigo with your API key. Each has a page of
notes here: what is on it, where the numbers come from, how often it refreshes, what you can do,
and the things worth knowing before you trust it.

[Using the dashboards](../using.md#home-and-one-way-round) shows the section of the list that each page is
under. Three have a shorter name there: Energy is **Now**, Cameras is **Live** and System health is
**Health**.

## Start here

| Page | File | What it is for |
|---|---|---|
| [Home](hub.md) | `index.html` | The front page. Whether the house is shut, how warm it is, anything that needs a look, one camera, your favourites, what is coming up and how each room is |
| [Every page and This screen](menu.md) | `menu.html` | Every page by section, every room, and the choices that belong to one device, such as its look |

## Energy and money

| Page | File | What it is for |
|---|---|---|
| [Energy](energy.md) | `energy.html` | The whole solar and battery picture. Needs SigenEnergyManager |
| [Cost](cost.md) | `cost.html` | What the house costs to run, electricity and gas. Needs SigenEnergyManager |
| [Power flow](flow.md) | `flow.html` | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| [Battery plan](plan.md) | `plan.html` | What the battery is planned to do over the next day, and why. Needs SigenEnergyManager |
| [Savings](savings.md) | `savings.html` | What the solar and battery have saved, step by step, and how far they have paid for themselves. Needs SigenEnergyManager |
| [Plugs](plugs.md) | `plugs.html` | What each plug that measures its own energy costs a day, one by one and all together |
| [Mains](mains.md) | `mains.html` | Every mains meter in the house and how far each disagrees with the others |
| [Meter](meter.md) | `meter.html?id=N` | One meter in detail |

## The house

| Page | File | What it is for |
|---|---|---|
| [Night check](nightcheck.md) | `nightcheck.html` | Is the house shut? Every outside window and door, the locks and the garage, with the answer in one line, and the cameras' last sightings today |
| [Floor plan](floorplan.md) | `floorplan.html` | The house from above, each room coloured by its lights, open windows and doors, movement and temperature. Tap a room to open it |
| [Room](room.md) | `room.html?room=Name` | One room end to end — lights and sockets with real controls, sensors, cameras, doors |
| [Heating](heating.md) | `heating.html` | Every zone, its temperature and its setpoint, with controls |
| [Cameras](cameras.md) | `cameras.html` | Every camera, live where the connection is fast enough. Tap one to enlarge it |
| [Recordings](recordings.md) | `recordings.html` | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| [What's on](active.md) | `active.html` | Everything that can be switched, with a control on every row and how much of it is on |
| [Automation](automation.md) | `automation.html` | Every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger. Variables can only be read |
| [Scenes](scenes.md) | `scenes.html` | Every Indigo action group as a button, grouped by folder |
| [Weather](ecowitt.md) | `ecowitt.html` | The weather station in full |
| [Air](levoit.md) | `levoit.html` | Levoit air purifiers: air quality, PM2.5, fan, mode and filter. Needs the Levoit Purifier plugin |
| [History](timeline.md) | `timeline.html` | Everything recorded: one day from end to end, presence night by night, a chart of any state, and the house diary |

## Keeping watch

| Page | File | What it is for |
|---|---|---|
| [Alerts](alerts.md) | `alerts.html` | Alert rules the plugin watches and sends by Pushover, email or browser, and the server-side error watch |
| [System health](system-health.md) | `system-health.html` | The Indigo server's own vitals, a device-health census, and what the automation is about to do |
| [Wi-Fi](wifi.md) | `wifi.html` | Every access point and how hard it is working. Needs UniFiHealth |
| [Access point](wifi-ap.md) | `wifi-ap.html?id=N` | One Wi-Fi access point in detail |

## Setup and access

| Page | File | What it is for |
|---|---|---|
| [Settings](settings.md) | `settings.html` | The forms-based configuration editor |
| [Setup](setup.md) | `setup.html` | First-run pairing from a one-time link |
| [Guest](guest.md) | `guest.html` | Pairing for a read-only device |
