---
title: Technical notes
nav_order: 14
---

# Technical notes

**You do not need this page to install or use the dashboards.** It is for anybody who wants to change the plugin, or to know how a part of it works.

The file names, data sources and tests behind the dashboards, for anyone changing the plugin. [How it works](how-it-works.md) explains the same things in plain words.

## Page files

Every page is a plain HTML file — no build step, no framework, no bundler. They are stored in two
places:

| Location | Purpose |
|---|---|
| `Dashboards.indigoPlugin/Contents/Resources/static/pages/` | **Source of truth** — edit files here |
| `<Indigo install>/Web Assets/public/dashboards/` | **Served by the web server** — copied from source at plugin startup |

The plugin mirrors the source pages into the public folder during `startup()`, atomically. Edit a
page, restart the plugin, and the web server serves the new version. Editing the public folder
directly has no lasting effect — the next restart overwrites it from source. The Indigo install
folder is version-dependent (`Indigo 2025.2`), so find it with `indigo.server.getInstallFolderPath()`
rather than typing it.

The shared style sheets, in the order a page links them. A page's own styles come after `dashboards-blocks.css`:

| File | What it holds |
|---|---|
| `dashboards-theme.css` | Every colour, size, corner and gap, each with one name, in light and dark (3.109.0). Glass is set at the foot of this file and changes values only, so the two looks share one layout |
| `dashboards-blocks.css` | The blocks a page is built from: the sentence at the top, cards, tiles, rows, radiators, buttons, figures, pictures and folds. Every name in it starts with `d-` |
| `dashboards-chrome.css` | The frame: the list at the left, the rail, the bar at the foot of a phone, the page's heading and its width |

The shared scripts. The first three load straight after `<body>`, so the frame is there at the first paint, under a
`<nav id="dash-nav">` that holds a plain link home, so a page whose script fails still has a way back:

