# Companion scripts

These are seven extra Python scripts that Dashboards can run for you. All are optional, and the dashboards work without them.
Two of them switch lights in one particular house, so you may not want those at all.

## Setting them up

1. Copy the scripts you want into `/Library/Application Support/Perceptive Automation/Python Scripts/`. They do not run from inside the plugin.
2. Read the notes below first. Some need editing for your house.

You do not need to restart anything, because the plugin looks for each file every time it runs. At start it writes one line in Indigo's log naming any that are missing.

`Appliance_Scheduler.py` needs `appliance_planner.py` beside it, so copy both. Its test file, `test_appliance_planner.py`, is here too.

If my plugin Script Ticker is running on the same server, it runs these scripts instead. Dashboards takes them back about a minute after it stops, so none runs twice.

A **kWh** below is the unit electricity is sold in.

## Appliance_Scheduler.py (with appliance_planner.py)

Works out the best time to run each appliance so it takes the least power from the grid. It uses the sun forecast, how your house usually uses power, the battery and the half-hourly prices.
The plugin runs it every 15 minutes. The answer shows under Coming up on Home and Energy, and in an Indigo variable for each machine.
**It only advises and never switches anything on.** A person has to load the machine, and can press start or set a delay then.

**Nothing to edit.** It finds every enabled Appliance Monitor device set up for an appliance, leaving out fridges and freezers. It learns each machine's cycle from that device's own history.
A machine with fewer than five finished cycles gets no advice.

To set a finish time, create an Indigo variable such as `washing_machine_deadline` or `tumble_dryer_deadline`, holding a time like `16:00`. Without one it uses 22:00.
The advice goes in a variable named like `washing_machine_advice`. A new one is put in a `Server Room` variable folder if you have one.

It also needs the SigenEnergyManager plugin, which writes the forecast, the site details and the price variables it reads. Without them it says so and gives no advice.

## Presence_Watch.py

Builds the data for the **Nights** page under History: when presence sensors saw somebody, where they disagreed, movement, and bedroom night times.
It reads Indigo's SQL Logger history and runs every 5 minutes. The results are only given to a paired browser.

**Edit the `ROOMS` list before use.** It names your rooms, watched hours and sensor device numbers. The supplied ones are mine and give empty results elsewhere.

## Log_Error_Watch.py

Checks Indigo's event log every hour. It sends a Pushover headline and a full email only for new errors, or ones still happening after a day.
Warnings are recorded for the Alerts page but never sent. The first run sends nothing, so old noise does not flood you.

- It reads `PUSHOVER_USER_TOKEN`, `LOG_WATCH_EMAIL` or `DIGEST_EMAIL` from `IndigoSecrets.py`, and leaves out what is not there.
- Errors that a known cause explains, such as one just after a plugin restart, are shown as explained and not sent.
  If it comes back later with nothing to explain it, you are told.
- It looks at the last 90 minutes, or since it last ran, up to a day.
- If neither Pushover nor email accepts an alert, it is sent when one works again.

For rules about your own house, add `log_error_watch_local.py` beside it. It may hold `EXPLAINED_BY`, `RECOVERS`, `MUTED`, `TEST_MARKERS`, `SERVER_NAMES`, `VARYING_NAMES` and `WEDGE_SECONDS`.
Lists are added to the script's own. `VARYING_NAMES` covers names that change each run. `WEDGE_SECONDS` is how long after a restart the web server may still fail.
The file is read on every run. A faulty file or entry gets one warning and is ignored.

Its tests are `test_log_error_watch_cause_read.py` and `test_log_error_watch_untold.py`.

## Reflector_Bandwidth_Watch.py

Measures how much data goes through the Indigo Reflector, and warns you before Indigo Domotics has to.
It checks every five minutes, logs a line for each hour, and warns when an hour sends more than 20 MB.
It keeps a week of hourly figures in `reflector_bandwidth_state.json`. It needs no passwords, changes nothing, and nothing needs editing.
If the Reflector is off, that is not an error.

## FP300_Config_Watch.py

Checks Aqara FP300 presence sensors every hour. Their settings live in the sensor, so a battery change can silently put them back to factory values.
It warns when a setting has drifted and puts it back over MQTT, the messaging system Zigbee2MQTT uses.
It can only do that while the sensor sees somebody, because a sleeping sensor ignores messages. It also watches for sensors restarting.
While the Zigbee2MQTT Bridge plugin is stopped, it says so once and waits.

**Edit the device number lists and their settings before use.** They are mine.

| List | Settings | What they do |
|---|---|---|
| `SENSOR_IDS` | `DESIRED` | Bedrooms, with a 120-second wait before empty |
| `ALL_SENSOR_IDS` | `STANDARD_DESIRED` | Every sensor: adaptive sensitivity off, high motion sensitivity, radar and motion together |
| `PIR_SENSOR_IDS` | `PIR_DESIRED` | A 10-second motion check, so rooms empty sooner, at some battery cost |
| `TEMP_SENSOR_IDS` | `TEMP_DESIRED` | Sensors also used as thermometers: report every ten minutes and on 0.3 degree changes |

`EXTRA_DESIRED` holds one sensor's own settings, such as a shorter range, and beats the lists. A sensor can be in several lists.
Settings the Zigbee2MQTT Bridge already fixes for a sensor are checked but left to that plugin.
It uses `MQTT_BROKER`, `MQTT_PORT`, `MQTT_USERNAME` and `MQTT_PASSWORD` from `IndigoSecrets.py`, and needs the Zigbee2MQTT Bridge plugin.

## Drive_Lights_Sun.py

Runs my outside lights, every two minutes.

- Two lights are on from sunset to sunrise.
- A third follows the variable `Lux_Level`: 30% when dark, 100% when its motion sensor sees movement, off in daylight.
- Three Dahua cameras' white lights are on from sunset to sunrise, using `DAHUA_USER` and `DAHUA_PASS` from `IndigoSecrets.py`.
- A Christmas lights plug is on from sunset to 10pm, with one bulb cycling green, red and blue. `XMAS_FIRST_NIGHT` and `XMAS_LAST_NIGHT` set the dates.

If something cannot be reached it warns once. A camera that refuses the login is left for 30 minutes, so the account is not locked.
Disable the Christmas plug's device to leave the plug and colours alone.

**Edit the device numbers at the top before use.**

## Night_Lights_Sweep.py

Every two minutes overnight it turns off lights left on in empty rooms, and the living room fire.
A light that does not obey gets a second off and is then reported. A fire that ignores two offs sends one Pushover.
A room whose sensors cannot be read counts as occupied. The exception is a fire whose own plug has read on for an hour there, which is put out.

**Edit the room table before use.** It names my rooms, lights, sensors, the fire and the variables it reads.
