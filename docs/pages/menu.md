---
title: Every page and This screen
parent: Every page
nav_order: 2
---

# Every page and This screen — `menu.html`

![Every page, in a made-up house: each section of the list with its pages and what each one is for](../screenshots/menu.png)

Before 3.109.0 this was the Menu. The [list of sections](../using.md#home-and-one-way-round) now does that
job on every page, and this file holds three pages:

```
menu.html             Every page
menu.html?g=rooms     Every room
menu.html#screen      This screen
```

Every page and This screen read nothing from the house, which is deliberate, because each then costs one
small request whether you are at home or on 5G. Every room is live, so it needs a browser that is paired, or
a guest's. The old `?g=house` and `?g=tools` addresses open Every page.

## Every page

Each section of the list with its pages, and a line that says what each page is for. On a phone it is
under **More**. On a Mac or a tablet it is the last entry of the list at the left. Pages that your
house has nothing for are left out, as they are in the list.

**Find**, at the head of the page on a phone and in the list at the left on anything wider, looks for a page, a room, a thing,
a scene or a setting by its name (3.115.0). It never switches anything. See [Find](../using.md#find).

**Your links** come last, if you have added some under Your links on the [Settings](settings.md) page.
They are links to pages outside the dashboards, such as a router's page or a set of graphs, and each
opens in a new tab.

## Every room

![Every room, in a made-up house: ten tiles, each with the room's temperature and what is on in it](../screenshots/rooms.png)

Under **Rooms** in the list: every room at once, live, in the tiles that Home has (3.110.0). At the top is
one sentence, worked out from the readings: which rooms have lights on, and the doors and windows in the
words that Home uses, such as "The Hall light is on, and everything is shut." The garden, the drive and other
places outside are not counted among the rooms with lights on. When nothing else is lit it says "Only the
outside lights are on, and everything is shut." When something is, the line under it says how many are on
outside. Water found comes before all of that. The line under it says
how warm the house is on average, with the coldest and the warmest room, and how many radiators are heating.

Each tile has the room's name, its temperature, what is on, what is open and whether somebody is there. It
says "Occupied" where a presence sensor sees somebody, and "Movement" where only a motion sensor or a camera
does. The last line says when somebody was last seen there: "Quiet since 7:12am". A room is pale red, with red
words, when water is found, when a device in it is in error, when a door is unlocked, when a window or a door
that [Night check](nightcheck.md) counts is open, when an appliance needs a look, or when a thing that
[must stay on](settings.md#must-stay-on) is off. It is red as well when such a window or door, a lock, a
radiator, a fridge, a freezer or a thing that must stay on does not answer. An open door that does not count is
only mentioned, "Inside door open", and so is a lamp, a plug or a sensor that is just out of reach. A grey
temperature was read at the radiator and not in the room, as on Home. Tap a tile for the room's own page.

The Living Room comes first and the rest from A to Z. A folder with nothing in it that Home would show
comes last with the number of its devices, so that it can still be opened. The rooms are the folders that
you have chosen on the Settings page, so a room added there appears by itself. The other pages of the
section are in the list at the left on a Mac, and above the sentence on a tablet or a phone.

If the house has not answered within three seconds, the rooms stand there by name, with "Checking" under
them, and each still opens its page. If the list of rooms cannot be read, or the house does not answer at
all, the page says so and tries again by itself. When the readings stop for half a minute, the sentence is
withdrawn and the heading says when the tiles were read.

A guest's device sees the rooms. It is not told which doors count, so the sentence leaves the doors out, and
it is not given the record of the day, so a quiet room says "Quiet" without the time.

## This screen

![This screen, in a made-up house: the look, the size of the text, the wall panel, the page this device opens on, and the version](../screenshots/screen.png)

The choices that belong to one device: a phone, a tablet on the wall, a laptop. Each browser keeps its
own, and nothing here changes any other screen, as the line at the top says. It is the last page under **System** in the list, and
under **More** on a phone.

**Look.** **Plain** has solid cards and **Glass** has see-through cards. Both have the
same layout. See [The two looks](../using.md#the-two-looks).

**Text size.** The usual size, a little larger, larger or largest, for every page on this browser
(3.115.0), Setup and Guest among them. With nothing chosen, an iPhone or an iPad goes by its own text setting, and anything else by its browser's. If your phone is
set to larger text and you would sooner have the pages as they were, choose **The usual size**. See
[The size of the text](../using.md#the-size-of-the-text).

**Wall panel.** For a tablet fixed to a wall (3.78.0). When it is on, the dashboards ask the
browser to keep the screen awake and go back to Home after 2, 5, 10, 15 or 30 minutes with no touch, or
never. Between the night hours that you choose, an idle screen shows a dim clock, which moves a little each
minute so that it does not mark the screen, and a touch brings the page back. Home itself goes back to the
top when idle, and loads again after six hours so that it picks up an update. Settings, Setup and Alerts
are never left in the middle of a change, and nor is a page with a box being typed in. Find is not such a box:
left open, it is closed, and so is any other window on the page, before the clock comes up or the panel goes back
(3.115.0). The clock and its night hours go by the time at the house.

A browser can keep the screen awake only on an `https://` address (see
[Notifications and install need HTTPS](../remote-access.md#notifications-and-install-need-https)). Over
plain `http://` the line under the switch says so, and the tablet's own setting to never sleep does the
same job.

**Open this device on.** The page that this browser shows when the dashboards are opened (3.101.0): any
page in the list, or a room. It is used when the dashboards are opened in a new tab or window, from the
icon on the iPhone's Home Screen, or from a notification. **Home** in the list still opens the usual Home
page. So does any page of the dashboards that leads back to Home, a tab that has already shown the
dashboards, and an address ending `index.html?hub=1`. A wall panel left alone goes back to the chosen page,
even from the usual Home page, and treats it as its Home: it goes back to the top of it and loads it again
after six hours. Each page of History can be chosen but Trips: Day, Nights, Chart and Diary (3.114.0).
A page that has since become part of another has the name of that one: Cost is now Money.
Leave it on **The usual Home page** for no change. An icon on the iPhone's Home Screen
keeps its own choice, separate from Safari's.

**Pictures instead of live video.** When this is on, Home and Cameras show still pictures,
which use far less data. It is the same choice as the one under the pictures on Home, and it is here only
if you have a camera and the browser can play live video.

**Whose device is this?** The name that this browser goes by, with a button to change it (3.100.0). It is
here only where the Settings page lists some names. A browser that has not been told asks by itself the
first time. **Not now** asks again in a week, and **None of these** does not ask again. A browser in
wall-panel mode is not asked, so set its name here. Safari and a page on the iPhone's Home Screen keep
separate memories, so each asks once.

**Sign-in.** **Reset connection** signs this browser out, after asking you: it forgets the server address and
the key. To get back in it may need a new setup link, or the key. On a guest's device it forgets the guest pass
(3.115.0), and the question says so. The device then shows nothing of the house until it is given the guest link again.

**Dashboards version.** The version that this browser is running, which is the fastest way to tell whether
a wall tablet is still on an old one after an upgrade.

## Where the numbers come from

The sections are a fixed table that every page shares. The rooms come from `rooms.json`, the same file
every other room-aware page reads, and their readings from Indigo's list of devices. When somebody last
moved in a room comes from the record that [History](timeline.md) draws, today's and, where that leaves a
room without a time, yesterday's. Once the page is open it also goes by what it sees itself.

## Refresh

Every room asks every 3 seconds, and the record of the day once. Every page and This screen never ask: they
have no live data.

## Worth knowing

- Every page is the only page that shows your own links.
- If the room that a screen opens on is renamed, or a page is no longer offered in your house, the choice
  stays in the list and says so. It is not changed for you.
