---
title: Using the dashboards
nav_order: 4
---

# Using the dashboards

## Home, and one way round

Home (`index.html`) is the page to keep open on your phone, laptop or tablet. Its first line says
whether the house is shut and locked. Under it are the temperatures, anything that needs a look, one
camera and your favourites. [Home](pages/hub.md) goes through the page part by part.

From 3.109.0 every page has the same way round:

- **On a Mac**, or in any window at least 1100 pixels wide, a list of sections stands at the left.
  The section you are in is solid blue, its pages are listed under it, and a small blue dot marks the
  one you are on. The name of the house at the top of the list goes back to Home, and Every page at
  its end has everything on one page.
- **On a tablet** the list is a narrow rail at the left, with an icon over each name and Every page
  at its end. The pages of the section are in a row under the title.
- **On a phone** a bar at the foot of the screen has Home, Rooms, Energy, Cameras and More. More
  opens the other sections, then Every page and This screen. The pages of the section are in a row
  under the title.

| Section | Its pages |
|---|---|
| Home | [Home](pages/hub.md), [Night check](pages/nightcheck.md) |
| Rooms | [Every room](pages/menu.md#every-room), [Floor plan](pages/floorplan.md), [Scenes](pages/scenes.md), [Weather](pages/ecowitt.md), [Air](pages/levoit.md) |
| Energy | [Now](pages/energy.md), [Battery plan](pages/plan.md), [Power flow](pages/flow.md), [Plugs](pages/plugs.md), [Mains](pages/mains.md) |
| Money | [Cost](pages/cost.md), [Savings](pages/savings.md) |
| Heating | [Heating](pages/heating.md) |
| Cameras | [Live](pages/cameras.md), [Recordings](pages/recordings.md) |
| What's on | [What's on](pages/active.md) |
| History | [History](pages/timeline.md) |
| System | [Health](pages/system-health.md), [Alerts](pages/alerts.md), [Wi-Fi](pages/wifi.md), [Automation](pages/automation.md), [Settings](pages/settings.md), [This screen](pages/menu.md#this-screen) |

The list holds only what your house has. Money and the first three pages of Energy need
SigenEnergyManager, the plugin for a Sigenergy battery. Air needs the Levoit Purifier plugin,
Recordings needs [setting up](pages/recordings.md), and Cameras needs a camera. A section with no
pages is left out, and the phone's bar gives its place to the next section.

Home has no row of pages on a phone or a tablet, so press the sentence at the top of it for Night
check. A room, a meter, an access point and a radiator each have a page of their own, with a small
link over the title that goes back to the list they came from.

Some names changed in 3.109.0. The Hub is now Home, Active is What's on, Flow is Power flow, Timeline
is History, System is Health, WiFi is Wi-Fi, and the Menu is Every page. The addresses are the same,
so old bookmarks still work.

## Live, or out of date

A page of readings says when the last one came, such as "Live, 6:20pm", beside a green dot. The words
are at the foot of the list on a Mac or a tablet. On a phone they are under the title, and on Home
beside the greeting.

When the readings stop, the dot turns amber, the words become "Last read 6:20pm", and a strip across
the top of the page says "Out of date. Last reading 6:20pm." If the house gives no answer at all, the
strip says "Can't reach the house. Last reading 6:20pm." Both go when a new reading arrives.
"Checking" means that you have just come back to the page and it is waiting for its first new
reading.

How long a page waits before it says so depends on how often it asks. A room, What's on, Heating,
Weather, Air and Wi-Fi wait fifteen seconds. Home, Energy, Power flow and Cameras wait half a minute.
Pages that ask less often, such as Cost and Plugs, wait longer. The check has a timer of its own,
because a page that has stopped asking cannot be trusted to notice that it has.

Every page, Every room, This screen, Scenes and Settings show no readings, so they have no such words.

## The two looks

The plain look is new in 3.109.0: cards with one thin line round them, on a plain background, and one
blue. **Glass** has the same layout, with see-through cards over a soft coloured background. Choose
between them on [This screen](pages/menu.md#this-screen), where the plain look is called **Current**.
Each browser keeps its own choice, so a phone and a wall tablet can differ. Both looks follow the
device's own light or dark setting. With Reduce Transparency set on the device, Glass has solid cards
in a browser that passes the setting on, as Chrome does. Safari does not, so on an iPhone set to it
choose **Current**.

### What the colours mean

A colour means the same thing on every page, in both looks:

| Colour | What it means |
|---|---|
| Solid blue | Chosen, or switched on |
| Pale blue | A tile or a card for something that is on or running |
| Solid red | A press on its way to the device, and on Home a door that is moving. No other button or tile is solid red |
| Pale red, or red words | Something is open, unlocked or has a fault |
| Amber | Have a look when you can |
| Green | All is well. It is a word or a dot, and never means "on" |

Energy has five colours of its own: amber for the sun, green for the battery, red for what you buy,
blue for what you sell and purple for what the house uses. A temperature in a room, on the floor plan
or on Heating is blue under 16°, plain from 16° to 21°, amber from 21° to 24° and red from 24°.

## Things that move

**The power flow.** On the Energy page the sun, the battery, the house and the grid stand round the
inverter, and dots run along the lines between them, the way the energy is going. When the battery
turns from charging to running the house, the dots slow, stop and turn round. The figures are read
every five seconds, and the ring round the battery moves to its new level. The
[Power flow](pages/flow.md) page draws the same thing the way the Sigenergy app does.

**A press on its way.** A door's tile turns solid red, says "Opening…" and counts the seconds, until
the door's own sensors say that it has moved. Then the tile says Open or Closed. It turns pale red if
the press failed, and amber if nothing confirmed it either way, which means go and look. A tap on
that note puts it away and sends nothing. The tile is reporting the door, not the fact that Indigo
accepted the request. With the Garage Door plugin the
tile reads **Opening…** or **Closing…** as soon as the door starts to move, even on a page you opened
part-way through.

**Cameras.** The Cameras page and Home play live video wherever the connection is fast enough to
carry it, which the pages time for themselves. On a slower connection they show still pictures, each
fading into the next. A room page shows stills, and pressing one opens that camera on the Cameras
page. Through the Indigo reflector nothing is live, the stills come less often, and they stop after
ten minutes with no touch until you tap, because Indigo's own servers carry every one of them.

**Charts.** The energy, cost and history charts take in new figures where they stand. The page does
not load again, so text stays selected and anything you have opened stays open.

**All of it stops if you ask it to.** Turn on Reduce Motion in the device's own settings and the
dots, the fades and the sweeps all go, while everything keeps working.

## What opens what

**These open a page of their own:**

| On this page | Press this | It opens |
|---|---|---|
| Home | the sentence at the top | Night check |
| Home | a room | that room, end to end |
| Home | the picture at the top, or a camera | Cameras, with that camera large |
| Home | the Battery card, or the car charger | Energy |
| Home | the Better off today card | Cost |
| Home | the Weather card | Weather |
| Every room, Floor plan | a room | that room |
| Heating | a radiator | its own page, with its history |
| Room | a camera | Cameras, with that camera large |
| Mains | a meter | that meter's own page: its live reading, its rank against every other meter, its seven-day offset and its history |
| Wi-Fi | an access point | its own page: the state of each radio and every device on it |
| Energy | Full breakdown | Cost |
| History | a name on the day | that device's chart |

**These open in place:**

| On this page | Press this | It opens |
|---|---|---|
| Home | "2 things to look at" | the list of them, most with a link to the page that has the detail |
| Room | More colours on a lamp | the full colour picker |
| Room | the small *i* on a device | what Indigo knows about it |
| Weather | the small *i* on a sensor | what Indigo knows about it |
| Cameras | a camera | it moves to the large place at the top, live if the connection allows |
| Cameras | Selected camera, or All cameras | one camera large, or all of them alike |
| Cameras | the icons on a picture | that camera over the full screen, a copy of the picture, its recordings |
| Cameras | Details | addresses and connection figures |
| Meter, Health, Settings | a fold | the detail underneath, which stays open while you are on the page |

A favourite on Home opens nothing. It acts as soon as you press it, unless it is a link to a page or a
room, which has an arrow on it.

On a meter's own page, a meter that is not answering is not placed on the scale of every meter in the
house, because a reading that has stopped cannot be set among live ones.

## Controls, confirmation and the PIN

Indigo accepting a command does not prove that anything happened. A device that is switched off in
Indigo, or whose plugin has stopped, swallows a command without an error, and the page would otherwise
show a lamp as on for ever while nothing had changed. So a switch turns red while its command is on its
way, and a few seconds later the page checks with the device. If the device disagrees the switch goes
back, and a note on its card says that there was no confirmation. When the command could not be sent the
note says why, a key that the house refuses among the reasons. A tap on the note puts it away, and
the switch beside it can be pressed again at once. A door, or a scene that has been told which devices to
watch, stays red until those devices show that it has happened.

Devices on the **PIN list** (Settings → Security) ask for the control PIN once per session before
any command. It stops a stray press on a shared tablet. It is not a lock.

A **guest-paired** browser is shown the pages that work without the API key: Home, the rooms, the
weather, the air, the energy now, the heating, the live cameras, what's on, the alerts and the
Wi-Fi. It can control nothing, and as it holds no key that is not a matter of the interface
politely hiding buttons. It can still read every device's state and watch the cameras live, so
treat a guest link as a view of the house, see [Guest devices](remote-access.md#guest-devices).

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

The page says which channels are ready ("Pushover: ready", "plugin not running", "no user key"),
has a **Send test** button that reports each channel's result, and lists the plugin's recent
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
