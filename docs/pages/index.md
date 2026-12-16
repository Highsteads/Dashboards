---
title: Every page
nav_order: 5
has_children: true
---

# Every page

Twenty-five pages you use, plus four that hold the whole thing together. Every one is a plain HTML
file, and every one reads live Indigo data through the same Bearer-authed API. Each has a page of
notes here: what is on it, where the numbers come from, how often it refreshes, what you can do,
and the things worth knowing before you trust it.

## Start here

| Page | File | What it is for |
|---|---|---|
| [Hub](hub.md) | `index.html` | The front page. Who is home, the heating, the battery, a strip of live cameras, your favourites, and a way into everything else |
| [Menu](menu.md) | `menu.html` | Every page in one grouped list, with each room as its own entry |

## Energy and money

| Page | File | What it is for |
|---|---|---|
| [Energy](energy.md) | `energy.html` | The whole solar and battery picture. Needs SigenEnergyManager |
| [Cost](cost.md) | `cost.html` | What the house costs to run, from bill-exact economics. Needs SigenEnergyManager |
| [Flow](flow.md) | `flow.html` | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| [Battery plan](plan.md) | `plan.html` | What the battery is planned to do over the next day, and why. Needs SigenEnergyManager |
| [Savings](savings.md) | `savings.html` | What the solar and battery have saved, step by step, and how far they have paid for themselves. Needs SigenEnergyManager |
| [Plugs](plugs.md) | `plugs.html` | What each plug that measures its own energy costs a day, one by one and all together |
| [Mains](mains.md) | `mains.html` | Every mains meter in the house and how far each disagrees with the others |
| [Meter](meter.md) | `meter.html?id=N` | One meter in detail |

## The house

| Page | File | What it is for |
|---|---|---|
| [Night check](nightcheck.md) | `nightcheck.html` | Is the house shut? Every outside window and door, the locks and the garage, with the answer in one line, and the cameras' last sightings today |
| [Floor plan](floorplan.md) | `floorplan.html` | The house from above, each room coloured by its lights, open windows and doors, movement and temperature; tap a room to open it |
| [Room](room.md) | `room.html?room=Name` | One room end to end — lights and sockets with real controls, blinds, sensors, cameras, doors |
| [Heating](heating.md) | `heating.html` | Every zone, its temperature and its setpoint, with controls |
| [Cameras](cameras.md) | `cameras.html` | Every camera as a live stream, tap to enlarge |
| [Recordings](recordings.md) | `recordings.html` | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| [Active](active.md) | `active.html` | Everything currently on, across the whole house |
| [Automation](automation.md) | `automation.html` | Every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger; variables read only |
| [Scenes](scenes.md) | `scenes.html` | Every Indigo action group as a button, grouped by folder |
| [Weather](ecowitt.md) | `ecowitt.html` | The weather station in full |
| [Air](levoit.md) | `levoit.html` | Levoit air purifiers: air quality, PM2.5, fan, mode and filter. Needs the Levoit Purifier plugin |
| [Timeline](timeline.md) | `timeline.html` | Everything recorded: a day replayed, presence night by night, a chart of any state, and the house diary |

## Keeping watch

| Page | File | What it is for |
|---|---|---|
| [Alerts](alerts.md) | `alerts.html` | Alert rules the plugin watches and sends by Pushover, email or browser, and the server-side error watch |
| [System health](system-health.md) | `system-health.html` | The Indigo server's own vitals, a device-health census, and what the automation is about to do |
| [Wi-Fi](wifi.md) | `wifi.html` | Every access point and how hard it is working. Needs UniFiHealth |
| [Wi-Fi AP](wifi-ap.md) | `wifi-ap.html?id=N` | One access point in detail |

## Setup and access

| Page | File | What it is for |
|---|---|---|
| [Settings](settings.md) | `settings.html` | The forms-based configuration editor |
| [Setup](setup.md) | `setup.html` | First-run pairing from a one-time link |
| [Guest](guest.md) | `guest.html` | Pairing for a read-only device |
