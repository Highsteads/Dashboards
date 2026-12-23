---
title: Wi-Fi
parent: Every page
nav_order: 20
---

# Wi-Fi — `wifi.html`

![The Wi-Fi page as it was before 3.109.0](../screenshots/wifi.png)

*The picture shows the layout before 3.109.0.*

The internet connection, the devices on the network and every access point, with the two things that slow a home
network down: too many networks on one channel, and an old device that holds everything else back. It is under
**System** in the list of sections. **Needs the UniFiHealth plugin** (v0.2.0 or
later). Nothing here talks to the UniFi controller directly.

## Down the page

**At the top.** Whether the controller is connected, how many access points and devices there are, how busy the
busiest channel is, the weakest Wi-Fi device by name with its score (a dash when none has a score),
how many settings are worth checking, and how many firmware updates are waiting. A figure turns amber or red as
it gets worse.

**Internet.** Whether it is online, the last speed test down and up, the delay, how long ago it was tested,
how hard the router's processor and memory are working, and your public address. When the router's own test
ended in an error the speeds are dashes and the page says "Last test failed". From 3.74.1 it goes by the
result that UniFi Health 0.10.0 publishes, and with an older UniFi Health by two noughts.

**Devices.** How many are wireless and how many wired, then a bar of the kinds of Wi-Fi they use — 7, 6, 5, 4
and older — with a line in amber when there is an older one (a, b or g), because a single one slows
the whole 2.4 GHz band. Below that, **Weakest connections**: the five devices with the lowest scores,
each with the access point it is on, its score and its signal. The score is the controller's own, out of 100.

**Neighbours on 2.4 GHz.** How many other networks are on each channel, with the total,
and what to do about it: your access points do best on the quietest of 1, 6 and 11.

**The access points.** One card each. It gives the model, whether it is wired, how many devices are on it, how
long it has been up, the firmware, how hard its processor and memory are working, and the speed of its link. Then
a bar for each band, showing how busy it is, with its channel, width and number of devices. At the foot is
"Settings checked", or a line in amber for each setting worth a look, and one in amber or red when many neighbours
share its 2.4 GHz channel. Press a card to open that access point's own page. When the controller stops
answering, a card says "Not live" and when it was last read, and an access point that has dropped off says
"Offline" and when it stopped answering.

## Where the data comes from

Indigo devices published by the UniFiHealth plugin, read through `/v2/api`. The plugin does the
polling, the audit and the neighbour counts. This page renders its device states.

## Refresh

Every 3 seconds.

## What you can do here

Press an access point to open [its own page](wifi-ap.md). Nothing here changes a setting. That is done in the
UniFi controller.

## Worth knowing

- The lines about settings are advice, not faults. One of them is about turning weak signals away, which UniFi
  leaves off by default (it calls the setting Minimum RSSI). The plugin mentions it because turning it on is
  usually right in a house with several access points.
- The networks counted on a channel are your neighbours', not your own. Dozens of them on channel 6 is why the
  2.4 GHz figures look the way they do.
- How busy a channel is tells you most about whether people will complain. A busy band stays busy however good
  the signal is, and moving one device to 5 GHz usually helps more than moving the access point.
- An access point going offline for a short time during a firmware upgrade is normal. The plugin waits before it
  says so, for a time that you can set.
- An access point reads as not live when the UniFi controller device is disabled or in error, as well
  as when it is not connected (from 3.73.6).
