---
title: Using the dashboards
nav_order: 5
---

# Using the dashboards

## Home, and one way round

Home is the page to keep open on your phone, tablet or computer. Its first line says whether the house is shut and
locked. Under it are the temperatures, anything that needs a look, one camera and your favourites. [Home](pages/hub.md)
goes through it part by part.

<video controls playsinline preload="none" width="860" poster="video/screens.jpg" aria-label="A film of the pages on an iPhone, an iPad and a Mac, and in one window as it is made narrower" style="max-width:100%;height:auto">
  <source src="video/screens.mp4" type="video/mp4">
</video>

*The same pages on an iPhone, an iPad and a Mac, then one window made narrower, in 1 minute 27. The layout changes at
1900, 1100, 960 and 700 pixels wide. The amounts are blurred.*

Every page has the same way round:

- **On a Mac**, or any window at least 1100 pixels wide, a list of sections stands at the left. Your section is solid
  blue, its pages are listed under it and a small blue dot marks your page. The house's name at the top goes to Home, and
  Every page at the end lists everything.
- **On a tablet** the list is a narrow strip at the left, with an icon over each name. The pages of the section are in a
  row under the title, or above the sentence on Every room.
- **On a phone** a bar at the foot has Home, Rooms, Energy, Cameras and More. More opens the other sections, Every page
  and This screen. The section's pages are in a row, as on a tablet.

