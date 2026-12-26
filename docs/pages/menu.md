---
title: Every page and This screen
parent: Every page
nav_order: 2
---

# Every page and This screen

![Every page, in my own house: each section of the list with its pages and what each one is for](../screenshots/menu.png)

The [list of sections](../using.md#home-and-one-way-round) is on every page. This page gives three fuller views:
**Every page**, **Every room** and **This screen**.

Every page and This screen read nothing from the house, so they open quickly anywhere. Every room is live, so it
needs a paired browser or a guest's.

## Every page

Each section of the list with its pages, and a line saying what each is for. On a phone it is under **More**. On
a Mac or tablet it is the last entry of the list at the left. Pages your house has nothing for are left out.

**Find**, at the top of the page on a phone and in the list on anything wider, looks for a page, room, thing,
scene or setting by name. It never switches anything. See [Find](../using.md#find).

**Your links** come last, if you added some on [Settings](settings.md). They go to pages outside the dashboards,
such as your router's page, and open in a new tab.

## Every room

![Every room, in my own house: fifteen tiles, each with the room's temperature and what is on in it](../screenshots/rooms.png)

Under **Rooms** in the list: every room at once, live, as tiles like Home's.

At the top is one sentence, such as "The Hall light is on, and everything is shut." The garden, drive and other
places outside do not count as rooms with lights on. "Only the outside lights are on, and everything is shut."
means nothing else is lit. Water found comes first. The line underneath gives the house's average temperature,
the coldest and warmest room, and how many radiators are heating.

Each tile has the room's name, temperature, what is on, what is open and whether somebody is there:

- "Occupied" means a presence sensor sees somebody. "Movement" means only a motion sensor or camera does.
- "Quiet since 7:12am" says when somebody was last seen there.
- A grey temperature was read at the radiator and not in the room.
- A **pale red tile** needs you. It means water, a device in error, an unlocked door, or an open window or door
  that [Night check](nightcheck.md) counts. It also means an appliance needing a look, or a
  [must stay on](settings.md#must-stay-on) thing that is off or not answering.
- An open door that does not count is only mentioned: "Inside door open".

Tap a tile for the room's own page. The Living Room comes first and the rest from A to Z. A folder with nothing
to show comes last with its number of devices. The rooms are the folders chosen on Settings.

If the house has not answered within three seconds, the rooms show by name with "Checking", and still open. If
the readings stop for half a minute, the sentence is withdrawn and the heading says when the tiles were read.

A guest's device sees the rooms, but not which doors count, so the sentence leaves the doors out.

## This screen

![This screen, in my own house: the look, the size of the text, the wall panel, the page this device opens on, and the version](../screenshots/screen.png)

Choices for one device: a phone, a wall tablet or a laptop. Each browser keeps its own, and nothing here changes
other screens. It is the last page under **System**, and under **More** on a phone.

**Look.** **Plain** has solid cards and **Glass** has see-through cards, with the same layout. See
[The two looks](../using.md#the-two-looks).

**Text size.** The usual size, a little larger, larger or largest, for every page on this browser. With nothing
chosen, an iPhone or iPad follows its own text setting, and anything else its browser's. **The usual size**
brings the pages back if your phone is set to larger text. See
[The size of the text](../using.md#the-size-of-the-text).

**Wall panel.** For a tablet on a wall. When on, it asks the browser to keep the screen awake, and goes back to
Home after 2, 5, 10, 15 or 30 minutes untouched, or never. Between the night hours you choose, an idle screen
shows a dim clock that moves a little, and a touch brings the page back. It does not leave a page while you are
in the middle of a change.

A browser can only keep the screen awake on an `https://` address (see
[Notifications and install need HTTPS](../remote-access.md#notifications-and-install-need-https)). On a plain
`http://` address, set the tablet never to sleep.

**Open this device on.** The page this browser shows when the dashboards are opened: any page or room, or **The
usual Home page**. It applies to a new tab or window, the iPhone Home Screen icon and notifications. **Home** in
the list still opens the usual Home page. A wall panel left alone goes back to your choice. An iPhone Home
Screen icon keeps its own choice, apart from Safari's.

**Pictures instead of live video.** Home and Cameras show still pictures, which use far less data. It is here
only if you have a camera and the browser can play live video.

**Whose device is this?** The name this browser goes by, with a button to change it. It is here only where
[Settings](settings.md) lists some names. A new browser asks once. **Not now** asks again in a week. **None of
these** does not ask again. A wall panel is not asked, so set its name here.

**Sign-in.** **Reset connection** asks first, then forgets the server address and the key in this browser. You
may need a new setup link or the key to get back in. On a guest's device it forgets the guest pass, and the
device shows nothing until it is given the guest link again.

**Dashboards version.** The version this browser is running.

## Worth knowing

- Every page is the only page that shows your own links.
- If the room a screen opens on is renamed, or a page is no longer offered, the choice stays in the list and
  says so.
