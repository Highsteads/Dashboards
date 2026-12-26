---
title: The plugin menu
nav_order: 8
---

# The plugin menu

Everything below is under **Plugins → Dashboards** in Indigo. **Configure…** at the top opens the plugin's settings,
which the [Configuration](configuration.md) page covers box by box. The rest are listed in the order Indigo shows them.
Most write their answer into the Indigo event log, so keep the log window open.

| Menu item | What it does |
|---|---|
| **Open Dashboards in Browser** | Opens Home in the browser on the Mac that runs Indigo, and writes its address into the log. If your Indigo window is on a different Mac, the page opens on the server's screen, not yours |
| **Regenerate Config + Resync Pages** | Reads your logins and keys again, from `IndigoSecrets.py` and Configure, and copies the pages into Indigo's web folder again. No restart needed. Use it after you edit `IndigoSecrets.py`. If that file has a slip in it, the log says which line, and the logins in use are kept |
| **Generate One-Time Setup Link (+QR)** | Pairs a phone, tablet or computer with nothing to type. It writes a link into the log, and opens a QR code (a square code) in the Mac's browser to scan with the phone's camera. If you have the Reflector, a link for that is written too. A link works once and stops after ten minutes. Needs the Indigo API key to be set |
| **Show Guest Access Info** | Writes into the log an address to open on a guest's device, which can look but switch nothing. It lets in one device, once, and stops after ten minutes. It says what a guest can see and how many Indigo variables you have shared. It warns you if *Auto-seed the API key to LAN browsers* is ticked, because a guest link means nothing then |
| **Rotate Guest Link and Camera-Stills Folder** | Takes back what you have handed out. Every guest device is un-paired at once and every guest address given out stops working (a camera already playing live on a guest's device can go on until its page is closed or reloaded), and the camera pictures move to a new hidden folder. Reload any open dashboard page, or its camera pictures stop. Your own paired devices carry on, because the API key does not change |
| **Toggle Timestamps in Log (on/off)** | Turns the time at the start of this plugin's log lines on or off. The choice is kept across restarts |
| **Test History Connection** | Checks that the plugin can read the SQL Logger's history, from SQLite or PostgreSQL, whichever you chose in Configure. It says PASSED or FAILED with the reason, then how much history it found. Run it after changing the history settings |
| **Send Test Alert** | Sends "Test from Dashboards" by Pushover and by email, whichever is set up, and logs each result. If neither is set up it says what is missing. It does the same as **Send a test** on the Alerts page |
| **Test Dashboards Setup** | Checks everything a new install needs, one line each, marked PASS, FAIL or SKIP, and ends with a count. The [Health](pages/system-health.md) page has the same checks under **Is it set up right?** See below |
| **Show Plugin Info** | Writes the plugin's version and your Indigo, Python and macOS versions into the log. It adds the address of the dashboards, the Indigo address, where the API key comes from, the cameras, the history database and the timestamp setting. Paste this into any request for help |

## What Test Dashboards Setup checks

It starts with the same lines as **Show Plugin Info**, then checks, in this order:

- that the saved settings could be read when the plugin started
- that the Indigo API address and the API key are set
- that the plugin can write to Indigo's public web folder, and has written the pages' settings file
- that the plugin is telling the pages it is running
- how many cameras are set up. If there are any, also that go2rtc is running and does not keep stopping, that a camera
  login is set and that ffmpeg is installed
- that at least one folder you ticked as a room exists in Indigo
- whether SigenEnergyManager is installed. Without it the pages under Money, and all of Energy but Plugs and the Car
  charger, are left out
- whether the SQL Logger's history is there and still written to. History uses it, as do Home's check for unusual
  behaviour and the past days on Plugs and each meter's page
- whether the Script Ticker plugin is running, which decides whether it or Dashboards runs the companion scripts
- which of the seven optional companion scripts are in Indigo's `Python Scripts` folder

The last four are optional, so a missing one shows as SKIP and is not counted. A history file that nothing has been
written to for a day is a FAIL. A history in PostgreSQL shows as SKIP here, so use **Test History Connection** for it.
A FAIL line is red in the log and says what to do.
