---
title: Cameras
parent: Every page
nav_order: 11
---

# Cameras — `cameras.html`

![The Cameras page as it was before 3.65.0](../screenshots/cameras.png)

*The picture shows the layout before 3.109.0.*

Choose **Selected camera** for one large picture above the others, or **All cameras** for an
even grid. The two buttons are beside the title, and on a phone they read **Selected** and **All**. The
smaller grid has four columns on a wide screen, three on a tablet and two on a phone. Tap a camera to select
it. A camera opened from Home or a room starts selected.

## What the pictures tell you

Every tile shows its name and picture freshness. **Live** means the video is advancing.
**Picture 3 seconds old** dates the still picture on screen, not the last attempt to fetch it. From a minute
on it gives the time, as in **Picture from 6:05pm**. If its date is missing, the tile says when it was
received instead. A stopped live picture says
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

Each picture has small buttons at its top right: **Full screen**, **Snapshot** and, where recordings are set
up, **Recordings**. With a mouse they appear when the pointer is on the picture. **Full screen** gives a
closer look, with the whole image fitted inside the screen. Use **Close full screen** or Escape to return. On a browser without native full screen,
the picture fills the page instead. **Snapshot** saves the current picture.

Tab to a camera and press Enter or Space to select it. The full-screen and snapshot buttons also
work from the keyboard. Selecting a camera scrolls it to the top of the page.

## Details when needed

The line under the pictures gives the number of cameras and whether all are answering. **Details**, beside
it, opens the time of the last picture, how much is **Coming to this page** in kB/s, how many pictures are
live and how often the stills come, the connection with its measured speed, and the version. It also puts
each camera's address and data rate under its picture. Press Details again to put them away.

The row **This device is** says which phone or tablet this browser is on, which helps to choose how often the
stills come. Press its button, which reads "not set" at first, to choose one of the devices that the UniFi
Health plugin follows. It does not override the measured live-stream allowance. Tap the connection line
inside Details to be told when this device's clock disagrees with the server's.

## Refresh and privacy

Live video arrives continuously. Stills follow each tile's refresh rate and are requested only
when changed. Hiding the tab stops its streams. Over the reflector, ten idle minutes pause the
page until it is touched. iPhone or iPad users who keep **Auto-Play Video Previews** off can tap
the page to start video.

Camera names and settings come from the configuration. The private still-picture folder is given
only to a browser with the API key. The camera service health comes from the plugin's health file,
while each picture's freshness comes from what this browser actually displayed. Camera configuration
changes need a plugin restart.
