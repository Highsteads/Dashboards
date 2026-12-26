---
title: Settings
parent: Every page
nav_order: 23
---

# Settings

![Settings, in my own house: the parts of the page at the left, and Home's favourites open beside them](../screenshots/settings.png)

The choices the pages use, changed in the browser. It is under **System**. A guest cannot open it ("This page needs
the house's own key.").

## What it needs

A paired browser. Until you first press **Save**, the top says "Nothing has been saved here yet", and what you see
comes from Configure and `IndigoSecrets.py`. After that, what you save here is what counts. Every setting is described
on [Configuration](../configuration.md).

## Finding your way

The list has sixteen parts, each with a line on how it is set, such as "3 cameras, 2 on Home". On a computer the list
is on the left and the chosen part beside it. On a phone the list comes first, and **Settings** above a part goes back.
A part for something you do not have is not listed. You can bookmark a part.

In favourites, links and cameras, press a row to open it, move it up or down or remove it.

## Home

**Favourites.** The tiles at the top of Home, in your order: a device, a scene, a door to open and close, or a page. A
door can also have its open and close scenes and its lock. A device can show one reading, with a figure below which it
is amber and one below which it is red. **A favourite acts at one press on Home.**

**Picture at the top.** The first camera marked for Home, one you name, or none.

**Your links.** Links to other pages, such as your router's. They appear on [Every page](menu.md#every-page). Never
put a password in an address, as anyone on your network can read the list.

## The house

**Name of the house.** Shown above the list of pages, in the browser tab and under the home screen icon.

**Rooms.** Tick the Indigo device folders that are rooms, under **Folders that are rooms**. Each room's parts (lights,
motion, windows, radiators) are worked out from folders and names, and you correct them here. Type a device name to add
it, press its cross to remove it. This is the cure when a device sits in the wrong part of a room's page.

**Scenes.** Tick a scene, or a whole folder, to hide it from [Scenes](scenes.md).

**Cameras.** A row each: name, address, make, small or full picture, rooms, and whether it is on Home. Type a video
address only if the camera needs a different one (**Other** always does). A camera that has not been approved for the
shared login says how to approve it: press Save in Configure on the Mac and restart the plugin. Any camera change needs
the plugin restarted.

## Things

**Must stay on.** Things nobody should turn off by a stray tap. See [below](#must-stay-on).

**What counts as running.** How many watts mean something is at work. See [below](#what-counts-as-running).

**Meters fed by other meters.** For a plug powered through another plug. Choose both, and [Plugs](plugs.md) counts the
electricity once. A loop is refused.

**Heating and sensors.** Tick a thermostat that does not measure a room's air, such as a floor probe. It moves to Floor
heating or Other thermostats on Heating and leaves the averages. Also set how many hours a window or door sensor may be
silent before its last state stops counting (25, and 0 switches the check off).

## Money and people

**What the system cost.** Cost, start date, the installer's promised yearly saving and payback, and any limit on sending
to the grid. All optional. [Money](money.md) uses them.

**Whose device is this?** The phones, tablets and computers that use the pages, one name to a line. Each browser asks
once which it is and sends the name with each command. It is a label, not a login.

**Guests.** The address that makes a device a guest, with a copy button. Keep it to yourself: it works for anybody on your network until
you rotate it. A guest can look and switch nothing. See
[Guest](guest.md).

**PIN.** It is
asked once, until the tab is closed, before a command on the devices listed (and before the heating boost,
bypass and log buttons if any radiator is listed). A scene or a door button that works a listed device
asks too, unless the scene does it from inside a script. It stops stray presses on a shared tablet, but is not a real lock.
Leave the box blank to keep the PIN, or tick **Remove the PIN**.

## For experts

**All the settings as text.** The whole configuration as text, including settings with no box. **Fill from the form**
writes the text from the boxes, and **Put into the form** does the reverse. Save writes what the form holds, so press
**Put into the form** after changing text. Text that cannot be used changes nothing, and it says what is wrong. Removing
**runsAbove** or **homePicture** and saving clears them. Leaving out **mustStayOn** keeps the list, and only
`"mustStayOn": {}` empties it.

## Saving

The top says whether all is saved, and how many parts have changed. **Undo changes** and **Save** appear only when there
is something to save. The button is red while saving.

| What you see | What it means |
|---|---|
| "Saved. The pages use it now." | Done |
| "Saved. The change to the cameras needs the Dashboards plugin restarted." | Kept. Restart the plugin |
| "Saved, but the pages could not be updated (...). Restart the Dashboards plugin." | Kept, but pages use the old settings |
| "Left out, as the pages could not use it: ..." | The rest is saved, but not the named favourite or link |
| "Not saved. ..." | A box holds something unusable. The page opens on it |
| "The house did not answer, so this may not be saved. Press Save again." | Press Save again. It does no harm |
| "The settings are in. This page cannot tell whether the PIN is: ..." | A lost reply when you set a PIN. Type it again if unsure |

What you did not touch is saved as it was. A detail that this version does not know, inside a camera, favourite, link,
costs or quiet hours, is left out.

### What happens if somebody else saved first

If the settings were saved elsewhere since you opened the page, Save does not overwrite them: "The settings were changed
elsewhere since this page was opened. Yours are still here." **Look at both** shows your and their versions side by
side. **Take the new ones** drops yours, after asking.

### Not in Indigo now

Something the settings name that Indigo no longer has shows as "Device 123, not in Indigo now". It is kept until you
remove or replace it.

## Must stay on

Ticked things have no switch in the pages' lists. The plugin ticks what it can tell: a fridge or freezer, the server,
network storage and network gear by name, and a meter with no switch. It never ticks a light. Untick one to get its
switch back. Tick anything else that must not go off, such as medical equipment. Only your own choices are saved, so a
new freezer plug is ticked for you. Locks are not offered, as the lists never give them a switch.

A tick means:

- Its row says "Must stay on", with no switch, and red if it is off.
- On [What's on](active.md) it is under Must stay on, or under Should be on with a button that turns it on.
- No button for several things, such as **All off** in a room or the lights button on [Night check](nightcheck.md),
  turns it off.
- If it does not answer, that is a fault, and [Health](system-health.md) counts it.

**A favourite on Home or a scene still switches it**, because you made those yourself.

## What counts as running

A boiler draws six watts while waiting, and a television ten. Press **Add one** to set, for a thing, the watts from 1 to
3000 at which it counts as running. **Remove** takes it away. Without a row, Home counts a television as running from 20 watts and
anything else from 10, and What's on counts from one watt. With a row, both use your figure. It changes words only:
nothing is switched, and what it uses is added up as before. It does not affect Must stay on, a fridge or a freezer.

## Worth knowing

- The page shows what is saved, not what is running. Reopen it to see changes made elsewhere.
- Leaving with unsaved changes asks first. After an update, it asks you to reload when you press Save.
