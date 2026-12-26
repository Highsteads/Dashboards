---
title: Automation
parent: Every page
nav_order: 34
---

# Automation

![Automation, in my own house: the schedules by folder, with when each runs next and buttons to run it or switch it off](../screenshots/automation.png)

Every Indigo variable, schedule and trigger in plain lists, so you can see what the house is set to do without the
Indigo client, and run or switch a schedule or trigger. It is under **System**. Variables can only be read.

## What it needs

A paired browser. A guest is not offered it.

## What it shows

It opens on Schedules the first time, then on the list you last chose. At the top is the answer for that list: "Next, at
7am tomorrow: Morning Lights." and how many are switched off.

Three buttons choose **Variables**, **Schedules** or **Triggers**. On the last two you can show **All** or **Switched
off** only. **Search** keeps rows with every word you type, looking at name, folder, description and what the row says.
Rows are grouped by Indigo folder. A list of more than 40 opens with folders shut.

- **Variables** show their value now. An empty one says "(empty)". Press a row for more of a long value. **Read
  only** marks ones only scripts and plugins change.
- **Schedules** say when they run, such as "Every day at 12:30am", and when next. "No time planned" and "That has
  passed" mean nothing is due. **Off** means switched off.
- **Triggers** say what sets them off, such as "When Hall Door turns on". **Off** means switched off.

## Run now and Switch off

Each schedule and trigger has two buttons:

- **Run now** runs its actions at once, as Indigo's Execute Conditional Actions does. Conditions still apply, so it
  may do nothing. The row says "Sent at 10:52am". **It goes at one press**, except for a schedule set to delete itself
  after it runs, which asks first.
- **Switch off** stops it until you press **Switch on**. Both always ask first.

With a control PIN set on Settings, the first press on a visit asks for it. A wrong PIN is asked again. If the house
does not answer in a few seconds, the row says it may still have happened. Look in the event log before pressing
again. Each run or switch is written to the Indigo log.

## What it does not show

Indigo tells a plugin only part of each one, so the page says less rather than guess. It does not show conditions or
actions, which days a schedule keeps to, how long a repeating timer waits, or how far a random time can move. Items
hidden from remote clients in Indigo, and Indigo's own sunrise and sunset schedules, are left out.
