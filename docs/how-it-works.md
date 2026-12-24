---
title: How it works
nav_order: 6
---

# How it works

This page explains, without the technical detail, what goes on between Indigo and the screen in
your hand. The [Technical notes](architecture.md) page has the file names and the detail for anyone
who wants them.

## The pages are ordinary web pages

Each dashboard page is a single web page file that ships inside the plugin. Every time the plugin
starts, it copies them into the public folder of Indigo's own web server, the one that answers on
port 8176, so any browser on your home network can open them. There is no app to install, nothing
to build, and nothing goes to the internet.

A page on its own knows nothing about your house. When it opens, it asks Indigo for your devices,
using the Indigo API key — the long password-like code Indigo gives you for other programs to use —
which the browser keeps once you have paired it. That is why each phone, tablet or computer has to
be paired once, with a setup link from the plugin menu, and why the key itself is never written into
any of the public files. Guest pairing, and automatic pairing if you turn it on, go through the
plugin's own port 8177, which only answers devices on the Indigo Mac's own network, on Tailscale,
or on a network you have added in Configure.

## Keeping up with the house

The plugin keeps a copy of Indigo's device list, and reads a device again when Indigo says that it has
changed (3.110.0). A page asks the plugin for the whole list once. After that it sends one short question every
three seconds, and the reply is the readings that have changed since the last one. So a room page stays current
without pulling the whole house across the network each time. To be safe, the plugin reads every device again
every five minutes, and a page asks for the whole list every fifteen. Where a page needs something Indigo cannot
give it directly, such as the server's own health, the history of a sensor or the plan for the washing machine,
it asks the plugin, which works the answer out on the Indigo Mac and hands it back.

Home and the pages under Energy and Money read the battery and the sun from my SigenEnergyManager plugin, and
they do it through this one, so they work away from home as well. From 3.112.0 a page under Energy, and Octopus sessions, says which figures it needs and
which it has already, and the reply is only what has changed since. Before that the whole of what SigenEnergyManager
knows came every five seconds. In a minute of Energy that was about 340 KB, and it is now about 8 KB, which is felt
on a phone away from home. How often each thing is asked for:

| What | How often |
|---|---|
| The power, the battery's level and the day's figures | Every 5 seconds on Energy, Battery plan, Battery health, Solar and Power flow, and every 30 seconds on Home |
| The battery plan | Every minute on Battery plan, every 5 minutes elsewhere |
| The half hours and the sun by the hour | Every 5 minutes |
| The days | Every half hour on Energy history |
| The Octopus sessions | Every minute on their own page |

A page that is out of sight asks for nothing. The Mac gets the figures from SigenEnergyManager once for all the pages
that are open.

One figure the plugin keeps for itself: the first solar forecast of each day. SigenEnergyManager makes its forecast
again every half hour, so by the afternoon it always agrees with the day so far. The plugin takes the first one soon after
12:45am, with no page open, and [Solar](pages/solar.md) holds the day against it. It is one small file for the one day.

When you go from one page to the next, the first leaves its list in the browser's tab. The next one shows those
readings at once and asks only for what has changed since. It gives the time they were read, or says "Checking"
when that is more than a minute ago.
[Live, or out of date](using.md#live-or-out-of-date) names the pages that do so. Some things are never taken from
that list:

- Doors, windows and locks have no reading in it, so nothing is called shut or locked until the house has said so.
- It holds no password, no key and none of a device's settings, because the plugin leaves those out of every list.
- Night check and the Floor plan do not use it. They wait for the house.

The list is gone when you close the tab. It is not used on another day, with another key or after an update of the
plugin.

Before a page asks the plugin anything, it checks a small file the plugin rewrites every two
seconds while it is running, and marks as stopping when it shuts down. If the plugin is restarting,
the page waits, because a question that reaches the plugin in the middle of a restart can hold up
Indigo's whole web server for about five minutes.

## Rooms come from your folders

The room pages are built from Indigo's device folders. You tick the folders that are rooms on the
Settings page, and the plugin sorts each device in them into lights, sensors, windows, radiators and
so on from what kind of device it is and what it is called. When it guesses wrong, the Settings page
lets you move a device, hide it or put it first, room by room.

## Controls that check the result

When you press a switch it turns red, and it stays red until the device itself shows what you asked for. A device
whose plugin has stopped can accept a command and do nothing at all. So the page goes on asking the device for a
few seconds, and if nothing has changed it puts the switch back and says so in the row: "No confirmation, check it".
It says "Failed" when the house could not do it, and "Not sent" when nothing went to the device.
[Controls, confirmation and the PIN](using.md#controls-confirmation-and-the-pin) has all the words. A door's button
stays red until the door's own sensors show that it has moved.

A page draws itself again as readings come in, and that can put another button under a finger that is on its way.
So a press in the half second after that is not taken, and nothing is sent (3.110.0).

Some garage doors and gates open by a relay that has to be on for a second or two, like a finger on a button. The
page sends the plugin one request, and the plugin turns the relay on, waits, turns it off and makes sure that it
went off (3.110.0). The page used to time this itself, with a request for on and another for off, so a phone that
was locked between the two could leave the relay on. If the relay may still be on, the row says so. If it did not
answer as it should, the row says that the door may not have been pressed. The plugin does this only for a relay
that you have named as a door's in Settings, and never for a lock.

## Cameras

The cameras need two free programs on the Indigo Mac, ffmpeg and go2rtc, which the plugin starts and
looks after. go2rtc talks to each camera, and passes the camera's own video straight on to your
browser without changing it, which is what makes live tiles possible. When the connection is too
slow for video, the pages show still pictures instead, taken every couple of seconds from the same
streams. The pictures sit in a hidden folder whose name only a paired browser is told. The
[Cameras](cameras.md) page explains the rest.

## History

The History page, the Meter page and the past days on the Plugs page all read the SQL Logger's database, which
comes with Indigo and records every change of every device you log. The plugin only ever reads it,
and reads it in small pieces, because that database can be several gigabytes.

## Alerts

The alert rules you set on the Alerts page are kept and watched by the plugin on the Indigo Mac, so
they work with no dashboard open. When a device or variable changes the way a rule says, the plugin
sends the message by Pushover or email. A rule can also raise a browser notification on a device that
has Home, a room page, the Energy page or the Alerts page open, as long as that page was opened
by a secure `https://` address.

## Companion scripts

A few optional Python scripts in the `scripts` folder of the download add things the pages can
show: the night-by-night presence view on the History page, the hourly check of Indigo's log for errors,
and the best time to start the washing machine, which is under Coming up on Home, among others. Copy the ones you want into Indigo's
`Python Scripts` folder, and the plugin runs them for you on its own timer, with nothing to set up in
Indigo. If you also run my Script Ticker plugin, it runs them instead and Dashboards leaves them
alone.

## Your settings

What you change on the Settings page and the Alerts page is kept in one file in the plugin's own
folder in Indigo's Preferences, which is never served to a browser. Passwords and keys stay in the
**Configure** dialog, or in `IndigoSecrets.py` if you use one, where no web page can change them.
