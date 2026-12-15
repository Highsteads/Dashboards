---
title: Menu
parent: Every page
nav_order: 2
---

# Menu — `menu.html`

![The Menu page](../screenshots/menu.png)

Every page on one list, grouped by the question you came with, reached from the hub's Menu card.
Rooms have their own list, from the hub's Rooms card. No API key and no device poll: every tile is a
plain link, which is deliberate, because this page costs one small request whether you are at home
or on 5G.

```
menu.html             the menu
menu.html?g=rooms     the rooms
```

The old `?g=house` and `?g=tools` addresses open the menu.

## Down the page

**Right now.** Active, Floor plan, Scenes, Heating, Cameras, Weather and Air (Air only with the Levoit Purifier plugin).

**Energy.** Energy and Cost. Laundry and Grid Carbon advice is no longer shown. Both tiles need SigenEnergyManager, and without it this whole section is left
out.

**What happened.** Timeline: a day replayed, presence night by night, a chart of anything recorded,
and the house diary.

**Is anything wrong?** System, Alerts, Wi-Fi and Mains.

**Setup.** Settings, then any custom links from Settings.

**Rooms** (`?g=rooms`). The Floor plan comes first, then each room. Built from `rooms.json` rather than a fixed list, so a room added in Settings
appears without touching any HTML. Each tile names its lights, motion and windows.

## Where the numbers come from

The sections are a fixed table in the page. Rooms come from `rooms.json`, the same file
every other room-aware page reads.

## Refresh

Never. This page has no live data — it is pure navigation.

## What you can do here

Tap any tile to open that page or room.

At the foot of the page, **Look on this device** switches between **Current**, the look the pages have always had, and **Glass**: frosted, see-through cards over a soft coloured background and a tab bar floating along the bottom (Home, Rooms, Energy, Heating and Menu). The choice is kept by this browser only, so a phone and the wall tablet can each have their own. An iPhone set to Reduce Transparency gets solid cards in the glass look. On a phone the same switch is also in the Menu button at the top right of every page.

Under it, **Wall panel on this device** is for a tablet fixed to a wall (3.78.0). Turned **On**, the
dashboards ask the browser to keep the screen awake, go back to Home after a few minutes with no
touch (or never), and between the night hours you choose show a dim clock on the idle screen,
moved a little each minute so it does not mark the screen; a touch brings the page back. Home itself
goes back to the top when idle, and reloads after six hours so it picks up an update. Settings,
Setup and Alerts are never left in the middle of a change, and nor is a page with a box being typed
in. Like the look, it is this browser's choice alone.

**Open this device on** picks the page this browser shows when the dashboards are opened (3.101.0):
any page on the menu, or a room. It is used when the dashboards are opened in a new tab or window,
from the icon on the iPhone's Home Screen, or from a notification; the **Home** button in the top bar,
any page of the dashboards leading back to Home, and a tab that has already shown the dashboards still
open the usual Home page, and so does an address ending `index.html?hub=1`. A wall panel left alone
goes back to the chosen page, even from the usual Home page, and treats the chosen page as its Home:
it goes back to the top of it and reloads it after six hours. Leave it on **The usual Home page** for
no change. Like the look, it is this browser's choice alone, and an icon on the iPhone's Home Screen
keeps its own choice, separate from Safari's.

A browser can keep the screen awake only on an `https://` address (see
[Notifications and install need HTTPS](../remote-access.md#notifications-and-install-need-https)).
Over plain `http://` the line under the switch says so, and the tablet's own setting to never sleep
does the same job.

## Worth knowing

- This is the only page that lists every page and every room.
- A room icon comes from matching the room's name against a small set of patterns (bed, kitchen,
  bathroom, garage, and so on). An unmatched name gets a plain house icon rather than an empty
  square.

Where the Settings page lists some device names, **Whose device is this?** shows the name this browser
goes by, with a button to change it (3.100.0). A browser that has not been told asks by itself the first
time; **Not now** asks again in a week, and **None of these** does not ask again. A browser in wall panel mode is not asked; set its name here. Safari and a page on the
iPhone's Home Screen keep separate memories, so each asks once.
