---
title: Alerts
parent: Every page
nav_order: 18
---

# Alerts — `alerts.html`

![The Alerts page as it was before 3.109.0](../screenshots/alerts.png)

*The picture shows the layout before 3.109.0.*

Two different things are on this page, and it keeps them apart: a watch of Indigo's error log, made
every hour, and the alert rules you choose. Both run on the Indigo server. From 3.47.0
the rules are kept and watched by the plugin, so they fire with no page open and reach you by
Pushover or email. Before that they lived in each browser and only fired while a dashboard was open.

## Down the page

**Indigo log errors.** The verdict from the hourly event-log watch, headed with the counts and the
time it last ran. Messages that say the same thing share one row: a red dot for an error or an amber one
for a warning, the message, the plugin it came from, how many times it came ("44 times") and when it was
last seen. An unreachable plug that wrote two hundred lines overnight is one fault, not two hundred. A row
with a grey dot is one that is not news, and says why: "muted", "answered" or "explained". This watch sends
its own notifications when something new turns up. The rules further down are a separate thing.

**Rules left in this browser.** Only on a browser that still holds rules from before 3.47.0, and
only while the plugin has none: it says how many there are and offers **Move these rules to the
plugin**. Nothing moves until you press it. Each moved rule is given the default channels (Pushover
if it is set up, otherwise email if there is an address, and the browser), and the browser's copy
is removed once the plugin has them. A rule the plugin could not take is counted and left behind.

