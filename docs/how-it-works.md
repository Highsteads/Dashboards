---
title: How it works
nav_order: 6
---

# How it works

This page says, without the technical detail, what goes on between Indigo and the screen in your hand. The
[Technical notes](architecture.md) page has the detail for anyone who wants it.

## The pages are ordinary web pages

The dashboard pages come with the plugin. Each time the plugin starts, it copies them into the public folder of
Indigo's own web server, on port 8176. Any browser on your home network can open them. There is no app to install and
nothing to build.

A page on its own knows nothing about your house. It asks Indigo for your devices, using your Indigo API key. That is
a long code, like a password, that lets another program read and switch your devices. The browser keeps it once you have
paired it, so each phone, tablet or computer has to be paired once. The usual way is a setup link from the plugin's menu.
The key is not left in the public files, except for up to ten minutes while a setup link is waiting to be used.

Guest devices, and devices that pair themselves if you turn that on, use the plugin's own port 8177. It only answers the
Indigo Mac's own network, Tailscale and any network you have added in Configure.

## Keeping up with the house

A page asks for the whole list of devices when it opens, and after that only for what has changed. So a room page
stays current without fetching the whole house each time. Where a page needs something Indigo cannot give it, such as
the server's health or a sensor's history, the plugin works it out on the Mac and hands it back.

A page that is out of sight asks for nothing. If the plugin is restarting, the page waits.

Home and the pages under Energy and Money read the battery and the sun from my SigenEnergyManager plugin, by way of this
one. So they work away from home as well. The power, the battery's level and the day's figures come every 5 seconds on the
Energy pages and every 30 seconds on Home. The battery plan and history are asked for less often.

The plugin also keeps the first solar forecast of each day, taken soon after 12:45am with no page open.
SigenEnergyManager makes its forecast again every half hour, so by the afternoon it always agrees with the day so far.
[Solar](pages/solar.md) holds the day against that first one.

When you go from one page to another in the same tab, the next page shows the last readings at once and asks for what
has changed. It gives the time they were read, or says "Checking" when they are more than a minute old.
[Live, or out of date](using.md#live-or-out-of-date) says which pages do this. Some things are never shown from the kept
readings:

- Doors, windows and locks, so nothing is called shut or locked until the house has said so.
- Night check and the Floor plan, which wait for the house.

No password, key or device setting is kept with those readings. They go when you close the tab, and are not used on
another day, with another key or after an update of the plugin.

## Rooms come from your folders

The room pages are built from Indigo's device folders. On the Settings page you tick the folders that are rooms. The
plugin then sorts each device into lights, sensors, windows, radiators and so on, from what it is and what it is called.
When it guesses wrong, the Settings page lets you move a device, hide it or put it first, room by room.

## Controls that check the result

When you press a switch it turns red, and it stays red until the device itself shows what you asked for. A device whose
plugin has stopped can accept a command and do nothing at all. So the page watches for a few seconds. If nothing has
changed, it puts the switch back and says "No confirmation, check it" in the row. It says "Failed" when the house could
not do it, and "Not sent" when nothing went to the device.
[Controls, confirmation and the PIN](using.md#controls-confirmation-and-the-pin) has all the words. A door's button
stays red until the door's own sensors show that it has moved.

Pages redraw as readings come in, which can put another button under your finger. So a press in the half second after
that is not taken, and nothing is sent.

Some garage doors and gates open by a relay that has to be on for a second or two, like a finger on a button. The plugin
turns the relay on, waits, turns it off and checks that it went off. So a phone that locks part-way through cannot leave
the relay on. If the relay may still be on, or did not answer as it should, the page says so. The plugin does this only
for a relay that you have named as a door's in Settings, and never for a lock.

## Cameras

The cameras need two free programs on the Indigo Mac, ffmpeg and go2rtc, which the plugin starts and looks after. go2rtc
passes each camera's own video to your browser without changing it, which is what makes live tiles possible. When the
connection is too slow for video, the pages show still pictures instead. The pictures sit in a hidden folder whose name
only a paired browser is told. The [Cameras](cameras.md) page explains the rest.

## History

The History page, the Meter page and the past days on the Plugs page read the database kept by the SQL Logger. That
plugin comes with Indigo and records every change of every device you log. The dashboards only read it, in small pieces,
because it can be several gigabytes.

## Alerts

The plugin keeps and watches the alert rules you set on the Alerts page, so they work with no dashboard open. When a
device or variable changes the way a rule says, the plugin sends the message by Pushover or email. A rule can also put up
a browser notification. That needs Home, a room page, Energy or Alerts open on the device, at an address starting
`https://`.

## Companion scripts

A few optional Python scripts in the `scripts` folder of the download add things the pages can show. Among them are the
night-by-night view of who was in the bedrooms on History, an hourly check of Indigo's log for errors, and the best time
to start the washing machine. The last shows under Coming up on Home.

Copy the ones you want into Indigo's `Python Scripts` folder, and the plugin runs them on its own timer. There is nothing
to set up in Indigo. If you also run my Script Ticker plugin, it runs them instead.

## Your settings

What you change on the Settings page and the Alerts page is kept in the plugin's own folder in Indigo's Preferences,
which is never handed to a browser. Passwords and keys stay in the **Configure** dialog, or in `IndigoSecrets.py` if you
use one, where no web page can change them.
