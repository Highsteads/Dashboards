---
title: When something goes wrong
nav_order: 12
---

# When something goes wrong

## Start with the setup check

**Plugins → Dashboards → Test Dashboards Setup** checks everything in one go and writes a line for
each check into the Indigo event log, marked PASS, FAIL or SKIP. A missing optional piece, such as
SigenEnergyManager or a companion script, shows as SKIP, not as a fault. From 3.115.0 the same checks are on
[Health](pages/system-health.md), under **Is it set up right?**, with a word on what to do about each. [The plugin
menu](plugin-menu.md#what-test-dashboards-setup-checks) lists what it looks at.

**Plugins → Dashboards → Show Plugin Info** writes the versions of everything involved into the log.
Paste that, with the setup check, into any request for help.

## Pages and pairing

| What you see | What it means | What to do |
|---|---|---|
| A page asks you to connect, or shows nothing | This browser has not been paired, so it has no Indigo API key to read your devices with | Pair it with **Plugins → Dashboards → Generate One-Time Setup Link (+QR)**, or type the key into the form on Home, **Connect this browser to the house**. Once it is paired it goes on to the page you opened (3.115.0). See [Pairing a browser](getting-started.md#pairing-a-browser). From 3.46.0 a new install no longer hands the key out by itself |
| Every paired browser asks to connect again | The Indigo API key has changed | Pair each device again. **Reset connection**, on [This screen](pages/menu.md#this-screen), makes a browser forget the old key |
| A strip across the page says "Out of date" or "Can't reach the house", and the dot beside the time is amber | The page has had no new reading for a while, usually because the plugin is restarting or this device has lost its connection | Wait for the next reading, which clears it. If the strip stays, check that this device is on your home network or on Tailscale, check that the plugin is running, and look in the event log. See [Live, or out of date](using.md#live-or-out-of-date) |
| Every page, and every other plugin's web page, goes quiet for about five minutes just after a plugin restart | A page left open for days, still running old code, asked the plugin a question in the middle of the restart and held up Indigo's web server | It clears by itself. Reload any dashboard that has been open for days so it picks up the newer pages, which wait for the restart to finish |
| A page says "Dashboards has been updated. Reload when you have finished." | The plugin was updated while the page was open. Most pages load themselves again. Settings, Alerts, and Night check while its list is open do not, because you may be part-way through a change | Finish and save what you were doing, then press **Reload** beside those words. Settings asks first if something is not saved |
| A page says "The settings file could not be loaded, so parts of this page may be missing." | The browser did not get `config.js`, the small file with your cameras, favourites and features, usually because the plugin was restarting. The page asks for it three more times, ten seconds apart, and loads itself again when it comes. Until then it goes by the last lists it had of what asks for the PIN and what must stay on | Nothing, unless it says **Press Reload**: it has stopped trying, or you had begun to fill something in. If it keeps coming back, check that the plugin is running |
| Settings says "The house did not answer, so this may not be saved", or that the plugin is restarting | The answer to the save was lost, most often in a restart | Wait a few seconds and press Save again |
| Settings says "Not saved." and something else | A box holds what cannot be used, and the page has opened on it | Do what the words say, and press Save |
| Settings says that the settings were changed elsewhere | They were saved in another tab or on another device after you opened the page | [What happens if somebody else saved first](pages/settings.md#what-happens-if-somebody-else-saved-first) |
| A guest device will not pair | Guest pairing only works from the Indigo Mac's own network, over Tailscale, or from a network added under Configure → Extra trusted networks | Connect the device to the main Wi-Fi or to Tailscale and open the guest address again |
| A device on another network in the house (an IoT or guest Wi-Fi, say) no longer pairs itself or shows live video | From 3.60.0 the plugin's port 8177 answers only the Mac's own network and Tailscale, not every private network | If it is one of your own devices, add its network under **Plugins → Dashboards → Configure → Extra trusted networks**, or pair it with a one-time setup link. See [Which networks are trusted](getting-started.md#which-networks-are-trusted) |
| The event log says the plugin "could not work out which network this Mac is on" | Port 8177 is trusting only the Mac and Tailscale until it can | Add your home network under **Configure → Extra trusted networks**, written like `192.168.1.0/24` |
| The event log says "IndigoSecrets.py cannot be read" and names a line | That line has a slip in it, usually a value with no quotes round it or a quote left open. Until it is put right the plugin runs on what Configure holds, so the cameras may stop if their login is only in that file | Put the line right in a text editor, then restart the plugin. Only if you keep your logins in that file: most people use Configure and will never see this |
| The event log says a value in IndigoSecrets.py "is not text" | There is a comma after it, brackets round it, or it is a number with a decimal point and no quotes. That one value is not used, and the rest are | Put quotes round the value and nothing after them, then choose **Plugins → Dashboards → Regenerate Config + Resync Pages** |
| The event log says "The forecast could not be fetched" | OpenWeatherMap did not answer, or did not accept the key: the line gives the reason. The plugin tries again after 1, 2, 5 and 15 minutes, then every hour, and writes one more line when it works again | Nothing, if the connection was down. If the reason has 401 in it, check the key under Configure, and that its One Call API 3.0 subscription is active |

## Rooms

| What you see | What it means | What to do |
|---|---|---|
| No rooms on Home or on Every room | No room folders have been ticked, so the plugin is looking for another house's folder names | On the Settings page, under Rooms, tick the Indigo device folders that are your rooms, and save |
| A device in the wrong section of a room | The plugin has guessed wrongly from what the device is and what it is called | Use that room's own settings, under Rooms on the Settings page, to move it, hide it or put it first. See [Room extras](configuration.md#room-extras). The words under each room's name there say what has been set for it, such as "2 doors, 1 appliance" or "Nothing set" |

## Switches and buttons

| What you see | What it means | What to do |
|---|---|---|
| A plug says "Must stay on" and has no switch | The plugin judged by its name that it must not go off, as with a freezer or a router, or somebody ticked it in Settings | If it may go off, untick it under **Must stay on** on the Settings page. See [Must stay on](pages/settings.md#must-stay-on) |
| "No confirmation, check it" after a press | Indigo took the command, and the device did not show the change in time | Look at the device itself. If nothing happened, check that the plugin it belongs to is running |
| "Failed" or "Not sent" after a press | The house could not do it, or nothing went to the device. The words after it say why | [Controls, confirmation and the PIN](using.md#controls-confirmation-and-the-pin) has each one |

## Cameras

| What you see | What it means | What to do |
|---|---|---|
| No camera pictures anywhere, and a warning in the log | ffmpeg or go2rtc is missing | Install both, as [Getting started](getting-started.md) describes, and restart the plugin. If go2rtc lives somewhere unusual, put its location under Configure |
| Health says "The cameras' video keeps stopping", and there is one error in the log | go2rtc has stopped within ten minutes of starting, five times in a row | The error names go2rtc's own log file: its last lines usually give the cause. Another program on ports 1984, 8554 or 8555 is the most common. The plugin tries again every ten minutes, so it comes back by itself once the cause is gone |
| One camera never shows a picture | Its make, the shared camera login or its settings are wrong | Check its make on the Settings page, and read that make's catches under [Camera makes](cameras.md#camera-makes) — several makes ship with the stream switched off or need a separate camera account. Check that its login under Configure is right — Camera User and Password, or its entry in Camera Logins — and that the camera has RTSP — its video streaming — switched on. After adding or changing a camera, press Save under Configure and restart the plugin |
| A tile shows an error for a moment and then a picture | The camera did not answer the first request in time | Nothing. The plugin tries again and the second attempt works |
| Cameras show still pictures at home | The page thinks the connection is slow, or this device has been set to pictures | Read the line under the sentence at the top of the Cameras page, which says why. Under **How the pictures come**, at the foot, **Connection** gives the speed that it measured, and the button beside **This device is** tells it which phone or tablet this is, so that it knows when it is at home. Check that the device was paired using the home address, not the reflector. On [This screen](pages/menu.md#this-screen), check that **Pictures instead of live video** is off |
| Only some tiles are live video | The page measures the connection and allows as many live tiles as it can carry, six at most unless you change it. The rest show still pictures | Nothing, unless the connection is fast and you want more. **How the pictures come**, at the foot of Cameras, gives the measured speed. Selecting a camera gives it one available live slot |
| Black boxes instead of pictures on a wall tablet or another device paired with a guest link | Before 3.114.0 a guest's device was not given still pictures | Update the plugin, restart it and reload the page. If the page says that the guest link no longer works, pair the device again with a new one |
| On an iPhone or iPad, the cameras only go live after you touch the page | Auto-Play Video Previews is off, and iOS will not start any video on a web page without it | Turn on **Auto-Play Video Previews** in the iPhone's Settings, Accessibility, Motion |
| Live tiles never start, or fall back to stills | The live video needs ports 8177 and 8555 on the Indigo Mac, and nothing else reaches them from outside the house | At home, check nothing on the Mac blocks port 8555. Away, use Tailscale. Over the Indigo reflector you get still pictures only, by design |

## Missing pages and cards

| What you see | What it means | What to do |
|---|---|---|
| Money, and most of Energy, are missing from the list of sections | Those pages need the SigenEnergyManager plugin | Install or enable it. Dashboards notices within thirty seconds |
| Power flow or Car charger is not in the list of sections | They are there only while you are on them | Open them from the foot of [Energy](pages/energy.md), or from [Every page](pages/menu.md#every-page). The Car charger is there only when the Zappi plugin has a charger |
| Something that used to be on Energy is not there | The long page was divided in 3.112.0 | [What left Energy](pages/energy.md#what-left-energy-in-31120) says which page has it |
| The Heating page has no boost and no summer shut-off | Both are EvoHomeControl's own, and a guest's device never has them | Install and enable EvoHomeControl. Temperatures and settings work with any thermostat without it |
| The History page, a chart or the Meter page's history is empty | They read the SQL Logger's history database | Check the SQL Logger plugin is running, and that the history setting under Configure matches where it writes — SQLite unless you changed it. Run **Test History Connection**. A state that has never been logged is not offered for a chart |
| The Wi-Fi page says "No Wi-Fi readings yet" | It shows what the UniFiHealth plugin reports, and there is none in Indigo | Install UniFiHealth 0.2.0 or later |
| The Nights button is missing from the History page | It needs the `Presence_Watch.py` companion script | Copy it from the download's `scripts` folder into Indigo's `Python Scripts` folder and edit it for your rooms |
| There is no **Trips** page in the list | It is there only when the `Trip Maps` folder, beside `Python Scripts`, holds a map: a real `.png` file, not a link, whose name does not begin with a dot | Check what saves your maps. After the first one, give the plugin half a minute and load a page again. See [Trips](pages/trips.md#the-folder-and-its-files) |

## Energy pages

The pages under Energy, and Paid on top, get their figures from SigenEnergyManager. When they cannot, the sentence at
the top or the line under it says why, and the page goes on asking.

| What the page says | What it means | What to do |
|---|---|---|
| "Nothing to show yet." | The page has had no figure since it was opened. The words after it say why | See the reason in the rows below |
| "The figures are still being fetched." | SigenEnergyManager is slow to answer, as it can be for a minute after a restart | Nothing. The page asks again after fifteen seconds |
| "SigenEnergyManager is not answering." | The plugin has stopped, is restarting or is stuck | Look at it under **Plugins** in Indigo, and restart it if it does not come back. Its own log lines say why it stopped |
| The sentence is in the past, such as "The battery was running the house at 9:12am." | The figures stopped at that time, and nothing on the page is newer | See the reason in the line under it |
| "The inverter is not answering." | SigenEnergyManager is running and cannot reach the inverter | Check that the inverter is on and on the network. The page shows its last figures until it answers |
| "The Dashboards plugin is not answering." or "The house is not answering." | The page cannot reach this plugin, or nothing on the Mac answers | Wait half a minute if something has just been restarted. If not, see [Pages and pairing](#pages-and-pairing) |
| "The Dashboards plugin is restarting." | The web server answers, and this plugin is not up yet | Wait half a minute. The page asks again by itself |
| "The house refused this device's key." | The key in this browser is an old one | Pair the browser again, or follow **This screen** in the line under it |
| "The house has not answered since 4:56pm. This is what it said then." | The page goes on asking, and shows its last answer until there is a new one | If it stays, see [Pages and pairing](#pages-and-pairing) |
| "The Dashboards plugin met a fault, and its log says what." | This plugin could not make the reply | Look in Indigo's event log. If it comes again, [open an issue](https://github.com/Highsteads/Dashboards/issues) with that line |
| The battery plan "needs SigenEnergyManager 5.152.0 or later" | An older version makes no plan | Update SigenEnergyManager |
| "This plan was made 40 minutes ago." | SigenEnergyManager makes a new one every five minutes, so it may have stopped planning | Look for its warnings in Indigo's event log |
| "A usual day" is missing from Energy history | It needs SigenEnergyManager 5.122.0 or later | Update SigenEnergyManager |
| "Nothing was recorded for ..." under a chart | SigenEnergyManager wrote no record then, because it or the inverter had stopped | Nothing. The gap stays empty |

An older SigenEnergyManager works, and a card for a figure that it does not send is left out.

## Alerts

Start with **Send a test** on the Alerts page, or **Plugins → Dashboards → Send Test Alert**. Each
channel says whether it sent, and if not, why.

| What it says | What to do |
|---|---|
| Pushover: no user key | Put your Pushover user key in the Pushover User Key field under Configure, or in `IndigoSecrets.py` as `PUSHOVER_USER_TOKEN` |
| Pushover: plugin not running | The message goes through the Pushover plugin, so install, enable or restart it. The log repeats this at most once every half hour while it is not running |
| Email: no address | Set an address under How you are told on the Alerts page. If an address is set and the test still fails, check Indigo's own mail settings |
| No browser notification | Browser notifications need Home, a room page, the Energy page or the Alerts page open on that device, by a secure `https://` address, and the permission given on the Alerts page. On any other address the pages do not ask for them at all. Pushover and email need neither |

A rule fires when something changes, not while it stays that way, so "turns on" says nothing about a
light that is already on. After a rule fires it waits thirty seconds before it can fire again. A rule
stays quiet while **Alerts on** is switched off, while the rule is paused, or while its device is disabled
in Indigo, and one whose device has been deleted is marked "Nothing to watch".

## Nothing above fits

- Look in the Indigo event log for this plugin's warnings and errors.
- Errors in the log, on the Alerts page, lists Indigo's errors, one row per fault however often it
  has repeated, if the `Log_Error_Watch.py` companion script is installed.
- [Open an issue](https://github.com/Highsteads/Dashboards/issues) on GitHub with the setup check and
  the Show Plugin Info lines.
