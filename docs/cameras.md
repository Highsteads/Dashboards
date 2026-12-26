---
title: Cameras
nav_order: 9
---

# Cameras

The dashboards can show live video from the cameras on your own network. This is the only part of the plugin that needs other
programs on the Mac, so get the rest working first.

## What is needed

- **Network cameras that give out a standard video stream.** The makers call it **RTSP**, and it may have to be switched on in
  the camera's own settings. Most cameras by Dahua, Hikvision, Reolink, Amcrest, Tapo and Axis have it. A camera that works only with its maker's app
  will not do, and nor will most that run on batteries.
- **ffmpeg and go2rtc**, two free programs, on the Indigo Mac. Both are needed. Without them there are no pictures.
- **Video in the H.264 form** for live pictures, which nearly every camera can send. Many browsers cannot play the newer H.265 live.

## Setting them up

1. **Install the two programs.** The easy way is with [Homebrew](https://brew.sh), a free installer for the Mac. Open Terminal and run
   these one at a time:

   ```bash
   brew install ffmpeg
   ```

   ```bash
   brew install go2rtc
   ```

2. **Say where go2rtc is.** In **Plugins → Dashboards → Configure** put `/opt/homebrew/bin/go2rtc` in **go2rtc binary path**, or
   `/usr/local/bin/go2rtc` on an older Mac with an Intel processor. Indigo does not look in Homebrew's folder by itself.
3. **Enter the login.** In the same place fill in **Camera User** and **Camera Password**, and press **Save**.
4. **Add each camera.** On the dashboards open **Settings**, then **Cameras**. Give each one a name, its network address (four numbers, such as
   `192.168.1.50`) and its make. Tick **On Home** for the ones you want there, and press **Save**.
5. **Approve them.** Go back to **Configure** on the Mac and press **Save** again. That tells the plugin that these addresses may have
   your camera login, see [below](#the-camera-login-goes-only-to-approved-addresses).
6. **Restart the plugin** with **Plugins → Dashboards → Reload**, then open Cameras.

## Live, or still pictures

Whether a camera is live depends on how fast your connection is, not on where you are. The page measures it, and plays as many live as it
can carry, up to six at once unless you change that. The rest show still pictures, taken again every few seconds. The camera you choose comes first.

Under each picture it says what you are looking at:

- **Live** is live video.
- **Picture 3 seconds old** is a still. After a minute it gives the time instead, such as "Picture from 6:05pm".
- **Slow link** or **Live video failed** means that live was tried and did not hold. The page tries again after a minute.

A line at the top says how many are live and, when none is, why. A phone or tablet can be kept to stills with **Use still pictures only on
this device**, under the cameras on Home.

## Away from home

| How you are connected | What you get |
|---|---|
| **Tailscale** | Live video where the connection is fast enough, and stills where it is not |
| **Indigo Reflector** | Stills only, slowed down, and they stop after ten minutes if you do not touch the page |

**Please do not use the Reflector to watch cameras.** Everything it carries goes through Indigo's own servers, and camera pictures are by far the
quickest way to pass what they allow. [Away from home](remote-access.md) has more on both.

**What it uses.** One live camera on the smaller picture takes about 1 megabit a second, which is some 450 MB an hour. Six take about 3.6 GB an hour.
That matters on a phone's data plan. The Cameras page shows what it is using under **How the pictures come**.

## Home and the room pages

Home has one camera at the top, and the others marked **On Home** further down. The one at the top is the first of them unless you choose another under
**Picture at the top of Home** in Settings. Tap a picture, and Cameras opens with that camera large.

A camera that has been given a room shows on that room's page too, as a still. [The Cameras page](pages/cameras.md) has its own notes.

When nobody is looking, the plugin takes one picture from each camera every five minutes, to check that it still answers. So the first picture you see may
be a few minutes old, with a fresh one about two seconds later.

## Camera makes

Every maker puts the video at its own place on the camera. For the makes below the plugin knows
the usual place, so you choose the make on the Settings page and it works out the rest from
the camera's network address, which Settings calls **Host**. The box under the make shows that address in grey, so you can see what it
will use. **Stream** picks the full picture (main) or the smaller one (sub2, the default), which
is kinder to a wall tablet and the network.

| Make | Full picture (main) | Smaller picture (sub2) | Tried here |
|---|---|---|---|
| Dahua | `/cam/realmonitor?channel=1&subtype=0` | `/cam/realmonitor?channel=1&subtype=2` | Yes |
| Hikvision | `/Streaming/Channels/101` | `/Streaming/Channels/102` | Yes |
| Amcrest | `/cam/realmonitor?channel=1&subtype=0` | `/cam/realmonitor?channel=1&subtype=1` | No |
| Lorex | `/cam/realmonitor?channel=1&subtype=0` | `/cam/realmonitor?channel=1&subtype=1` | No |
| Annke | `/Streaming/Channels/101` | `/Streaming/Channels/102` | No |
| Reolink | `/Preview_01_main` | `/Preview_01_sub` | No |
| TP-Link Tapo | `/stream1` | `/stream2` | No |
| Axis | `/axis-media/media.amp?videocodec=h264` | the same, with `&resolution=640x360` | No |
| Foscam | `/videoMain` on port 88 | `/videoSub` on port 88 | No |
| Uniview | `/media/video1` | `/media/video2` | No |

Every address starts `rtsp://` and the camera's Host, on port 554 unless the table says
otherwise. Only Dahua and Hikvision have been tried on real cameras here. The rest come from
each maker's own support pages, checked in September 2026, so if yours shows nothing, the list
below is the first place to look, and I would be glad to hear what worked.

**If your model differs**, type its address into the box under the make and the plugin uses that
instead, with the Stream choice greyed out because the address names the stream. Clear the box
to go back to the usual one.

### What catches people out, make by make

- **Dahua.** The smaller picture here is the camera's *third* stream (`subtype=2`), because that
  is what the cameras this was built on use. Plenty of Dahua models only have two, so if a
  Dahua shows nothing on sub2, choose main, or type the address with `subtype=1`.
- **Amcrest.** Amcrest cameras are Dahua inside and use the same addresses. Some of the Amcrest
  Smart Home range (the ASH models) are reported not to offer a stream to anything but
  Amcrest's own app.
- **Lorex.** Only some Lorex cameras are Dahua inside, and Lorex does not say which. A Wi-Fi or
  app-only Lorex camera may have no stream at all. A camera plugged into a Lorex recorder
  rather than your network is reached through the recorder, which the plugin cannot do yet.
- **Annke.** Annke cameras are Hikvision inside. Newer firmware will not stream until the
  camera has been set up with a password. The C800 sends only H.265, which most browsers cannot
  play live, so it will show pictures but not live video.
- **Reolink.** Newer firmware ships with the stream switched **off**. Turn on RTSP in the
  Reolink app or web page under Network, Advanced, Port Settings. Battery Reolinks have no stream
  of their own. Older firmware may want `/h264Preview_01_main` and `/h264Preview_01_sub` instead,
  and 4K models send H.265 on the full picture, so keep those on sub2.
- **TP-Link Tapo.** The stream needs a separate **camera account**, made in the Tapo app under
  the camera's Advanced Settings. It is not your Tapo login, and it is the one to put in Camera
  Logins in Configure. Battery models (C410, C420, C425 and the D230 doorbell) have no stream,
  and some others only when wired. Dual-lens models use `/stream6` and `/stream7` for the second
  lens.
- **Axis.** The plugin asks for H.264, because a camera left on H.265 will not play live in most
  browsers. The smaller picture asks for 640 by 360. A camera that cannot give that size refuses
  it, so type the address with a size your camera offers, or use main.
- **Foscam.** Most Foscam cameras stream on port 88, but some newer ones use 554 (the C1 and
  several of the V3 models among them). If port 88 shows nothing, type the address with 554.
  The oldest Foscam cameras have no stream at all.
- **Uniview.** The addresses here are for cameras. A Uniview recorder uses a different form.
  Dual-lens cameras use `/media2/video1` for the second lens.

## Any other make of camera

For a make not in the list, choose **other** and type the camera's whole address into the box,
such as `rtsp://192.168.1.50:554/stream1`. The camera's manual or its maker's website gives the
right one, and many cameras list it in their own settings pages. Most offer a smaller second
stream as well, so use that one if you can.

Three rules apply to any address you type, and the Settings page says which one an address
breaks:

- It must start `rtsp://` or `rtsps://`, and point at the same address as the camera's Host.
- It must not carry a user name or password. The login is added for you, from Configure.
- It may not hold spaces, quotes or `#`.

Each camera needs an address of its own, because the plugin tells cameras apart by it. Cameras
whose video comes through a recorder, such as UniFi Protect or a Synology, all share the
recorder's address, so only one of them can be added that way for now.

## A camera with a login of its own

When every camera has the same login, **Camera User** and **Camera Password** in Configure are all you need. If one has a login of its own, put it in **Camera
Logins** in Configure, against that camera's address:

```json
{"192.168.1.50": {"user": "admin", "password": "its password"}}
```

Put a comma between one camera and the next, and restart the plugin. The box shows its passwords, and they are kept as plain text. If you keep your passwords in [an `IndigoSecrets.py` file](configuration.md#credentials-in-indigosecretspy), the same thing can go there as `CAMERA_LOGINS`.

## The camera login goes only to approved addresses

Anybody who has your Indigo key could change a camera's address on the Settings page, and so have your camera password sent somewhere else. To stop that, the
plugin sends the shared login only to addresses that were there when you last pressed **Save** in **Configure**, on the Indigo Mac.

So **after you add a camera or change its address, open Configure, press Save, and restart the plugin.** Until you do, that camera gets no login and
its picture stays empty. Settings and Indigo's log both say which one is waiting.

## Recordings

The plugin does not record anything. If a Synology box with Surveillance Station records your cameras, you can play it back on
[Recordings](pages/recordings.md).

## If there is no picture

- The picture itself says why: "No picture from this camera", "Its picture is taking too long" or "Can't reach the house".
- Check that you did steps 2, 5 and 6 above. That is the usual cause with a new camera.
- Look at [what catches people out](#what-catches-people-out-make-by-make) for your make.
- If go2rtc stops, the plugin starts it again by itself, and Health says so when it will not stay up.

The technical side, with the network ports, is in [Technical notes](architecture.md#how-the-camera-video-gets-to-the-browser).
