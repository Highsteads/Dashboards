---
title: Devices
parent: Every page
nav_order: 44
---

# Devices

![Devices, in a made-up house: one laptop with a disk nearly full and one asleep, the computers with how busy and how full they are, then the network, the house and the media players](../screenshots/devices.png)

Every computer, network box, big thing about the house and media player, on one page, with whatever needs a look at the
top. It is under **System**. You can only read here, nothing on the page switches anything.

The picture is of a made-up house, because a real one would name my family's phones.

## What it needs

A paired browser at home or over Tailscale. A guest cannot open it, and it is not shown over the Indigo Reflector.

The page shows what it finds, so you need none of these to begin with:

- **[Tailscale](https://tailscale.com)** on the Indigo Mac, for your other computers, phones and tablets.
- **The helper** on another Mac, for how busy and how full that Mac is. The page gives it to you, see below.
- My UniFi Health plugin, for the router, the access points and the switches.
- My other plugins, for the things they look after, such as the battery, the heating and the garage door.

## Down the page

**The sentence.** Whether every device is well, or which one needs attention.

**Needs a look.** Whatever is wrong, the worst first: a computer that should be on and does not answer, a disk nearly full, a
battery running low, a camera with no picture. Red needs attention, amber can wait. A thing is here or in its group below, never in both.

**Computers.** A Mac mini, a NAS, a Home Assistant box and anything with "server" in its name are meant to be on, so one that
does not answer is a fault. It goes by the name, so give it a `kind`, see below, if it guesses wrong. A laptop, a phone
or a tablet that is out of reach is only asleep, off or out with somebody, and the card says when it was last heard. For a
Mac with the helper there are bars for the processor, the memory, the disk and the battery, and a small line for how busy
it has been.

**Network.** The router, the access points, the switches, and the Zigbee and Z-Wave hubs.

**Home.** The battery, the car charger, the heating, the locks, the garage door, the cameras, the weather station, the
purifier, the washing machine and the fridge.

A fridge or a freezer that you have added yourself is a fault when it is switched off at its plug.

**Media.** Televisions and speakers, found by the name of the plug they are on or by the name they have on the Wi-Fi. One
that is switched off at the wall is not a fault.

**What it costs.** A card with a plug that measures says what it takes now, and about how much a day it costs, from the
finished days of the last month.

Press a name to open that thing's own page. On a Mac, a card of another Mac on Tailscale also has **Screen** and **Terminal**. They
open Apple's own programs, which ask for that Mac's login. Screen Sharing or Remote Login has to be on there.

## Another Mac

At the foot of the page, open **Show how another Mac is**, press **Show the line to paste**, and paste it into Terminal on
the other Mac. That is all. It asks for no password and needs no restart. The other Mac must be at home, or on Tailscale.

Once a minute the helper sends the Mac's name, model, macOS, processor, memory, disk, battery and when it started. It
sends nothing else, takes no orders and opens no port. Its key can leave a report and do nothing else. When the Mac sleeps
the helper sleeps too.

It runs while somebody is logged in on that Mac. One that restarts and waits at the login window is silent until then,
and the page says that its helper has said nothing, not that the Mac is down.

The helper knows the Indigo Mac by its Tailscale name, if there is one, and by its address at home, and tries them in
that order. If your router gives
the Indigo Mac another address, and you have no Tailscale, paste the line again. So it is best to reserve the address.
A Mac that goes out without Tailscale still tries the home address, so on another network with the same numbers whatever
has that address could read the report and its key. Paste the line at home, not on somebody else's network. All that the
key can do is leave a report, take one away or fetch the helper, and only from your home network or Tailscale. For a new key, delete `machine_key.txt` in the plugin's folder under `Preferences/Plugins`, restart
the plugin and paste the new line on each Mac.

To take it off again, paste this on that Mac. Its card goes too, unless Tailscale knows the Mac. If the
Indigo Mac cannot be reached just then the card stays for up to 60 days, or until you put its name under `hide`:

```bash
sh "$HOME/Library/Application Support/Dashboards Helper/report.sh" remove
```

## Names, plugs and things it did not find

These are in the settings as text, in **Settings**, under the whole of the settings as text. Add a part called `devicesPage`:

```json
"devicesPage": {
  "hide": ["Old phone"],
  "machines": {
    "nas": {"name": "The NAS", "kind": "nas", "plug": 123456789, "check": "192.168.1.20:445"}
  },
  "things": [
    {"name": "Freezer", "group": "home", "kind": "fridge", "devices": [123456789]}
  ]
}
```

| Part | What it says |
|---|---|
| `hide` | The names of cards to leave out |
| `machines` | A computer, by the name Tailscale has for it, or by any short name if it is not on Tailscale |
| `things` | A card of your own: a `name`, a `group` (`network`, `home` or `media`) and its `devices`, by their Indigo numbers |
| `name`, `note` | What to call it, and a line of your own on the card |
| `kind` | The drawing, and for a computer whether it is meant to be on: `mini`, `server` and `nas` are, `laptop`, `desktop`, `phone` and `tablet` need not be |
| `plug` | The Indigo number of the plug it is on, for what it costs |
| `wifi` | The name it has on the Wi-Fi, if that is another one |
| `check` | An address and a port that should answer from the Indigo Mac, such as the file sharing of a NAS. It is tried when somebody has the page open, and stays in the plugin |
| `report` | The name its helper sends, if Tailscale knows the Mac by another, or if two of your Macs have the same name |

The other kinds are `router`, `ap`, `switch`, `hub`, `battery`, `charger`, `heating`, `camera`, `lock`, `garage`, `weather`,
`air`, `washer`, `fridge`, `tv`, `speaker` and `box`.

To take all of it away again write `"devicesPage": {}`. Leaving the part out changes nothing, so that an old copy of your
settings cannot lose it.

## Good to know

- If you give Tailscale up, its machines stay on the page as "Not known" for up to 60 days. Put them under `hide`, or
  remove Tailscale from the Indigo Mac.
- "Not known" means that nothing could be asked. It is not the same as well, and not the same as down.
- With Tailscale and a `check`, the card tells two faults apart: it answers at home but not over Tailscale, or Tailscale
  reaches it but it does not answer at home.
- A computer whose Tailscale sign-in is about to run out says so two weeks before, if it is one that should always be on.
- The page sends no alerts. For those see [Alerts](alerts.md).
- A `check` on a NAS can keep its disks awake while the page is open.
