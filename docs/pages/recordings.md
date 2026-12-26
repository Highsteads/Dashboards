---
title: Recordings
parent: Every page
nav_order: 32
---

# Recordings

![Recordings, in my own house: the day's 21 sightings, each with its time, what was seen and the camera that saw it](../screenshots/recordings.png)

Play back what the cameras recorded, one camera and one day at a time. It is under **Cameras** in the list, and
each picture on Cameras has a small Recordings button.

The page only reads from the Synology. It never changes a recording, setting or camera.

## What it needs

A Synology NAS running Surveillance Station that records your cameras. A camera the Synology does not record has no
recordings. The **Seen** list also needs the [DahuaEvents](https://highsteads.github.io/DahuaEvents/) plugin watching
the camera and Indigo's SQL Logger.

## Setting it up

1. In Surveillance Station, make a user for the dashboards, with a privilege profile that allows live view and
   playback only. A user with no profile signs in but sees no cameras.
2. Give the plugin the Synology's address, user and password: `SYNOLOGY_SS_URL` (such as
   `https://192.168.1.20:5001`), `SYNOLOGY_SS_USER` and `SYNOLOGY_SS_PASSWORD` in `IndigoSecrets.py`, or the Synology
   fields in **Plugins → Dashboards → Configure**. Use the `https://` address, or the login crosses your network
   unprotected.
3. Restart the plugin. The page and buttons appear once all three are set.

## Down the page

**The sentence** says how much was seen, such as "21 sightings today", with the last one under it, or "12 sightings
by the Drive camera today" with "19 recordings, none missing". If the Synology has deleted part of the day, it says
so: "9 recordings, kept only from 3pm". A sighting is one visit, so somebody seen twice in a minute counts once. When
only part of a day is known, or the Synology does not answer, it says that, never that nothing was seen.

**The cameras**: **All cameras**, then a button for each. Under them the arrows move a day at a time, and **Today**
returns to today. You cannot go back past the oldest recording.

**Go to a time**: write a time such as 14:30 and press **Play from there**.

**The player**: play, pause, skip and drag. It starts silent. The speaker button turns sound on. Under it are the
camera, hour and time on screen.

**Seen**: people, vehicles and doorbell presses the camera detected, newest first. Tap one to play from a few seconds
before it. Buttons above show one kind at a time. A sighting with nothing recorded says **not recorded**, or **not
kept** if deleted. A camera [alert](alerts.md) opens this page at that moment.

**Recorded**: each recording, newest first, with times and contents. The Synology records in blocks of up to an hour.
The current block says **still recording**. A stretch with nothing recorded is amber with how long, so a missing hour
is not mistaken for a quiet one.

**All cameras** is the first view: what every camera saw. Tap one to go to that camera and day. The browser's **Back**
returns.

## Away from home

Recordings play at home and over Tailscale, and the Synology's login never reaches your phone. An hour of a
high-resolution camera is a few hundred megabytes, so long viewing on mobile data adds up. The Indigo Reflector does
not carry recordings, and a guest's device is not shown them.

## Worth knowing

- Sightings only exist where DahuaEvents was listening to the camera and the history reaches back. An older day says
  so rather than looking quiet.
- Today's lists refresh every minute without stopping what plays.
- Times are the house's clock.
