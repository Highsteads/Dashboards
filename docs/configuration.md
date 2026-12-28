---
title: Configuration
nav_order: 7
---

# Configuration

Settings come from three places:

1. **The Settings page** on the dashboards, under **System** in the list of sections. Your favourites, links, cameras,
   rooms, hidden scenes and PIN are set here. A change to the cameras needs a plugin restart. Everything else applies at
   once.
2. **The Configure dialog**, **Plugins → Dashboards → Configure** in Indigo. Logins, keys and history are set here,
   where no web page can change them.
3. **`IndigoSecrets.py`**, an optional file of logins and keys that I share across my plugins. If it exists, its values
   win over the matching Configure boxes. You do not need it. See
   [the end of this page](#credentials-in-indigosecretspy).

## The Configure dialog

The boxes, in the order the dialog shows them:

| Box | What it does |
|---|---|
| Indigo API URL | The address of Indigo's web server, such as `http://192.168.1.10:8176`. Leave it blank unless your web server uses a port other than 8176. The home address offered over the Reflector takes its port from here |
| Indigo API Key | The long code that lets another program read and control your devices. The plugin uses it for its own checks, guest devices and setup links |
| Camera User / Camera Password | One login for every camera without its own. **Save** here also approves the camera addresses saved on the Settings page, and this login is only sent to approved addresses. So after adding or changing a camera, press Save here and restart the plugin. See [Cameras](cameras.md#the-camera-login-goes-only-to-approved-addresses) |
| Camera Logins | Only for a camera with its own login, written as `{"192.168.1.50": {"user": "admin", "password": "its password"}}`, one entry per camera. It needs no approval. It is shown and stored in plain text. Restart the plugin after a change. See [Cameras](cameras.md#a-camera-with-a-login-of-its-own) |
| Synology Address / Synology User / Synology Password | Only for playing back recordings from a Synology running Surveillance Station. The address is the Synology's own, such as `https://192.168.1.20:5001`. Leave blank to keep recordings off. Restart the plugin after a change. See [Recordings](pages/recordings.md) |
| Pushover User Key | Your Pushover user key, for alerts to your phone. The Pushover plugin must be running |
| Carbon Region | The area for checking how clean the grid's electricity is. No page uses it at present, and nothing is looked up. **Off** switches it off |
| Auto-seed the API key to LAN browsers | Off on a new install. Ticked, any browser on your home network or Tailscale pairs itself and gets the full key, a visitor's phone included, and guest links then mean nothing. Unticked, you pair each device once. See [Pairing a browser](getting-started.md#pairing-a-browser) |
| Extra trusted networks | Usually blank. Live video, recordings, trip maps, guest devices and self-pairing answer only the Indigo Mac, Tailscale and the Mac's own network. Add another network of yours here, written like `192.168.2.0/24`, with commas between several. A mistyped entry, or `0.0.0.0/0`, is refused. See [Which networks are trusted](getting-started.md#which-networks-are-trusted) |
| OpenWeatherMap API key, Site latitude, Site longitude | Add a forecast to Home: the day in a few words, high and low, sunrise and sunset, and the UV index if your weather station has none. Without them the Weather card uses your Ecowitt station alone. The [Weather](pages/ecowitt.md) page uses them too. The forecast is fetched every hour |
| System Health: battery device quiet after (hours) | A battery device unchanged for this long is listed under **Quiet battery devices** on [Health](pages/system-health.md). 48 unless you change it |
| System Health: low-battery threshold (%) | Devices at or below this are listed as low, on Health and Home. 20 unless you change it |
| go2rtc binary path (optional) | Where the camera program go2rtc is. Leave it blank as a rule. The plugin looks on the usual command path, then in Homebrew's folders, then at `~/bin/go2rtc` |
| SQL Logger backend | Where Indigo's SQL Logger writes history: SQLite (the usual) or PostgreSQL. Choose PostgreSQL only if you pointed SQL Logger there, then fill in Host, Port, Database, User and Password. Run **Test History Connection** afterwards |
| Refuse the reflector | Off unless ticked. Ticked, the dashboards send no readings over the Indigo Reflector and show your home address instead. Trip maps are refused there either way. Indigo's web server still hands out the page files. See [Away from home](remote-access.md#the-indigo-reflector) |
| Log routine activity to the Indigo Event Log | Off, routine lines go only to the plugin's own log file. Tick it while setting up to see them in the Event Log too. Warnings and errors always go to the Event Log |
| Log Level | The lowest level of message sent to the Event Log: Debug, Info, Warning or Error. Info unless you change it. Debug shows the routine lines too. Error behaves the same as Warning, and warnings are never hidden |

## The Settings page

[Settings](pages/settings.md) goes through the page part by part.

- **Favourites.** Tiles for Home, in the order given. A favourite can switch a device or run a scene, show a reading, show
  and work a door, go to a room or another page, or be a group. One that points at something deleted is named.
- **Picture at the top.** Which camera is on Home's first screen.
- **Your links.** Links to pages outside the dashboards, shown on [Every page](pages/menu.md#every-page).
- **Cameras.** Name, address, make (one of the [known makes](cameras.md#camera-makes), or **Other**), full or smaller
  picture, its own stream address if needed, its rooms and whether it is on Home. Changes need a plugin restart.
- **Name of the house.** What stands above the list of sections.
- **Rooms.** Which Indigo device folders are rooms, and each room's settings for things sorted into the wrong part.
- **Scenes.** Tick an action group, or a whole folder, to leave it off the [Scenes](pages/scenes.md) page. Hidden names
  are sent only to the Settings page.
- **Must stay on.** Things that get no switch in the lists, such as a freezer or router. See
  [Must stay on](pages/settings.md#must-stay-on).
- **Guests.** The address that makes a device a guest's.
- **PIN.** Asked before a command on the listed devices, once until the tab is closed. It also covers a scene or a door button that works one of them, unless the scene does it from inside a script. It is not a lock. See
  [Controls, confirmation and the PIN](using.md#controls-confirmation-and-the-pin).
- **All the settings as text.** The whole set-up as text, for what the boxes do not cover. **Fill from the form** writes it
  from the boxes and **Put into the form** reads it back. Press **Put into the form** after editing, or Save refuses.

Save first checks that the plugin is running.

## Devices named NOT USED

A device whose name has the words NOT USED in it, such as the spare channel of a double wall switch, is left off every
page and out of the device counts. [Health](pages/system-health.md) says how many are marked so. Rename one to bring it
back.

---

**Most people never need anything below this line.** It is for settings typed as text, and for `IndigoSecrets.py`.

## Cameras

The Settings page is the easier way to enter cameras. As text they look like this:

```json
[
  {"host": "192.168.1.50", "name": "Front Door", "vendor": "dahua"},
  {"host": "192.168.1.51", "name": "Drive",      "vendor": "hikvision"},
  {"host": "192.168.1.52", "name": "Garden",     "vendor": "dahua", "stream": "main", "room": "Garden"},
  {"host": "192.168.1.53", "name": "Porch",      "vendor": "other",
   "rtsp": "rtsp://192.168.1.53:554/h264Preview_01_sub"}
]
```

- `vendor` is the make: `dahua`, `hikvision`, `amcrest`, `lorex`, `annke`, `reolink`, `tapo`, `axis`, `foscam`, `uniview`
  or `other`. For all but `other` the plugin knows the usual video address. See [Camera makes](cameras.md#camera-makes).
- `rtsp` is the camera's own video address. It must point at the same address as `host` and hold no user name or password.
  `other` needs it. For another make it replaces the usual address. See
  [Any other make of camera](cameras.md#any-other-make-of-camera).
- `stream` is `sub2` (the usual, a smaller picture) or `main`. It is not used when `rtsp` is set.
- `room` is a name or a list of names, saying which room pages show the camera. Leave it out for none.

## Room extras

A room with nothing here still shows its lights, radiators, motion sensors and contact sensors. Extras add such things as
a garage door, appliances, the TV and plugs. They are kept by room name, which is the Indigo folder's name. The Settings
page edits most of them under Rooms. `fire`, `openLoop`, `mainLight`, and the `motion`, `radiators` and `extras` lists
under `include`, have no box, so set them under **All the settings as text**.

- **`doors`** are garage doors or gates with a button on the room's page. Each has a `label` and one or more `relayIds`
  that open it when on for a moment. `pulseMs` is how long, in thousandths of a second. `statusContactId` (a contact
  sensor) and `openWhenContactOnState` (true if On means open) are optional. The plugin turns the relay on, waits and
  turns it off. The wait is 1500 if `pulseMs` is not set, and five minutes at most. If the relay may still be on, the page
  and log say so. A lock is never worked this way. These devices are not shown again elsewhere in the room.
- **`appliances`** is a row with no switch, made from a power meter (`monitorId`) and an ApplianceMonitor cycle device
  (`cycleId`: Idle, Running or Door open, with last cycle figures). Either can be left out. With both, a plug that does not
  answer while its machine is idle is treated as switched off with it.
- **`tv`** is a list of device ids (Indigo's device numbers) treated as a group, each with a switch, and one **All on** or
  **All off** button for two or more. A plug under `plugs` that measures power and whose name says it is a TV's joins them.
- **`plugs`** are shown in a Plugs group, each with a switch unless it [must stay on](pages/settings.md#must-stay-on).
  They are not counted as lights on, and there is no button for all of them.
- **`switches`** are on/off devices that are not lights, such as floor heating or a fan (Settings: Other switches). They
  are shown with the plugs and never counted as lights. One here leaves Lights even if it is also under **Always under
  Lights**. A fan with speeds goes here by itself unless you have moved or hidden it.
- **`fire`** lists a fire worked by a radio relay. Its state is only the last thing sent, unless Broadlink RF 1.4.0 or
  later measures it. It has its own group, and the night sweep sends it off again.
- **`openLoop`** lists devices whose state cannot be read back, such as radio relays. A group favourite sends to them but
  does not go by their supposed state.
- **`mainLight`** is the light or lights that the room's one lights button leaves alone.
- **`hideDeviceIds`** are kept off the room's page.
- **`include`** gives a section a list of device ids to force into it: `lights`, `motion`, `radiators`, `windows`,
  `sensors` or `extras`.
- **`sortOrder`** gives a section a list of device ids to put first, in that order. The rest follow by name. A listed
  device stays in that section even if its name would no longer put it there. A plug counts as a light only while its name
  has a light word in it.

## Other config keys

The Settings page writes these. What its boxes do not cover can be set under **All the settings as text**.

| Key | Shape | What it does |
|---|---|---|
| `roomFolders` | list of folder names | Which Indigo device folders are rooms. With none set, you get only the rooms whose folders happen to share a name with mine, such as Kitchen |
| `siteName` | string | The name above the list of sections, on the browser tab and under the home screen icon. "Dashboards" unless changed |
| `homePicture` | string | Home's top camera. Empty is the first one marked for Home, `"none"` is no picture, and a camera's address is that camera |
| `savings` | object | The Money page's figures, all optional: `systemCost` (pounds), `installDate` (YYYY-MM-DD), `quoteAnnualSaving` (pounds), `quoteAnnualKwh`, `quotePaybackYears`, `exportLimitKw` (most you can send to the grid, in kW). Set under What the system cost |
| `vehicles` | `[{"id": <device>, "label": "Car 12V"}]` | No page uses it now. To see a car battery's voltage, make its device a favourite |
| `notRoomTemp` | list of device ids | Thermostats that do not measure a room's air, such as a floor probe. They go under Floor heating or Other thermostats on Heating, and are left out of the house average. Set under Heating and sensors |
| `deviceNames` | `["Sam's iPhone", "Kitchen tablet"]` | Names a browser is offered when asked "Whose device is this?", up to 20 of 40 characters. The chosen name goes with each command and request, as `X-Dashboards-Device`, for anyone who records them. Indigo does not show it. Empty, nothing is asked |
| `contactSilent` | `{"hours": 25, "byDevice": {"<id>": 4}}` | How long a window or door sensor may be unheard before its state stops counting. Its row then says "Not heard from", and Home cannot say the house is shut. `hours` covers all (25 unless changed, 0 switches it off), under Heating and sensors. `byDevice` sets one sensor and has no box. Only sensors that report when last heard are checked |
| `floorPlan` | `{"width", "height", "rooms": [...], "shapes": [...]}` | The Floor plan's drawing. It has no box. The page appears once this is set, and `{}` removes it. See [Floor plan](pages/floorplan.md) for an example |
| `nightCheck` | object | What counts on [Night check](pages/nightcheck.md) and in Home's top sentence. Chosen on Night check itself |
| `meterFedBy` | `{"<id>": <id>}` | A plug powered through another: the first is fed, the second feeds it, and totals count the energy once. Set under Meters fed by other meters |
| `mustStayOn` | `{"<id>": true, "<id>": false}` | Your own choices of what must stay on (`true`) or need not (`false`). Others are judged by name: fridge, freezer, server, Mac mini, NAS, network, router, modem, access point, repeater and the like, and meters with no switch, must stay on. Set under [Must stay on](pages/settings.md#must-stay-on) |
| `runsAbove` | `{"<id>": <watts>}` | The watts from which a thing counts as running, 1 to 3000. Without it, Home counts a television as running from 20 watts and anything else from 10, and What's on counts from 1. Set under [What counts as running](pages/settings.md#what-counts-as-running) |
| `arrayKwp` | number | Your solar panels' rating in kW, for a check on the Weather page |
| `actionWatch` | object | For scene buttons, which device states confirm each action group. A scene with none says "Sent" once Indigo takes it |
| `stillsIdleMinutes` | number, default 5 | How often a camera no page is showing still has a picture taken, 0 to 60 minutes. This lets Home warn that a camera has stopped answering. 0 takes none. Cameras on screen get one every two seconds, or every ten once one has failed three times running |
| `livePoolSize` | number, default 6 | The most live videos on Cameras at once, 0 to 12, within what the connection can carry. Each uses about 1 Mbit/s, so lower it for an old tablet |
| `guestVariables` | list of variable names or ids, default none | The Indigo variables a guest may read. Anything else is withheld |

The alert rules live in the same file but belong to the Alerts page: `alertRules`, `alertsActive` (**Alerts on**),
`alertEmail` and `alertRulesRev`, which stops an old page overwriting a newer list. The Settings page cannot change them.

## Credentials in `IndigoSecrets.py`

You do not need this file. Every login and key has a box in Configure. If you would like to use it:

1. Download `IndigoSecrets_example.py` from the top level of the [GitHub repository](https://github.com/Highsteads/Dashboards).
2. Copy it into `/Library/Application Support/Perceptive Automation/` on the Indigo Mac.
3. Rename the copy `IndigoSecrets.py`.
4. Open it in a text editor and fill in the keys you need, leaving the rest empty.
5. Restart the plugin, or use **Plugins → Dashboards → Regenerate Config + Resync Pages**.

A value in the file wins over the Configure box. Keep the file private, as it holds passwords in plain text, as Configure
does too.

Put quotes round every password, key, name and address, and nothing after the closing quote. If a line has a slip in it,
the event log names the line but never its contents. At a start the plugin then uses what Configure holds until you fix it
and restart. **Regenerate Config + Resync Pages** keeps the logins already in use. A comma after the quote, or brackets
round a value, means that value is not used, and the log names it. `CAMERA_LOGINS` is the one written in brackets, as
below.

The four `DASHBOARDS_*` keys marked "imported once" were read only on a start with no Settings page file, and copied into
it. After that the Settings page owns them.

| Key | Used for |
|---|---|
| `INDIGO_URL` | Indigo's web address. Leave out any user name and password, as pages read this without a key. The plugin removes them and says so |
| `INDIGO_API_KEY` | Your Indigo API key (`CLAUDEBRIDGE_BEARER_TOKEN` is also accepted) |
| `DAHUA_USER` / `DAHUA_PASS` | The login every camera shares, whatever its make |
| `CAMERA_LOGINS` | A login for each camera with its own, as `{"192.168.1.50": {"user": "admin", "password": "..."}}` |
| `DASHBOARDS_CAMERAS` | The camera list (imported once) |
| `DASHBOARDS_MAIN_CAMERAS` | Addresses of the cameras on Home (imported once) |
| `DASHBOARDS_ROOM_EXTRAS` | The room extras (imported once) |
| `DASHBOARDS_HIDDEN_SCENES` | Action groups to keep off Scenes (imported once) |
| `OWM_API_KEY` / `LATITUDE` / `LONGITUDE` | OpenWeatherMap and your position |
| `SYNOLOGY_SS_URL` / `SYNOLOGY_SS_USER` / `SYNOLOGY_SS_PASSWORD` | A Synology that records the cameras, for [Recordings](pages/recordings.md) |
| `HISTORY_PG_HOST` / `_PORT` / `_USER` / `_PASSWORD` / `_DATABASE` | PostgreSQL, when SQL Logger writes there |
| `PUSHOVER_USER_TOKEN` | Your Pushover user key, for alerts |
| `DASHBOARDS_ALERT_EMAIL` | Where alert email goes if neither the rule nor the Alerts page has an address. Read at every start |

Never put a password or key into anything under `/public/`. Anybody can read it, over the Reflector from the internet.
