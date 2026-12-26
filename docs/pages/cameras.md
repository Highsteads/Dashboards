---
title: Cameras
parent: Every page
nav_order: 11
---

# Cameras — `cameras.html`

<video controls playsinline preload="none" width="860" poster="../video/cameras.jpg" aria-label="A film of Cameras, part by part" style="max-width:100%;height:auto">
  <source src="../video/cameras.mp4" type="video/mp4">
</video>

*What each part of the page does, in 45 seconds. The words are on the screen, and there is music.*

![Cameras, in my own house after dark: the garage camera, large, and seven more beside it, six of the eight as live video](../screenshots/cameras.png)

The page opens with one sentence, such as "All 8 cameras are answering." or "The Gate camera is not answering.",
and the line under it says how the pictures come: "6 live, and 2 as pictures every 2 seconds". Where nothing is
live it says why, for example "Still pictures: live video needs 2.8 Mbit/s and this connection carries 1.9". A device
that was set to pictures has **Play live video** there, which undoes that. When no camera can be shown at all, the
sentence says why and that line is left out.

One camera is large and the others stand beside it on a computer, or under it on a tablet and a phone. On a
window 1280 pixels wide or more, eight cameras are on the first screen. **Selected camera** and **All cameras**
choose between that and an even grid. On a phone the two buttons read **Selected** and **All**, and stand beside
**Live** and **Recordings**. Tap a camera to make it the large one. It stays chosen in the page's address (from
3.114.0), so a bookmark, a reload and the way back from **Recordings** all return to it. A camera
opened from Home or a room starts chosen.

## What the sentence can say

| Sentence | What it means |
|---|---|
| All 8 cameras are answering. | The plugin has had a picture from each of them lately |
| The Gate camera is not answering. | No picture has come from it, and the line under it says since when |
| The Gate camera has missed a picture. | One did not come. It is being asked again |
| 7 of the 8 cameras are answering. | One has not been checked yet, usually just after a restart |
| The camera service has stopped. | go2rtc is not running. The plugin starts it again |
| The cameras have not been checked lately. | The plugin's own check is old, so nobody can say |
| The cameras cannot be reached. | The house is not answering this device at all |
| This device is not paired. | It holds no key. Pair it on Home |
| This guest link no longer works. | The link was replaced after this device was paired. Pair it with a new one. A page that was open at the time says so within a minute or so |
| No cameras yet. | None is set up. Add one in [Settings](settings.md) |

## What the pictures tell you

Every tile shows its name and picture freshness. **Live** means the video is advancing.
**Picture 3 seconds old** dates the still picture on screen, not the last attempt to fetch it. From a minute
on it gives the time, as in **Picture from 6:05pm**. If its date is missing, the tile says when it was
received instead: **Picture just received**, **Picture received 5 seconds ago**, or its time. A stopped live picture says
**Video stopped**, and a missing picture says so rather than leaving an unexplained black tile.
The live check measures progress in this browser, not the complete delay from the camera.

The page measures the connection before opening live video, then uses no more than the configured
limit, six by default. The selected camera gets one of those slots whenever any are available.
When you select another camera, the page releases a displaced stream before opening its replacement.
Other live cameras keep their slots where possible. Both layouts use the same allowance.
A failed live stream falls back to stills, says "Slow link" or "Live video failed", and retries with
increasing waits. The reflector always uses stills, and so does a phone or a tablet on which pictures were
chosen instead of live video ([This screen](menu.md#this-screen)). See [Camera connections](../cameras.md) for the machinery and setup.

## Full screen and snapshots

A picture has small buttons at its top right: **Full screen**, **Snapshot** and, where recordings are set
up, **Recordings**. With a mouse they appear when the pointer is on the picture. On a phone or a tablet they
are on the large picture only, so choose a camera first. **Full screen** gives a closer look, with the whole
image fitted inside the screen. Use **Close full screen** or Escape to return to the layout it was opened
from. On a browser without native full screen, the picture fills the page instead. **Snapshot** saves the
current picture.

Tab to a camera and press Enter or Space to select it. The full-screen and snapshot buttons also
work from the keyboard.

## How the pictures come

This row at the foot opens the time of the last picture, how much is **Coming to this page** in kB/s, the
connection with its measured speed, and the version. It also puts each camera's address, how often its
picture comes and its data rate under it. Press it again to put them away.

**This device is** says which phone or tablet this browser is on, which helps to choose how often the
stills come. Press it, and choose from the list of devices that the UniFi Health plugin follows. It does not
override the measured live-stream allowance. Tap the connection line to be told when this device's clock
disagrees with the server's.

## On a guest's device

A device paired with a [guest link](guest.md) sees every camera, live or as pictures. Until 3.114.0 it had live
video at best and no still pictures, and so mostly black boxes. The plugin now hands it each picture itself, on
your own network and Tailscale only, and never tells it where the pictures are kept. It is not shown the cameras'
addresses or their recordings.

## Refresh and privacy

Live video arrives continuously. Stills follow each tile's refresh rate and are requested only
when changed. Hiding the tab stops its streams. Over the reflector, ten idle minutes pause the
page until it is touched. iPhone or iPad users who keep **Auto-Play Video Previews** off can tap
the page to start video.

Camera names and settings come from the configuration. The private still-picture folder is named
only to a browser with the API key. The camera service health comes from the plugin's health file,
while each picture's freshness comes from what this browser actually displayed. Camera configuration
changes need a plugin restart.
