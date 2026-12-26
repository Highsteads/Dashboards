---
title: Using the dashboards
nav_order: 4
---

# Using the dashboards

## Home, and one way round

Home (`index.html`) is the page to keep open on your phone, laptop or tablet. Its first line says
whether the house is shut and locked. Under it are the temperatures, anything that needs a look, one
camera and your favourites. [Home](pages/hub.md) goes through the page part by part.

<video controls playsinline preload="none" width="860" poster="video/screens.jpg" aria-label="A film of the pages on an iPhone, an iPad and a Mac, and in one window as it is made narrower" style="max-width:100%;height:auto">
  <source src="video/screens.mp4" type="video/mp4">
</video>

*The same pages on an iPhone, an iPad and a Mac, then one window made narrower, in 1 minute 27. The layout changes at
1900, 1100, 960 and 700 pixels wide. The amounts are blurred.*

From 3.109.0 every page has the same way round:

- **On a Mac**, or in any window at least 1100 pixels wide, a list of sections stands at the left.
  The section you are in is solid blue, its pages are listed under it, and a small blue dot marks the
  one you are on. The name of the house at the top of the list goes back to Home, and Every page at
  its end has everything on one page.
- **On a tablet** the list is a narrow rail at the left, with an icon over each name and Every page
  at its end. The pages of the section are in a row under the title, or above the sentence on Every room.
