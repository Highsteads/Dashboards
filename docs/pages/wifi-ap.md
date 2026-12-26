---
title: Access point
parent: Every page
nav_order: 21
---

# Access point

![One access point, in my own house: the devices on it, its three bands, and the box and its cable](../screenshots/wifi-ap-detail.png)

One access point and everything on it. Press its row on [Wi-Fi](wifi.md). The small link above the sentence goes
back.

## What it needs

The UniFiHealth plugin, as for Wi-Fi.

## Down the page

**The sentence.** "The Dining Room U7-Pro is working", with its devices and how long it has been up. It says when it went
offline or why readings stopped, and if it has just restarted or its cable link is slow.

**Connected devices.** The lowest score first: name, band, signal and score. Five show, and **Show all** opens the rest.
The last two are different things:

- **Signal** is how strongly the access point hears the device, in dBm. It is a minus number, and the nearer to nought
  the better: −41 is strong, and −80 is weak. It has no colour. A device much below −67 may be on the wrong access
  point or behind too many walls.
- **Score** is UniFi's own mark out of 100 for how good the connection is, and the higher the better. It is amber under 80
  and red under 70.

**Its bands.** For each: how busy, channel and width, devices and score, whether it sets its own power and whether it
turns away weak signals. A switched-off radio says "Switched off".

**Its radio settings.** Suggestions, or "Checked, nothing to change."

**The box and its cable.** Model, firmware and any update, processor and memory, traffic, link speed, what it is
connected to and on which port, and neighbours on its 2.4 GHz channel. A slow link shows here first.

**Technical.** Closed: full name, address, Indigo number, and every reading by the plugin's own name. **Show it as raw
JSON** gives the same in a form for programs.

## What you can do here

Read and go back. There are no controls.

## Worth knowing

- A UniFi router counts as an access point here.
