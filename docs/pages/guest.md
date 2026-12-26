---
title: Guest
parent: Every page
nav_order: 25
---

# Guest

Open this page on a device that should be able to look and not touch, such as a tablet on the wall or a visitor's phone. It
pairs the device as a guest and then opens Home.

The address is your usual one with `guest.html` at the end, such as `http://192.168.1.10:8176/public/dashboards/guest.html`. It is also in Settings, under Guests, and
**Plugins → Dashboards → Show Guest Access Info** writes it in Indigo's log. If what you see there starts `http://127.0.0.1`, put the Mac's own address in place of `127.0.0.1`.

## What it shows

One card, which says one of three things:

- **Setting up guest access.** This takes less than a second.
- **Guest access is ready.** "This device can look, but switch nothing." Then Home opens.
- **This device was not paired.** It says why, with a **Try again** button. A guest can be paired only on the Mac's own network, over
  Tailscale, or on a network you have added. See [Which networks are trusted](../getting-started.md#which-networks-are-trusted).

If the device held the full key before, it is taken away.

## What a guest can do

A guest can open Home, every room, Weather, Air, Energy, Heating, Cameras, What's on and This screen. The other pages are left out
of its list. [Find](../using.md#find) works, and offers only those pages and what is in them.

A guest cannot switch anything. The switches are drawn, and a press on one says "This device has read-only guest access".

## What a guest can see

**It is not a private view.** A guest's device can see who is home, which doors and windows are open, when the house is empty, and the
live cameras. It is not sent recordings, passwords, keys, PINs, your house's internet address, or the names of the devices on your Wi-Fi.

It sees none of Indigo's variables unless you name them in `guestVariables`, in Settings, under All the settings as text.

**The address is not a secret.** Any device on the Mac's own network or on your Tailscale can open this page and become a guest, invited or not, and there is no setting to
turn that off. Put visitors on a separate guest Wi-Fi, which the plugin refuses.

## Taking it back

- **Every guest at once:** choose **Plugins → Dashboards → Rotate Guest Link and Camera-Stills Folder**. Each guest device then has to open the
  address again. One that is still on your network can do that.
- **One device:** press **Reset connection** on [This screen](menu.md#this-screen) on that device, or clear the browser's data for the site.

Guest access means something only while **Auto-seed the API key to LAN browsers** is off in Configure, as it is on a new install. With
it on, any device on your network can be given the full key.
