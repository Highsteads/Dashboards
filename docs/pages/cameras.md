---
title: Cameras
parent: Every page
nav_order: 11
---

# Cameras

<video controls playsinline preload="none" width="860" poster="../video/cameras.jpg" aria-label="A film of Cameras, part by part" style="max-width:100%;height:auto">
  <source src="../video/cameras.mp4" type="video/mp4">
</video>

*What each part of the page does, in 45 seconds. The words are on the screen, and there is music.*

![Cameras, in my own house after dark: the garage camera, large, and seven more beside it, six of the eight as live video](../screenshots/cameras.png)

Every camera on one page, live where your connection is fast enough.

## What it needs

Cameras, ffmpeg and go2rtc, all set up as [Cameras](../cameras.md) describes.

## Down the page

**The sentence**, such as "All 8 cameras are answering.", and under it how the pictures come: "6 live, and 2 as
pictures every 2 seconds". Where nothing is live it says why, for example "Still pictures: live video needs 2.8
Mbit/s and this connection carries 1.9". A device set to pictures has **Play live video** there.

One camera is large and the rest stand beside or under it. **Selected camera** and **All cameras** switch between
that and an even grid (on a phone, **Selected** and **All**, beside **Live** and **Recordings**). Tap a camera to
make it the large one. It stays chosen when you reload or come back.

## What the sentence can say

| Sentence | What it means |
|---|---|
| All 8 cameras are answering. | The plugin has had a picture from each lately |
| The Drive camera is not answering. | No picture, and the line under it says since when |
| The Drive camera has missed a picture. | One did not come, and it is being asked again |
| 7 of the 8 cameras are answering. | One has not been checked yet |
| The camera service has stopped. | go2rtc is not running. The plugin starts it again |
| The cameras have not been checked lately. | The plugin's own check is old |
| The cameras cannot be reached. | The house is not answering this device |
| This device is not paired. | It holds no key. Pair it on Home |
| This guest link no longer works. | The link was replaced. Pair again with a new one |
| No cameras yet. | Add one in [Settings](settings.md) |

## What the pictures tell you

Each tile shows its name and how fresh the picture is:

- **Live** means the video is moving.
- **Picture 3 seconds old** dates the still on screen. From a minute on it gives the time, as **Picture from
  6:05pm**. Without a date it says **Picture just received** or similar.
- **Video stopped** is a stopped live picture. A missing picture says so.
- **Slow link** or **Live video failed** means live was tried and did not hold. It tries again later.

The page measures your connection, then opens as many live streams as it can carry, up to six unless you change it.
The selected camera gets one first. Through the Indigo Reflector, or on a device set to stills
([This screen](menu.md#this-screen)), they are always stills.

## Full screen and snapshots

Buttons at the top right of a picture: **Full screen**, **Snapshot** and, where set up, **Recordings**. With a mouse
they show when you point at the picture. On a phone or tablet they are on the large picture only. **Close full
screen** or Escape returns. **Snapshot** saves the current picture. From the keyboard, Tab to a camera and press
Enter or Space.

## How the pictures come

This row at the foot shows the time of the last picture, how much is **Coming to this page** in kB/s, the connection
speed and the version, with each camera's address and data rate. **This device is** lets you say which phone or
tablet this is, to help choose how often stills come.

## On a guest's device

A guest sees every camera, live or as pictures, on your home network or Tailscale only. A guest does not see camera
addresses or recordings.

## Worth knowing

- Hiding the tab stops the pictures. Through the Reflector, ten idle minutes pause the page until you touch it.
- **Please do not use the Indigo Reflector to watch cameras.** See [Away from home](../remote-access.md).
- On an iPhone or iPad with **Auto-Play Video Previews** off, tap the page to start video.
- A change to the cameras needs the plugin restarted.
