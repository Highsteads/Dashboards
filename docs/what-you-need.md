---
title: What you need
nav_order: 2
---

# What you need

This page says what the dashboards need, what each extra costs, what goes out of your house, and what the
plugin cannot do. Have a read before you install it.

## What you must have

| You need | Why |
|---|---|
| **A Mac that stays on, running Indigo 2025.2** | Indigo and this plugin both run on it. When the Mac is asleep or off, there are no dashboards. I have not tested earlier versions of Indigo |
| **Indigo's web server switched on** | It hands out the pages. It is part of Indigo: in **Indigo → Start Local Server** tick **Allow remote access**, and give it a user name and a good password |
| **An Indigo API key** | A long code that lets a web page read and switch your devices. Indigo's guide says that a key from your Indigo account needs an active Up-to-Date subscription and an activated Reflector. Without those you can make your own key on the Mac. [Getting started](getting-started.md#an-indigo-api-key) has both ways |
| **A phone, tablet or computer with an up-to-date browser** | Safari, Chrome, Edge and Firefox all work. There is no app to install |
| **An internet connection when you first start it** | Indigo fetches two small free add-ons for the plugin, one for QR codes and one for shrinking camera pictures |

That is enough for Home, the room pages, Heating, What's on, Scenes, Night check and alerts by email (once Indigo itself can
send email), as long as Indigo already has the devices. The plugin does not talk to your lights or heating itself. It shows and
switches what is in Indigo, so **a device that Indigo cannot see will not appear here**.

## What is optional

Without one of these, the page that needs it says so or is left out, and the rest carries on.

| For this | You also need | What it costs |
|---|---|---|
| **Everything away from home, live cameras included** | [Tailscale](remote-access.md), on the Mac and on each device. Live cameras may need one more step, which that page explains | Free for personal use |
| **A quick look away from home** | [The Indigo Reflector](remote-access.md#the-indigo-reflector) | Part of an active Indigo Up-to-Date subscription |
| **Cameras** | Network cameras that give out a standard video stream, and two free programs on the Mac, ffmpeg and go2rtc. See [Cameras](cameras.md) | The programs are free |
| **Recordings from the cameras** | A Synology box running Surveillance Station | Yours to check with Synology |
| **History and charts** | The SQL Logger plugin, switched on. It comes with Indigo, and it only knows what happened after you turned it on | Free |
| **Energy, solar, battery and money** | A Sigenergy solar and battery system, and my [SigenEnergyManager](https://github.com/Highsteads/SigenEnergyManager) plugin. **That plugin does more than read: it can charge your battery and sell from it.** Read its own guide first. The money pages also expect Octopus Energy, which is a British supplier | The plugin is free |
| **Car charger** | A myenergi Zappi and my own Zappi plugin, **which I have not published yet**, so for now nobody else can use this page | |
| **The forecast** | An OpenWeatherMap key for its One Call 3.0 service | See OpenWeatherMap's own page for what is free. The plugin asks about 24 times a day |
| **Outside weather** | An Ecowitt weather station in Indigo | |
| **Wi-Fi pages** | UniFi equipment and my UniFiHealth plugin, 0.2.0 or later | The plugin is free |
| **Air purifiers** | A Levoit purifier and the Levoit plugin | The plugin is free |
| **Heating boosts and one-hour changes** | My EvoHomeControl plugin. Reading and setting temperatures works with any thermostat in Indigo | The plugin is free |
| **Alerts on your phone** | The Pushover plugin and a Pushover account. Alerts can go by email without it | Pushover charges for its app |
| **Trip maps** | A script of your own that makes the maps. See [Trips](pages/trips.md) | |

**You do not need Claude to run any of this.** I used Claude to build it, and it can install the plugin or make
new pages for you. Claude Code needs a paid Claude plan. See [Let Claude or Codex set it up](set-up-for-me.md) and [Start with nothing but Claude](no-coding-needed.md).

## At home or away

At home, a device on the same network as the Mac needs nothing more. Away from home you need a way in, and there
are two. **I recommend Tailscale. The Reflector will do for a quick look, but not for cameras.**

| | Tailscale | Indigo Reflector |
|---|---|---|
| **Good for** | Everything | Checking a reading, or switching something |
| **Cameras** | Live, where the connection is fast enough | Still pictures only, and not many of them |
| **Recordings, trip maps, guest devices** | Yes | No |
| **Limit** | None set by Indigo | Indigo may slow it, or limit it for a time, above about 200 MB a day on average |
| **What it carries** | Your device talks to your Mac | Everything goes through Indigo's own servers, which they pay for |

[Away from home](remote-access.md) has how to set up each one.

## What leaves your house

The dashboards have no cloud account, they do not report back to me, and your readings are not kept anywhere but
your own Mac. Some things do go out, and only if you use them:

- **The Indigo Reflector** carries every page, reading and picture you open through it, by way of Indigo's servers.
- **Tailscale** has your account and the list of your devices. What passes between them is encrypted.
- **The forecast** sends your house's position to OpenWeatherMap, once an hour.
- **Alerts** go through Pushover or your email provider, with the words of the alert.
- **The money pages** ask Octopus for its public prices.
- **Your Indigo API key** is checked with your Indigo account by Indigo itself. Indigo also has a kind of key that is
  only ever checked on the Mac, see [Getting started](getting-started.md#an-indigo-api-key).

The other plugins you use, SigenEnergyManager and the Zappi one among them, have connections of their own. Their
own pages say what those are.

## Who can get in

- **Anybody who has your API key can control your house.** A paired phone holds that key, so treat a lost phone as
  a lost door key. Withdraw the key, make a new one, put it in Configure, and pair each of your devices again.
- **The page files are not secret.** Anybody on your network can open them, and so can anybody who has your
  Reflector address. Without the key they show no readings and switch nothing. Those files do hold
  the names and network addresses of your cameras, your rooms, your favourites and links, the names of your cars, and the times of
  sunrise and sunset, from which somebody could work out roughly where you live.
- **A guest can look round your house.** A device you invite with a [guest address](pages/guest.md) sees who is in, which doors are open and
  the live cameras, and can switch nothing. A device with neither that address nor your key sees no states and no
  cameras. Before version 3.116.0 any device on your network could let itself in, so if you are updating, rotate the guest link once.
- **Ticking "Auto-seed the API key to LAN browsers" gives every device at home full control**, invited or not. Leave it off unless
  you trust everything on your network.
- **The PIN is not a lock.** It slows down somebody who picks up a shared tablet.
- **Passwords you type into Configure are stored as plain text** on the Mac, as Indigo does for every plugin.
- **Never open a port on your router for this plugin.** Tailscale does the job without one.

## What it cannot do

- **It was built for my house and tested there.** I have a Sigenergy battery, a Zappi, Honeywell Evohome heating, and
  Dahua and Hikvision cameras. Other makes should work where the guide says so, but I have not tried most of them.
- **It is not an alarm or a safety system.** Do not rely on it for smoke, water, security or anybody's health. If the
  Mac, the network or Indigo stops, so does this.
- **It does not work without the Mac.** A page that loses touch with the house says that it has, and shows the
  last readings or none.
- **There is no support line.** I do this for fun. Tell me about a problem on
  [GitHub](https://github.com/Highsteads/Dashboards/issues) or the Indigo forum and I will do my best.

## How long it takes

About ten minutes for a first Home page on your phone, and more for the cameras. Then have a go at the
[Settings page](pages/settings.md), because the rooms are not right until you have told the plugin which of your
Indigo folders are rooms.

Next: [Getting started](getting-started.md).