| Section | Its pages |
|---|---|
| Home | [Home](pages/hub.md), [Night check](pages/nightcheck.md) |
| Rooms | [Every room](pages/menu.md#every-room), [Floor plan](pages/floorplan.md), [Scenes](pages/scenes.md), [Weather](pages/ecowitt.md), [Air](pages/levoit.md) |
| Energy | [Now](pages/energy.md), [Battery plan](pages/plan.md), [Battery health](pages/battery.md), [Solar](pages/solar.md), [Energy history](pages/energy-history.md), [Power flow](pages/flow.md), [Car charger](pages/charger.md), [Plugs](pages/plugs.md) |
| Money | [Money](pages/money.md), [The whole bill](pages/bill.md), [Paid on top](pages/sessions.md) |
| Heating | [Heating](pages/heating.md) |
| Cameras | [Live](pages/cameras.md), [Recordings](pages/recordings.md) |
| What's on | [What's on](pages/active.md) |
| History | [Day](pages/timeline.md#day), [Nights](pages/timeline.md#nights), [Chart](pages/timeline.md#chart), [Diary](pages/timeline.md#diary), [Trips](pages/trips.md) |
| System | [Health](pages/system-health.md), [Devices](pages/devices.md), [Alerts](pages/alerts.md), [Wi-Fi](pages/wifi.md), [Automation](pages/automation.md), [Event log](pages/eventlog.md), [Settings](pages/settings.md), [This screen](pages/menu.md#this-screen) |

The list holds only what your house has:

- Money, and all of Energy but Plugs and the Car charger, need SigenEnergyManager, my plugin for a Sigenergy battery.
- The Car charger needs my Zappi plugin, which is not published yet.
- Weather needs an Ecowitt station or a forecast. Air needs the Levoit Purifier plugin.
- Cameras needs a camera, and Recordings needs [setting up](pages/recordings.md).
- Trips needs [a map to show](pages/trips.md).

A section with no pages is left out, and the next one takes its place on a phone's bar.

Power flow and Car charger are listed only while you are on them. Open them from the cards at the foot of
[Energy](pages/energy.md), from Every page, from a favourite or, for the charger, from its card on Home.

On a phone or tablet Home has no row of pages, so press the sentence at its top for Night check. A room, a radiator, a
meter and an access point (a Wi-Fi transmitter) each have a page of their own. Rooms and radiators have a row of the
others at the top. Radiator, meter and access point pages have a small link back to their list.

## Find

![Find, in my own house, with "kitchen" typed: the room first, then its plugs, lights and radiator](screenshots/find.png)

**Find** takes you to a thing by its name. It is at the top of the list on a Mac and the strip on a tablet. On a phone it
is the first row under **More**, and it is on Every page too. With a keyboard, press **/** or **Cmd+K** (**Ctrl+K** on
Windows).

Type part of a name, such as "conserv" or "wifi". Singular or plural is the same. It looks through:

- every page, by its present name and its old one, so "hub" finds Home
- every room, and everything with a row on a page
- the cameras and Wi-Fi access points
- your scenes
- the parts of the Settings page and the choices on This screen.

Choose with the arrow keys and Enter, or press it. Find opens the page and marks the row with a blue line for four
seconds. A radiator, access point or camera opens its own page. **It never switches anything**, runs no scene and shows no reading, so a wrong press costs nothing. It says so
if a device is on no page. A lock in no room is found on Night check, unless you chose not to count it there.

If the house does not answer, Find says so and still finds the pages and settings. What you type is not kept or sent.

## Live, or out of date

A page of readings says when the last one came, such as "Live, 6:20pm". On a Mac or tablet the words are at the foot of
the list, with a green dot. On a phone they are under the title, or at the right above the sentence on pages that open
with one.

When readings stop, the words become "Last read 6:20pm", the dot turns amber and a strip says "Out of date. Last reading
6:20pm." If the house gives no answer at all it says "Can't reach the house. Last reading 6:20pm." Both go when a new
reading arrives. "Checking" means the page is waiting for its first new reading.

The rooms, Every room, What's on, Heating, Weather, Air, Wi-Fi and the Car charger open at once when you come from another
page. They show the last readings, with their time, while they ask for what has changed. Home does the same with its
favourites and rooms. Doors, windows and locks wait for the answer, so nothing is called shut or locked from an old
reading. Night check and the Floor plan wait for all of theirs.
[How it works](how-it-works.md#keeping-up-with-the-house) says more.

How long a page waits before it says so depends on how often it asks:

| Pages | Wait |
|---|---|
| A room, What's on, Heating, Weather, Air, Wi-Fi, Car charger | 15 seconds |
| Home, Night check, Every room, Floor plan, Energy, Solar, Power flow, Cameras | 30 seconds |
| Battery plan, Battery health | 2 minutes |
| Money, The whole bill, Paid on top, Energy history, Plugs | Longer |

Every page, This screen and Settings show no readings. Nor does Scenes, unless one of its scenes moves a door, and then it
waits half a minute.

## The two looks

![Home on a device set to dark, in my own house](screenshots/index-dark.png)

**Plain** has cards with a thin line round them on a plain background. **Glass** has the same layout with see-through cards
over a soft coloured background. Choose on [This screen](pages/menu.md#this-screen). Each browser keeps its own choice.
Both follow the device's light or dark setting.

With Reduce Transparency set on the device, Glass has solid cards in Chrome. Safari does not pass that setting on, so on
an iPhone set to it choose **Plain**.

### What the colours mean

A colour means the same on every page, in both looks:

| Colour | What it means |
|---|---|
| Solid blue | Chosen, or switched on |
| Pale blue | Something that is on or running |
| Solid red | A press on its way, or a door that is moving |
| Pale red, or red words | Open, unlocked, faulty, or off when it must stay on |
| Amber | Have a look when you can, such as a lamp, plug or sensor its plugin cannot reach |
| Green | All is well. It is a word or a dot, and never means "on" |

How a silent thing is coloured depends on how much it matters:

- A lamp, plug or sensor is amber when its plugin says it cannot reach it. A lamp or plug that has only gone quiet, such
  as one switched off at the wall, has no colour.
- An appliance or radiator disabled in Indigo says so, with no colour.
- What you rely on is red whenever it does not answer: a radiator, a lock, a door with a button, a fridge or freezer, a
  thing that [must stay on](pages/settings.md#must-stay-on), and a window or door counted on
  [Night check](pages/nightcheck.md). Such a window or door is also red when its sensor has gone silent.
- A window or door that is not counted, such as one between two rooms, is coloured like a lamp.
- On Night check, a window, door or lock that cannot be read is red for any reason.

Energy has five colours of its own: amber for the sun, green for the battery, red for what you buy, blue for what you sell
and purple for what the house uses. On the Floor plan a temperature is blue below 16°, plain from 16° to 21°, amber from
21° and red from 24°. In Fahrenheit those are 61°, 70° and 75°. A grey one was read at a radiator.

## The size of the text

[This screen](pages/menu.md#this-screen) has **Text size**: the usual size, a little larger (115%), larger (130%) and
largest (150%). It changes every page on that browser only.

With nothing chosen, an iPhone or iPad follows its own setting, under Settings → Display & Brightness → Text Size, up to
150%. If you do not want that, choose **The usual size**. On a computer the browser's own text setting counts as usual.

At every size Home keeps the whole camera picture on the first screen. The favourites on a phone stay three across, and a
word too long for its tile is broken with a hyphen.

## Things that move

**Power now.** On Energy, a line joins two of the sun, grid, house and battery while power passes between them, and dots
run along it the way the power goes. The figures are read every five seconds. When they are more than half a minute old
the dots stop. [Power flow](pages/flow.md) draws the same thing as the Sigenergy app does.

**A press on its way.** A door's tile turns solid red, says "Opening…" or "Closing…" and counts the seconds until the
door's sensors say it has moved. Then it says Open or Shut. It turns pale red if the press failed, and amber if nothing
confirmed it, which means go and look. A tap on that note puts it away and sends nothing. With the Garage Door plugin the
tile shows the door moving as soon as it starts. On a room's page the door is a row, with the same colours on its button.

**Cameras.** The Cameras page and Home play live video where the connection is fast enough, and still pictures where it is
not. A room page shows stills, and pressing one opens that camera on Cameras. Over the Indigo Reflector nothing is live,
stills come less often, and they stop after ten minutes without a touch until you tap.

**Charts.** Energy, money and history charts take in new figures without reloading the page.

**Reduce Motion**, in the device's own settings, stops the dots and fades while everything keeps working.

## Reading a chart

The charts on Energy, Battery plan, Battery health, Solar and Energy history work the same way:

- **With a mouse**, move over the chart. A line follows the pointer and a box gives the time and figures there.
- **With a finger**, tap the chart, or slide sideways across it. Sliding up or down moves the page. The figures stay until
  you tap elsewhere.
- **With a keyboard**, press Tab until the chart is marked, then use the left and right arrows. Page Up and Page Down go
  further, Home and End go to the ends, and Escape closes the box.
- **As a table.** Press **Show as a table** under the chart for every figure in rows.

A solid line or bar is what has happened. A dashed line is a forecast, a plan or what is usual. The line marked "Now"
divides past from future. A pale band is a time with its own price, or how far out a forecast usually is, as the words
beside it say. A time with no record is left empty and says "No record" or "Nothing recorded".

A screen reader reads the sentence above the chart, and each time and its figures as you press the arrows.

The charts on History and on a radiator's page are an older kind with no table. Tap them or move the mouse over them.
Power flow has its own charts.

## What opens what

**These open a page of their own:**

| On this page | Press this | It opens |
|---|---|---|
| Home | the sentence at the top | Night check |
| Home | a room | that room |
| Home | the picture at the top, or a camera | Cameras, with that camera large |
| Home | the Battery card | Energy |
| Home | the car charger | Car charger |
| Home | the notice above everything | Paid on top or Battery health, whichever it is about |
| Home | the Better off today card | Money |
| Home | the Weather card | Weather |
| Night check | something the cameras saw | the recording, from just before |
| Night check | Battery plan, beside Tonight | the Battery plan |
| Every room, Floor plan | a room | that room |
| Room | another room in the row at the top | that room |
| Room | Timetable, beside Heating | the radiator's page, or Heating if the room has two or more |
| Room | a camera | Cameras, with that camera large |
| Room, Night check | Door button, beside a lock | Home, where that door's button is |
| Room, Heating | a radiator's name, or its "At radiator" figure | its own page, with its history |
| What's on | the line about the locks | Home |
| What's on | Change this in Settings | Settings, at [Must stay on](pages/settings.md#must-stay-on) |
| Plugs | a plug | its page: cost a day, last 24 hours, the reading now and how far to trust it |
| What's on, a room's *i* | the name of a thing that measures power, or **What it uses and costs** | the same page |
| Wi-Fi | an access point | its page: each device on it, its bands and its cable |
| Energy | an amber line under the sentence | the page with the detail |
| Energy | the link at the right of a card's name | that subject's page |
| Energy | a card under More about energy | that page |
| Power flow | the weather | Weather |
| Power flow | the Charger reading | Car charger |
| History | a name on the day | that device's chart |

**These open in place:**

| On this page | Press this | It opens |
|---|---|---|
| Home | "2 things to look at" | the list, most with a link to the detail |
| Room, Night check, What's on | Show them | the rest of a long list |
| Home, Night check | Show all, on the line about the heating | each change with its time. It reads Hide while shown |
| Night check | Choose what is counted | the windows, doors and locks to tick |
| Energy, Battery plan, Battery health, Solar, Energy history | Show as a table | the figures of the chart above |
| Battery health, Paid on top | Show all | the rest of the power cuts or sessions |
| Power flow | Battery, Grid, Solar or House | a window with more, and links |
| Room | More colours on a lamp | the full colour picker |
| Room | the small *i* on a device | what Indigo knows about it |
| Weather | **Solar panels now** | Solar |
| Weather | the small *i* on a sensor, in About the station | what Indigo knows about it |
| Air | **What it uses and costs** | the page of the purifier's plug |
| Cameras | a camera | it moves to the large place at the top, live if the connection allows |
| Cameras | Selected camera, or All cameras | one camera large, or all alike |
| Cameras | the icons on a picture (on a touch screen, the large one) | full screen, a copy of the picture, its recordings |
| Cameras | How the pictures come | addresses and connection figures |
| Recordings | a sighting among every camera's | that camera's day, from just before it. Back brings the list again |
| Battery plan, Battery health, Solar, Energy history, Car charger, Paid on top, Heating, a meter, Health, Wi-Fi, an access point, Settings | a folded heading | the detail under it |

What you open stays open while you are on the page. A favourite on Home opens nothing: it acts as soon as you press it,
unless it is a link to a page or room, which has an arrow on it. A meter that is not answering is left off the scale that
compares all the meters.

## Controls, confirmation and the PIN

Indigo accepting a command does not prove anything happened. A device disabled in Indigo, or whose plugin has stopped,
can swallow a command without an error. So a press counts as done only when the device itself shows it.

**On its way.** The switch or button is solid red, and the words beside it say what you asked for: "Turning on", "Turning
off", "Opening", "Closing", or "Changing" for a slider, **Warm white** or **Movie**. Pressing again meanwhile sends nothing. A switch sends on or off, whichever you asked for, so a
lamp that a sensor has just turned on is not turned off by your press.

**Not taken.** If the page has just redrawn and put another button under your finger, or flipped the one there, a press in
the next half second sends nothing. Press again.

**Done.** The red goes, and the switch shows what the device now says. The page looks for about four seconds at a lamp or
plug, 45 seconds at a door, a minute at a scene told which devices to watch, and five minutes at a radiator. **Warm
white** and **Movie** stay red until the lamp is on at their brightness and colour.

**Not done.** The switch goes back, and a line under the row says why. The line goes after ten seconds, or when the device
shows what you asked for after all.

| It says | What it means |
|---|---|
| "No confirmation, check it" | Indigo took the command and the device has not shown it. It may still do it. A slider says "No confirmation, it is at 40%", and a door "No confirmation, check the door" |
| "Failed: no answer from the house" | The command may or may not have arrived. Look before you press again |
| "Failed: ..." | The house refused or could not do it, and the reason follows. A relay door gives a whole sentence, such as "The relay may still be on. Check it.", for a minute |
| "The relay did not answer as it should, so the door may not have been pressed." | Look at the door before you press again |
| "Not sent: ..." | Nothing went to the device, for the reason given, such as "Not sent: wrong PIN" |
| "Not sent" | The phone went to sleep before a slider's change could go. It is not sent later |
| "Cancelled" | You closed the PIN box, so nothing was sent |

A button for several things says how many did not go, "1 of 3 failed", or did, "2 of 3 went off".

On a favourite on Home the words lie over the tile: "Failed" with the reason in red, or "No confirmation" in amber. Press
again to retry. On a door the first tap only puts the words away.

A radiator is slower than a lamp, because the command goes by radio. The figure you changed stays red until the thermostat
reports it. If it never does, the card says "Not confirmed after five minutes" and the figure goes back. See
[A change for an hour](pages/heating.md#a-change-for-an-hour).

Devices on the **PIN list** (in Settings, under PIN) ask for the PIN before a command. It asks once, until you close the tab, so a wall tablet that is
never closed asks only once. It covers
switches, sliders, radiators, chargers, purifiers, groups, and a garage door worked straight from a room's page. While any PIN is set, the buttons on
[Automation](pages/automation.md) ask for it too. It also covers a scene, or a door that opens by running a scene, when the scene works a listed device. It cannot tell when a scene works the device from inside a script, so that one does not ask. A button for
several things asks once, and sends nothing if you close the box. The PIN stops a stray press on a shared tablet. It is
not a lock.

A **guest** device can open Home, the rooms, Weather, Air, Energy, Heating, Cameras, What's on and This screen. It can
switch nothing, and a press on a switch says so. It can still see every device's state and watch the cameras, so treat a
guest link as a view of your house. See [Guest devices](remote-access.md#guest-devices).

## A radiator's three temperatures

A radiator's card, on [Heating](pages/heating.md) and on a room's page, has up to three figures. The valve sits beside the
hot pipe, so it often reads differently from the room.

| Figure | What it is |
|---|---|
| In the room | The room's own sensor. Go by this for how warm it is. A room with no sensor has no such figure |
| At radiator | What the valve reads. It reads "At thermostat" where it is not a valve, and "At the floor" for a probe under a floor |
| Meant to be | What the timetable has for now. It reads "Set by hand", "Boosted to", "Warmed to", "Held at" or "Set to" when something else decides, and "Cool to" on a thermostat set to cool |

Minus and plus change the last one by a degree. A thermostat set to cool has neither. On Home and Every room, a grey
temperature was read at a radiator.

## Alerts

On the Alerts page you choose a device or variable, a condition and how to be told. The plugin keeps the rules and watches
them on the Indigo Mac, so they work with no dashboard open. [Alerts](pages/alerts.md) has the full page.

**Conditions** include turns on, turns off and changes at all, with opens and shuts for a door and locked and unlocked for
a lock. A variable rule fires whenever the value changes. A rule can also:

- watch a number going above or below a limit, such as a freezer's temperature
- wait until a condition has lasted some minutes
- keep to hours, or stay quiet between them, with anything held back sent when the hours begin if it is still so
  (a "changes at all" rule is never sent later)
- set its own Pushover priority and sound.

Each rule normally waits thirty seconds between alerts. Pushover alerts with a snapshot share a twenty-second wait per live view. A device that has stopped answering, or a reading that cannot be trusted,
never sets a rule off.

**How you are told:**

- **Pushover**, to your phone. It needs the Pushover plugin running, and your user key in Configure or in
  `IndigoSecrets.py` as `PUSHOVER_USER_TOKEN`. A device that turns on can send a fresh snapshot and a live camera link.
  Choose the view under **Snapshot and live link in Pushover** on the Alerts page.
- **Email**, through Indigo's own email settings. It goes to the rule's address, else the default on the Alerts page,
  else `DASHBOARDS_ALERT_EMAIL` in `IndigoSecrets.py`.
- **Browser**, a notification on a device with Home, a room page, Energy or Alerts open, at an `https://` address. See
  [Notifications and install need HTTPS](remote-access.md#notifications-and-install-need-https).

The page says at the top if a way your rules use cannot send, such as "Pushover cannot send". **Send a test** reports each
one, as does **Plugins → Dashboards → Send Test Alert**. The page also lists recent alerts. If a browser still holds rules
from a much older version, it offers **Move these rules to the plugin**.

The watch of Indigo's error log on the same page is separate and sends its own notifications.

## Wall panel

A tablet on a wall can be put into wall panel mode on [This screen](pages/menu.md#this-screen). It goes back to Home, or
to its chosen page, after a few minutes without a touch, and can show a dim clock at night. It keeps the screen awake only
on an `https://` address, so otherwise set the tablet never to sleep. Each browser has its own setting.

## Each screen its own page

Under **Open this device on**, on [This screen](pages/menu.md#this-screen), each browser can choose the page it opens on.
A kitchen tablet can open on the Kitchen and a phone on Energy. **Home** in the list still opens Home. An icon on the
iPhone's Home Screen keeps its own choice, separate from Safari's.

## Standalone app

You can keep the dashboards as an app of their own, not a browser tab:

- **iPhone or iPad.** Open Home in Safari, tap Share, then **Add to Home Screen**.
- **Mac, in Safari.** **File → Add to Dock…** (macOS Sonoma and later).
- **Chrome or Edge.** The install icon in the address bar, then **Install**. It appears only on an `https://` address, or
  `localhost` on the Indigo Mac. See
  [Notifications and install need HTTPS](remote-access.md#notifications-and-install-need-https).

Links inside the app stay inside it.
