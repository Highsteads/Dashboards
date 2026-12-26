---
title: Configuration
nav_order: 7
---

# Configuration

There are three places a setting can come from, and one of them wins.

1. **The Settings page** (`settings.html`, under **System** in the list of sections). The first Save writes
   `dashboards_config.json` into the plugin's Preferences folder, and from then on that file is the
   single source of truth for favourites, your links, cameras, room extras, hidden scenes,
   security and the other keys below. A change to the cameras needs a plugin restart, because their video
   streams are set up when the plugin starts. Everything else applies at once.
2. **The Configure dialog** (**Plugins → Dashboards → Configure**). Credentials, the history
   backend, the weather key, the carbon region, logging and the reflector switch live here. These
   are things a web page should not be able to change.
3. **`IndigoSecrets.py`**, optional. A single file of credentials that I share across all my
   plugins. If it exists, its values win over the matching Configure fields. Nobody else needs it,
   because every key has a Configure field — see [the end of this page](#credentials-in-indigosecretspy).

## The Configure dialog

Open it with **Plugins → Dashboards → Configure…**. The fields, in the order the dialog shows them:

| Field | What it does |
|---|---|
| Indigo API URL | The address of Indigo's web server, such as `http://192.168.1.10:8176`. Leave it blank for the Indigo Mac itself on the usual port 8176, and fill it in only if your web server uses another port. The "use this at home" link the pages offer over the reflector takes its start and port from here |
| Indigo API Key | The Indigo API key — the long code Indigo gives other programs so they can read and control your devices. The plugin uses it for its own checks, for guest devices and for setup links. It is never written into any public file |
| Camera User / Camera Password | One camera login, shared by every camera that has no login of its own, whatever its make. Only needed if you have cameras. Pressing **Save** here approves the camera addresses saved on the Settings page at that moment, and the login is only ever sent to approved addresses — so after adding or changing a camera, come back here, press Save and restart the plugin. See [Cameras](cameras.md#the-camera-login-goes-only-to-approved-addresses) |
| Camera Logins | Only for a camera whose login is not the shared one, written against its address as `{"192.168.1.50": {"user": "admin", "password": "its password"}}`, one entry per camera. Each goes only to the address it is written against, so it needs no approval. Shown and stored in plain text. Restart the plugin after changing it. See [Cameras](cameras.md#a-camera-with-a-login-of-its-own) |
| Synology Address / Synology User / Synology Password | Only for playing back recordings from a Synology NAS that runs Surveillance Station. The address is the Synology's own, such as `https://192.168.1.20:5001`. Leave them blank to keep recordings off, and restart the plugin after changing them. See [Recordings](pages/recordings.md) |
| Pushover User Key | Your Pushover user key, for alert rules sent to your phone (3.47.0). The message goes through the Pushover plugin, which must be installed, enabled and running |
| Carbon Region | The region for looking up how clean the grid's electricity is. No page uses it at present, because the Energy page stopped showing it in 3.69.2, and nothing is looked up until a page asks. **Off** switches it off |
| Auto-seed the API key to LAN browsers | Off for a new install (3.46.0). Ticked, any browser on your home network or Tailscale pairs itself on its first visit, which hands the full API key to any device that asks, a visitor's phone included, and makes guest links pointless. Unticked, you pair each device once with a setup link — see [Pairing a browser](getting-started.md#pairing-a-browser). Installs from before 3.46.0 keep the setting they had |
| Extra trusted networks | Blank unless you fill it in (3.60.0). The plugin's port 8177, which does auto-seeding, guest pairing, live camera video, recordings and the pictures of trip maps, answers only the Indigo Mac, Tailscale and the network the Mac is plugged into. If your own phones and tablets are on another network, add it here, written like `192.168.2.0/24`, with commas between several. A mistyped entry is refused when you press Save. See [Which networks are trusted](getting-started.md#which-networks-are-trusted) |
| OpenWeatherMap API key, Site latitude, Site longitude | Add the forecast to Home: a few words on the day, its high and low, sunrise and sunset, and the UV index where your weather station has none. Without them the Weather card still works from your Ecowitt weather station alone. The [Weather](pages/ecowitt.md) page has them too. The forecast is fetched every hour, and again after 1, 2, 5 and 15 minutes when a fetch fails |
| System Health: battery device quiet after (hours) | A battery device that has not changed for this many hours is listed under **Quiet battery devices** on the [Health](pages/system-health.md) page. 48 unless you change it |
| System Health: low-battery threshold (%) | Devices at or below this level are listed as low on battery, on Health and on Home. 20 unless you change it |
| go2rtc binary path (optional) | Where go2rtc is, if it is not somewhere the plugin already looks. Leave it blank and the plugin tries the usual command path and then `~/bin/go2rtc` |
| SQL Logger backend | Where Indigo's SQL Logger writes its history: SQLite, the default, or PostgreSQL. Choose PostgreSQL only if you have pointed the SQL Logger at a PostgreSQL server, and then fill in the Host, Port, Database, User and Password fields that appear. Run **Test History Connection** after changing it |
| Refuse the reflector | Off unless you tick it. Ticked, the pages refuse to run over the Indigo reflector and show the home address instead, and the plugin's own replies refuse anything that came that way. The maps on the Trips page are refused there whether it is ticked or not. Indigo's web server still hands out the page files themselves there — only switching the reflector off in Indigo stops that. See [Away from home](remote-access.md#the-indigo-reflector) |
| Log routine activity to the Indigo Event Log | Unticked, the plugin's routine housekeeping lines go only to its own log file. Tick it while you are setting the plugin up to see them in the Event Log as well. Warnings and errors always reach the Event Log |
| Log Level | The lowest level of message this plugin puts in the Event Log: Debug, Info, Warning or Error. Info unless you change it. Debug puts the routine lines into the Event Log too, so use it while chasing a problem and put it back afterwards |

The cameras, which of them are on Home, the room extras and the hidden scenes are not in this dialog. They are on
the dashboards' own Settings page.

## The Settings page

Everything the pages read from configuration, editable in the browser. [Settings](pages/settings.md) goes
through the page part by part, and these are the parts that the keys further down belong to.

- **Favourites.** One-tap tiles for Home, in the order given. A favourite is a control (switch a
  device or run a scene), a reading (show a device state, not tappable), a door tile (shows the
  door's state and acts on it), a room shortcut, a group, or a page link (opens another
  Dashboards page, such as Power flow or Money). The Menu and Rooms tiles of earlier versions are not drawn
  on Home from 3.109.0, because the list of sections leads to both pages, and they stay in your settings. A
  favourite pointing at something that no longer exists is named rather than silently dropped.
- **Picture at the top.** Which camera is on Home's first screen. The choice is used at once.
- **Your links.** Links to pages outside the dashboards, each with a title and an address, shown on
  [Every page](pages/menu.md#every-page).
- **Cameras.** Name, address, make (one of the [known makes](cameras.md#camera-makes), or **Other**),
  the smaller picture or the full one, an RTSP address when the camera needs its own, the
  rooms it belongs to, and whether it is on Home. A change here needs a plugin restart.
- **Name of the house.** What stands above the list of sections.
- **Rooms.** Which Indigo device folders become rooms, and each room's own settings for anything that has been
  sorted into the wrong part of its page. The words under each room's name say what has been set for it, such as "2
  doors, 1 appliance" or "Nothing set".
- **Scenes.** Every action group with a tick to leave it off the [Scenes](pages/scenes.md) page, and a per-folder
  tick that leaves off the whole folder. The names of the hidden ones are not sent to any browser but the Settings page.
- **Must stay on.** What has no switch in the pages' lists, such as a freezer or a router. See
  [Must stay on](pages/settings.md#must-stay-on).
- **Guests.** The address that makes a device a guest's.
- **PIN.** Asked for once each time a browser is opened, before any command on the listed devices. It slows down a
  shared or family device. It is not a lock, and the page says so.
- **All the settings as text.** The whole configuration as the page holds it, with **Fill from the form** to write it
  again from the boxes and **Put into the form** to read it back. It is for anything the boxes do not cover, and until
  3.115.0 it was called Raw JSON. Press **Put into the form** after editing it, because Save refuses while the text has
  changes that are not in the form.

Save checks that the plugin is actually up first: this is the page most likely to be opened straight
after a restart, and a save landing on a restarting plugin used to stall the web server.

## Cameras

```json
[
  {"host": "192.168.1.50", "name": "Front Door", "vendor": "dahua"},
  {"host": "192.168.1.51", "name": "Drive",      "vendor": "hikvision"},
  {"host": "192.168.1.52", "name": "Garden",     "vendor": "dahua", "stream": "main", "room": "Garden"},
  {"host": "192.168.1.53", "name": "Porch",      "vendor": "other",
   "rtsp": "rtsp://192.168.1.53:554/h264Preview_01_sub"}
]
```

- `vendor` — the make: `dahua`, `hikvision`, `amcrest`, `lorex`, `annke`, `reolink`, `tapo`,
  `axis`, `foscam`, `uniview` or `other`. For all but `other` the plugin knows the usual stream
  address — see [Camera makes](cameras.md#camera-makes). `other` is any other camera and needs
  `rtsp`.
- `rtsp` — the camera's own stream address, pointing at the same address as `host` and with no
  user name or password in it. Needed for `other`. For any other make it replaces the usual
  address, for a model that differs. See
  [Any other make of camera](cameras.md#any-other-make-of-camera).
- `stream` — `sub2` (the default, the smaller picture) or `main`. Not used when `rtsp` is set,
  because the address names its stream.
- `room` — a name or a list of names. Which room pages show this camera. Omit it to keep the
  camera off room pages.

The same fields are on the Settings page under Cameras, which is the easier way to enter them.

## Devices named NOT USED

A device whose name has the words NOT USED in it, such as the spare second channel of a double wall
switch, is left off every page: the rooms, the floor plan, Plugs, the battery list and the
device counts. [System health](pages/system-health.md) says how many are marked so. Rename one to bring it back.

## Room extras

Optional, per room. A room with nothing here still shows its lights, radiators, motion sensors and contact
sensors automatically. The extras add the rest, such as a garage door, the appliances, the TV and the plugs.
They are kept by room name, which is the name of the Indigo device folder. The Settings page
edits most of this, under Rooms. `fire`, `openLoop`, `mainLight` and the `motion`, `radiators` and `extras` lists under
`include` have no box of their own, so set them under **All the settings as text**.

- **`doors`** — a garage door or a gate with a button on the room's page. Each entry has a `label`, one or
  more `relayIds` that open it when they are on for a moment, the time to hold them (`pulseMs`), and optionally a
  `statusContactId` contact sensor and `openWhenContactOnState` (true if the contact being On means
  the door is open). Devices listed here are hidden from the room's other sections so they do not
  appear twice. From 3.110.0 the plugin does the pressing itself: it turns the relay on, waits
  `pulseMs` (1500 when none is set, five minutes at most) and turns it off, whatever becomes of the
  phone or tablet that asked. If the relay may still be on afterwards, the page and the event log
  say so. A lock is never pressed this way, because on and off would lock it and then unlock it.
- **`appliances`** — a row with no switch, made from a power meter (`monitorId`, live watts) and an
  ApplianceMonitor cycle device (`cycleId`, Idle / Running / Door open and last-cycle stats). Either
  can be omitted. With both set, a plug that does not answer while its machine is not running is taken
  to be switched off with it, so System health says that this is normal.
- **`tv`** — device ids treated as a group, each with a switch, and with one **All on** or **All off** button where
  there are two or more. A plug under `plugs` whose name says that it is a TV's, and that measures its power, joins
  them on the room's page.
- **`plugs`** — device ids shown in a Plugs group of their own with a switch each, except one that
  [must stay on](pages/settings.md#must-stay-on), which has none. They are kept out of the "lights on" count
  and there is deliberately no button for all of them: a freezer or a router could be on one.
- **`switches`** — device ids for on/off devices that are not lights, such as a floor-heating switch or a fan
  (Settings: Other switches). Shown with the plugs, with a switch each and no button for all of them, and
  never counted as a light on Every room or the floor plan. A switch here leaves Lights even if it is also
  under **Always under Lights**. A fan with speeds goes here by itself (3.110.0), unless you have put it in
  another section or hidden it.
- **`fire`** — device ids treated as a fire: a relay worked by radio, whose state is the last thing sent and
  not a reading, unless Broadlink RF 1.4.0 or later measures it. Shown in a group of its own, and the night
  sweep re-asserts them off.
- **`openLoop`** — device ids whose state cannot be read back (RF relays, IR blasters). A group
  favourite commands them but never lets their believed state decide the group's label.
- **`mainLight`** — the light or lights that the room's one button for the lights leaves alone.
- **`hideDeviceIds`** — device ids to keep off that room page altogether.
- **`include`** — a section name to a list of device ids to force into that section whatever the
  classifier thinks: `lights`, `motion`, `radiators`, `windows`, `sensors` or `extras`.
- **`sortOrder`** — a section name to a list of device ids that go first, in that order, the rest
  follow alphabetically. A listed device also stays in that section when the classifier would no
  longer put it there. A plug counts as a light only while its name has a light word in it, so
  renaming "Twigs Light Plug" to "Twigs Plug" would otherwise take it off the room page.

## Other config keys

These live in `dashboards_config.json`. The Settings page writes them. Anything its boxes do not
cover can be set there under **All the settings as text**.

| Key | Shape | What it does |
|---|---|---|
| `roomFolders` | list of folder names | Which Indigo device folders become rooms. With nothing set the plugin uses its own defaults, which are one house's folder names and will produce no rooms on yours |
| `siteName` | string | The name above the list of sections, in the browser's tab and under the icon on a home screen. Default "Dashboards" |
| `homePicture` | string | Which camera is at the top of Home. Empty or absent is the first one marked for Home, `"none"` is no picture, and a camera's address is that camera. Set on the Settings page under Picture at the top. Added in 3.109.0 |
| `savings` | object | The Money page's figures, all optional: `systemCost` (pounds), `installDate` (YYYY-MM-DD), `quoteAnnualSaving` (pounds), `quoteAnnualKwh`, `quotePaybackYears`, `exportLimitKw` (the most you can send to the grid, in kW, blank for no limit). Set on the Settings page under What the system cost. The key kept its name when the Savings page became part of Money |
| `vehicles` | `[{"id": <device>, "label": "Car 12V"}]` | Kept from an earlier version. No page uses it now. To see a car's battery voltage, make its device a favourite and choose one of its readings |
| `notRoomTemp` | list of device ids | Thermostats that do not measure a room's air, such as an underfloor probe. Each has its card on the Heating page under Floor heating or Other thermostats, and is left out of the house average, coldest and warmest. Ticked on the Settings page under Heating and sensors. Added in 3.74.0 |
| `deviceNames` | `["Sam's iPhone", "Kitchen tablet"]` | The names a browser is offered when it asks "Whose device is this?", 20 at most, 40 characters each. The one chosen goes with every command from that browser, and with what it asks the plugin, in an `X-Dashboards-Device` header, percent-encoded, for a server or proxy that keeps a record. Indigo itself does not show it. On the Settings page. Empty or absent, nothing is asked or sent. The public `config.js` says only whether there are any. Added in 3.100.0 |
| `contactSilent` | `{"hours": 25, "byDevice": {"<id>": 4}}` | How long a window or door sensor may go unheard before its last state stops counting. Its row then says "Not heard from" and since when, and Home says that it cannot tell whether the house is shut. `hours` is for every sensor (25 unless you change it, which is what Zigbee2MQTT itself waits, and 0 switches the check off) and is on the Settings page under Heating and sensors. `byDevice` gives one sensor a limit of its own and has no box, so set it in the text. Only sensors that say when they were last heard are checked. Added in 3.74.0 |
| `floorPlan` | `{"width", "height", "rooms": [...], "shapes": [...]}` | The Floor plan page's drawing: the picture's size, then each room's folder name and corners as `[x, y]` points, with an optional size shown under its name (3.82.0), optional fixtures, and the windows, doors, lamps and sensors to draw in their places. The Floor plan is in the menu once this is set. It has no box, so set it in the text. See [Floor plan](pages/floorplan.md) for an example. `{}` removes it. Added in 3.81.0 |
| `nightCheck` | object | The doors, windows, locks and garage doors that count on [Night check](pages/nightcheck.md) and in the sentence at the top of Home. Chosen on Night check itself. Added in 3.99.0 |
| `meterFedBy` | `{"<id>": <id>}` | A plug that gets its power through another plug: the first is the fed one, the second the one that feeds it, and a total then counts the energy once. On the Settings page under Meters fed by other meters. Added in 3.107.0 |
| `mustStayOn` | `{"<id>": true, "<id>": false}` | What you have said must stay on (`true`), or need not (`false`). Only your own choices are kept here. A device that is not in it is judged by itself: a plug or switch whose name says fridge, freezer, server, Mac mini, NAS, network, router, modem, access point, repeater and the like, and a meter that has no switch, must stay on. The pages give such a device no switch in their lists, and only its device number goes into the public `config.js`. Set on the Settings page under [Must stay on](pages/settings.md#must-stay-on). Added in 3.110.0 |
| `runsAbove` | `{"<id>": <watts>}` | From how many watts a thing counts as running, from 1 to 3000. A plug keeps a television or a washing machine ready with a few watts, and those are not the thing running. Without it a television counts as running from 20 watts and anything else from 10 on Home, and everything from 1 on What's on. Only the device numbers and the watts go into the public `config.js`. Set on the Settings page under [What counts as running](pages/settings.md#what-counts-as-running). Added in 3.113.0 |
| `arrayKwp` | number | The rating of your solar panels in kW, for the check in the Weather page's About the station of what the roof makes against the sunlight measured |
| `actionWatch` | object | Per-action-group confirmation rules for scene buttons: which device states confirm which action, so no page carries device numbers. A scene with none says "Sent" once Indigo has taken it |
| `stillsIdleMinutes` | number, default 5 | How often, in minutes, a camera that no page is showing still gets a picture taken, 0 to 60. Those pictures let Home say that a camera has stopped answering, even when no page has been showing it. 0 takes none, so the warning only covers cameras on screen. Cameras a page is showing always get a picture every two seconds. Added in 3.48.0 |
| `livePoolSize` | number, default 6 | How many cameras the Cameras page may show as live video at once, 0 to 12. The selected camera gets one available slot and the rest refresh as stills. The page also holds it to what the connection's measured speed carries. Each live tile costs about 1 Mbit/s and some decoding work on the device, so lower it for an older tablet. Before 3.46.0 a saved value was ignored and six was always used |
| `guestVariables` | list of variable names or ids, default none | The Indigo variables a guest-paired device may read (3.46.0). Anything not listed is withheld from guests. A value that is not a list shares nothing |

The alert rules live in the same file (3.47.0) but belong to the Alerts page, which saves them
itself: `alertRules` (the rules), `alertsActive` (the **Alerts on** switch), `alertEmail` (the
default address) and `alertRulesRev` (a counter that stops an out-of-date page saving over a newer
list). The Settings page neither shows them nor changes them, and its text of all the settings cannot set them.
The recent alerts are kept in `alert_firings.json` beside it.

## Credentials in `IndigoSecrets.py`

You do not need this file. Every credential has a field under Configure, and most people should use
those. `IndigoSecrets.py` is a single file of passwords and keys that I share between all my plugins,
so each one is typed in once. If you would like to use it:

1. Download `IndigoSecrets_example.py` from the top level of the [GitHub repository](https://github.com/Highsteads/Dashboards).
2. Copy it into `/Library/Application Support/Perceptive Automation/` on the Indigo Mac.
3. Rename the copy `IndigoSecrets.py`.
4. Open it in a text editor and fill in the keys below that you need, leaving the rest empty.
5. Restart the plugin, or use **Plugins → Dashboards → Regenerate Config + Resync Pages**.

A value in the file wins over the matching field under Configure. Keep the file private — it holds
your passwords in plain text, as the Configure fields do in Indigo's own preferences file.

Put quotes round every password, key, name and address, and nothing after the closing quote. If a
line has a slip in it, such as a password with its quotes missing, the event log says which line and
never what is on it (3.109.1). At a start the plugin then runs on what Configure holds until you put
the line right and restart it, and **Regenerate Config + Resync Pages** keeps the logins it is using.
A comma after the closing quote, or brackets round a value, makes a list of it: a login, key or
address written like that is not used, and the log names it. `CAMERA_LOGINS` is the one that is
written in brackets, as the table shows.

The cameras, which of them are on Home, the room extras and the hidden scenes are kept in the file the Settings
page writes. The four `DASHBOARDS_*` keys marked "imported once" were read only on the first start of
version 3.27.0 or later with no Settings page file, when the plugin copied them across and said so
in the log. After that the Settings page owns them and the keys are not read again.

| Key | Used for |
|---|---|
| `INDIGO_URL` | REST API base URL. Leave any user name and password out of it: the pages read this address from a file that needs no key, so the plugin takes a login out and says so in the log |
| `INDIGO_API_KEY` | REST API Bearer token (`CLAUDEBRIDGE_BEARER_TOKEN` is accepted as an alias) |
| `DAHUA_USER` / `DAHUA_PASS` | The camera login every camera shares, whatever its make |
| `CAMERA_LOGINS` | A login for each camera that has its own, as `{"192.168.1.50": {"user": "admin", "password": "..."}}` |
| `DASHBOARDS_CAMERAS` | The camera list (imported once, see above) |
| `DASHBOARDS_MAIN_CAMERAS` | The addresses of the cameras on Home (imported once) |
| `DASHBOARDS_ROOM_EXTRAS` | The per-room extras dictionary (imported once) |
| `DASHBOARDS_HIDDEN_SCENES` | Action groups to keep off the Scenes page (imported once) |
| `OWM_API_KEY` / `LATITUDE` / `LONGITUDE` | OpenWeatherMap and your site's coordinates |
| `SYNOLOGY_SS_URL` / `SYNOLOGY_SS_USER` / `SYNOLOGY_SS_PASSWORD` | A Synology that records the cameras, for [Recordings](pages/recordings.md) |
| `HISTORY_PG_HOST` / `_PORT` / `_USER` / `_PASSWORD` / `_DATABASE` | PostgreSQL, when the SQL Logger writes to Postgres |
| `PUSHOVER_USER_TOKEN` | Your Pushover user key, for alert rules (3.47.0). The Configure field is the fallback |
| `DASHBOARDS_ALERT_EMAIL` | Where alert email goes when a rule names no address and the Alerts page has no default (3.47.0). Read at every start, unlike the other `DASHBOARDS_*` keys |

Never put a credential into anything under `/public/` — that namespace is served without
authentication, and over the reflector it is reachable from the internet.
