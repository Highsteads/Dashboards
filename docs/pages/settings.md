---
title: Settings
parent: Every page
nav_order: 23
---

# Settings — `settings.html`

![Settings, in a made-up house: the parts of the page at the left, and Home's six favourites open beside them](../screenshots/settings.png)

Everything the plugin's pages read from configuration, editable in the browser. It is under **System** in the
list of sections. Save writes to `dashboards_config.json` in the plugin's Preferences folder, which from
the first Save is the single source of truth. Before that first Save the top of the page says "Nothing has been saved
here yet", because what you see comes from the plugin's own Configure window and from `IndigoSecrets.py`. The full
description of every key is on the [Configuration](../configuration.md) page. This is the page itself.

From 3.115.0 it shows one part at a time. The list has sixteen parts, each with what it holds beside its name, such
as "3 cameras, 2 on Home", so you can see how things are set without opening anything. On a computer the list stays on
the left and the part you choose is beside it. On a phone the list comes first, and **Settings** above a part leads back
to it. A part for something your house has none of, such as a meter fed by another meter, is not in the list. Each part
has an address of its own, such as `settings.html#cameras`, which you can keep as a bookmark.

In a list of favourites, links or cameras a row says what it is, and pressing it opens it. The buttons in an open row
move it up or down, or remove it. A row that you add and leave empty is not a change.

## Home

**Favourites.** The tiles at the top of Home, in the order that you put them. Each is a device, a scene, a
door to open and close, or a page, and a door also has the scenes that open and close it and its lock if it has
one. A device can show one of its readings instead, with a figure below which it turns amber and one below which
it turns red. A favourite that has no form here, such as a room or a group, is kept as it is, and you can still move it,
change its label or remove it. A kind that this version of the plugin cannot use at all says so in its row, and the
next Save leaves it out.

**Picture at the top.** Which camera is on Home's first screen: the first one marked for Home, one that you name,
or no picture. The choice is used at once.

**Your links.** Links to other pages, such as a router's page or a set of graphs, each with a title, an address
and a line about it if you like. They are on [Every page](menu.md#every-page) under **Your links**. Do not put a
password or a token in an address, because anyone on your network can read the list without a key.

## The house

**Name of the house.** It stands above the list of sections, in the browser's tab and under the icon on a home
screen.

**Rooms.** Which Indigo device folders become rooms, under **Folders that are rooms**, and each room's own settings.
The parts of a room's page (lights, motion, windows, radiators) are worked out from folders and names, and this is
where you correct that. Each room says what has been set for it, as in "2 doors, 1 appliance" or "Nothing set". "Set under All the
settings as text" means that what it has is only there, such as a sensor that always counts for motion. Type a
device's name to add it to a list, and press the cross beside it to take it out. A name goes into the list when you
choose it, press Enter or leave the box. A door that follows a door device, such
as one from the Garage Door plugin, shows only its label here, and saving leaves the rest of it as it was.

**Scenes.** Every action group with a tick to leave it off the [Scenes](scenes.md) page, folder by folder, and a tick
that leaves off a whole folder and whatever is added to it later. Type in the box above them to find one.

**Cameras.** One row per camera: name, address, make, whether its picture is the smaller one or the full one, the
rooms whose pages show it, and whether it is on Home. The box for the video address shows, in grey, the one that the
plugin will use. Type into it only when the camera needs a different one, which **Other** always does. A camera whose
address has not been approved for the shared camera login says so, and how to approve it on the Mac, which ends with
restarting the plugin. A change to a
camera needs the plugin restarted, and the page says so when you save.

## Things

**Must stay on.** The things that nobody should be able to turn off with a stray tap. See
[Must stay on](#must-stay-on) below. Added in 3.110.0.

**What counts as running.** From how many watts a thing is doing something. See
[What counts as running](#what-counts-as-running) below. Added in 3.113.0.

**Meters fed by other meters.** For a plug that gets its power through another plug, so both measure the same
electricity. Choose the fed one and the one that feeds it, and the [Plugs](plugs.md) page then counts it once. Nothing
is marked until you add a row. A loop is refused.

**Heating and sensors.** A tick for any thermostat that does not measure a room's air, such as an
underfloor probe: it keeps its card on the Heating page, under Floor heating or Other thermostats, and is left
out of the house average, coldest and warmest. And the number of hours a window or door sensor may go unheard
before the pages stop counting its last state (25 unless you change it, and 0 switches the check off). Added in
3.74.0.

## Money and people

**What the system cost.** What the solar and battery cost, the date they started working, what the installer's quote
promised a year and for payback, and the most the house may send to the grid if there is a limit. All optional. The
[Money page](money.md) uses them to show how far the system has paid for itself.

**Whose device is this?** The phones, tablets and computers that use the pages, one name to a line.
Each browser then asks once which it is and sends that name with every command, and with what it asks the plugin, for a
server that keeps a record of who sent what. It is a label, not a login. Blank, and nothing is asked or sent. Added in
3.100.0.

**Guests.** The address that makes a device a guest's, with a button that copies it. Open it on the guest's own
device, which can then look and switch nothing. See [Guest](guest.md).

**PIN.** A PIN that is asked for once each time a browser is opened, before any command on the devices listed with it
(and before the Heating page's boost, summer bypass and log buttons when any radiator is listed). It slows
down a shared or family device rather than keeping anyone out. The box hides what you type and is not offered to the
browser's form memory. Leave it blank to keep the PIN there is, or tick **Remove the PIN** to take it away. A new PIN is
in no other box on the page.

## For experts

**All the settings as text.** The whole configuration as the parts above hold it, for anything they do not
cover, with a list of the settings that have no box anywhere. **Fill from the form** writes the text again from the
parts, and **Put into the form** does the reverse. Save writes what the form holds, so press **Put into the form** after a
change here: Save refuses while the text has changes that are not in the form. Text that is not settings, or that the
form cannot show, changes nothing and stays in the box, with what is wrong said under it. If you take
**runsAbove** or **homePicture** out of the text, put it into the form and save, what it held is cleared. What must stay
on is safer than that. Text without **mustStayOn** keeps the list as it was, and only `"mustStayOn": {}` empties it. Before 3.115.0 this was called Raw JSON.

## Saving

The page says at the top whether everything is saved, and how many parts have changed if not. The bar with **Undo
changes** and **Save** is there only when there is something to save. While a save is on its way the button is red. Then
the bar says one of these:

| What you see | What it means |
|---|---|
| "Saved. The pages use it now." | It is done |
| "Saved. The change to the cameras needs the Dashboards plugin restarted." | It is kept, and the cameras follow when the plugin has been restarted |
| "Saved, but the pages could not be updated (...). Restart the Dashboards plugin." | It is kept, and the pages still go by the old settings. The reason is in the brackets |
| "Left out, as the pages could not use it: ..." | The rest is saved. The favourite or link that it names was not |
| "Not saved. ..." | A box holds something that cannot be used, such as a number that is half typed. The page opens on it and the words say what it needs |
| "The house did not answer, so this may not be saved. Press Save again.", or the same of a plugin that is restarting | The answer to the save was lost. Pressing Save again does no harm |
| "The settings are in. This page cannot tell whether the PIN is: ..." | The answer to a save with a new PIN was lost, and you pressed Save again. All the rest is kept. No page is told the PIN, so type it once more if you are not sure |

What you did not touch is saved exactly as it was, and that includes a setting whose name this version does not know. The
one thing that a Save leaves out is a detail that this version does not know inside a camera, a favourite, a link, the
costs or the hours of silence, as a newer or an older version may have written.

### What happens if somebody else saved first

If the settings were saved in another tab or on another device after you opened this page, Save does not write over
them. It says "The settings were changed elsewhere since this page was opened. Yours are still here." and gives you two
buttons. **Look at both** lists the parts that differ, with yours and theirs side by side. **Take the new ones** drops
what you changed here and shows theirs, and it asks first. Make your change again after that.

### Not in Indigo now

A device, scene, lock or folder that the settings name and Indigo no longer has is shown as "Device 123, not in Indigo
now", or with its name where that is known. It is kept until you take it out or choose something else, so nothing is
lost while a plugin is switched off.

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
saved, it asks first. Going to another part of the page loses nothing, so it asks nothing. When the plugin has been updated meanwhile, most pages load themselves again. This one says
"Dashboards has been updated. Reload when you have finished." when you press Save, as it asks the plugin nothing
before that. Alerts, and Night check while its list is open, say the same as soon as they notice.

## What you can do here

Everything on the page is editable, and Save writes it. Changes to the cameras need a plugin restart, the
rest are used at once. A guest's device cannot open it: it says "This page needs the house's own key."

## Worth knowing

- The page shows what is *saved*, not what is running. Reopen it after adding a camera and the new
  camera is in the list, whether or not the plugin has restarted yet.
- A room's own settings are the cure for a device that has gone into the wrong part of the room's page. The words
  under each room's name say whether anything has been set for it, so look there first when a room seems wrong.
- The screenshot above has its token blanked: anything labelled token, key, PIN or password is
  masked on the way to the capture.
