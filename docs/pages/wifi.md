---
title: Wi-Fi
parent: Every page
nav_order: 20
---

# Wi-Fi — `wifi.html`

![Wi-Fi, in a made-up house: the speed of the internet, three access points, what the devices use, and how many neighbours are on each channel](../screenshots/wifi.png)

Is the internet working, is every access point working, and which device has the worst connection. It is under
**System** in the list of sections. **Needs the UniFiHealth plugin** (v0.2.0 or later). Nothing here talks to the
UniFi controller directly. From 3.115.0 a guest's device is not offered this page or an access point's, and is not
sent the house's public address or the names of what is on the Wi-Fi. One that opens either is told that it needs the house's own key, with a link to Home.

## Down the page

**The sentence.** "The internet and the Wi-Fi are working.", or what is not: "The internet is down.", "The Barn
access point is offline." Under it is how many devices are on Wi-Fi, how many by cable and how many access points
there are. When the controller has stopped answering, or its device is switched off or in error in Indigo, it says
"The Wi-Fi readings have stopped." and when they were last read. It says the same when UniFi Health itself has sent
nothing for two and a quarter hours, by the newest of all its devices, because the plugin can be set to ask as seldom
as once an hour. Nothing on the page is then called working or offline. When no access point is being read, because
they are all switched off in Indigo or there are none, the sentence speaks for the internet alone. A second
controller that is not answering is named there.

**Internet.** The last speed test down and up, the delay, and how long ago it was tested. When the router's own test
ended in an error the speeds are dashes and the page says "The last speed test failed."

**Access points.** A row for each, with how many devices are on it. One that has dropped off is red and says when it
stopped answering, and one that cannot be read is amber. Press a row to open that access point's own page.

**Weakest connections.** The devices with the lowest scores, each with the access point it is on and its score. The
score is the controller's own, out of 100. It is amber under 80 and red under 70. When none is under 80 it says "Every
device has a strong connection." and the five weakest open with a press. The controller scores a device a while after it
joins. When there are some that it has not, the page speaks only for those that have been measured, and the list says
how many have not.

**What the devices use.** A bar of the kinds of Wi-Fi, 7, 6, 5, 4 and older, and a line when there is an older one (a, b
or g), because a single one slows the whole 2.4 GHz band.

**Neighbours on 2.4 GHz.** How many other networks are on each channel, with the total. Your access points do best on
the quietest of 1, 6 and 11.

**Worth a look one day.** Closed until you press it, with how many things there are: settings that could be
better, a link that runs slower than it could, an update that is ready, a busy channel, or many neighbours on the
same channel. This is advice, not a fault, so none of it changes the sentence at the top.

**Technical.** Also closed: the state of the controller, your public address, how hard the router's processor and
memory are working, the busiest channel, the controller's own counts, and the signal of each of the weakest devices.

## Where the data comes from

Indigo devices published by the UniFiHealth plugin, read through `/v2/api`. The plugin does the
polling, the audit and the neighbour counts. This page renders its device states.

## Refresh

Every 3 seconds. When no answer comes, the page says so and keeps the last reading with its time.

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
- An access point is not blamed for its controller: when the controller is switched off, in error or not connected, or UniFi Health has gone quiet, the
  page says that the readings have stopped.
