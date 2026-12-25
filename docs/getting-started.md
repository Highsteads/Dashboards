---
title: Getting started
nav_order: 3
---

# Getting started

Ten minutes from download to your own Home page on a phone, if the cameras can wait. The cameras are the
only part with anything to install by hand.

> **Would rather not do any of this yourself?** [Start with nothing but Claude](no-coding-needed.md)
> is the same journey with Claude Code doing the typing — installing the plugin, the camera tools,
> an MCP server and Tailscale, and then building the pages you actually want.

## What you need

- **Indigo 2025.2** (Python 3.13). The pages are served by Indigo's own web server on port 8176.
- **An Indigo API key.** Every page reads live data through Indigo's REST API with a Bearer token,
  so a browser has to hold one. Make a key on the
  [Authorizations page of your Indigo account](https://www.indigodomo.com/account/authorizations),
  or create a local secret in the install folder's `Preferences/secrets.json` (Indigo's Web Server
  documentation covers both). The plugin never writes the key into anything under `/public/`, a
  browser is given it once and keeps it locally.
- **Device folders that mean rooms.** The room pages are built from Indigo device folders. With
  nothing configured the plugin uses one house's folder names and yours will produce no rooms — so
  the first thing to do after installing is tick your folders on the Settings page.

Everything below is optional, and every page that depends on something says so rather than
showing an empty chart:

| Optional piece | What it unlocks |
|---|---|
| **ffmpeg** and **go2rtc** (Homebrew) | The Cameras page and the cameras on Home and on room pages. Both are required. Without either the plugin logs a warning and shows no streams. See [Cameras](cameras.md) |
| **SQL Logger** plugin (ships with Indigo) | The History page (its Day, Nights and Chart views), the check on Home that finds a device not behaving as it usually does, what each plug has cost on past days, how far apart the meters read, the last 24 hours on a meter's own page and the chart on a radiator's own page |
| **PostgreSQL** behind the SQL Logger | Supported as an alternative backend to SQLite. Reads go through the `psql` client, so Postgres.app or the `postgresql` client package must be installed. Use **Plugins → Dashboards → Test History Connection** before relying on it |
| **SigenEnergyManager** plugin | The Energy, Battery plan, Battery health, Solar, Energy history, Power flow, Money, The whole bill and Paid on top pages, and the battery and solar on Home. Without it the list of sections leaves those pages out, Home leaves out its battery and money cards, and a bookmark to one of them opens Home instead. Plugs still lists every meter, without the figures that need the inverter: what nothing measures, and how far out each meter's voltage is |
| **EvoHomeControl** plugin | A boost, a bypass of the summer shut-off and a change that lasts for an hour, on the Heating page. With version 1.36.0 or later the page also says why a radiator is set as it is. Temperatures and settings work with any thermostat |
| **UniFiHealth** plugin (v0.2.0 or later) | The Wi-Fi pages |
| **OpenWeatherMap** key | The day's forecast on Home and Weather, with sunrise and sunset |
| A **Synology** running Surveillance Station, and a user of its own on it | The Recordings page: playing back what the cameras recorded (3.93.0). See [Recordings](pages/recordings.md) |
| A script of your own that saves maps in the `Trip Maps` folder | The Trips page: a map of each trip (3.111.0). See [Trips](pages/trips.md) |
| **Pushover** plugin and a user key | Alert rules sent to your phone (3.47.0). Without it a rule can still email you, through Indigo's own mail settings, or raise a browser notification. See [Alerts](using.md#alerts) |
| **Pillow** and **qrcode** | Camera thumbnails and setup-link QR codes. These install themselves from `requirements.txt` the first time the plugin starts |
| **The companion scripts** in `scripts/` | The Nights view on the History page, and the hourly error watch behind the Alerts page and the things to look at on Home. Copy the ones you want into Indigo's `Python Scripts` folder. The plugin picks them up on its next tick and logs which are missing at startup. See [How it works](how-it-works.md#companion-scripts) |

## Install

