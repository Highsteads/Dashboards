---
title: Every page
nav_order: 5
has_children: true
---

# Every page

Thirty pages you use, plus four that hold the whole thing together. Every one is a plain HTML
file, and those that show readings get them from Indigo with your API key. Each has a page of
notes here: what is on it, where the numbers come from, how often it refreshes, what you can do,
and the things worth knowing before you trust it.

The pictures are of my own house, just as it was late on Christmas afternoon, taken a few minutes apart. Only the map on
[Trips](trips.md) is made up, because a real one would say where I live and when I was out.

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
| [Energy](energy.md) | `energy.html` | What the sun, the battery, the house and the grid are doing now, what happens next, and today's money. Needs SigenEnergyManager |
| [Battery plan](plan.md) | `plan.html` | What the battery is planned to do over the next day, and why. Needs SigenEnergyManager |
| [Battery health](battery.md) | `battery.html` | How the battery, the inverter and the mains are, and the power cuts. Needs SigenEnergyManager |
| [Solar](solar.md) | `solar.html` | Today against the morning's forecast, tomorrow, and each set of panels. Needs SigenEnergyManager |
| [Energy history](energy-history.md) | `energy-history.html` | Where the energy came from and where it went, a usual day, and this week beside last week. Needs SigenEnergyManager |
| [Power flow](flow.md) | `flow.html` | The house, live, drawn the way the Sigenergy app draws it. Needs SigenEnergyManager |
| [Car charger](charger.md) | `charger.html` | What the car and a myenergi Zappi are doing, with its mode and a boost. Needs the Zappi plugin |
| [Money](money.md) | `money.html` | What electricity has cost, how much better off the house is than on the standard tariff, step by step, and how far the system has paid for itself. Needs SigenEnergyManager |
| [The whole bill](bill.md) | `bill.html` | What Octopus charges, electricity and gas, day by day and month by month, beside the bills it has sent. Needs SigenEnergyManager |
| [Paid on top](sessions.md) | `sessions.html` | Grid events, Saving Sessions and free hours: what is coming, what there is to collect and every payment. Needs SigenEnergyManager |
| [Plugs](plugs.md) | `plugs.html` | What each plug takes now and has cost, one by one and all together, and how far their meters agree |
| [Meter](meter.md) | `meter.html?id=N` | One meter: what it costs, its last 24 hours, what it reads now and how far to trust it |

[Cost](cost.md) and [Savings](savings.md) went in 3.113.0, and their old addresses open Money.

## The house

| Page | File | What it is for |
|---|---|---|
| [Night check](nightcheck.md) | `nightcheck.html` | Is the house shut? What is open and what to do about it, every window and door, the lights still on, who is at home, what the house does until 7am, and what the cameras last saw today |
| [Floor plan](floorplan.md) | `floorplan.html` | Every room with a picture: the house from above, each room with its temperature and what goes on in it. Press a room to open it. In the menu once you have drawn a plan |
| [Room](room.md) | `room.html?room=Name` | One room end to end: how warm it is, what is on and what is open, with a switch for each thing that has one |
| [Heating](heating.md) | `heating.html` | Which radiators are heating, how warm each room is and what it is meant to be at, with a change for an hour, a boost and what the timetable does next |
| [Cameras](cameras.md) | `cameras.html` | Every camera, live where the connection is fast enough. Tap one to enlarge it |
| [Recordings](recordings.md) | `recordings.html` | Play back what the cameras recorded, a day at a time. Needs a Synology running Surveillance Station |
| [What's on](active.md) | `active.html` | Which lights are on, what is drawing power, what must stay on, and everything else that can be switched, each in a group of its own |
| [Automation](automation.md) | `automation.html` | What runs next, and every variable, schedule and trigger in plain lists, with a search box. Run or switch a schedule or trigger. Variables can only be read |
| [Scenes](scenes.md) | `scenes.html` | Every Indigo action group as a button, room by room, with a door's scenes on the door's own row |
| [Weather](ecowitt.md) | `ecowitt.html` | What it is like outside in one sentence, then the wind, the rain, the sun and the day so far. Needs an Ecowitt weather station or a forecast |
| [Air](levoit.md) | `levoit.html` | How the air is, and the Levoit air purifiers: fine dust, fan, mode, filter and cost. Needs the Levoit Purifier plugin |
| [History](timeline.md) | `timeline.html` | Everything recorded, in four pages: Day, one day from end to end; Nights, presence night by night; Chart, any reading; and the Diary of the house, for any day |
| [Trips](trips.md) | `trips.html` | A map of each trip, with where the stops were. Needs a script of your own that saves the maps |

## Keeping watch

| Page | File | What it is for |
|---|---|---|
| [Alerts](alerts.md) | `alerts.html` | Your alert rules, which the plugin watches and sends by Pushover, email or browser, the last alerts, and the new errors in Indigo's log |
| [System health](system-health.md) | `system-health.html` | What needs a look: the Indigo Mac, the plugins and the devices, whether the plugin is set up right, and the next schedules |
| [Wi-Fi](wifi.md) | `wifi.html` | Whether the internet and every access point are working, and the weakest connections. Needs UniFiHealth |
| [Access point](wifi-ap.md) | `wifi-ap.html?id=N` | One access point: who is on it, its bands, its settings and its cable |

## Setup and access

| Page | File | What it is for |
|---|---|---|
| [Settings](settings.md) | `settings.html` | Favourites, links, cameras, rooms, scenes, what must stay on and security, set in the browser |
| [Setup](setup.md) | `setup.html` | First-run pairing from a one-time link |
| [Guest](guest.md) | `guest.html` | Pairing for a read-only device |
