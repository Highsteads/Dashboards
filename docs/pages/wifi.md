---
title: Wi-Fi
parent: Every page
nav_order: 20
---

# Wi-Fi

![Wi-Fi, in my own house: the speed of the internet, seven access points, what the devices use, and how many neighbours are on each channel](../screenshots/wifi.png)

Is the internet working, is every access point working, and which device has the worst connection. It is under
**System**.

## What it needs

UniFi equipment and the UniFiHealth plugin, version 0.2.0 or later. A guest is not offered this page or an access
point's.

## Down the page

**The sentence.** "The internet and the Wi-Fi are working.", or what is not: "The internet is down." or "The Barn
access point is offline." Under it are the numbers of devices on Wi-Fi and cable and of access points. "The Wi-Fi
readings have stopped." means the controller or UniFi Health has gone quiet (after two and a quarter hours for
UniFi Health), and nothing is then called working or offline.

**Internet.** The last speed test down and up, the delay and how long ago. A failed test shows dashes and "The last
speed test failed."

**Access points.** A row for each, with its number of devices. Red has dropped off, amber cannot be read. Press a row
for [its own page](wifi-ap.md).

**Weakest connections.** The lowest scores out of 100, from the UniFi controller. Amber under 80, red under 70. If
none is under 80 it says "Every device has a strong connection." and the five weakest open with a press. New devices
are not scored yet.

**What the devices use.** A bar of Wi-Fi 7, 6, 5, 4 and older. One older device slows the whole 2.4 GHz band.

**Neighbours on 2.4 GHz.** Other networks on each channel. Your access points do best on the quietest of 1, 6 and 11.

**Worth a look one day.** Closed. Advice, not faults, such as a slow link, an update or a busy channel.

**Technical.** Closed. The controller, your public address, the router's load, the busiest channel and weak signals.

## What you can do here

Press an access point to open it. Nothing here changes a setting. Do that in the UniFi controller.

## Worth knowing

- One suggestion is to turn away weak signals (UniFi calls it Minimum RSSI), which helps with several access points.
- A busy channel tells you most about whether people will complain. Moving a device to 5 GHz often helps more than
  moving the access point.
- A short drop during a firmware update is normal. The plugin waits before saying so.