| File | What it holds |
|---|---|
| `config.js` | Written by the plugin at startup and whenever a feature flag changes: the API base URL, the site name, your favourites and links, the camera list, the colour presets, what must stay on (`mustStayOn`), from how many watts a thing counts as running (`runsAbove`, 3.113.0), the plug an air purifier or a radio-controlled fire is on (`poweredBy`), and flags such as `heatingControls`, `sigenAvailable`, `weather` (an Ecowitt station or a forecast, 3.114.0), `charger` (the Zappi plugin has a charger, 3.112.0), `paidOnTop` (false once SigenEnergyManager's replies have had no session, free hour or grid event for three hours, 3.113.0) and `forecast`. The last is false where no weather key and place are set, and then no page asks for `weather.json`, which is never written there (3.110.0). Never a credential |
| `dashboards-icons.js` | The icon set |
| `dashboards-nav.js` | `DashNav`: the one list of pages, and the frame built from it (3.109.0). Every page in the list has its section, its name, its purpose and the optional plugin it needs. Every page, the page favourites in Settings and the *Open this device on* list all read it. It also draws the "Live, 6:20pm" words and the strip for a page that is out of date. Before the first paint it puts on the Glass look and the size of the text (`dashboards_text` in the browser, or the iPhone's own, 3.115.0), so that neither comes on late. Driven by `tests/test_nav.mjs` and `tests/test_text_size.mjs` |
| `dashboards-find.js` | `DashFind`: the box that takes you to a page, a room, a thing, a scene or a setting (3.115.0). `dashboards-nav.js` draws its button and hears `/` and Cmd+K, and fetches this file when it is first opened. It sends no command: what is found is a link. What is on a page is worked out by the pages' own files, so nothing is offered that has no row. Its list of the parts of Settings is held to the page's own by its test. Driven by `tests/test_find.mjs` |
| `dashboards-auth.js` | Merges the browser's stored API key in, refuses the reflector when asked to, and publishes `DashFeatures`, which says whether SigenEnergyManager is present. Where `config.js` did not come it says so at the top of the page and asks for it again, on every page but Settings, and goes by the last lists it had of what asks for the PIN and what must stay on, which it keeps in the browser under `dash_careful` (3.110.0, `tests/test_settings_file_again.mjs`). Reset connection clears them with the key. `DashPageLine` says where such a line stands |
| `dashboards-gate.js` | Checks the plugin's liveness stamp before any call to it. A page never polls a plugin that is stopping. After an update the page is loaded again, but Settings, Alerts, and Night check while its list of what is counted is open, only say so and leave it to you (3.110.0, `tests/test_build_reload.mjs`) |
| `dashboard.js` | The device list: the whole of it once, then every three seconds one request that brings what has changed. The next page in the same tab draws at once from the list that the last one left (3.110.0). Driven by `tests/test_device_list_page.mjs` |
| `capabilities.js` | Which control each device gets, from a capability catalogue |
| `dashboards-action.js` | Control buttons: run the action, take the button over, watch the device states until the thing has really happened. In a row, what went wrong is a line of its own under the row's words, and nothing is laid over the switch (3.110.0, `tests/test_action_rows.mjs`). Its rule evaluator is a pure function driven by `tests/test_action_watch.mjs` |
| `dashboards-controls.js` | One way to draw each kind of thing, for every page (3.110.0): a light or a plug, a lamp with its slider and colours, a radiator, a door that opens, a window, a sensor, a lock, a thing that must stay on, and one that does not answer. It has the one on/off rule, the one way of saying a temperature, and what a radiator is meant to be at. A press is red until the device shows it, is not sent twice, and says in the row when it did not go. Home's favourites have a tile of their own, and the press on one is here too. Needs `dashboards-action.js` loaded first, and `nightcheck-view.js` on a page that draws a lock. Driven by `tests/test_dash_tile.mjs`, `tests/test_control_rows.mjs`, `tests/test_radiator_card.mjs` and `tests/test_control_press.mjs` |
| `dashboards-ui.js` | How fast the connection is, the age of a page's readings, the idle guard, the camera cross-fade (`swapImage`), the tap guard, and the other pieces several pages share. The guard takes no press from a finger that is scrolling, nor one that comes down within half a second of a drawing that put another control there or turned it the other way round (`DashUI.drawing`, 3.110.0, `tests/test_press_aim.mjs`) |
| `dashboards-webrtc.js` | One live camera tile, shared by the Cameras page and Home |
| `dashboards-alerts.js` | Browser notifications for the alert rules, loaded by Home, the room pages, Energy and Alerts. The plugin judges the rules (3.47.0). This asks it for new firings and raises a notification for each whose rule includes Browser. It asks only where one can be shown, on a secure address with the permission given (3.110.0). One tab polls at a time, and a firing is claimed in `localStorage` so two open tabs never announce it twice. It also keeps the page-side statement of what a rule means, which the plugin's Python is held to case for case (`tests/lib/alert_rule_cases.json`). Driven by `tests/test_alerts_shared.mjs` |
| `alerts-view.js` | Every word and sum of the Alerts page, DOM-free (3.115.0): the sentence at the top, a rule in words, what a save sends back, and `logNews`, the one reading of the hourly log watch. Home counts the log's errors with it, so that one that is muted, answered, explained or accepted is news nowhere. Driven by `tests/test_alerts_view.mjs` and `tests/test_log_news.mjs` |
| `energy-calc.js` | The arithmetic shared by the pages under Energy: unit formatting, the daily split between the sun, the battery and the grid, the sun by the hour, sessions and free hours. DOM-free, so `tests/test_energy_cost.mjs` can drive it |
| `energy-view.js` | What the pages under Energy say (3.112.0): the sentence, every other sentence and every sum on Energy, Battery plan, Battery health, Solar and Energy history, and the sentence on Power flow. DOM-free. Driven by `tests/test_energy_view.mjs` and the files beside it |
| `energy-feed.js` | The pages' side of the small replies (3.112.0): what a page asks `sigenApi` for, and how what comes back is put together with what it holds. Driven by `tests/test_energy_feed_page.mjs` |
| `dashboards-charts.js` | `DashChart`, the one chart script of the rebuilt pages (3.112.0): bars, lines, bands and the table under each, drawn as SVG with no library. Driven by `tests/test_charts.mjs` and `tests/test_charts_reading.mjs` |
| `power-picture.js` | Power now on Energy: the four round marks, the lines between them and the dots |
| `battery-page.js` | What Battery plan and Battery health both ask for, and when to draw again. Driven by `tests/test_battery_page.mjs` |
| `charger-card.js` | The car charger's words, mode buttons and boost, shared by the Car charger page and Energy. Power flow and its reading use its words. Driven by `tests/test_charger_card.mjs` |
| `weather-view.js` | What the weather is, in words (3.114.0): Home's Weather card, Night check's rain and wind, and the whole of Weather. DOM-free. A page that loads `home-view.js` loads it first. Driven by `tests/test_weather_view.mjs` |
| `air-card.js` | The Air page's words, controls, filter and cost, and the sums of its chart (3.114.0). Driven by `tests/test_air_card.mjs` |
| `device-sheet.js` | The window behind a small *i*: what a device says, and its full record. Shared by a room and Weather (3.114.0). Driven by `tests/test_record_text.mjs` and `tests/test_look_weather.mjs` |
| `health-view.js` | What Health says (3.115.0): the sentence, what needs a look and why, and every list. DOM-free. Driven by `tests/test_health_view.mjs` |
| `wifi-view.js` | What Wi-Fi and an access point say (3.115.0): the sentence, the advice and every reading. DOM-free. Driven by `tests/test_wifi_view.mjs` |
| `energy-words.js` | Times, dates and a reading that did not come, said the same way on every page under Energy and Money |
| `home-view.js`, `doors-view.js`, `room-view.js`, `heating-view.js`, `nightcheck-view.js`, `whatson-view.js`, `floorplan-view.js`, `plan-view.js`, `money-view.js`, `bill-view.js`, `timeline-views.js` and the other `-view.js` files | A page's words and sums, kept apart from its HTML so that a Node test can drive them. Home uses four of them, so that what it says of a room, a door or the battery is what the page with the detail says |
| `doors-page.js`, `every-room.js` | `DoorsPage`: what Night check and Every room both ask of the house, how old each answer is, and when to draw again (3.110.0). `every-room.js` is Every room itself, which `menu.html` loads for that view alone. Driven by `tests/test_nightcheck_page.mjs` and `tests/test_every_room.mjs` |
| `heating-history.js` | A radiator's own page, `heating.html?zone=`: its chart with a sentence of the same numbers, and what changed and why. It fetches the chart library, so the Heating page itself does not. Driven by `tests/test_heating_history.mjs` |
| `sigenergy-flow-card.js`, `sigen-flow-bridge.js`, `flow-popups.js`, `flow-look.js` | The Power flow page: Jean-Yves Avenard's card (Apache-2.0), the readings it is given, the words in its windows, and the sheet that puts it in this plugin's look |
| `dashboards-home.js` | The page that this browser opens on |
| `a11y.js`, `standalone-nav.js`, `sw.js` | Accessibility polish, keeping links inside the home-screen app, and the service worker that raises notifications |
| `chart.umd.min.js` | [Chart.js](https://www.chartjs.org) (MIT), bundled so charts work with no internet. From 3.114.0 only a radiator's page uses it |

The files are not joined into one, nor squeezed. Both were measured for 3.115.0: at home it saves nothing, and on a phone's line
between a twentieth and a sixth of a second a page. Against that, one changed line would send every browser the whole of it again, and
the watch for a part that did not arrive goes by one file, one name.

## Where the data comes from

- **Indigo's REST API** (`/v2/api`, port 8176, Bearer-authed) for control, and for one device with everything
  Indigo has on it. The plugin reads the device list from it too, and hands that list to the pages.
- **The plugin's copy of the device list** (3.110.0, `device_list.py`). A thread of its own reads a device again
  when Indigo says that it has changed, and the whole list every five minutes. A page asks `changedSince` every
  three seconds and gets the changes themselves in that one reply: the readings that moved, not the whole device.
  Clocks and signal strengths go once a minute, or at once with any other change of that device. A device's
  settings, a mail device's last letter and any reading named as a password, a key or a pairing code are not in
  the list, and an address in a reading has its login taken out. A long reply is packed (gzip), because Indigo's
  web server packs nothing: the first list of a house of 226 devices is 60 KB, where it was 797 KB. When no page
  has asked for ten minutes the reading stops. A browser that cannot unpack a reply, and every page while the
  plugin cannot vouch for its copy, reads the devices from Indigo itself, as all pages did before.
- **The list that the tab keeps** (3.110.0). A page leaves its list in the browser tab (`dash_list` in
  `sessionStorage`), and the next page draws from it when the house has not answered within 80 ms, with the time
  it was read in the frame's own "Live, 7:54am", or "Checking" when that is more than a minute ago, and asks only
  for what has changed since. After ten seconds with no answer the frame says that the page is out of date. Doors,
  windows and locks have no reading in a kept list, so nothing is called shut or locked from it. It is thrown away
  on another day, for another key or guest, after an update of the plugin, and when the key is refused or reset.
  Only a list that came from the plugin's copy is kept, so a device's settings are never in it. Night check and
  the Floor plan always wait for the answer.
- **The battery, the sun and the money** (3.112.0, `energy_feed.py`). `sigenApi` passes on what SigenEnergyManager
  answers, to the letter, for a request that gives `path` and `query` alone, as Home and Night check do. A page can also send `part` (`live`,
  `economics` or `octopus_sessions`), `fields` (the columns of a half hour or a day), `back` (which days) and `have`
  (the stamp of what it holds), and then the reply is that part, and only what has changed in it. The status is
  fetched once for all the pages that ask, off the web server's own thread, and each block carries the number of the
  fetch that last changed it. Measured on recorded replies, a minute of Energy came to 7,700 characters where it was 343,000, and
  opening it to 14,800 where it was 479,000. The reply names the half hours and days with no record, and leaves out
  the noughts that are written while the inverter is silent. A question that cannot be answered says why: 503 with
  `sem_absent`, `sem_older` or `sigen_pending`, and 502 when SigenEnergyManager does not answer.
- **A door that is a plain relay** (3.110.0, `doors_mixin.py` and `relay_pulse.py`). The page sends one `pulseRelay`
  with the relay's device id and the room. It is answered at once, with 202, or with 200 and `busy` while an
  earlier press of that door is under way, and then nothing more is sent. A thread of the plugin's own turns the
  relay on, waits for the door's `pulseMs` (1.5 seconds unless it is set, and five minutes at most), turns it off
  and reads it back, asking again if it is still on. The page asks `pulseState` each second for how it went, and
  shows the plugin's own words when it went wrong. Only a relay that a door in Settings names is taken, never a
  lock. When the plugin stops, a relay that it holds on goes off at once.
- **The plugin's own endpoints**, each a hidden action served by the Indigo web server at
  `/message/<plugin id>/<action>/` and gated by the same API key: `changedSince`, `sigenApi` (the
  proxy to SigenEnergyManager, so the pages under Energy work away from home), `systemHealth`,
  `carbonAdvisor`, `timelineDay`, `historyQuery`, `mainsMeters` and `mainsMeter`, `homeInsights`,
  `lowBatteries`,
  `activityFeed`, `logErrors`, `presenceData`, `solarStringHours`, `laundryPlan` and
  `laundryDeadline`, `plugCosts`, `savingsReport`, `nightCheck` and `saveNightCheck`, `floorPlan`, `scenes`
  (the action groups by folder, a public file until 3.114.0),
  `evoHomeStatus` and `evoHomeAction`, `levoitControl` and `levoitEnergy`, `chargerMode` and
  `chargerBoost`, `automationLists` and `automationControl`, `eventLog` (today's log a page at a time, 3.117.0), `machines` (the computers, for Devices, 3.120.0), `applyColour`, `pulseRelay` and
  `pulseState` (a door that is a plain relay, 3.110.0), `verifyPin`, `cameraStills`
  (where this install's camera pictures are), `watchCameras`, `recordings`, `trips` and `tripDelete` (the maps in
  the `Trip Maps` folder, never answered over the reflector, 3.111.0), `deviceNames`,
  `getDashboardsConfig` and `saveDashboardsConfig`, `burnSetupToken`, `alertRules`,
  `saveAlertRules` and `sendTestAlert` (the Alerts page, 3.47.0), and `mcp_tool_invoke`. The ones
  that change something (`saveDashboardsConfig`, `saveNightCheck`, `saveAlertRules`, `evoHomeAction`,
  `levoitControl`, `chargerMode`, `chargerBoost`, `automationControl`, `applyColour`, `pulseRelay`,
  `laundryDeadline`, `verifyPin`, `watchCameras`, `burnSetupToken`, `sendTestAlert`, `tripDelete`) also refuse a request that is
  not sent as `application/json`, so a plain HTML form on another website cannot reach them
  (3.46.0). None of them is reachable with a guest link.
- **Indigo's change callbacks.** The plugin subscribes to device changes (and to variable changes
  once an alert rule needs them) and receives the old and new copy of each. They tell the copy of the
  device list what to read again and, from 3.47.0, feed the alert rules: a rule is judged in memory on the
  callback, and the Pushover and email sending is handed to the plugin's own alert thread, so a
  slow mail server or a stopped Pushover plugin never holds Indigo up.
- **Files the plugin writes** under `/public/dashboards/`: `config.js`, `rooms.json`, `weather.json`,
  `streams.json` (each camera's health, for the camera pages), the camera stills and thumbnails (in a `stills-<token>` folder that only the
  Bearer-authenticated `cameraStills` action names), and `changed.stamp` — the liveness stamp,
  rewritten every two seconds and flipped to "stopping" on shutdown. A static file cannot stall the
  web server, which is why the gate reads that rather than asking the plugin. The stamp also says
  which version is running, which camera list it holds and, from 3.110.0, which rooms (`rooms`, the
  same short fingerprint as `sig` in `rooms.json`), so an open page can tell that one of them has
  changed under it.
- **Files the plugin keeps to itself** in its Preferences folder (`Preferences/Plugins/<plugin
  id>/`, never served): `dashboards_config.json` (the Settings page's store, and the alert rules)
  with a `.bak` beside it, `guest_token.txt`, `alert_firings.json`, the last fifty alert
  firings, so a restart does not lose them, and `first_forecast.json`, the day's first solar forecast (3.112.0),
  which the next day's replaces. All are 0600.
- **The plugin's proxy on port 8177** for guest pairing, WebRTC signalling, recordings and the pictures of trip
  maps, the last two by signed addresses that run out. Live video
  travels directly from go2rtc on port 8555, and the stills come from Indigo's web server, except to a guest's
  device, which is handed each one here (`/guest/still/<host>`, 3.114.0). LAN and Tailscale only.
- **The SQL Logger's history database**, read by primary-key range after a binary search for the
  row boundary — never by timestamp, because the `ts` column has no index and a timestamp filter
  would scan the whole table. Long sweeps run on a background thread with a cached reply, a request
  thread never does one. Timestamps are stored in UTC on SQLite and in the session's local time on
  PostgreSQL, and the reader converts per engine.

## Why the gate exists

Every page calls `dashboards-gate.js` before its first request to the plugin. A `/message/` request
that lands on a plugin in the middle of restarting stalls the Indigo web server's event loop for
very close to five minutes — every static file, every API call, every other plugin's endpoint. The
plugin heartbeats `changed.stamp`, flips it to "stopping" first thing in shutdown and waits four
seconds before quiescing, and every page backs off the moment it sees that. The one wall tablet still
running pre-2.70 JavaScript is the reason the upgrade note says to reload long-open tabs.

## How the camera video gets to the browser

Moved here from the Cameras page, which is now in plain words.

The cameras output **H.264 over RTSP** (mainstream or substream 2). The plugin runs go2rtc as a
managed subprocess, which connects to each camera's RTSP feed once and shares it. A live tile is
**WebRTC**: go2rtc relays the camera's own H.264 straight to the browser, untouched, and the browser
decodes it in a `<video>`. The plugin's small server on port 8177 carries only the one request that
sets each stream up. Every tile that is not live polls a still picture, which the plugin takes
every two seconds while a page is showing it.

```
Camera → RTSP (H.264) → go2rtc ──WebRTC :8555──→ Browser <video>      (live tiles)
                          └─ ffmpeg → stills-<token>/cam-<host>.jpg → Browser <img>   (stills)
```

The stills live in a private folder under `/public/dashboards/`, named by a secret the plugin
makes for each install. The web server hands out anything in `/public` to anyone who asks, so the
name is the protection: only a browser holding the API key is told it, by the plugin's
`cameraStills` action, and nothing anonymous (not `config.js`, not any page) contains it. A device
paired with a guest link holds no key and is not told it either: from 3.114.0 the plugin hands such a
device each picture itself, on its own port 8177 (`/guest/still/<host>`), which the reflector does not
reach. In earlier
versions the pictures were `cam-<host>.jpg` straight in `/public/dashboards/`, and `config.js` spelled
out the pattern, so anyone who could reach the web server could watch every camera. The plugin
deletes those old files, and any folder left by an earlier secret, when it starts.

### Stills only while someone is watching

Each still opens a fresh video connection to the camera and waits for a whole picture, go2rtc keeps
nothing open between them. Until 3.48.0 the plugin took one of every camera every two seconds, day
and night, whether or not any page was open: with ten cameras, five camera connections a second,
about 4.4 Mbit/s coming in from the cameras and around 13 GB a day of pictures written to disk.

Now each page that shows stills (Home, a room page with a camera, the Cameras page)
tells the plugin which cameras it has on screen, straight away for a new one and then every ten
seconds. The plugin keeps a still every two seconds for those cameras only, and for thirty seconds
after the last page stops asking. A camera that has failed three times running is tried every ten
seconds instead, until it answers. With no still wanted by anybody, go2rtc is asked how it is, and
`streams.json` written, every ten seconds rather than every two (3.119.2). A page in a hidden tab, or the Cameras page after ten idle
minutes over the reflector, fetches nothing and so asks for nothing. A tile showing live video
needs no still, so it asks for none either.

A camera nobody is watching still gets one picture every five minutes. That keeps camera health,
and the line on Home that says a camera is not answering, working with no page open. When that picture fails, the
plugin tries again after thirty seconds, so a camera that has gone shows as offline in about a
minute. Set `stillsIdleMinutes` in the settings to change the five minutes, or to 0 to take no
pictures at all while nobody is watching (the health warning then only covers cameras on screen).

The first picture a page shows after a quiet spell is the last one taken, up to five minutes old,
and a fresh one follows within about two seconds. The words under each picture on the Cameras page say
how old it is.

Until 3.36.0 live tiles were MJPEG: go2rtc ran an ffmpeg process per camera to re-encode the
video as a stream of JPEGs. WebRTC uses about a third of the bandwidth, drops frames on a slow link
instead of falling further and further behind, needs no re-encoding, and does not hold one of the
browser's six connections per address for every tile.

### The parts and their ports

```
   ┌───────────────────────── IP camera ─────────────────────────┐
   │  RTSP :554  —  H.264 mainstream or substream 2              │
   └─────────────────────┬───────────────────────────────────────┘
                         │ RTSP (one consumer per camera, shared)
         ┌───────────────▼──────────────────┐
         │   go2rtc  :1984 API (loopback)    │  ← plugin-managed subprocess
         │           :8555 WebRTC media      │
         └──────┬───────────────────┬───────┘
                │ frame.jpeg        │ WebRTC (UDP or TCP), straight to the browser
   ┌────────────▼─────────┐         │
   │ Plugin snapshot poll │         │      ┌──────────────────────────────┐
   │ → cam-<host>.jpg in  │         │      │ Plugin server :8177          │
   │   a private folder   │         │      │ POST /webrtc/<host> → go2rtc │
   └────────────┬─────────┘         │      │ (sets each stream up, only)  │
                │                   │      └──────────────┬───────────────┘
         ┌──────▼───────────────────▼──────────────────────▼──┐
         │                 Browser / iPhone / iPad             │
         └─────────────────────────────────────────────────────┘
```

Every camera defaults to **substream 2**, roughly a quarter of the mainstream's bitrate, which keeps
the LAN traffic down while staying good enough to see what moved. Add `"stream": "main"` to a
camera's entry to override it.

### When a tile goes live

Under each picture on the Cameras page is the camera's name and what the tile is showing:

- **Live** — WebRTC video from go2rtc.
- **Picture 3 seconds old** — a still, fetched again every few seconds. From a minute on it gives the time
  instead, "Picture from 6:05pm". A tile that could not hold its live video drops to stills, says "Slow
  link" or "Live video failed", and tries live again after a minute, then less often.

The line under the sentence at the top says how many tiles are live, how often the stills come and, when
nothing is live, why.

Whether a tile goes live depends on how fast the connection is, not on where you are. The page
shows stills until it has timed the connection, by downloading a few full-size stills from the
server at once. It then lets as many tiles go live as that speed carries at twice what each one
needs, up to `livePoolSize` (default six): a fast link gets them all, a slower one fewer, and the camera you select always gets one available slot. A link too slow for even
one gets stills everywhere. Over the Indigo reflector nothing is live, however fast, because it
fronts neither video port and Indigo's servers would carry every byte. The timing is kept for three
minutes and taken again after that when you come back to the page, or at once where the browser
says the network has changed. Under **How the pictures come**, at the foot of the page, the row **This device is** tells the page which phone or
tablet this is, from the ones that the UniFi Health plugin follows. The page can then tell when it is on
the house Wi-Fi, which sets how often the stills refresh.

Over the reflector, ten idle minutes pause the page. Tap anywhere to resume.

### Bandwidth

A live tile on substream 2 is roughly 1 Mbit/s and a mainstream one about 1.5. Six live tiles
measured about 1 MB/s together, so the pages allow 1.4 Mbit/s a tile and want twice that spare
before going live: about 11 Mbit/s for four pictures on Home and 17 for six on the Cameras page. The
Cameras page gives a figure in kB/s under **How the pictures come**, **Coming to this page**, counted from what this browser
actually receives, so the number is visible before it becomes a phone bill. Over the Indigo reflector the pages poll at a
tenth of the home rate, and the pages and the plugin can refuse the reflector (Indigo's web server
still serves the static files there, stills included to anyone who knows their folder), see
[Away from home](remote-access.md). Live video only works remotely over Tailscale, because nothing
else reaches ports 8177 and 8555.

## Companion scripts

The plugin ticks a handful of Python scripts from its own thread, so they need no schedule in
Indigo: the presence watch that writes the History page's Nights data, the hourly event-log watch behind
the Alerts page and the things to look at on Home, the drive-lights and night-sweep helpers, the FP300 presence
sensor configuration watch, the appliance scheduler, and the reflector
bandwidth watch. They live in `scripts/` in the repo with their own tests and a README. Copy the ones you want
into Indigo's `Python Scripts` folder and the plugin picks them up on its next tick — no restart. At
startup it logs one line naming whichever are missing. Each is optional. A page whose script is
absent says so, and two of them are lighting automations for one house that you may not want at all.
If the Script Ticker plugin is running on the same server, Dashboards leaves the scripts to it and
takes them back a minute or so after it stops. A laundry deadline change then asks Script
Ticker to replan, so the scheduler never runs in two places at once.

## Logging

Every log line is prefixed with a millisecond timestamp `[HH:MM:SS.mmm]`. Toggle the prefix from
**Plugins → Dashboards → Toggle Timestamps in Log**. Routine housekeeping goes to the plugin's own
log file, not the Indigo event log, unless *Log routine activity to the Indigo Event Log* is ticked,
the `dashboards_read_log` MCP tool reads the same file.

## Tests

A no-hardware contract-test layer pins the plugin's trickiest logic so a change cannot silently
regress it. `tests/run.sh` is the gate: `pytest` over `tests/` and over the companion scripts, every
`tests/*.mjs` node suite, `compileall` and `ruff`. CI runs exactly the same on every push. The Python
side mock-imports `plugin.py` with `indigo` stubbed, so the plugin's helpers run outside the Indigo
host. The node side extracts functions from the pages by name and drives them in a `vm` context.
`tests/README.md` lists every file and what it locks.

## The repository

```
Dashboards/
├── Dashboards.indigoPlugin/       the bundle Indigo installs
│   └── Contents/
│       ├── Info.plist
│       ├── Resources/
│       │   ├── mcp-manifest.json  the plugin's MCP tools
│       │   └── static/pages/      every page and shared script
│       └── Server Plugin/         plugin.py and its mixins, mcp_tools.py, history_db.py, the XML
├── docs/                          this site (GitHub Pages), with its pictures in screenshots/
├── scripts/                       the companion scripts and their tests
├── tests/                         the contract-test suite
├── tools/                         preflight, the film, and real_house/, which takes the guide's pictures
└── README.md                      the front page
```

`plugin.py` holds the plugin's core: start-up and shutdown, the background loop, the rooms and scenes maps, the
weather card, the liveness stamp and most of the page endpoints. In the rooms map a fan with speeds stands with
its room's switches, unless Settings has it elsewhere (3.110.0, `tests/test_room_extras_isolation.py`). Everything
else lives in modules beside it. `Plugin` inherits the ones named `_mixin`, so every method is still `self.<name>`
and `Actions.xml` still names the same callbacks:

| Module | What it holds |
|---|---|
| `cameras_mixin.py` | go2rtc, the :8177 server (WebRTC set-up, bootstraps, guest reads), the snapshot poller and its thumbnails, and the stream and camera-health files |
| `config_mixin.py` | The settings store (`dashboards_config.json`), the one-time import of legacy settings, and the Settings page's load and save |
| `alerts_mixin.py` | The alert rules (3.47.0): judged on Indigo's change callbacks, delivered by Pushover and email on a worker thread, the recent firings, and the Alerts page's endpoints |
| `publish_mixin.py` | Copying the pages into `Web Assets/public/dashboards` and writing `config.js`, with its flags for optional plugins |
| `health_mixin.py` | The Health page: the Mac, the files, the services, the devices and, from 3.115.0, the setup check in words (`SETUP_WORDS`), without its detail, which holds folders and addresses |
| `scripts_mixin.py` | The companion-script runner, its schedule and the hand-over to Script Ticker |
| `energy_feed.py` | The small replies of `sigenApi`: the parts of the status, the columns, the stamps, the gaps, and the day's first forecast (3.112.0). Today's money goes with them as `money_today` (3.113.0, `savings_model.py`). Driven by `tests/test_energy_feed.py` and the files beside it |
| `history_mixin.py` | Everything that reads the SQL Logger history: the History page and its Chart view, the per-string solar hours, and the primary-key helpers that keep those queries off a full scan |
| `mains_mixin.py` | What every 240 V meter reads now and how far each can be trusted, for Plugs and the page of one meter |
| `plugs_mixin.py`, `device_cost.py` | The Plugs page: what every plug that measures its own energy costs a day, and which meter is fed by which |
| `stay_on.py` | Which things must stay on and so get no switch on the pages: the words in a name that say so, and the user's own ticks, which win. Also from how many watts a thing counts as running |
| `savings_mixin.py`, `savings_model.py` | The Money pages: their readings and prices, and their sums, in rows of whole pence. The loop builds them after a start and once an hour, and the live part of the status carries `money_today` from the same sums. A build that failed is tried again after a minute and then every ten, is one line in the log, and makes the state of both "failed", but not while the last reply that came off is under two days old: that one stands in, with its time, and its `behind` says why. `savings_closed.json`, beside the kept prices, holds the loss each finished month was closed with. Driven by `tests/test_savings.py`, `tests/test_money_rows.py` and `tests/test_money_today.py` |
| `recordings_mixin.py` | The Recordings page: a day's recordings from a Synology Surveillance Station, played through the :8177 server so that the browser never holds the Synology login |
| `trips_mixin.py` | The Trips page (3.111.0): the maps that something else saves in the `Trip Maps` folder beside `Python Scripts`, their words, signed addresses for their pictures on the :8177 server, and the delete |
| `automation_lists.py` | The Automation page's variables, schedules and triggers, each said in plain words |
| `machines_mixin.py` | Devices: this Mac, what Tailscale says of the others, the reports of the helper and the script it hands out. `/machine/helper` and `/machine/report` on port 8177 take the helpers' own key and nothing else |
| `event_log.py` | The Event log page's lines, read from the end of the day's log file |
| `doors_mixin.py`, `relay_pulse.py` | A door that is a plain relay: which doors are one, and one press of it, timed by the plugin on a thread of its own so that a phone locked in the middle cannot leave the relay on |
| `heating_history.py` | A radiator's history and the heating controller's recorded decisions |
| `heating_record.py` | What EvoHomeControl 1.36.0 or later writes after each of its checks: the reason for every setting, the rooms a boost warms, the summer dates and the warm morning. Each field is checked before a page is given it |
| `open_since.py` | When each window and door was opened, which Indigo itself does not keep |
| `device_list.py` | The plugin's copy of Indigo's device list, and what `changedSince` answers from it (3.110.0) |
| `insights_mixin.py`, `room_air.py` | Home Insights: the devices not behaving as they usually do, which Home lists under the things to look at. The second says what measures a room and what its radiators are meant to be at, by the Floor plan's own rules (`tests/lib/room_air_cases.json` holds the two to the same answers) |
| `house_diary.py` | The Diary on History: the notable lines of one day's event log, read from the dated file that Indigo keeps |
| `carbon_mixin.py` | The retained grid-carbon advice endpoint (answers at once, with no lookup, without SigenEnergyManager) |
| `dash_common.py` | The constants and the `log()` helper every module shares |
| `dash_secrets.py` | The only reader of `IndigoSecrets.py`: a slip in that file is told by its line and never by what is on it. Also the rule that takes a login out of an address before it is shown, logged or published |
| `dash_util.py` | Small pure helpers the modules share |
