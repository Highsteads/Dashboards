---
title: Guest
parent: Every page
nav_order: 25
---

# Guest

Open this page on a device that should be able to look and not touch, such as a tablet on the wall or a visitor's phone. It
pairs the device as a guest and then opens Home.

It works only with an invitation, which is the code after the `#` in the address. **Plugins → Dashboards → Show Guest Access Info** writes an address in
Indigo's log that lets in one device, once, within ten minutes. **Settings**, under **Guests**, has one that goes on working until you rotate it.
Open the whole address, code and all.

## What it shows

One card, which says one of three things:

- **Setting up guest access.** This takes less than a second.
- **Guest access is ready.** "This device can look, but switch nothing." Then Home opens.
- **This device was not paired.** It says why, with a **Try again** button: the address has no invitation in it, or the invitation has been
  used, has run out or was taken back, or the house did not answer. A guest can be paired only on the Mac's own network, over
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

**Keep the address in Settings to yourself.** Anybody on the Mac's own network or on your Tailscale who has it can become a guest. For a visitor, use the
one from the menu, which works once. Every guest holds the same pass, though, so rotate the link when a visitor should no longer be able to look.
Before version 3.116.0 no invitation was needed.

## Taking it back

- **Every guest at once:** choose **Plugins → Dashboards → Rotate Guest Link and Camera-Stills Folder**. Each guest device is then shut out until you
  give it a new address. The old ones have stopped working.
  A camera already playing live on a guest's device can go on until its page is closed or reloaded.
- **One device:** press **Reset connection** on [This screen](menu.md#this-screen) on that device, or clear the browser's data for the site.

Guest access means something only while **Auto-seed the API key to LAN browsers** is off in Configure, as it is on a new install. With
it on, any device on your network can be given the full key.
