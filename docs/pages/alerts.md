---
title: Alerts
parent: Every page
nav_order: 18
---

# Alerts — `alerts.html`

![Alerts, in a made-up house: five rules, each with its switch and what it reads now, and the last three alerts](../screenshots/alerts.png)

Two different things are on this page, and it keeps them apart: the alert rules you choose, and, in a
house that has it, a watch of Indigo's error log, made every hour. Both run on the Indigo server. From 3.47.0
the rules are kept and watched by the plugin, so they fire with no page open and reach you by
Pushover or email. Before that they lived in each browser and only fired while a dashboard was open.

## Down the page

From 3.115.0 your rules come first, and what is seldom needed is folded away under them. On a Mac the
recent alerts stand beside the rules, with the errors in the log under the rules. On a phone they
follow one another.

**The answer.** The sentence at the top says how the rules stand: "3 rules are watching", "Alerts are
off", "All 3 rules are paused" or "No rules yet". If a way of telling you that a rule uses cannot send,
that is the sentence instead: "Pushover cannot send", with the reason and how many rules use it. Under
it are the last alert, any rule whose device is gone, and new errors in the log, with a link down to
them.

**Rules left in this browser.** Only on a browser that still holds rules from before 3.47.0, and
only while the plugin has none: it says how many there are and offers **Move these rules to the
plugin**. Nothing moves until you press it. Each moved rule is given the default ways (Pushover
if it is set up, otherwise email if there is an address, and the browser), and the browser's copy
is removed once the plugin has them. A rule the plugin could not take is counted and left behind.

