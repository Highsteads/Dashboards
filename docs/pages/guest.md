---
title: Guest
parent: Every page
nav_order: 25
---

# Guest — `guest.html`

Open it on a device you want to be able to look but not touch. It pairs, then opens Home
about a second later. The address to open is on the Settings page under Guests, and **Plugins →
Dashboards → Show Guest Access Info** logs it too.

## What it shows

A single card, which says one of three things:

- **Setting up guest access.** — while it pairs, which takes well under a second.
- **Guest access is ready.** — "This device can look, but switch nothing." Then it
  opens Home.
- **This device was not paired.** — with the reason and a **Try again** button. Guest pairing works on the Indigo
  Mac's own network and over Tailscale, plus any network added under Configure → Extra trusted networks.

## How it works

It fetches `guest-bootstrap` from the plugin's proxy on port 8177, with a four-second abort. On
success it stores the returned guest token in `localStorage` and removes any full API key that was
there — so a device that previously held the key is demoted rather than left holding both. The proxy
answers only the trusted networks (see
[Which networks are trusted](../getting-started.md#which-networks-are-trusted)), which is what keeps
guest access to your own network and Tailscale.

## What a guest device can do

View the pages that work without the API key: Home, every room, Weather, Air, Energy (the first page of it, with what is going on now), Heating, the
live cameras, What's on, Wi-Fi and This screen. The menu leaves out the others. Opened by its
address, one of those goes back to Home, or says that there is nothing to show. Control nothing: the
switches are there, and a press on one brings up a box that says "This device has read-only guest
access". [Find](../using.md#find) works there too, and offers only those pages, the rooms and the things in them: no scenes and no
settings.

A guest device cannot switch anything: it holds no API key, so that is not a matter of the
interface politely hiding buttons. It is not a private view, though. It reads every device's name
and state through the plugin (all but a state named as a password, a key or a pairing code), which
tells whoever holds it who is home, which doors and windows are
open and when the house is empty, and it can watch the cameras, live or as still pictures, at home and
over Tailscale. It is not told where the pictures are kept, and it cannot see the recordings. Until 3.114.0
still pictures needed the API key, so a guest often saw black boxes. The house's address on the internet and the names of the devices on its Wi-Fi are left out of what it is sent, from 3.113.0. Indigo variables are hidden from it unless you name them in `guestVariables` (in Settings, under All the settings as text, none by default, from 3.46.0). So
give a guest link to a device you would let watch the house, not to anyone passing through, and
withdraw it with **Plugins → Dashboards → Rotate Guest Link and Camera-Stills Folder**, which cuts
off every guest device at once.

A guest link only means something while *Auto-seed the API key to LAN browsers* is off (the default
for a new install from 3.46.0): with it on, any device on your network, a guest's included, can ask
the plugin for the full key instead.

## Worth knowing

- Pairing is per-browser. Clearing site data un-pairs the device and it will need the URL again.
- So does **Reset connection** on [This screen](menu.md#this-screen) (3.115.0). It asks first, and the device is not
  given the full key in the pass's place, even with auto-seeding on, until somebody enters the key or a setup link there.
- Rotating the guest link (the menu item above) un-pairs every guest device together, each needs
  the URL again, which is the same address, with a new token behind it.
- A wall tablet is the intended case. A visitor's phone on your Wi-Fi is the other.
