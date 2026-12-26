---
title: Getting started
nav_order: 4
---

# Getting started

About ten minutes from the download to a Home page on your phone. Leave the cameras until the rest works, as they are
the only part with other programs to install.

Read [What you need](what-you-need.md) first. In short: a Mac that stays on, Indigo 2025.2, and an Indigo API key.

> **Would you sooner not do this yourself?** [Claude Code or Codex can set it up for you](set-up-for-me.md) from two
> sentences that you paste in. [Start with nothing but Claude](no-coding-needed.md) is the same journey
> with Claude Code doing the typing. It needs a paid Claude plan.

## An Indigo API key

An API key is a long code, like a password, that lets another program read and switch your Indigo devices. The
dashboards cannot show anything without one.

**From your Indigo account.** Indigo's guide says that this needs an active Up-to-Date subscription and an activated Reflector.

1. In Indigo, choose **Indigo → Start Local Server** and tick **Enable OAuth and API Key authentication**.
2. Open the [Authorizations page of your Indigo account](https://www.indigodomo.com/account/authorizations) and sign in.
3. Under **Add an API Key** choose your server, press **Add API Key**, and copy the key.

**Or a key of your own.** Indigo can use a key that you make up yourself and keep in a file on the Mac, which it calls a **local secret**. It needs no
account and no internet connection. [Indigo's guide to its web server](https://docs.indigodomo.com/2025.2/user/remote-access/web-server/) says
how to write the file, under Local Secrets. Restart Indigo's server afterwards.

Keep it as safe as a door key, because anybody who has it can control your house.

## Install

1. Go to the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest) and download `Dashboards.indigoPlugin.zip`
2. Unzip the downloaded file — you will get `Dashboards.indigoPlugin`
3. Double-click `Dashboards.indigoPlugin` — Indigo will install it automatically, and asks whether to enable it
4. Open **Plugins → Dashboards → Configure**, paste your key into **Indigo API Key**, and press **Save**
5. Choose **Plugins → Dashboards → Open Dashboards in Browser**, which opens them on the Mac

**On any other device at home**, open `http://192.168.1.10:8176/public/dashboards/`, with your Mac's own network address in place of `192.168.1.10`. The Mac
shows its address in **System Settings → Network**.

The rest of Configure can wait. [Configuration](configuration.md) goes through every box.

## Pairing a browser

Each browser has to be given the key once, which I call pairing. Do it for each phone, tablet and computer of your own.

**The usual way is a setup link:**

1. On the Indigo Mac, choose **Plugins → Dashboards → Generate One-Time Setup Link (+QR)**. It writes two web
   addresses in Indigo's log.
2. Open the first one on the device. Or point the phone's camera at the square code that opens by itself in the browser on the Indigo Mac's own screen.

That is all. The link works once, and stops working after ten minutes. Until then it is as good as your key, so do not send or post it.

**Other ways:**

- **Type the key in.** A browser that has not been paired shows **Connect this browser to the house** on Home, with a box for the key.
- **Let devices pair themselves.** Tick **Auto-seed the API key to LAN browsers** in Configure, and any browser on your home
  network or Tailscale is paired the first time it opens a page. It is off on a new install, because it gives the full key to
  **every** device that asks, a visitor's phone included.
- **Pair a guest.** A guest's device can look and not touch. See [Guest devices](remote-access.md#guest-devices).

To make a browser forget its key, press **Reset connection** on [This screen](pages/menu.md#this-screen), which is under **System**.

### Which networks are trusted

Most people can skip this. Live video, recordings, guest devices, trip maps and devices that pair themselves use a part of the
plugin that answers only:

- the Indigo Mac itself
- the network the Mac is plugged into
- any device on your Tailscale, those of anybody you have invited to it included
- any other network you add in **Extra trusted networks**, in Configure

So a visitor on a separate guest Wi-Fi is refused. If your own phones are on a different network from the Mac, add that network,
written like `192.168.2.0/24`, with commas between several. If you do not know what that means, you probably have one network
and need do nothing.

If the plugin cannot work out the Mac's network, it trusts only the Mac and Tailscale, and says so in the log. A setup link works
from any network that can open the pages.

## The first five minutes

1. **Rooms.** On Home choose **System**, then **Settings**. On a phone System is under **More**. Under **Rooms** tick the Indigo device
   folders that are rooms, and press **Save**. Until you do, only folders with common names, such as Kitchen or Hall, may appear. If your devices are not in a
   folder for each room, sort them in Indigo first.
2. **Cameras**, if you have them. See [Cameras](cameras.md).
3. **Check it.** **Plugins → Dashboards → Test Dashboards Setup** looks at everything and writes a line for each in Indigo's
   log. SKIP against something you do not have is not a fault.
4. **Put it on the Home Screen.** On an iPhone or iPad open Home in Safari, tap Share, then **Add to Home Screen**. On a Mac
   it is **File → Add to Dock** in Safari. It then opens like an app.
5. **Set up this screen.** [This screen](pages/menu.md#this-screen) has the choices for the device in your hand: the look, the
   size of the text, the page it opens on, and whether it is a panel on a wall.

To use it away from home, see [Away from home](remote-access.md).

## Extra scripts

A few small scripts in the `scripts` folder on GitHub add the Nights view on History and an hourly check of Indigo's log for errors. They
are optional. See [How it works](how-it-works.md#companion-scripts).

## Upgrading

Download the new version and double-click it, as before. Your settings are kept. Then reload any dashboard page that has
been open for days, on a wall tablet for instance, so that it uses the new version too.
