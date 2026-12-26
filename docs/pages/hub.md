---
title: Home
parent: Every page
nav_order: 1
---

# Home

<video controls playsinline preload="none" width="860" poster="../video/home.jpg" aria-label="A film of Home, part by part" style="max-width:100%;height:auto">
  <source src="../video/home.mp4" type="video/mp4">
</video>

*What each part of the page does, in 1 minute 16. The words are on the screen, and there is music. The amounts are blurred.*

![Home, in my own house on Christmas Day: everything is shut and locked, with the battery, the day's money, the favourites, the garage camera live, every room and what is coming up](../screenshots/index.png)

The front page, and the one to keep open on a phone, laptop or tablet. The first screen says whether the house
is shut and locked, how warm it is and whether anything needs a look. It shows one camera and your favourites.
Further down is what is coming up and how each room is. Press a card for the detail.

The same page on a phone, and on a phone with the Glass look set to dark:

<img src="../screenshots/index-phone.png" width="36%" alt="Home on a phone, in my own house: the sentence, the garage camera live and the favourites"> <img src="../screenshots/index-glass.png" width="36%" alt="Home on a phone with the Glass look, in my own house at the same time: see-through cards on a dark, softly coloured background">

## What it needs

A paired browser and your Indigo devices. Some parts need more, and are left out without it: see
[What your house does not have](#what-your-house-does-not-have).

## Down the page

This is the order on a phone. [A wider screen](#on-a-wider-screen) has the same parts in columns.

**Greeting.** The time of day, the date and, on a phone, when the last reading came. On a tablet or a Mac it
also says who is at home, from the presence devices of the UniFi Health plugin.

**The sentence.** Whether the house is shut. It counts the doors, windows, locks and garage doors chosen on
[Night check](nightcheck.md). Press it to open that page.

| It says | What it means |
|---|---|
| "Everything is shut and locked." | All have answered, and all are shut and locked. With no lock it reads "Everything is shut." |
| "The kitchen window is open." | That one is not shut. The line underneath says since when, if the plugin saw it open. Locks and garage doors have no time |
| "Water was found in the Bathroom." | A leak sensor is wet. This comes before doors and windows. Press it to open the room, or Every room when two or more are wet |
| "Nine things are open." | The line underneath names up to three, locks and garage doors first, then how many more |
| "Cannot tell if the house is shut." | Nothing is known to be open, but a sensor or lock has not answered. The line underneath names it |
| "Cannot tell: no reading yet." | The page has waited twenty seconds with no reading. It goes on asking |
| "The dashboard is restarting." | The Dashboards plugin was just starting. It fills in by itself |
| "Cannot tell: the readings have stopped." | The last reading is over half a minute old. The line underneath says when it came and what it said |

**The line under it.** The average warmth of the house, the temperature outside, and how many radiators are
heating. The average is of rooms with a sensor of their own. It leaves out readings taken at a radiator, places
out of doors, and a garage or loft with no radiator. While a fire's heater is on, the line says so and gives the
watts (this needs Broadlink RF 1.4.0 and a power meter).

**Things to look at.** A button such as "2 things to look at" opens a list. When all is well it is not there.
The list has:

- devices in error or not answering, and errors in the Indigo log
- cameras that have stopped answering
- low batteries, the same list as [Health](system-health.md)
- anything out of the ordinary, such as a room much warmer or colder than usual for the time of day, or a
  battery falling fast

The button is pale red when something is open or has failed, or when a window or door that counts, a lock, a radiator or something that must stay on
does not answer, and amber when it can all wait. The end of the
list says what was checked and what could not be checked. "Not everything checked" means nothing was found, but
one check could not be made.

**The picture at the top.** One camera, live where the connection is fast enough. It is the first camera marked
for Home, unless you choose another, or none, under **Picture at the top of Home** on [Settings](settings.md).
Under it are the camera's name, "live" or the time of the picture, and the last person, vehicle or doorbell
press it saw today (with the Dahua Events plugin). After two minutes with nothing new it says "No picture since
8:20pm" in red. Press it to open [Cameras](../cameras.md) with that camera large.

**Favourites.** Your own tiles, in the order set on Settings. A press acts at once. There is no "are you sure".

- A **device, scene or group of devices** acts as you press it. A group switches all its devices at once, a fire
  among them included. The tile is red while the command is on its way. If it goes nowhere, a note says why. A tile
  that is on is pale blue. "On, idle" means the plug is on but the thing on it uses less than a watt. A group says
  "3 of 4 on". **If any of them is on, a press turns them all off. If none is, it turns them all on.** One that must stay on is left alone and does not count. The lights button on a room's page does the same.
  One whose state cannot be read, such as a fire worked by radio, is sent the command but does not decide which way it goes.
- A **door** shows its state. A press runs the scene you chose to open or close it. A shut door opens and an open one closes. It takes no press while moving.
  **One that reads "Stuck" does take a press, which closes it, so go and look first.** A door **with a lock** takes a press only when
  it reads "Locked", which runs its opening scene. When it reads "Open" or "Unlocked", a press does nothing. The
  tile is pale red when open or unlocked.
- A **reading** shows one value of a device. It is not a button.
- A **room** shows its temperature and what goes on in it.
- A **link** to another page has an arrow. A link to [Money](money.md) shows how much you are better off since
  records began. A link to [Power flow](flow.md) shows how full the battery is.

A favourite for a device that is disabled, in error or not answering says so, and takes no press.

**Battery.** How full it is, with a mark at the level the battery plan keeps back. The line underneath says what
comes next, such as "About 20% at 2am, then it charges.", or what the plan waits for: "The plan waits: a storm
warning (yellow)." Press it for [Energy](energy.md).

**Better off today.** How much less today has cost than on Octopus's standard tariff with no panels and no
battery. Two bars, or one sentence on a phone, show both costs, standing charge included. "Cost so far" is what
was bought less what was sold. It reads "Paid you so far" once sales are more than purchases. The green end of
the bar is the change in what the battery holds since midnight, which counts towards the saving. It reads "Worse
off today" when the day has cost more so far. Money for a free hour or a grid event arrives later, and the card
says so. It reads "Adding it up." for a short while after a restart or midnight. If the sum cannot be done it
gives the electricity cost and says "Today's saving could not be worked out." Press it for [Money](money.md).

**Coming up.** The next 24 hours in up to six lines: when the battery charges, sells and is full, with the unit price. Also the next heating changes, sunrise or sunset, and the best time for the
washing machine. A grid event,
Saving Session or free hour appears as soon as it is booked. The heating line reads like "Heating changes in
five rooms by 9pm." **Show all** gives each change with its time, and then reads **Hide**. The heating times
come from the RAMSES ESP plugin's timetables. The washing machine time needs a
[companion script](../how-it-works.md#companion-scripts), Appliance Monitor and SigenEnergyManager.

**Rooms.** A card for each room, the living room first and the rest from A to Z. It gives the temperature and up
to two things worth saying, such as a light that is on, "Occupied", movement, heating or a device not answering.
A plug is named while the thing on it draws 10 watts or more, or one watt for a lamp. "Quiet" and "All off"
mean there is nothing to say. A blue dot marks something that is on. A grey temperature was read at the radiator
and not in the room. A card turns pale red when something needs you. That means water, a device in error, an unlocked door or a
counted door or window left open. It also means an appliance needing a look, or a must-stay-on thing that is off, or that one of
these, a radiator, a fridge or a freezer does not answer. An open door that does not count is only mentioned: "Inside door open".

**Cameras.** The other cameras marked for Home. Each has its name and what it shows, such as "Live", "Picture 7
seconds old", "Picture from 6:05pm" or "No picture". Press one to open it large. They start as still pictures.
The page then checks whether your connection can carry them all live, and if not they stay as stills, with a
line saying why. Pictures stop when out of sight or when the page is hidden. Through the Indigo Reflector they
are always stills, and pause after ten idle minutes. On a phone or tablet, **Use still pictures only on this
device** keeps them as stills. [This screen](menu.md#this-screen) has the same choice.

**Car charger** (needs a myenergi Zappi and my Zappi plugin, which is not published yet). The charger's status, the power going into the
car, the charge added, and whether the car is waiting while the house battery sells. Press it for
[Car charger](charger.md). If the charger is silent for ten minutes, it says so and shows no figures.

**Weather.** The temperature, wind, rain today, humidity and UV index from your weather station, with the
forecast's words, today's range and sunrise and sunset. "Feels like" appears only when it differs by a degree or
more. Press the card for [Weather](ecowitt.md).

**Earlier today.** The last three people, vehicles and doorbell presses the cameras saw (Dahua Events plugin).

**A notice** stands above everything while something is changing what the battery does, such as a power cut, a
storm watch, a grid event or free electricity. Press it for [Paid on top](sessions.md) for a grid event or
session, and [Battery health](battery.md) otherwise.

## On a wider screen

A tablet held upright adds the whole picture and **Power now**: the house, battery, grid and sun at this moment,
and today's solar against the forecast. "Not used" means less than 50 W. A phone leaves this to Energy.

From 960 pixels wide there are two columns. Favourites, Rooms, Cameras and Earlier today are on the left, and
the picture, Coming up, Power now, the car charger and Weather are on the right. From 1900 pixels a third column
between them shows **Tonight and tomorrow**, the chart from [Battery plan](plan.md).

## What your house does not have

A part with nothing to show is left out, and the rest closes up.

- **Without SigenEnergyManager** there is no Battery, Better off today, Power now, chart or notice. Coming up
  keeps the heating and the sun. Money goes from the list of sections, and Energy keeps Plugs and, with a Zappi,
  Car charger.
- **Without cameras** there is no picture at the top and no Cameras part.
- **Without zoned heating** nothing is said about radiators.
- **Without a weather station** the Weather card has the forecast and no temperature for now.

## What you can do here

- Press a favourite to switch a device, run a scene, open or close a garage door, or open a locked door.
- Press the sentence, a card, a room or a camera to open its page.
- Keep the pictures as stills on this device.

A favourite for a device on the PIN list asks for the PIN first. So does a scene or a door favourite that works one. A guest's device cannot switch anything.

## Worth knowing

- The cameras are nearly all of what this page sends. Watching them away from home uses data.
- [This screen](menu.md#this-screen) shows the version, the quickest way to tell whether a wall tablet is still
  on an old one.
- The page reads the house every few seconds, so there is no need to reload it.
