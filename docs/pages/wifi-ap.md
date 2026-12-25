---
title: Access point
parent: Every page
nav_order: 21
---

# Access point — `wifi-ap.html?id=N`

![One access point, in a made-up house: the devices on it, its two bands, and the box and its cable](../screenshots/wifi-ap-detail.png)

One access point, with everything on it. Press its row on the [Wi-Fi page](wifi.md) to come here. The small link
above the sentence goes back. The number at the end of the address is the access point's device id in Indigo.

## Down the page

**The sentence.** "The Loft U9-X is working", with how many devices are on it and how long it has been up.
When it is offline it says when it stopped answering, and when its readings have stopped it says why and since when.
A line under that says when it has just restarted, or when its cable link is slower than it could be.

**Connected devices.** The devices on this access point, the weakest first: the name, the band it is on, its signal and
its score. Five are shown, and **Show all** opens the rest.
This is the list to look at when one plug or lamp keeps dropping out. A device at −67 dBm on 2.4 GHz is on the
wrong access point or behind too many walls. The score is amber under 80 and red under 70.

**Its bands.** A row for each: how busy it is, the channel and width, how many devices are on it and their score, whether it sets its
own power, and whether it turns away devices with a weak signal. A band that the access point does not have is left out, and
a band that nobody is on has no score. One whose radio is switched off says "Switched off" and no more.

**Its radio settings.** The settings worth a look on this access point, or "Checked, nothing to change."

**The box and its cable.** The model, the firmware and whether an update is waiting, the processor and memory,
how much is passing through it, the speed of its link, what it is connected to and on which port, and how many
neighbours share its 2.4 GHz channel.

**Technical.** Closed until you press it: its full name, address and device id in Indigo, whether it is wired,
whether it has restarted, the load, and when it was last heard from and last changed. Under that is every reading by the
plugin's own name, and **Show it as raw JSON** gives the same for a program to read. The raw record stays as it was read
until you close it and open it again.

## Where the data comes from

One Indigo device, published by the UniFiHealth plugin, read through `/v2/api`.

## Refresh

Every 3 seconds.

## What you can do here

Read, and go back to the Wi-Fi page. No controls.

## Worth knowing

- **Connected to**, which names the switch and the port, is the row to look at when an access point goes slow. A
  link that runs slower than it could shows here before it shows anywhere else.
- When a newer version of the plugin has a reading that this page has no place for, it is under **Technical**.
- A UniFi router counts as an access point for this page, which is why it appears alongside the
  others.
