---
title: Every page and This screen
parent: Every page
nav_order: 2
---

# Every page and This screen — `menu.html`

![The Menu page as it was before 3.109.0](../screenshots/menu.png)

*The picture shows the layout before 3.109.0.*

Before 3.109.0 this was the Menu. The [list of sections](../using.md#home-and-one-way-round) now does that
job on every page, and this file holds three pages:

```
menu.html             Every page
menu.html?g=rooms     Every room
menu.html#screen      This screen
```

None of them uses the API key or reads a device, which is deliberate, because each then costs one small
request whether you are at home or on 5G. The old `?g=house` and `?g=tools` addresses open Every page.

## Every page

Each section of the list with its pages, and a line that says what each page is for. On a phone it is
under **More**. On a Mac or a tablet it is the last entry of the list at the left. Pages that your
house has nothing for are left out, as they are in the list.

**Your links** come last, if you have added some under Your links on the [Settings](settings.md) page.
They are links to pages outside the dashboards, such as a router's page or a set of graphs, and each
opens in a new tab.

## Every room

Under **Rooms** in the list. The first line opens the [Floor plan](floorplan.md). Then come the rooms, the Living
Room first and the rest from A to Z. Each room has a line
that says what is in it, such as "5 lights · motion · 2 windows". The list comes from the folders that you
have chosen as rooms on the Settings page, so a room added there appears by itself. If the list does not
arrive the page says so and offers **Try again**.

## This screen

The choices that belong to one device: a phone, a tablet on the wall, a laptop. Each browser keeps its
own, and nothing here changes any other screen. It is the last page under **System** in the list, and
under **More** on a phone.

**Look on this device.** **Current** is the plain look and **Glass** has see-through cards. Both have the
same layout. See [The two looks](../using.md#the-two-looks).

**Wall panel on this device.** For a tablet fixed to a wall (3.78.0). When it is on, the dashboards ask the
browser to keep the screen awake and go back to Home after 2, 5, 10, 15 or 30 minutes with no touch, or
never. Between the night hours that you choose, an idle screen shows a dim clock, which moves a little each
minute so that it does not mark the screen, and a touch brings the page back. Home itself goes back to the
top when idle, and loads again after six hours so that it picks up an update. Settings, Setup and Alerts
are never left in the middle of a change, and nor is a page with a box being typed in.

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
after six hours. Leave it on **The usual Home page** for no change. An icon on the iPhone's Home Screen
keeps its own choice, separate from Safari's.

**Pictures instead of live video on this device.** When this is on, Home and Cameras show still pictures,
which use far less data. It is the same choice as the one under the pictures on Home, and it is here only
if you have a camera and the browser can play live video.

**Whose device is this?** The name that this browser goes by, with a button to change it (3.100.0). It is
here only where the Settings page lists some names. A browser that has not been told asks by itself the
first time. **Not now** asks again in a week, and **None of these** does not ask again. A browser in
wall-panel mode is not asked, so set its name here. Safari and a page on the iPhone's Home Screen keep
separate memories, so each asks once.

**Sign-in on this device.** **Reset connection** clears the server address and the key that this browser
holds, after asking you. The next page then asks for them again.

**Dashboards version.** The version that this browser is running, which is the fastest way to tell whether
a wall tablet is still on an old one after an upgrade.

## Where the numbers come from

The sections are a fixed table that every page shares. Rooms come from `rooms.json`, the same file
every other room-aware page reads.

## Refresh

Never. These pages have no live data.

## Worth knowing

- Every page is the only page that shows your own links.
- If the room that a screen opens on is renamed, or a page is no longer offered in your house, the choice
  stays in the list and says so. It is not changed for you.
