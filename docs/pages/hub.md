---
title: Home
parent: Every page
nav_order: 1
---

# Home — `index.html`

<video controls playsinline preload="none" width="860" poster="../video/home.jpg" aria-label="A film of Home, part by part" style="max-width:100%;height:auto">
  <source src="../video/home.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 16. The words are on the screen, and there is music. The amounts are blurred.*

![Home, in my own house on Christmas Day: everything is shut and locked, with the battery, the day's money, the favourites, the garage camera live, every room and what is coming up](../screenshots/index.png)

The page every other page hangs off, and the one to keep open on a phone, laptop or tablet. The first
screen says whether the house is shut and locked, how warm it is and whether anything needs a look,
and shows one camera and your favourites. Further down is what is coming up and how each room is.
Press a card to open the page that has the detail. Before 3.109.0 this page was called the Hub.

The same page on a phone, and on one with the Glass look and set to dark:

<img src="../screenshots/index-phone.png" width="36%" alt="Home on a phone, in my own house: the sentence, the garage camera live and the favourites"> <img src="../screenshots/index-glass.png" width="36%" alt="Home on a phone with the Glass look, in my own house at the same time: see-through cards on a dark, softly coloured background">

## Down the page

This is the order on a phone. [A wider screen](#on-a-wider-screen) has the same parts in columns.

**Greeting.** The time of day, the date and, on a phone, when the last reading came. On a tablet or a
Mac it also says who is at home, from the presence devices of the UniFi Health plugin. Somebody whose
device cannot say is left out.

**The sentence.** It says whether the house is shut. It counts the doors, windows, locks and garage
doors chosen on [Night check](nightcheck.md), and pressing it opens that page.

| It says | What it means |
|---|---|
| "Everything is shut and locked." | Every one of them has answered, and all are shut and locked. In a house with no lock it reads "Everything is shut." |
| "The kitchen window is open." | That one is not shut. The line underneath says since when, if the plugin saw it open. A lock or a garage door has no time, because the plugin does not time those |
| "Water was found in the Bathroom." | A leak sensor is wet. This comes before the doors and windows, which the line underneath then has. Pressing it opens that room, or Every room when there are two or more |
| "Nine things are open." | The line underneath names up to three, locks and garage doors first, then says how many more there are |
| "Cannot tell if the house is shut." | Nothing is known to be open, but a sensor or a lock has not answered. The line underneath names it |
| "Cannot tell: no reading yet." | The page has been open for twenty seconds and no reading has come. It goes on asking |
| "The dashboard is restarting." | You opened the page just as the Dashboards plugin was starting. It fills in by itself, in a few seconds as a rule (from 3.110.0) |
| "Cannot tell: the readings have stopped." | The last reading is more than half a minute old. The line underneath says when it came and what it said |

If your choice on Night check cannot be read, every door and window counts until it can. While the
plugin restarts the page waits a minute for that choice before it does so. In a house with nothing to
count, the name of the house stands here instead.

**The line under the sentence.** How warm the house is on average, how warm it is outside, and how many
radiators are heating. The average is of the rooms with a sensor of their own. It leaves out a
temperature read at a radiator, a place out of doors, and a garage or a loft with no radiator. In a
house with thermostats and no radiators the line says whether the heating is running. The temperature
outside comes from your own weather station. While a fire's heater is on, the line says so and gives the
watts (Broadlink RF 1.4.0 with a power meter).

**Things to look at.** A button such as "2 things to look at" opens a list in place. When all is well it is
not there. The list holds devices reporting an error or not answering, errors in the Indigo log, cameras
that have stopped answering, batteries running low (the same list as [Health](system-health.md), taken over
the last two days) and anything Home Insights finds out of the ordinary. Most lines open the page that has
the detail. A room is out of the ordinary when it is 2.5 degrees or more from its usual temperature at this
time of day, by the same sensor. It is not named when the heating was asked for the difference: while a
Boost runs, while its radiator is held by hand, or while it is set to something other than its timetable's
figure. A battery is falling fast when it has lost 12 points or more in a week and is still going down, and is
running down when it has slowed. The days left go by its last three days, or by the whole fall where it reports
in steps of 5 or 10. One that has levelled off is not named, until it has lost another 12 points. When more than three things are
open, all of them are here as well. The button is pale red when something in the list is open or has
failed, or when a window or a door that counts, a lock, a radiator or a thing that must stay on does not
answer. It is amber when it can all wait, as a low battery or a lamp out of reach can. A low battery is
shown with how low it is. The end of the list says what was checked and what could not be checked just now,
and names a device that has only gone quiet, with no error from its plugin, such as a lamp switched off at
the wall. A plug that is off with its machine is not named. The Indigo log is not
called checked when the hourly check of it has stopped or left nothing to read, and is not mentioned in a house where
that check has never run, as on [Alerts](alerts.md). A battery list more than ten minutes old is not
counted as checked, and a new one is asked for. "Not everything checked" means that nothing was found, but
one of the checks could not be made.

**The picture at the top.** One camera, live where the connection is fast enough. It is the first
camera marked for Home, unless you choose another, or no picture, under **Picture at the top of Home**
in the Cameras part of [Settings](settings.md). Under the picture is the camera's name, with "live" or
the time that the picture was taken, and the last person, vehicle or doorbell press that the camera
saw today, if the Dahua Events plugin follows it. After two minutes with nothing new it says "No
picture since 8:20pm" in red. Press the picture to open [Cameras](../cameras.md) with that camera
large. A phone shows a wide strip of the picture, which leaves room for the favourites under it.

**Favourites.** Your own tiles, three across, in the order set on the Settings page, with rooms in a
row of their own underneath. A tile can be:

- **a device, a scene or a group of devices**, which acts as soon as you press it. A device's tile is red
  while its command is on its way. A few seconds later the page checks with the device, and puts the tile
  right, with a note, if the command went nowhere. When the house refuses a press, the note says why. A
  tile that is on is pale blue. "On, idle" means that the plug is on and the thing on it draws less than
  a watt, such as a heat blanket that its own control has turned off. For the first minute after it is
  switched on the tile says "On", as does a switch that cannot measure. A group says how many of its devices are on, such as "3 of 4 on",
- **a door or a lock**, which shows its state and works it in the direction that state calls for. It is
  pale red when it is open or unlocked, and takes no press while it is moving,
- **a reading**, which shows one value of a device. It is a display, not a button,
- **a room**, with its temperature and what is going on in it,
- **a link to another page**, marked with an arrow. A link to [Money](money.md) shows the amount
  you are better off by since records began, such as "£1,848 better off", and turns green once the system has paid for
  itself. A link to [Power flow](flow.md) shows how full the battery is.

**Battery.** How full it is, with a mark on the bar at the level that the battery plan keeps back. The
line underneath says what comes next, such as "About 20% at 2am, then it charges.", or for what the
plan waits: "The plan waits: a storm warning (yellow)." Coming up leaves out what is held back. Press it for
[Energy](energy.md).

**Better off today.** How much less today has cost than it would have on Octopus's standard tariff with no
panels and no battery. Energy has the same figure. Two bars, or one sentence on a phone, show the two
costs, with the standing charge in both. "Cost so far" is what was bought less what was sold, and it reads
"Paid you so far" once the sales have come to more. The green end of its bar is what the battery holds more
than at midnight, which is paid for and not yet used, so the saving counts it. The line above the bars says
what it is worth. When the battery holds less, the green part is what has been taken from it. The card reads
"Worse off today" when the day has cost more so far. Octopus pays for a free hour some days later, and until
then the card says about how much is still to come. On the day of a grid event it says that what Axle pays
is not in the figure yet. For the first seconds after a restart of the plugin, and for the first two minutes
of a new day, it reads "Adding it up." When the sum cannot be done it gives what electricity has cost and says
"Today's saving could not be worked out.", and the plugin tries again every ten minutes. Where there is no standard price to compare with, it shows what electricity has cost.
Press it for [Money](money.md).

**Coming up.** The next twenty-four hours in up to six lines: when the battery charges, sells and is
full, with the price a unit, the next heating changes, sunrise or sunset with the sun that is forecast,
and the best time to start the washing machine. A grid event, a Saving Session or a free hour is listed
as soon as it is booked, with its day if it is further off. The heating line counts the rooms that
change within four hours of the first and says when the last one does, "Heating changes in five rooms by 9pm.", and
**Show all** gives each change with its time. It reads
**Hide** while they are shown. The changes come from the timetables that the RAMSES ESP plugin reads.
With the EvoHomeControl plugin, a radiator that somebody has set by hand, or that a Boost has warmed,
changes when that is over. The washing machine's time needs a
[companion script](../how-it-works.md#companion-scripts), the Appliance Monitor plugin and
SigenEnergyManager's solar forecast.

**Rooms.** A card for each room, the living room first and the rest from A to Z. It gives the temperature
and up to two things worth saying, such as a light that is on, "Occupied", movement, heating, or a device that is not
answering. A fire that tells its flames from its heater reads "Flames on" or "Fire heater on". A plug is
named while the thing on it draws 10 watts or more, or one watt for a lamp, such as "Dehumidifier on", and
two or more are counted: "2 plugs in use". A plug that measures nothing, or whose name says only that it is a
plug, reads "1 plug on". The plug of a fire or a lamp that is on is not told again. One that must stay on, a fridge or a
freezer, and a TV on standby are left out. With none of those the card says what else is on, such as "TV
on" or "Washing machine running". "Quiet" and "All off" mean that there is nothing to say. A blue dot marks
something that is on. A temperature in grey was read at the radiator and not in the room. A card turns pale
red for water found, a device in error, an unlocked door, an open door or window that Night check counts,
an appliance that needs a look, or a thing that must stay on and is off, and when such a window or door, a
lock, a radiator, a fridge, a freezer or a thing that must stay on does not answer. An open door that does
not count is only mentioned, "Inside door open", and so is a lamp, a plug or a sensor that is just out of
reach.

**Cameras.** The other cameras marked for Home, two across on a phone and up to three across on a wider
screen. Each has its name and what it is showing, such as "Live", "Picture 7 seconds old", "Picture
from 6:05pm" or "No picture". Press one to open Cameras with that camera large. The pictures start as
stills. The page then measures whether the connection can carry all of them live with room to spare. If
it cannot, they stay as stills and a line underneath says why. A stream that fails goes back to stills
and tries again. A still's age comes from its own date, so the same picture arriving again and again
never looks new.

Pictures that have been out of sight for two seconds stop, and start again when you scroll back. Hiding
the page stops them at once. Through the Indigo reflector they are always stills, and they pause after
ten idle minutes. On a phone or a tablet **Use still pictures only on this device** keeps them as stills
on any connection. [This screen](menu.md#this-screen) has the same choice.

**Car charger** (from 3.56.0, only when Indigo has a myenergi Zappi from the Zappi plugin). The
charger's own status line, the power going into the car, the charge added, and whether the house
battery is selling and the car waits for it. Press it for the [Car charger](charger.md)
page. When the charger cannot be reached, or has not reported for ten minutes, it says which and shows
no figures.

**Weather.** The temperature, the wind, the rain today, the humidity and the UV index from your own
weather station, with the forecast's words for the day, today's range (until sunset) and the times of sunrise and
sunset. "Feels like" is there only when it differs from the temperature by a degree or more. Press the
card for [Weather](ecowitt.md), which reads the same station by the same rules.

**Earlier today.** The last three people, vehicles and doorbell presses that the cameras saw today, from
the Dahua Events plugin.

**A notice** stands above everything while something is changing what the battery does: a power cut and
the hours after it, a storm watch, a grid event, an Octopus session or free electricity. Press it for
[Paid on top](sessions.md) if it is a grid event or a session, and for [Battery health](battery.md) otherwise.

## On a wider screen

A tablet held upright has the same parts one under another, with the whole of the picture and one part
more. **Power now** gives the house, the battery, the grid and the sun at this moment, and today's solar
against the forecast. A phone leaves it to Energy. "Not used" means less than 50 W. The battery is said to be
selling only from 200 W, as in the sentence on Energy. In weak light, when
SigenEnergyManager says so, the solar watts are worked out from the arrays, as the inverter's own
solar figure reads low then. The house watts are then that solar figure with the grid and battery added
or taken off, so the four add up.

From 960 pixels wide there are two columns. Favourites, Rooms, Cameras and Earlier today are at the left,
and the picture, Coming up, Power now, the car charger and Weather are at the right. From 1900 pixels
wide a third column stands between them with **Tonight and tomorrow**, the chart from the
[Battery plan](plan.md) page.

## What your house does not have

A part with nothing to show is left out, and what is left closes up.

- **Without the SigenEnergyManager plugin** there is no Battery, Better off today or Power now, no chart
  and no notice. Coming up keeps the heating and the sun. In the list of sections
  Money goes, and Energy keeps Plugs and, with a Zappi, the Car charger.
- **Without cameras** there is no picture at the top and no Cameras part, and Cameras leaves the list of
  sections.
- **Without zoned heating** the line under the sentence says nothing about radiators, and Coming up has
  no heating line.
- **Without a weather station** the Weather card has the forecast for the day and no temperature for now.

## What left Home in 3.109.0

| Before | Now |
|---|---|
| The large power diagram and the hourly solar chart | [Power flow](flow.md) and [Solar](solar.md) |
| The Doors & windows list | The sentence at the top, and [Night check](nightcheck.md) |
| The wind's gusts, the pressure and the indoor reading | [Weather](ecowitt.md) |
| How much of the system's cost has come back | [Money](money.md) |
| The version number and Reset connection | [This screen](menu.md#this-screen) |
| The Menu and Rooms cards | The list of sections, [Every page](menu.md#every-page) and [Every room](menu.md#every-room) |

## Where the numbers come from

| Part | Source |
|---|---|
| Devices, rooms, favourites, doors, heating, car charger, what the cameras saw | Indigo's devices, in the device list that every page shares |
| Which doors, windows and locks count | `nightCheck`, the choice saved on Night check |
| Room list and membership | `rooms.json`, written by the plugin |
| Weather | the weather station's own devices, and for the forecast `weather.json`, written by the plugin from OpenWeatherMap |
| Battery, Better off today, Power now, sessions and grid events | `sigenApi` — the plugin's proxy to SigenEnergyManager (not asked without it) |
| The battery plan in Coming up and in the chart | `sigenApi` again, the plan that the Battery plan page shows |
| Things to look at | devices from the poll, `lowBatteries`, `logErrors`, `homeInsights`, and the camera health in `streams.json` |
| Camera stills | The snapshots the plugin writes to a private folder under `/public/dashboards`, found through the `cameraStills` action |

Times and dates are read by the house's clock on every page, on a phone set to another time zone too. A
date from another year carries its year, and an alert six days old or more carries its date.

## Refresh

- Device summary every 3 s, in one request that brings only what has changed.
- When you come from another page in the same tab, the favourites and the rooms show the readings that
  it left, with their time, until the house answers (3.110.0). A favourite for a device, a group or a
  scene takes a press meanwhile. The sentence, doors, windows and locks wait for the house.
- Energy every 30 s, and the battery plan every 5 minutes.
- Batteries, insights, the log watch and the choice made on Night check every 5 minutes. Camera health
  every minute.
- The forecast and the washing machine's time every 10 minutes.
- The words are written again every 15 seconds, so "Coming up" and the date move on by themselves on a
  page left open overnight.

If the plan or the forecast does not come, it is asked for again after 30 seconds, then after one and two
minutes. When you come back to the page after a while, whatever is more than half a minute old is asked
for at once.

Before any of that, the gate checks the plugin's liveness stamp. If the plugin is stopping, the page
stops calling it.

## What you can do here

- Press a favourite to switch a device, run a scene, or work a door in the direction its own state
  calls for.
- Press the sentence, a card, a room or a camera to open its page.
- Keep the pictures as stills on this device.

Favourites honour the PIN if the device is on the PIN list, and a guest-paired browser cannot
control anything at all.

## Worth knowing

- The cameras are nearly all of what this page sends. It decides between live video and stills by timing
  the connection, keeps the answer for three minutes, and times it again after that when you come back
  to the page. Until it knows, it shows stills.
- The version on [This screen](menu.md#this-screen) is the fastest way to tell whether a wall tablet is
  running old JavaScript after an upgrade.
- The icon on a favourite comes from matching its name against a small set of patterns, such as bed,
  kitchen, lamp and garage. A room whose name matches none of them gets a plain house.
- A favourite, door or lock tile whose device is disabled in Indigo, in error or not answering says so
  and takes no press (from 3.73.4). A forecast file more than three hours old is not shown (3.73.5).
