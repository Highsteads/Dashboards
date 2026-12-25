---
title: Settings
parent: Every page
nav_order: 23
---

# Settings — `settings.html`

![The Settings page as it was before 3.109.0](../screenshots/settings.png)

*The picture shows the layout before 3.109.0.*

Everything the plugin's pages read from configuration, editable in the browser. It is under **System** in the
list of sections. Save writes to `dashboards_config.json` in the plugin's Preferences folder, which from
the first Save is the single source of truth. Before that first Save a line at the top says that what you see
comes from the plugin's own Configure window and from `IndigoSecrets.py`. The full description of every key is
on the [Configuration](../configuration.md) page. This is the page itself.

## Down the page

**Favourites.** The tiles at the top of Home, in the order that you put them. Each row is a device, a scene, a
door to open and close, or a page, and a door also has the scenes that open and close it and its lock if it has
one. A device can show one of its readings instead, with a figure below which it turns amber and one below which
it turns red. A favourite whose device no longer exists is named, as in "Device 123 (not found)", and kept until
you choose something else. A kind of favourite that this page does not know goes through a save untouched rather
than being dropped.

**Your links.** Links to other pages, such as a router's page or a set of graphs, each with a title, an address
and a line about it if you like. They are on [Every page](menu.md#every-page) under **Your links**. Do not put a
password or a token in an address, because anyone on your network can read the list without a key.

**Cameras.** One row per camera: name, address, make, whether its picture is the smaller one or the full one, the
rooms whose pages show it, and whether it is on Home. The box under the make shows the address the plugin will
use, in grey. Type into it only when the camera needs a different one, which **Other** always does. **Picture at
the top of Home** chooses which camera is on the first screen: the first one marked for Home, one that you name,
or no picture. That choice is used at once. Any other change to a camera needs the plugin restarted, and the
page says so when you save.

**Rooms.** The name of the house, which stands above the list of sections, in the browser's tab and under the
icon on a home screen. Then which Indigo device folders become rooms, and each room's own settings. The parts of a
room's page — lights, motion, windows, radiators — are worked out from folders and names, and this is where you
correct that. Each room shows what has been set for it, as in "2 doors, 1 appliance" or "Nothing set", and typing
in a field searches the device list. A door that follows a door device, such as one from the
Garage Door plugin, shows only its label here, and saving leaves the rest of it as it was.

**Scenes.** Every action group with a tick to hide it from the [Scenes](scenes.md) page, and a per-folder tick
that hides the whole folder. The page says at its foot how many are hidden.

**Heating and sensors.** A tick for any thermostat that does not measure a room's air, such as an
underfloor probe: it keeps its card on the Heating page, under Floor heating or Other thermostats, and is left
out of the house average, coldest and warmest. And the number of hours a window or door sensor may go unheard
before the pages stop counting its last state (25 unless you change it, and 0 switches the check off). Added in
3.74.0.

**Meters fed by other meters.** For a plug that gets its power through another plug, so both measure the same electricity. Choose the fed one and the one that feeds it, and the [Plugs](plugs.md) page then counts it once. Nothing is marked until you add a row. A loop is refused.

**Must stay on.** The things that nobody should be able to turn off with a stray tap. See
[Must stay on](#must-stay-on) below. Added in 3.110.0.

**What counts as running.** From how many watts a thing is doing something. See
[What counts as running](#what-counts-as-running) below. Added in 3.113.0.

**Whose device is this?** The phones, tablets and computers that use the pages, one name to a line.
Each browser then asks once which it is and sends that name with every command, and with what it asks the plugin, for a server that keeps
a record of who sent what. It is a label, not a login. Blank, and nothing is asked or sent. Added in 3.100.0.

**Money.** What the solar and battery cost, the date they started working, and what the installer's quote promised a year and for payback, and the most the house may send to the grid if there is a limit. All optional. The [Money page](money.md) uses them to show how far the system has paid for itself.

**Security.** The guest address (open it on the guest's own device), the guest token shown for
reference, and the control PIN — asked once each time a browser is opened, before any command on the listed
devices (and before the Heating page's boost, summer bypass and log buttons when any radiator is listed). It slows
down a shared or family device rather than keeping anyone out. The PIN field hides what
you type and is not offered to the browser's form memory. Leave it blank to keep the current PIN, or
tick *Remove the PIN* to take it away. Below it, the devices that ask for the PIN.

**Raw JSON.** The whole configuration as the boxes above hold it, with *From form* to fill
it again from them and *Apply to form* to do the reverse. It is for anything the boxes do not
cover. Save writes what the boxes hold, so press *Apply to form* after editing here: from 3.73.4
Save refuses while this box holds changes that have not been applied, where it used to drop them. Text that is
not settings changes nothing and stays in the box.

**Reload** and **Save** are always in reach along the bottom of the page. While a save is on its way the button is
red. Then the line beside it says "Saved. The pages use it now.", or that a change to the cameras needs the plugin
restarted, or why it was not saved.

## Must stay on

A freezer, a server or a router should not be one stray tap from off. What is ticked here has no switch in the pages'
lists (3.110.0).

The plugin ticks what it can tell by itself: a fridge or freezer, the server, network storage and network gear by the
words in their names, and a meter that has no switch. It never ticks a light by itself, nor a meter that measures a
whole circuit or feeds other meters. Untick one and it gets its switch back, and stays unticked. Tick anything else
that must not go off, such as medical equipment. The ticked ones and those that the plugin knows by itself come first,
and every other plug and switch is in the fold under them. A lock is not offered, as the lists never give one a
switch.

Only what you choose yourself is saved. The rest is worked out from the devices as they are now, so a plug that you add
for a new freezer is ticked without you.

A tick changes this on the other pages:

- Its row says "Must stay on" and has no switch. If it is off, the row says so in red.
- On [What's on](active.md) it stands under Must stay on. When it is off it is at the top, under Should be on, with a
  button that turns it on.
- No button for several things in those lists turns it off, such as **All off** in a room or the one for the lights on
  [Night check](nightcheck.md).
- When it does not answer, that is a fault, and never "Normal when the machine is off". Its row in a room and on
  What's on is red. [Health](system-health.md) counts it as not answering too.

A favourite on Home still switches it, by itself or as one of a group, and so does a scene, because you made those
yourself.

## What counts as running

A plug that is on is not always doing something. A boiler draws six watts while it waits, and a television ten. Say
here from how many watts a thing counts as running, from 1 to 3000 (3.113.0). **Add one** gives a row with the thing and
its watts, and **Remove** takes one away.

Without a row, Home counts a television as in use from 20 watts and anything else from 10, and What's on counts anything
from one watt. With one, both go by your figure:

- On [What's on](active.md) a thing below it stands under **On, not running**, and its row in a room says "On, not
  running, 6 W".
- On [Home](hub.md) a thing below it is not in the words about what is on, and a favourite is not said to be in use.
- [Its own page](meter.md) says "It is doing something above about 20 W."

It changes words and nothing else: nothing is switched by it, and what a thing uses is added up as before. What must stay
on, and a fridge or a freezer, are not touched by it.

## Where the data comes from

`getDashboardsConfig` returns the effective configuration plus a device index for the pickers,
`saveDashboardsConfig` validates, writes the file and applies it live. The pickers also read
`/v2/api` for device names.

## Refresh

None. It loads once, and nothing changes until you press Save. If you leave the page with changes that are not
saved, it asks first. When the plugin has been updated meanwhile, most pages load themselves again. This one says
"Dashboards has been updated. Reload when you have finished." when you press Save, as it asks the plugin nothing
before that. Alerts, and Night check while its list is open, say the same as soon as they notice.

## What you can do here

Everything on the page is editable, and Save writes it. Changes to the cameras need a plugin restart, the
rest are used at once. Save checks that the plugin is running first, since this is the page most likely to be
opened right after a restart. If no answer comes back, the page says that the change may not be saved, and to press
Save again.

## Worth knowing

- If the settings were saved somewhere else after you opened this page (another tab, another
  device), Save refuses and says so, where it used to write your older copy over the newer one.
  Press Reload, then make your change again (3.74.0).
- The page shows what is *saved*, not what is running. Reopen it after adding a camera and the new
  camera is in the list, whether or not the plugin has restarted yet.
- A room's own settings are the cure for a device that has gone into the wrong part of the room's page. The words
  beside each room's name say whether anything has been set for it, so look there first when a room seems wrong.
- The screenshot above has its token blanked: anything labelled token, key, PIN or password is
  masked on the way to the capture.
