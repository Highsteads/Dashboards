---
title: Alerts
parent: Every page
nav_order: 18
---

# Alerts

![Alerts, in my own house: three rules, each with its switch, and the last eight alerts](../screenshots/alerts.png)

Your own alert rules, and, if you set it up, an hourly check of Indigo's error log. Both run on the Mac, so alerts
come with no page open. A guest is not offered this page.

## What it needs

A way to be told: the Pushover plugin and a Pushover account, or email set up in Indigo, or a browser allowed to show
notifications. The error check needs the `Log_Error_Watch.py` [companion script](../how-it-works.md#companion-scripts).

## Down the page

Rules come first, with recent alerts beside them on a Mac.

**The answer.** "3 rules are watching", "Alerts are off", "All 3 rules are paused" or "No rules yet". If a way that a
rule uses cannot send, it says that instead: "Pushover cannot send", with why. Then the last alert, rules whose
device is gone, and new errors in the log.

**Rules left in this browser.** Only if an older version kept rules in this browser and the plugin has none. **Move
these rules to the plugin** moves them.

**Your rules.** **Alerts on** stops every rule without deleting any. Each rule shows what it waits for, how it tells
you and its value now, and what it has seen, such as "True since 9:40pm, sends at 9:50pm if it holds".

- A rule's own switch pauses it. If its device or variable was deleted it says "Nothing to watch".
- **Change** has the ways it tells you, the camera it sends, and **Delete**, which asks first. An email address of the
  rule's own is shown there.
- A switch or button is red until the plugin answers.

**Add a rule.** Pick Device or Variable, choose one, choose the condition, tick the ways, and press **Add the rule**.
Conditions include turns on, turns off, changes at all, opens or shuts for a door, and is locked or unlocked for a
lock. A variable rule fires on every change. The ways a rule tells you and its camera can be changed later. For
anything else, delete the rule and add it again.

A rule can also:

- **Go above** or **go below** a number: it tells you once each time the reading crosses the limit, and not again
  until it has come back. Exactly at the limit counts as neither side.
- Wait **For** a number of minutes: it tells you only if the condition lasts that long. It cannot be used with "changes at all".
  A garage door with no on or off in Indigo can be watched only for "changes at all".
- Under **Hours, priority and sound**: **only between** two times, or **not between** them for quiet hours (times may
  cross midnight). Outside them it shows as "Kept back", and if still so when the hours start you are told then.
  **A rule for "changes at all" is different: outside its hours it shows "Not sent", and it is never sent later.** Also
  **Pushover priority** (quiet, normal or high) and a **sound**.

**A live camera in Pushover.** For a device that turns on, choose **straight away**, **at any time** and **Pushover**.
Under **Snapshot and live link in Pushover**, choose the view you want to see. It can cover more than one sensor.
The first alert goes straight away. Another for the same view within two minutes sends no further push. A new
detection can send again even if the sensor is still on. If the picture cannot be taken, the link still goes.
You choose the camera as you add a rule. To change it later, or to give one to a rule you already have, press
**Change** under the rule and choose another camera, or **None**. The choice is red until the plugin has saved it. It is
there only on a rule that can send a picture, which is one for a device that turns on, straight away, at any time, with
Pushover ticked. A camera you have since taken out of the dashboards shows as "A camera no longer in Dashboards".
Choose the same camera under **A test** to check the picture and link on your phone.

A reading the plugin cannot trust (disabled, not answering, missing or not a number) neither starts nor ends a rule.
A rule added while already true does not tell you at once. A restart neither repeats an alert nor loses a wait.

**Recent alerts.** Eight show, and **Show all** gives the last fifty. Each says what became of it, such as "Sent by
Pushover. Email failed: no address." or "Kept back". An alert on a camera has **Watch**, which opens the recording.

**Errors in the log.** From the hourly check. Repeats share a row with a count. Ones that are no news are folded under
"already dealt with": **muted**, **answered** (the log shows it came right), **explained** or **accepted** (for thirty
days). If the check has not run for two hours and ten minutes, it says so. It never says the log is clean when it
cannot read it.

**How you are told.** Folded, unless a rule needs a way that is not ready.

- **Pushover** says "Ready", or what is missing.
- **Email** has the default address. Blank uses `DASHBOARDS_ALERT_EMAIL` in `IndigoSecrets.py`.
- **Camera links** (once a camera or recordings are set up). Camera alerts normally link to the recording. A Pushover rule with a snapshot opens the live view instead. Open this page on your phone, press
  **Use this device's address**, then **Save the address**, so the link works from your phone. Blank uses the address
  from Configure.
- **This browser** has **Allow notifications**. Browsers allow these only on `https://` addresses. See
  [how to get a secure address](../remote-access.md#notifications-and-install-need-https). Pushover and email are not
  affected. A browser rule raises a notification on a device with Home, a room page, Energy or this page open.
- **A test**: tick the ways and press **Send a test**. It reports what happened with each.

## What you can do here

Add, pause, resume and delete rules, and change how they tell you and which camera they send. Set the default email and the recording address. Send a test. Turn every rule
off. Allow browser notifications.

## Worth knowing

- Rules are the same on every device.
- A rule waits thirty seconds between alerts. A number rule that crosses within them is sent after, if still past its
  limit.
- A way that fails is noted in Indigo's log, and the others still send.
- Up to 100 rules.
- **Plugins → Dashboards → Send Test Alert** tests every way from the Mac.