**How this works.** What the rules are, said plainly: the plugin watches them on the server and tells
you by Pushover, email or both. Ticking Browser on a rule also raises a notification on any device
with Home, a room page, Energy or this page open. Under it, each channel says
whether it is ready — "Pushover: ready", "plugin not running", "no user key", "Email: ready" or "no
address" — and an **Alerts active** tick switches every rule off without deleting it. Then the
button to allow browser notifications on this device and its state. On a plain `http://` address
the state reads "needs an https address" and a line underneath explains why (see
[Notifications and install need HTTPS](../remote-access.md#notifications-and-install-need-https)).
Pushover and email are not affected by that.

**Where alerts go.** The default email address, used by any rule that names none of its own (blank
falls back to `DASHBOARDS_ALERT_EMAIL` in `IndigoSecrets.py`, which the page names but never shows).
Then **Send a test by**: tick the channels, press **Send test**, and it sends "Test from Dashboards" over
each and lists what happened to every one — sent, or failed and why. The browser line is raised by this page itself.

**Recording links** (shown once recordings are set up). An alert on a device at one of the cameras'
addresses, such as a DahuaEvents person sensor, carries a link to that camera's recording at the
moment it fired: Pushover shows it as **Watch the recording** under the message, email adds it as a
line, and a browser notification opens it when tapped. **Recording links open at** is the address
the link uses. Open this page on your phone, press **Use this device's address**, then **Save**, so
the link opens the way your phone reaches the dashboards. While it is blank the link uses the Indigo
address from Configure, or this Mac's address on the network.

**Add a rule.** Pick Device or Variable, choose one from the list, choose the condition — turns on,
turns off, or changes at all — tick how you want to be told, optionally give the rule its own email
address, and Add. Turns on and turns off use the device's on/off state, while "changes at all"
watches its display value too. A variable rule fires whenever the value changes. A rule takes its
device's name, and its alert reads "Hall Lamp turned on". A rule that has been given a name of its
own, which the page cannot yet do but `saveAlertRules` can, sends that name alone for turns on and
turns off, so "Someone is at the front door" arrives as written (3.70.1). Whether a name is the rule's own is
settled when the rule is saved, so renaming the device in Indigo afterwards does not change how the
alert reads.

From 3.78.0 a rule can do more:

- **Goes above** or **goes below** a number. For a device, choose which of its readings to watch
  (the list shows every reading that is a number, with its value now). A variable is compared as it
  is. It tells you once each time the reading crosses the limit, "Garage Freezer went above -12 and
  is now -5", and not again until it has come back. Exactly at the limit counts as neither side.
- **For** a number of minutes: the rule waits until its condition has lasted that long, then tells
  you, "Garage Door has been on for 10 minutes". If the condition ends during the wait, nothing is
  sent. This works for turns on and turns off too, but not for changes at all.
- **Hours**: **only between** two times, or **not between** them for quiet hours. The times may
  cross midnight. Outside them nothing is sent, the alert shows in Recent alerts as "Kept back", and
  if the condition is still so when the hours begin you are told then, with the time it began:
  "Garage Door turned on (since 9:40pm)". A "changes at all" rule outside its hours is simply kept
  back.
- **Pushover priority**: quiet, normal or high, and a **sound**. Email marks a high-priority alert
  "Urgent" at the start of its subject.

A reading the plugin cannot trust never sets one of these rules off, and never ends one either: a
device that is disabled or has stopped answering, a reading it does not have, or text that is not a
number. A rule added while its condition is already true does not tell you at once, and one with a wait
starts counting from when it was saved. What each rule has seen is kept in `alert_state.json`, so a
restart neither repeats an alert nor loses a wait. If something became true while the plugin
was stopped, you are told when it starts. To change a rule, delete it and add it again.

**Your rules.** Every rule the plugin holds, with what it watches ("goes above -12 (temperature) ·
for 10 minutes · only between 10pm and 7am · high priority"), its current value ("now on", "now
21.5", and for a number rule the reading it compares, or why there is none), what a number or timed rule
has seen ("True since 9:40pm, sends at 9:50pm if it holds"),
its channel ticks, which save as you change them, pause or resume, and delete. Each is marked "On" or
"Paused". A rule whose device or variable has been deleted in Indigo says "deleted in Indigo" and is marked
"Nothing to watch", and one on a disabled device says "disabled in Indigo".

**Recent alerts.** The plugin's last fifty firings, newest first, each with what its channels did
("Pushover sent · email failed (no address) · browser"), or "Kept back" for one that came outside
its rule's hours ("Not sent" for a "changes at all" rule), and **Watch the recording** for an alert on a camera. The list survives a plugin
restart.

## Where the data comes from

| Part | Source |
|---|---|
| The log-error verdict | `logErrors` — the state file the hourly `Log_Error_Watch.py` companion script writes |
| The device and variable pickers | Indigo `/v2/api` |
| The rules, channel states and recent alerts | `alertRules`, edits go to `saveAlertRules`, the test to `sendTestAlert` |
| Browser notifications on other pages | `dashboards-alerts.js`, which asks `alertRules` for new firings |

The rules are stored in `dashboards_config.json` (`alertRules`, `alertsActive`, `alertEmail`), and
the recent alerts in `alert_firings.json` beside it, and what each number or timed rule has seen in
`alert_state.json`. Browser notifications are raised through the
service worker, because Android Chrome requires `registration.showNotification()` rather than a
bare `Notification`.

## Refresh

The plugin judges a rule the moment Indigo reports the change, from the old and new copy of the
device or variable it hands the plugin, so nothing is polled and an on-then-off inside a few
seconds is two alerts rather than none. A rule's wait, and an alert kept back by its hours, are
looked at every five seconds. The rule list and its "now" column refresh every 15 s while
this page is on screen. Pages with Browser rules to raise ask for new firings every 5 s (every 30 s
while no rule wants the browser), one tab at a time, and only on a secure address with the permission
given. A firing two tabs both see is raised once. The log-error card refreshes every five minutes.

## What you can do here

- Add, pause, resume and delete rules, and choose each rule's channels and address, its limit,
  wait, hours, priority and sound.
- Set the default email address, and send a test over any channel.
- Set the address an alert's recording link opens at.
- Turn every rule off with the **Alerts active** tick without deleting them.
- Grant browser notification permission for this device.
- Move a browser's pre-3.47.0 rules into the plugin, once.

## Worth knowing

- The rules are the plugin's, so they are the same on every device, and a new rule added on your
  phone is watched at once. The Settings page's save never touches them.
- Each rule waits thirty seconds between alerts, so a chattering sensor cannot spam you. Two rules on
  one device (turns on beside turns off) each keep their own. A number rule tells you once each time
  it crosses, and a crossing inside the thirty seconds is not lost: it is sent once they have passed,
  if the reading is still past its limit, so a reading hovering at its limit tells you at most twice
  a minute.
- A channel that fails — the Pushover plugin stopped, no address — is logged as a warning at most
  once every half hour for the same reason, and the other channels still go out.
- Up to 100 rules.
- **Plugins → Dashboards → Send Test Alert** tests every channel that is set up, from the Indigo Mac.