- **On a phone** a bar at the foot of the screen has Home, Rooms, Energy, Cameras and More. More
  opens the other sections, then Every page and This screen. The pages of the section are in a row,
  as on a tablet.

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
| System | [Health](pages/system-health.md), [Alerts](pages/alerts.md), [Wi-Fi](pages/wifi.md), [Automation](pages/automation.md), [Settings](pages/settings.md), [This screen](pages/menu.md#this-screen) |

The list holds only what your house has. Money and all of Energy but
the Car charger and Plugs need SigenEnergyManager, the plugin for a Sigenergy battery. The Car charger needs the
Zappi plugin. Weather needs an Ecowitt station or a forecast, Air needs the Levoit Purifier plugin,
Recordings needs [setting up](pages/recordings.md), Trips needs [a map to show](pages/trips.md), and Cameras needs a camera. A section with no
pages is left out, and the phone's bar gives its place to the next section.

Power flow and Car charger are reached from another page. The list has them only while you are on them, so
that it stays short. Open them from the cards at the foot of [Energy](pages/energy.md), from Every page, where they always
are, or from a favourite. The car charger card on Home opens the Car charger too.

Home has no row of pages on a phone or a tablet, so press the sentence at the top of it for Night
check. A room, a radiator, a meter and an access point each have a page of their own. A room's page has a
row of all the rooms at the top, and a radiator's a row of all the radiators, so the next one is one press
away. A radiator, a meter and an access point have a small link that goes back to the list they came from.

Some names changed in 3.109.0. The Hub is now Home, Active is What's on, Flow is Power flow, Timeline
is History, System is Health, WiFi is Wi-Fi, and the Menu is Every page. The addresses are the same,
so old bookmarks still work. In 3.112.0 the long Energy page was divided, and
[its notes](pages/energy.md#what-left-energy-in-31120) say which page has each part now.

## Find

![Find, in my own house, with "kitchen" typed: the room first, then its plugs, lights and radiator](screenshots/find.png)

**Find** takes you to a thing by its name (3.115.0). It stands at the top of the list on a Mac and at the top
of the rail on a tablet. On a phone it is the first row under **More**, and it is on Every page as well. With a
keyboard, press **/** or **Cmd+K** (**Ctrl+K** on Windows) on any page.

Type part of a name, such as "conserv" or "wifi". One of a thing or more of it is the same: "bathroom lights" finds
Bathroom Light. It looks through:

- every page, by its name now and by what it used to be called, so "hub" finds Home
- every room, and every thing that has a row on a page, with its room beside it
- the cameras and the Wi-Fi access points
- your scenes
- the parts of the Settings page, and the choices on This screen.

Choose one with the arrow keys and Enter, or press it. Find opens the page it is on and shows you where: its row
stands in the middle of the screen with a blue line round it for four seconds, out of the fold if it was in one. A radiator
opens its own page, an access point and a camera theirs. **It never switches anything**, runs no scene and shows no reading, so a
wrong press costs nothing. A device that is on no page is named, and Find says that no page shows it. A lock in no room
is found on Night check, unless you chose there not to count it.

It asks the house for its lists when you first open it, and not before. If the house does not answer it says so, and
still finds the pages and the settings. What you type is not kept and not sent.

## Live, or out of date

A page of readings says when the last one came, such as "Live, 6:20pm". On a Mac or a tablet the words
are at the foot of the list, with a green dot. On a phone they are at the right, above the sentence, on the
pages that open with one: Home, Night check, Every room, a room, Heating, What's on, Paid on top and all of
Energy. On the other pages
they are under the title, with the dot.

When the readings stop, the words become "Last read 6:20pm", the dot turns amber, and a strip across the top
of the page says "Out of date. Last reading 6:20pm." If the house gives no answer at all, the strip says
"Can't reach the house. Last reading 6:20pm." Both go when a new reading arrives. "Checking" means that the
page is waiting for its first new reading. You have just come back to it, or it has opened with readings that
are more than a minute old.

From 3.110.0 the rooms, Every room, What's on, Heating, Weather, Air and Wi-Fi, and now the Car charger, open at once
when you come from another page: they show the last readings while they ask for what has changed since. The words
give the time of those readings, or "Checking" when they are more than a minute old. On a phone away from home that
saves a second or two. Home does the same with its
favourites and its rooms. Doors, windows and locks wait for the answer, so nothing is called shut or
locked from a reading that may be old. Night check and the Floor plan wait for all of theirs.
[How it works](how-it-works.md#keeping-up-with-the-house) says how that list is kept.

How long a page waits before it says so depends on how often it asks. A room, What's on, Heating,
Weather, Air, Wi-Fi and the Car charger wait fifteen seconds. Home, Night check, Every room, the Floor plan, Energy,
Solar, Power flow and Cameras wait half a minute, and Battery plan and Battery health two minutes. Pages that ask
less often, such as Money, The whole bill, Paid on top, Energy history and Plugs, wait longer. The check has
a timer of its own, because a page that has stopped asking cannot be trusted to notice that it has.

Every page, This screen and Settings show no readings, so they have no such words. Nor has Scenes, unless one of its scenes
opens or closes a door, and then it waits half a minute.

## The two looks

![Home on a device set to dark, in my own house](screenshots/index-dark.png)

The plain look is new in 3.109.0: cards with one thin line round them, on a plain background, and one
blue. **Glass** has the same layout, with see-through cards over a soft coloured background. Choose
between them on [This screen](pages/menu.md#this-screen), where they are called **Plain** and **Glass**.
Each browser keeps its own choice, so a phone and a wall tablet can differ. Both looks follow the
device's own light or dark setting. With Reduce Transparency set on the device, Glass has solid cards
in a browser that passes the setting on, as Chrome does. Safari does not, so on an iPhone set to it
choose **Plain**.

### What the colours mean

A colour means the same thing on every page, in both looks:

| Colour | What it means |
|---|---|
| Solid blue | Chosen, or switched on |
| Pale blue | A tile or a card for something that is on or running |
| Solid red | A press on its way to the device, and a door that is moving. No other button or tile is solid red |
| Pale red, or red words | Something is open, unlocked or has a fault, or is off when it must stay on |
| Amber | Have a look when you can, such as at a lamp, a plug or a sensor that its plugin cannot reach |
| Green | All is well. It is a word or a dot, and never means "on" |

A thing that does not answer is coloured by how much it matters. On a room's page a lamp, a plug or a sensor
is amber when its plugin says that it cannot reach it. A lamp or a plug has no colour when it has only gone
quiet, with no error from its plugin, as one switched off at the wall does. An appliance or a radiator that is
disabled in Indigo says so, with no colour. What you rely on is never amber. A radiator, a lock, a door with a
button, a fridge or a freezer, a thing that [must stay on](pages/settings.md#must-stay-on), and a window or a
door that counts on [Night check](pages/nightcheck.md) are red whenever they do not answer, and a window or a
door also when its sensor has gone silent. Home and Every room colour a room's card in the same way. A window or a door that does
not count, such as one between two rooms, is coloured like a lamp. On Night check itself a window, a door or a
lock is red for any reason that keeps it from being read.

Energy has five colours of its own: amber for the sun, green for the battery, red for what you buy,
blue for what you sell and purple for what the house uses. A temperature on the floor plan
is blue below 16°, amber from 21° and red from 24°, and plain between 16° and 21°. In Fahrenheit those are 61°, 70° and 75°.
One that was read at a radiator is grey.

## The size of the text

[This screen](pages/menu.md#this-screen) has **Text size**: the usual size, a little larger (115%), larger
(130%) and largest (150%). It makes every page on that browser larger, and no other screen.

With nothing chosen, an iPhone or an iPad goes by its own setting, under Settings → Display & Brightness → Text Size,
up to 150%. This is new in 3.115.0, so a phone set to larger text shows larger pages from then on. If you
do not want that, choose **The usual size**. On a computer the browser's own text setting counts as it always has.

At every size Home keeps the whole of its camera on the first screen: where the words above it need more room, it is the words
that give way. The favourites on a phone stay three across. The words in a tile grow only until the longest of them fills
it, and a word too long even at the smallest size is broken with a hyphen.

## Things that move

**Power now.** On the Energy page a line joins two of the sun, the grid, the house and the battery while power
passes from one to the other, and dots run along it the way the power is going. When the battery turns from charging
to running the house, its line turns round. The figures are read every five seconds. When they are more than half a
minute old the dots stop, because dots that run would say "now". The [Power flow](pages/flow.md) page draws the same
thing the way the Sigenergy app does.

**A press on its way.** A door's tile turns solid red, says "Opening…" and counts the seconds, until
the door's own sensors say that it has moved. Then the tile says Open or Shut. It turns pale red if
the press failed, and amber if nothing confirmed it either way, which means go and look. A tap on
that note puts it away and sends nothing. The tile is reporting the door, not the fact that Indigo
accepted the request. With the Garage Door plugin the
tile reads **Opening…** or **Closing…** as soon as the door starts to move, even on a page you opened
part-way through. On a room's page the door is a row: its button turns red, the words beside it say
"Opening", and what went wrong is a line of its own under them. Lamps, plugs and radiators are in
[Controls, confirmation and the PIN](#controls-confirmation-and-the-pin).

**Cameras.** The Cameras page and Home play live video wherever the connection is fast enough to
carry it, which the pages time for themselves. On a slower connection they show still pictures, each
fading into the next. A room page shows stills, and pressing one opens that camera on the Cameras
page. Through the Indigo reflector nothing is live, the stills come less often, and they stop after
ten minutes with no touch until you tap, because Indigo's own servers carry every one of them.

**Charts.** The energy, money and history charts take in new figures where they stand. The page does
not load again, so text stays selected and anything you have opened stays open. [Reading a chart](#reading-a-chart)
says how to find a figure in one.

**All of it stops if you ask it to.** Turn on Reduce Motion in the device's own settings and the
dots, the fades and the sweeps all go, while everything keeps working.

## Reading a chart

The charts on Energy, Battery plan, Battery health, Solar and Energy history are drawn in one way from 3.112.0, and are
read in one way:

- **With a mouse**, move over the chart. A line follows the pointer, and a small box gives the time and each figure there.
- **With a finger**, tap the chart, or put a finger on it and slide sideways. Sliding up or down moves the page, as anywhere
  else. The figures stay until you tap somewhere else.
- **With a keyboard**, press Tab until the chart is marked, then the left and right arrows. Page Up and Page Down go further
  at a time, Home and End go to the two ends, and Escape puts the box away.
- **As a table.** Press **Show as a table** under the chart for every figure in it, in rows. It stays open until you press it
  again or leave the page. On a phone a table with many columns says once, above the rows, what the figures are in, and gives
  each row the time at which it begins.

A solid line or a bar is what has been, and a dashed line is a forecast, a plan or what is usual. The line marked "Now" stands between what
has been and what is to come. A pale band is a time with a price of its own, or how far out a forecast usually is, and
the words beside the chart say which. A time with no record is left empty and says "No record" or "Nothing recorded",
because a line drawn across it would be a guess, and a nought would be wrong.

A screen reader reads the sentence above the chart, and each time with its figures as you press the arrows.

The charts on History and a radiator's page are still the older kind, with no table. Tap them,
or move the mouse over them, for the figures. Power flow has the charts that came with its card.

## What opens what

**These open a page of their own:**

| On this page | Press this | It opens |
|---|---|---|
| Home | the sentence at the top | Night check |
| Home | a room | that room, end to end |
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
| Room | Timetable, beside Heating | the radiator's own page, or Heating where the room has two or more |
| Room | a camera | Cameras, with that camera large |
| Room, Night check | Door button, beside a lock | Home, where the button for that door is |
| Room, Heating | a radiator's name, or its "At radiator" figure | its own page, with its history |
| What's on | the line about the locks | Home |
| What's on | Change this in Settings | Settings, at [Must stay on](pages/settings.md#must-stay-on) |
| Plugs | a plug | its own page: what it costs a day, its last 24 hours, what it reads now and how far to trust it |
| What's on, a room's *i* | the name of a thing that measures its power, or **What it uses and costs** | the same page |
| Wi-Fi | an access point | its own page: every device on it, its bands and its cable |
| Energy | an amber line under the sentence | the page that has the detail |
| Energy | the link at the right of a card's name | that subject's own page |
| Energy | a card under More about energy | that page |
| Power flow | the weather | Weather |
| Power flow | the Charger reading | Car charger |
| History | a name on the day | that device's chart |

**These open in place:**

| On this page | Press this | It opens |
|---|---|---|
| Home | "2 things to look at" | the list of them, most with a link to the page that has the detail |
| Room, Night check, What's on | Show them | the rest of a long list, which stays open while you are on the page |
| Home, Night check | Show all, on the line about the heating | each change with its time. It reads Hide while they are shown |
| Night check | Choose what is counted | the list of windows, doors and locks to tick |
| Energy, Battery plan, Battery health, Solar, Energy history | Show as a table | the figures of the chart above it |
| Battery health, Paid on top | Show all | the rest of the power cuts or the sessions |
| Power flow | Battery, Grid, Solar or House | a window with more about it, and links to the pages that say the rest |
| Room | More colours on a lamp | the full colour picker |
| Room | the small *i* on a device | what Indigo knows about it |
| Weather | **Solar panels now** | Solar |
| Weather | the small *i* on a sensor, in About the station | what Indigo knows about it |
| Air | **What it uses and costs** | the page of the purifier's plug |
| Cameras | a camera | it moves to the large place at the top, live if the connection allows |
| Cameras | Selected camera, or All cameras | one camera large, or all of them alike |
| Cameras | the icons on a picture, on a touch screen the large one | that camera over the full screen, a copy of the picture, its recordings |
| Cameras | How the pictures come | addresses and connection figures |
| Recordings | a sighting among every camera's | that camera's day, playing from just before it. Back brings the list again |
| Battery plan, Battery health, Solar, Energy history, Car charger, Paid on top, Heating, Meter, Health, Wi-Fi, an access point, Settings | a fold | the detail underneath, which stays open while you are on the page |

A favourite on Home opens nothing. It acts as soon as you press it, unless it is a link to a page or a
room, which has an arrow on it.

On a meter's own page, a meter that is not answering is not placed on the scale of every meter in the
house, because a reading that has stopped cannot be set among live ones.

## Controls, confirmation and the PIN

Indigo accepting a command does not prove that anything happened. A device that is switched off in
Indigo, or whose plugin has stopped, swallows a command without an error, and the page would otherwise
show a lamp as on for ever while nothing had changed. So a press is shown as done only when the device
itself shows it.

**On its way.** The switch or the button is solid red, and the words beside it say what you asked for:
"Turning on", "Turning off", "Opening", "Closing", or "Changing" for a slider, **Warm white** or **Movie**.
After that a door says how it stands: "Still closed, waiting". Pressing it again meanwhile sends nothing. A
switch sends on or off, whichever you asked for, so a lamp that a sensor has turned on in the same moment is
not turned off by your press.

**Not taken.** A page draws itself again as readings come in. If that has just put another button under your
finger, or has turned the one there the other way round, a press in the next half second is not taken and
nothing is sent. Press again.

**Done.** The red goes, and the switch and the words are what the device now says. The page looks for about
four seconds at a lamp or a plug. **Warm white** and **Movie** stay red until the lamp is on, as bright as
they make it and in their colour. A door has 45 seconds, a scene that has been told which devices to watch a
minute, and a radiator five.

**Not done.** The switch goes back to how the device stands, and a line under the row says why. The line goes
after ten seconds, or as soon as the device shows what you asked for after all.

| It says | What it means |
|---|---|
| "No confirmation, check it" | Indigo took the command, and the device has not shown it. It may still do it. A slider says where the lamp stands, "No confirmation, it is at 40%", and a door "No confirmation, check the door" |
| "Failed: no answer from the house" | The command may or may not have arrived. Look before you press again |
| "Failed: ..." | The house refused it or could not do it, and the words after the colon are the reason. A door that opens by a relay gives a whole sentence instead, such as "The relay may still be on. Check it.", which stands for a minute |
| "The relay did not answer as it should, so the door may not have been pressed." | Nobody can tell whether the door was pressed. Look at the door before you press again |
| "Not sent: ..." | Nothing went to the device, and the words after the colon say why: "Not sent: wrong PIN", or on a door or a boost "Not sent: the Dashboards plugin is restarting" |
| "Not sent" | The phone went to sleep before a slider's change could go. It is not sent late, when you next pick the phone up |
| "Cancelled" | You closed the PIN box, and nothing was sent. It is not red, as nothing is wrong |

A button for several things says beside it how many did not go, "1 of 3 failed", or how many did, "2 of 3 went
off".

A favourite on Home has no line under it, so the words lie over it: "Failed" with the
reason in red, or "No confirmation" in amber. Press it again to try again. On a door the first tap only puts the
words away.

A radiator takes longer than a lamp, because the command goes to it by radio. The figure that you changed is red
until the thermostat itself reports it. If it never does, the card says "Not confirmed after five minutes" and what
the controller still has, and the figure goes back. See [A change for an hour](pages/heating.md#a-change-for-an-hour).

Devices on the **PIN list** (in Settings, under PIN) ask for the control PIN once per session before any command.
A button for several things asks once for all of them, and sends nothing if you close the box. The PIN stops a
stray press on a shared tablet. It is not a lock.

A **guest-paired** browser is shown the pages that work without the API key: Home, the rooms, the
weather, the air, the energy now with the car charger on it, the heating, the live cameras, what's on and the
alerts. It can control nothing, and a press on a switch brings up a box that says so. As it holds no
key, that is not a matter of the interface politely hiding buttons. It can still read every device's
state and watch the cameras, live or as pictures, so treat a guest link as a view of the house, see
[Guest devices](remote-access.md#guest-devices).

## A radiator's three temperatures

A radiator's card, on [Heating](pages/heating.md) and on a room's page, has up to three figures, because the
valve sits beside the hot pipe and often reads something other than the room does:

| Figure | What it is |
|---|---|
| In the room | What the room's own sensor reads. It is the one to go by for how warm it is. A radiator in a room with no sensor has a card without it |
| At radiator | What the valve itself reads. It can differ from the room by some degrees. It is "At thermostat" where the reading is not a valve's, and "At the floor" for a probe under a floor |
| Meant to be | What the timetable has for the room now. It reads "Set by hand", "Boosted to", "Warmed to", "Held at" or "Set to" when something else decides it, and "Cool to" on a thermostat that is set to cool |

Minus and plus change the last one, a degree at a time. A thermostat that is set to cool has neither. On Home
and on Every room, a temperature in grey was read at a radiator and not in the room.

## Alerts

The Alerts page is where you tell the plugin what to watch: pick a device or a variable, choose a
condition ("turns on", "turns off", "changes at all", a variable fires whenever its value changes),
and choose how you want to be told. From 3.47.0 the **plugin** keeps the rules and watches them on
the Indigo server itself, so they fire whether or not any dashboard is open. Each rule waits thirty
seconds between alerts, so a chattering sensor cannot spam you, and a number rule that crosses again
inside those thirty seconds tells you once they have passed, if the reading is still past its limit.
Each rule can go out by:

- **Pushover**, to your phone, through the Pushover plugin (it must be installed, enabled and
  running) and the user key in `IndigoSecrets.py` (`PUSHOVER_USER_TOKEN`) or Configure,
- **email**, through Indigo's own mail settings, to the address on the rule, else the default
  address on the Alerts page, else `DASHBOARDS_ALERT_EMAIL` in `IndigoSecrets.py`,
- **browser**, a notification on any device that has Home, a room page, Energy or Alerts open.
  This one still needs a page open, and a secure (`https://`) address, see
  [Notifications and install need HTTPS](remote-access.md#notifications-and-install-need-https).
  With several of those pages open, one notification is raised, not one per tab.

The page opens by saying whether a way that your rules use cannot send ("Pushover cannot send"),
has a **Send a test** button that reports each channel's result, and lists the plugin's recent
alerts with what each channel did. **Plugins → Dashboards → Send Test Alert** does the same test
from the Indigo menu and writes the result to the log. A channel that fails is logged as a warning
(at most once every half hour for the same reason) and never stops the others.

Before 3.47.0 the rules lived in each browser and only fired while a page was open there. A browser
that still holds rules from then is offered a one-click **Move these rules to the plugin** the first
time it opens the Alerts page, as long as the plugin has none yet. They are removed from the browser
only once the plugin has them. The server-side error watch on the same page is a different thing:
it is always on and sends its own notifications.

From 3.78.0 a rule can also watch a number going above or below a limit (a freezer's temperature, a
variable holding the oil level), wait until a condition has lasted some minutes before telling you,
keep to hours (only between two times, or not between them for quiet hours, with anything kept back
sent when the hours begin if it is still so), and choose its own Pushover priority and sound. A
reading the plugin cannot trust, such as a device that has stopped answering, never sets a rule
off. See [Alerts](pages/alerts.md).

## Wall panel

A tablet fixed to a wall can be put into wall-panel mode on
[This screen](pages/menu.md#this-screen), under System (3.78.0). It keeps the screen awake where the
browser allows it (only on an `https://` address, otherwise use the tablet's own never-sleep setting),
goes back to Home after a few minutes with no touch (or to the page it opens on, below), and can show
a dim clock at night. It is switched per browser, like the look, so phones are not affected.

## Each screen its own page

Each browser can open on a page of its own (3.101.0). Pick it under **Open this device on**, on
[This screen](pages/menu.md#this-screen). The kitchen tablet can open on the Kitchen, a phone on
Energy and another on Night check, while the rest keep the usual Home page. **Home** in the list of
sections still opens the usual Home page. A wall panel left alone goes back to the chosen page. An icon
on the iPhone's Home Screen keeps its own choice, separate from Safari's.

## Standalone app

The dashboard ships a web-app manifest, so it can be pinned as a proper standalone app rather than a
browser tab.

- **iPhone / iPad** — open Home in Safari, tap Share, then **Add to Home Screen**.
- **Mac (Safari)** — **File → Add to Dock…** (macOS Sonoma and later).
- **Mac / Windows (Chrome or Edge)** — the install icon in the address bar, then **Install**, but
  only on a secure address (`https://`, or `localhost` on the Indigo Mac). Over the usual
  `http://…:8176` address Chrome and Edge do not offer it, see
  [Notifications and install need HTTPS](remote-access.md#notifications-and-install-need-https).
  Safari's Add to Home Screen and Add to Dock work over plain http.

Links inside the standalone app stay inside it — tapping through to room pages, the camera grid and
so on does not bounce out to the browser.
