---
title: When something goes wrong
nav_order: 12
---

# When something goes wrong

## Start with the setup check

**Plugins → Dashboards → Test Dashboards Setup** writes a line for each thing it checks into the Indigo event log, marked
PASS, FAIL or SKIP. SKIP means an optional piece is missing, and is not a fault. The same checks are on
[Health](pages/system-health.md), under **Is it set up right?**, with a word on what to do about each.
[The plugin menu](plugin-menu.md#what-test-dashboards-setup-checks) lists what it looks at.

**Plugins → Dashboards → Show Plugin Info** writes the versions into the log. Paste that, with the setup check, into any
request for help.

## Pages and pairing

| What you see | What it means | What to do |
|---|---|---|
| A page asks you to connect, or shows nothing | This browser has not been paired, so it has no Indigo API key to read your devices with | Pair it with **Plugins → Dashboards → Generate One-Time Setup Link (+QR)**, or type the key into **Connect this browser to the house** on Home. It then goes on to the page you opened. See [Pairing a browser](getting-started.md#pairing-a-browser) |
| Every paired browser asks to connect again | The Indigo API key has changed | Pair each device again. **Reset connection**, on [This screen](pages/menu.md#this-screen), makes a browser forget the old key |
| A strip says "Out of date" or "Can't reach the house", and the dot by the time is amber | The page has had no new reading for a while, usually because the plugin is restarting or this device has lost its connection | Wait for the next reading, which clears it. If it stays, check that this device is on your home network or Tailscale and that the plugin is running, and look in the event log. See [Live, or out of date](using.md#live-or-out-of-date) |
| All Indigo's web pages go quiet for about five minutes just after a plugin restart | A page left open for days asked the plugin something in the middle of the restart, and held up Indigo's web server | It clears by itself. Then reload any dashboard that has been open for days |
| A page says "Dashboards has been updated. Reload when you have finished." | The plugin was updated while the page was open. Most pages reload by themselves. Settings, Alerts and Night check's open list do not, in case you are part-way through a change | Finish and save, then press **Reload**. Settings asks first if something is not saved |
| A page says "The settings file could not be loaded, so parts of this page may be missing." | The browser did not get the small file with your cameras, favourites and features, usually because the plugin was restarting. The page tries three more times, ten seconds apart | Nothing, unless it says **Press Reload**. If it keeps coming back, check that the plugin is running |
| Settings says "The house did not answer, so this may not be saved", or that the plugin is restarting | The answer to the save was lost, usually in a restart | Wait a few seconds and press Save again |
| Settings says "Not saved." and something else | A box holds what cannot be used, and the page has opened on it | Do what the words say, and press Save |
| Settings says that the settings were changed elsewhere | They were saved in another tab or on another device after you opened the page | [What happens if somebody else saved first](pages/settings.md#what-happens-if-somebody-else-saved-first) |
| A guest device will not pair | The address has no invitation in it, or the invitation has been used, has run out or was taken back. Or the device is on the wrong network: guest pairing works only from the Mac's own network, over Tailscale, or from a network added in Configure under Extra trusted networks | Get a new address from **Plugins → Dashboards → Show Guest Access Info** and open the whole of it, on the main Wi-Fi or Tailscale |
| A device on another network in the house, such as a guest Wi-Fi, does not pair itself or show live video | The plugin's port 8177 answers only the Mac's own network, Tailscale and networks you have added | If the device is yours, add its network in **Configure → Extra trusted networks**, or pair it with a setup link. See [Which networks are trusted](getting-started.md#which-networks-are-trusted) |
| The event log says the plugin "could not work out which network this Mac is on" | Port 8177 trusts only the Mac and Tailscale until it can | Add your home network in **Configure → Extra trusted networks**, written like `192.168.1.0/24` |
| The event log says "IndigoSecrets.py cannot be read" and names a line | That line has a slip in it, often a missing quote. Until it is put right the plugin uses what Configure holds, so cameras may stop if their login is only in that file | Put the line right in a text editor, then restart the plugin. This only happens if you use that file |
| The event log says a value in IndigoSecrets.py "is not text" | There is a comma after it, brackets round it, or it is a decimal number with no quotes. That value is not used | Put quotes round it with nothing after them, then choose **Plugins → Dashboards → Regenerate Config + Resync Pages** |
| The event log says "The forecast could not be fetched" | OpenWeatherMap did not answer, or did not accept the key, and the line says which. The plugin tries again after 1, 2, 5 and 15 minutes, then every hour | Nothing, if the connection was down. If the reason has 401 in it, check the key in Configure and that its One Call API 3.0 subscription is active |

## Rooms

| What you see | What it means | What to do |
|---|---|---|
| No rooms, or only one or two, on Home or on Every room | No room folders are ticked, so the plugin shows only those that share a name with mine, such as Kitchen | On the Settings page, under Rooms, tick the Indigo device folders that are your rooms, and save |
| A device in the wrong section of a room | The plugin guessed wrongly from what the device is and what it is called | Under Rooms on the Settings page, use that room's own settings to move it, hide it or put it first. The words under the room's name say what has been set, such as "2 doors, 1 appliance" or "Nothing set". See [Room extras](configuration.md#room-extras) |

## Switches and buttons

| What you see | What it means | What to do |
|---|---|---|
| A plug says "Must stay on" and has no switch | The plugin judged from its name that it must not go off, such as a freezer or a router, or somebody ticked it in Settings | If it may go off, untick it under **Must stay on** on the Settings page. See [Must stay on](pages/settings.md#must-stay-on) |
| "No confirmation, check it" after a press | Indigo took the command, and the device did not show the change in time | Look at the device. If nothing happened, check that its own plugin is running |
| "Failed" or "Not sent" after a press | The house could not do it, or nothing went to the device. The words after it say why | [Controls, confirmation and the PIN](using.md#controls-confirmation-and-the-pin) has each one |

## Cameras

| What you see | What it means | What to do |
|---|---|---|
| No camera pictures anywhere, and a warning in the log | ffmpeg or go2rtc is missing, or go2rtc is somewhere the plugin does not look | Install both with Homebrew and restart the plugin. See [Setting them up](cameras.md#setting-them-up) |
| Health says "The cameras' video keeps stopping", and there is one error in the log | go2rtc has stopped within ten minutes of starting, five times in a row | The error names go2rtc's own log file, whose last lines usually give the cause. Most often another program is using port 1984, 8554 or 8555. The plugin tries again every ten minutes |
| One camera never shows a picture | Its make, login or settings are wrong | Check its make on the Settings page and read that make's notes under [Camera makes](cameras.md#camera-makes). Check its login in Configure and that its video stream (RTSP) is switched on. After adding or changing a camera, press Save in Configure and restart the plugin |
| A tile shows an error for a moment and then a picture | The camera did not answer the first request in time | Nothing. The second try works |
| Cameras show still pictures at home | The page thinks the connection is slow, or this device is set to pictures | Read the line under the sentence at the top of Cameras. **How the pictures come**, at the foot, gives the measured speed, and the button by **This device is** tells it which device this is. Pair the device with the home address, not the Reflector one. On [This screen](pages/menu.md#this-screen), check that **Pictures instead of live video** is off |
| Only some tiles are live video | The page allows as many live tiles as the connection can carry, six at most unless you change it | Nothing, unless the connection is fast and you want more. **How the pictures come** gives the measured speed. The camera you choose gets a live place first |
| Black boxes instead of pictures on a device paired with a guest link | An older version of the plugin gave guests no still pictures | Update the plugin, restart it and reload the page. If the page says the guest link no longer works, pair the device again |
| On an iPhone or iPad, cameras only go live after you touch the page | Auto-Play Video Previews is off, and iOS starts no video on a web page without it | Turn on **Auto-Play Video Previews** in the iPhone's Settings, Accessibility, Motion |
| Live tiles never start, or fall back to still pictures | Live video needs ports 8177 and 8555 on the Mac | At home, check that nothing on the Mac blocks port 8555. Away, use Tailscale, and see [Away from home](remote-access.md). The Indigo Reflector gives still pictures only |

## Missing pages and cards

| What you see | What it means | What to do |
|---|---|---|
| Money, and most of Energy, are missing from the list of sections | Those pages need the SigenEnergyManager plugin | Install or enable it. The dashboards notice within thirty seconds |
| Power flow or Car charger is not in the list of sections | They are listed only while you are on them | Open them from the foot of [Energy](pages/energy.md) or from [Every page](pages/menu.md#every-page). Car charger is there only when the Zappi plugin has a charger |
| Something that used to be on Energy is not there | The long Energy page was divided into several | [Where the rest of Energy is](pages/energy.md#where-the-rest-of-energy-is) says which page has it |
| Heating has no boost and no summer shut-off | Both belong to the EvoHomeControl plugin, and a guest's device never has them | Install and enable EvoHomeControl. Temperatures and settings work with any thermostat without it |
| History, a chart or a meter's history is empty | They read the SQL Logger's history | Check that SQL Logger is running and that the history setting in Configure matches it (SQLite unless you changed it). Run **Test History Connection**. A reading never logged is not offered for a chart |
| The Wi-Fi page says "No Wi-Fi readings yet" | It shows what the UniFiHealth plugin reports, and there is nothing from it in Indigo | Install UniFiHealth 0.2.0 or later |
| The Nights button is missing from History | It needs the `Presence_Watch.py` companion script | Copy it from the download's `scripts` folder into Indigo's `Python Scripts` folder and edit it for your rooms |
| There is no **Trips** page in the list | It appears only when the `Trip Maps` folder, beside `Python Scripts`, holds a map: a real `.png` file, not a shortcut, whose name does not start with a dot | Check what saves your maps. After the first one, wait half a minute and load a page again. See [Trips](pages/trips.md#the-folder-and-its-files) |

## Energy pages

The pages under Energy, and Paid on top, get their figures from SigenEnergyManager. When they cannot, the sentence at the
top or the line under it says why, and the page goes on asking.

| What the page says | What it means | What to do |
|---|---|---|
| "Nothing to show yet." | No figure since the page opened. The words after it say why | See the rows below |
| "The figures are still being fetched." | SigenEnergyManager is slow to answer, as it can be just after a restart | Nothing. The page asks again after fifteen seconds |
| "SigenEnergyManager is not answering." | That plugin has stopped, is restarting or is stuck | Find it under **Plugins** in Indigo, and restart it if it does not come back. Its log lines say why it stopped |
| The sentence is in the past, such as "The battery was running the house at 9:12am." | The figures stopped at that time | See the reason in the line under it |
| "The inverter is not answering." | SigenEnergyManager is running and cannot reach the inverter | Check that the inverter is on and on the network. The page shows its last figures until then |
| "The Dashboards plugin is not answering." or "The house is not answering." | The page cannot reach this plugin, or nothing on the Mac answers | Wait half a minute if something has just restarted. If not, see [Pages and pairing](#pages-and-pairing) |
| "The Dashboards plugin is restarting." | Indigo's web server answers, and this plugin is not up yet | Wait half a minute |
| "The house refused this device's key." | The key in this browser is an old one | Pair the browser again, or follow **This screen** in the line under it |
| "The house has not answered since 4:56pm. This is what it said then." | The page shows its last answer until there is a new one | If it stays, see [Pages and pairing](#pages-and-pairing) |
| "The Dashboards plugin met a fault, and its log says what." | This plugin could not make the reply | Look in Indigo's event log. If it happens again, [open an issue](https://github.com/Highsteads/Dashboards/issues) with that line |
| The battery plan "needs SigenEnergyManager 5.152.0 or later" | An older version makes no plan | Update SigenEnergyManager |
| "This plan was made 40 minutes ago." | A new plan is made every five minutes, so planning may have stopped | Look for SigenEnergyManager's warnings in Indigo's event log |
| "A usual day" is missing from Energy history | It needs SigenEnergyManager 5.122.0 or later | Update SigenEnergyManager |
| "Nothing was recorded for ..." under a chart | SigenEnergyManager or the inverter had stopped then | Nothing. The gap stays empty |

With an older SigenEnergyManager, a card for a figure it does not send is left out.

## Alerts

Start with **Send a test** on the Alerts page, or **Plugins → Dashboards → Send Test Alert**. Each way of sending says
whether it sent, and if not, why.

| What it says | What to do |
|---|---|
| Pushover: no user key | Put your Pushover user key in **Pushover User Key** in Configure, or in `IndigoSecrets.py` as `PUSHOVER_USER_TOKEN` |
| Pushover: plugin not running | The message goes through the Pushover plugin, so install, enable or restart it |
| Email: no address | Set an address under How you are told on the Alerts page. If one is set and the test still fails, check Indigo's own email settings |
| No browser notification | It needs Home, a room page, Energy or Alerts open on that device, at an `https://` address, with permission given on the Alerts page. Pushover and email need none of this |

A rule fires when something changes, not while it stays that way, so "turns on" says nothing about a light that is
already on. After firing, a rule waits thirty seconds before it can fire again. It stays quiet while **Alerts on** is
off, while the rule is paused or while its device is disabled in Indigo. A rule whose device has been deleted says
"Nothing to watch".

## Nothing above fits

- Look in the Indigo event log for this plugin's warnings and errors.
- If the `Log_Error_Watch.py` companion script is installed, the Alerts page lists Indigo's errors, one row for each
  fault however often it has repeated.
- [Open an issue](https://github.com/Highsteads/Dashboards/issues) on GitHub with the setup check and the Show Plugin
  Info lines.