**Your rules.** The **Alerts on** switch beside the heading stops every rule without deleting any. Each
rule then has its name, a sentence of what it waits for and how it tells you ("When its temperature
goes above -12, for 10 minutes, only between 10pm and 7am. By Pushover (high priority)."), and its
value now ("Now open.", "Now 21.5.", and for a number rule the reading it compares, or why there is
none) with what a number or timed rule has seen ("True since 9:40pm, sends at 9:50pm if it holds").
A lock is locked or unlocked, not on or off, and a window, a door or a garage door opens and shuts. A sensor that watches for people or vehicles says "Nobody
there now." or "A vehicle there now.", and a doorbell says nothing until somebody presses it.

- The switch at the end of the row is on while the rule is watching. Off, it is paused, and the row
  says "Paused" too. A rule whose device or variable was deleted in Indigo has no switch. It says
  "Nothing to watch".
- **Change** opens the ways it tells you, which save as you tick them, its own email address if it
  has one, and **Delete**, which asks first.
- A switch or a button is red until the plugin has answered. What came of a press stands under the rule it was
  about.

**Add a rule**, at the foot of the list, opens the form. Pick Device or Variable, choose one from the
list, choose the condition (turns on, turns off, or changes at all; for a door opens or shuts, for a lock is locked or is unlocked), tick how you want to be told,
optionally give the rule its own email address, and press **Add the rule**. If something is missing the
form says so just above that button. Turns on and turns off use the device's on/off state, while
"changes at all" watches its display value too. A garage door that has no on or off of its own can only be
watched for changes at all, and the form says so. A variable rule fires whenever the value changes. A
rule takes its device's name, and its alert reads "Hall Lamp turned on". A rule that has been given a
name of its own, which the page cannot yet do but `saveAlertRules` can, sends that name alone for turns
on and turns off, so "Someone is at the front door" arrives as written (3.70.1). Whether a name is the
rule's own is settled when the rule is saved, so renaming the device in Indigo afterwards does not
change how the alert reads.

From 3.78.0 a rule can do more:

- **Goes above** or **goes below** a number. For a device, choose which of its readings to watch
  (the list shows every reading that is a number, with its value now). A variable is compared as it
  is. It tells you once each time the reading crosses the limit, "Garage Freezer went above -12 and
  is now -5", and not again until it has come back. Exactly at the limit counts as neither side.
- **For** a number of minutes: the rule waits until its condition has lasted that long, then tells
  you, "Hall Lamp has been on for 10 minutes". If the condition ends during the wait, nothing is
  sent. This works for turns on and turns off too, but not for changes at all.
- Under **Hours, priority and sound**, **only between** two times, or **not between** them for quiet hours. The times may
  cross midnight. Outside them nothing is sent, the alert shows in Recent alerts as "Kept back", and
  if the condition is still so when the hours begin you are told then, with the time it began:
  "Hall Lamp turned on (since 9:40pm)". A "changes at all" rule outside its hours is simply kept
  back.
- **Pushover priority**: quiet, normal or high, and a **sound**. Email marks a high-priority alert
  "Urgent" at the start of its subject.

A reading the plugin cannot trust never sets one of these rules off, and never ends one either: a
device that is disabled or has stopped answering, a reading it does not have, or text that is not a
number. A rule added while its condition is already true does not tell you at once, and one with a wait
starts counting from when it was saved. What each rule has seen is kept in `alert_state.json`, so a
restart neither repeats an alert nor loses a wait. If something became true while the plugin
was stopped, you are told when it starts. To change a rule, delete it and add it again.

**Recent alerts.** The plugin's last fifty, newest first: eight of them, and **Show all** for the rest.
Each has when it was and what happened, a door as "Garage Door opened" (the message itself still says that
it turned on), and under that what became of it: "Sent by Pushover. Email failed: no address.", "Kept back" for one that
came outside its rule's hours ("Not sent" for a "changes at all" rule), or "Shown on any dashboard that
was open" when the browser was the only way. An alert on a camera has **Watch** at the end of that line, which opens the recording. The list
survives a plugin restart.

**Errors in the log.** The verdict of the hourly event-log watch. Messages that say the same thing
share one row: the message, whether it is an error or a warning, the plugin it came from, how many
times it came ("44 times") and when it was last seen. An unreachable plug that wrote two hundred lines
overnight is one fault, not two hundred. The ones that are no news are folded away under "already dealt
with", each with its word:

- **muted**: you told the watch never to report it.
- **answered**: the log itself shows that it came right again.
- **explained**: the watch knows the cause, such as a plugin restart, and gives it.
- **accepted**: somebody has looked at it and judged it harmless, for thirty days at a time.

Home counts the same way, so none of the four is news there either. System health does not count the
log's errors at all. It lists the triggers that watch for them, under *Watching for problems*.

If the watch has not run for two hours and ten minutes the block says since when, and that it may be out
of date. If its file cannot be read it says that the log could not be checked, never that the log is
clean. In a house where `Log_Error_Watch.py` was never set up it says that the check has not run. The
watch sends its own notifications when something new turns up. Your rules are a separate thing.

**How you are told**, folded away, but open by itself when a rule needs a way that is not ready:

- **Pushover** says "Ready", or what is missing: "The Pushover plugin is not running."
- **Email** has the default address, used by any rule that names none of its own (blank falls back to
  `DASHBOARDS_ALERT_EMAIL` in `IndigoSecrets.py`, which the page mentions but never shows).
- **Recordings** (shown once recordings are set up). An alert on a device at one of the cameras'
  addresses, such as a DahuaEvents person sensor, carries a link to that camera's recording at the
  moment it fired: Pushover shows it as **Watch the recording** under the message, email adds it as a
  line, and a browser notification opens it when tapped. This is the address the link uses. Open this
  page on your phone, press **Use this device's address**, then **Save the address**, so the link opens
  the way your phone reaches the dashboards. While it is blank the link uses the Indigo address from
  Configure, or this Mac's address on the network.
- **This browser** says whether it may show a notification, with **Allow notifications** while it has
  not been asked. A browser allows them only on a secure address, one that starts `https://`, because
  the notification comes through a service worker and browsers run one only there. On a plain `http://`
  address the page says so and links to
  [how to get a secure address](../remote-access.md#notifications-and-install-need-https). Pushover and
  email are not affected by that. A rule with Browser ticked raises a notification on any device with
  Home, a room page, Energy or this page open.
- **A test**: tick the ways and press **Send a test**. It sends "Test from Dashboards" by each and
  lists what became of every one. The browser's is raised by this page itself.

**How it works**, folded away too, says the rules of all this in a few lines.

A device paired as a guest is not offered this page, and opening its address says only that it needs
the house's own key.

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
looked at every five seconds. The rule list and each value now refresh every 15 s while
this page is on screen. Pages with Browser rules to raise ask for new firings every 5 s (every 30 s
while no rule wants the browser), one tab at a time, and only on a secure address with the permission
given. A firing two tabs both see is raised once. The errors in the log refresh every five minutes.

## What you can do here

- Add, pause, resume and delete rules, and choose how each rule tells you and its address, its limit,
  wait, hours, priority and sound.
- Set the default email address, and send a test over any channel.
- Set the address an alert's recording link opens at.
- Turn every rule off with the **Alerts on** switch without deleting them.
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
