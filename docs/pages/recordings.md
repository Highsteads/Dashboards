---
title: Recordings
parent: Every page
nav_order: 32
---

# Recordings — `recordings.html`

Play back what the cameras recorded, one camera and one day at a time. Needs a Synology NAS running Surveillance Station that records the cameras. It is under **Cameras** in the list of sections, and each picture on the Cameras page has a small Recordings button that opens that camera's recordings.

The page only reads from the Synology. It never changes a recording, a setting or a camera there.

## Setting it up

1. In Surveillance Station, make a user of its own for the dashboards, and give it a privilege profile that allows live view and playback only. A user with no profile signs in but sees no cameras.
2. Give the plugin the Synology's address, that user and its password: `SYNOLOGY_SS_URL` (such as `https://192.168.1.20:5001`), `SYNOLOGY_SS_USER` and `SYNOLOGY_SS_PASSWORD` in `IndigoSecrets.py`, or the Synology fields in **Plugins → Dashboards → Configure**. Use the `https://` address: with `http://` the login crosses your network unprotected, and the event log says so once.
3. Restart the plugin. The page is in the list, and the buttons are on the pictures, once all three are set.

A camera is matched to its Synology channel by its address, so a camera the Synology does not record (a doorbell with no channel, say) has no recordings to show.

## Down the page

**Camera**: **All cameras** first, then a button for each camera the Synology records. Under it, the day: the arrows move a day at a time, and **Today**, which is there on any other day, comes back to today. You cannot go back past the oldest recording the Synology still has.

**Go to a time**: write a time such as 14:30 and press **Play from there**. The player opens the recording that holds that moment and starts at it.

**The player**: the recording, with the usual controls to pause, skip and drag through it. It starts with the sound off. The speaker button turns it on, and it then stays on for the next recording you play until you leave the page. Under it, which camera and which hour, and the time of the picture on screen by the house's clock.

**Recorded**: each recording that day, newest first, with its times and length. The Synology records in blocks of up to an hour. The block being recorded now says **still recording** and plays up to the moment you opened it. A stretch with nothing recorded (the camera dropped off, or the Synology was restarting) is listed in amber with how long it lasted, so a missing hour is not taken for a quiet one.

**Seen by the camera**: the people, vehicles and doorbell presses the camera itself detected that day, newest first, with the time of each. Tap one and the recording plays from a few seconds before it. The same thing seen again within two minutes is one line, saying how many times. Buttons above the list show one kind at a time. A sighting at a moment with nothing recorded is greyed and says **not recorded**. Each recording in the **Recorded** list also says what it holds, such as "people twice and a vehicle". An alert on a camera (see [Alerts](alerts.md)) opens this page at that camera and moment and plays from a few seconds before it.

**All cameras** is the page's first view: the same list for every camera at once, each line naming its camera. Tap one and the page moves to that camera's day and plays from a few seconds before the sighting, and **All cameras** brings you back. **Go to a time** needs one camera, so it is hidden here.

This needs the [DahuaEvents](https://highsteads.github.io/DahuaEvents/) plugin watching the camera (its devices' address is the camera's) and Indigo's SQL Logger recording their history. Without them the card is not shown.

Today's lists are looked at again every minute while the page is open, without stopping what is playing.

## Away from home

The recording comes through the Dashboards plugin's own camera server (port 8177), the same one the live cameras use, so it plays at home and over Tailscale alike, and the Synology's login never reaches the phone. An hour of a high-resolution camera is a few hundred megabytes. The player fetches only the part you watch, but on mobile data a long watch still adds up.

## Where the numbers come from

Surveillance Station's own recording list, through the plugin, each time you choose a camera or a day. The sightings are the cameras' own detections, as DahuaEvents recorded them in the SQL Logger's history, timed when DahuaEvents heard them. A day older than that history says so instead of looking like a quiet day, and only what was seen while DahuaEvents was listening to the camera is there. Times are the house's clock, so a recording reads the same on a phone set to another time zone.
