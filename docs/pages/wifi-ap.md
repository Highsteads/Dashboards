---
title: Access point
parent: Every page
nav_order: 21
---

# Access point — `wifi-ap.html?id=N`

![The page for one access point as it was before 3.109.0](../screenshots/wifi-ap-detail.png)

*The picture shows the layout before 3.109.0.*

One access point, with everything on it. Press its card on the [Wi-Fi page](wifi.md) to come here. The title is
the access point's own name, and the small link above it goes back to Wi-Fi. The number at the end of the address
is the access point's device id in Indigo.

## Down the page

**At the top.** Whether it is online, how many devices are on it, its model, how long it has been up, and how
busy its busiest channel is.

**Connected devices.** Every device on this access point: its name, the band it is on, its score and its signal.
This is the list to look at when one plug or lamp keeps dropping out. A device at −67 dBm on 2.4 GHz is on the
wrong access point or behind too many walls.

**Settings.** The settings worth a look on this access point, the same ones as on the Wi-Fi
page, or "Checked, nothing to change".

**One card per band.** A bar for how busy it is, then the channel, width, number of devices, score, transmit
power, and on 2.4 GHz whether it turns weak signals away. A band the access point does not have is left out.

**Hardware and link.** The firmware and whether an update is waiting, the processor, memory and load,
how much is passing through it, the speed of its link, what it is connected to and on which port, and how many
neighbours share its 2.4 GHz channel.

**Name and status.** Its name, model, address and device id in Indigo, whether it is wired, whether it is
online, whether it has restarted, how long it has been up, and when it was last heard from and last changed.

**Every reading, by the plugin's own names.** Everything that Indigo holds for this device, for anything the
cards above do not show. Under it, **Show it as raw JSON** gives the same for a program to read.

## Where the data comes from

One Indigo device, published by the UniFiHealth plugin, read through `/v2/api`.

## Refresh

Every 3 seconds.

## What you can do here

Read, and go back to the Wi-Fi page. No controls.

## Worth knowing

- **Connected to**, which names the switch and the port, is the row to look at when an access point goes slow. A
  link that runs slower than it could shows here before it shows anywhere else.
- When a newer version of the plugin has a reading that this page has no place for, it is in **Every reading**.
- A UniFi router counts as an access point for this page, which is why it appears alongside the
  others.