1. Go to the [Releases page](https://github.com/Highsteads/Dashboards/releases/latest) and download `Dashboards.indigoPlugin.zip`
2. Unzip the downloaded file — you will get `Dashboards.indigoPlugin`
3. Double-click `Dashboards.indigoPlugin` — Indigo will install it automatically, and asks whether to enable it
4. **Cameras only:** `brew install ffmpeg` and `brew install go2rtc` (or download the go2rtc binary
   and set its path under Configure). The rest of the plugin works without them.
5. Enter credentials under **Plugins → Dashboards → Configure** — at minimum the Indigo API key,
   plus the camera user and password if you have cameras. See [Configuration](configuration.md)
   for what each field does and for the `IndigoSecrets.py` alternative.
6. Open `http://<indigo-host>:8176/public/dashboards/index.html` — or pick
   **Plugins → Dashboards → Open Dashboards in Browser**.

> **Using Claude Code?** It has shell access and can install both camera binaries, install the
> plugin and fill in the credentials for you — no other plugins or MCP servers needed. See
> [Claude Code and MCP tools](claude-code.md).

## Pairing a browser

The pages themselves are public files. What a browser needs is the API key, and there are four
ways it can get one:

- **A one-time setup link — the usual way.** **Plugins → Dashboards → Generate One-Time Setup Link
  (+QR)** writes a link (and a QR code) into the log. Open it on the device, or scan the QR with
  the phone's camera, and `setup.html` stores the key and burns the token, so the link cannot be
  used twice. Unredeemed links expire on their own. Do this once for each of your own devices.
- **The Connect form.** A browser that is not paired shows **Connect this browser to the house** on Home,
  which says how to use a setup link and also takes the key typed in by hand. Whichever way it is paired, it then goes
  on to the page that you first opened (3.115.0).
- **Auto-seeding on the LAN.** With *Auto-seed the API key to LAN browsers* ticked under Configure,
  a new browser on the home network or the tailnet pairs itself on first visit through the plugin's
  own port 8177. It is off for a new install from 3.46.0, because it hands the full key to every
  device that asks, a visitor's phone on your Wi-Fi included, and that key controls the house.
  Installs from before 3.46.0 keep the setting they had, and the plugin logs once to say so.
- **Guest pairing.** For a wall tablet or a visitor's phone that should only look, **Plugins →
  Dashboards → Show Guest Access Info** logs a pairing URL. The device gets a guest token instead of
  the key, so it cannot switch anything, and it reads only the device states and the variables you
  allow (see [Guest devices](remote-access.md#guest-devices)). Home network and Tailscale only.
  With auto-seeding on, a guest device could simply ask for the full key instead, so a guest link
  only means something with it off.

To make a browser forget its key, press **Reset connection** on [This screen](pages/menu.md#this-screen), the
last page under **System** in the list of sections.

### Which networks are trusted

Auto-seeding, guest pairing, live camera video, recordings and the pictures of trip maps all go through the plugin's port 8177, and from
3.60.0 that port answers only these:

- **the Indigo Mac itself**
- **Tailscale** — any device on your tailnet
- **the network the Indigo Mac is plugged into** — worked out from the Mac's own network settings,
  and checked again every five minutes, so a change of address is picked up without a restart
- **any network you add** under **Plugins → Dashboards → Configure → Extra trusted networks**

Every other network in the house is refused, an IoT network or a guest Wi-Fi included, even though
it is just as "private" as the main one. Before 3.60.0 the port trusted any private address, so with
auto-seeding on, a smart plug or a visitor on the guest Wi-Fi could have asked for the full API key.

If your own phones and tablets are on a different network from the Indigo Mac, add that network in
the Extra trusted networks field, written like `192.168.2.0/24`, with commas between several.
Leave it blank if they share the Mac's network, which is the usual case. Should the plugin ever fail
to work out the Mac's network, it trusts only the Mac and Tailscale until it can, and says so once
in the event log, naming that field. A one-time setup link works from any network, so it is always
the way to pair a device that is refused.

## The first five minutes

1. **Rooms.** Open Home and choose **System**, then **Settings**, in the list of sections. On a phone System is
   under **More**. Under **Rooms** tick the Indigo device folders that are your rooms, and press **Save**. The
   rooms are then on Home and on [Every room](pages/menu.md#every-room).
2. **Cameras.** Under **Cameras** add each camera's address, name and make (ten makes are
   in the list, and **Other** takes the camera's own RTSP address — see
   [Camera makes](cameras.md#camera-makes), which also lists what catches people out with each), and tick **On
   Home** for the ones you want there. Then, on the Indigo Mac, open **Plugins →
   Dashboards → Configure** and press **Save**: that approves the new addresses for the shared camera
   login (see [Cameras](cameras.md#the-camera-login-goes-only-to-approved-addresses)). Camera changes
   need a plugin restart, and the page says so when you save.
3. **Check it.** **Plugins → Dashboards → Test Dashboards Setup** runs every check in one go —
   API URL and key, camera credentials and list, room folders, the SQL Logger history, the public
   pages folder, the liveness stamp, and whether SigenEnergyManager is present — and logs a verdict
   per line. An optional piece that is absent is a SKIP, not a failure.
4. **Pin it.** On an iPhone or iPad, open Home in Safari, tap Share, then **Add to Home
   Screen**. On a Mac, Safari's **File → Add to Dock…**. The dashboard then opens full-screen like
   an app, and links stay inside it. Chrome's and Edge's install icon only appears on a secure
   (`https://`) address, which the usual `http://…:8176` one is not, see
   [Notifications and install need HTTPS](remote-access.md#notifications-and-install-need-https).
5. **Set up the screen in your hand.** [This screen](pages/menu.md#this-screen) has the choices that belong to one
   device: which of [the two looks](using.md#the-two-looks) it has, which page it opens on, and whether it is a
   panel on a wall.

## Upgrading

Download the new zip and double-click the bundle as before. Indigo replaces the old one. The plugin
mirrors its pages into Indigo's public folder every time it starts, so there is nothing else to
copy. **After upgrading past v2.70, reload any dashboard tab that has been open for days** — a wall
tablet running old JavaScript can poll a restarting plugin in a way that stalls the web server for
about five minutes, and the newer pages know not to.
