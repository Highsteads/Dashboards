---
title: Automation
parent: Every page
nav_order: 34
---

# Automation — `automation.html`

Every Indigo variable, schedule and trigger in plain lists, so you can see what the house is set to
do without the Indigo client (3.102.0), and run or switch a schedule or trigger (3.103.0). It is
under **System** in the list of sections. Variables are read only.

## What it shows

Three buttons at the top switch between **Variables**, **Schedules** and **Triggers**, each with how
many there are. Under them, a search box keeps only the rows with every word you type, in any order:
it looks at the name, the folder, the Indigo description and what the row says (a variable's value,
or when a schedule or trigger goes off). For a very long value, only the start shown is searched. Rows are grouped by their Indigo folder, with any that have no folder last.

- **Variables** show their value as it is now. An empty one says "(empty)", and a very long one shows
  its start and says so. One that holds a moment as a long number shows it as a time, such as "Today at
  9:01pm", with the number under it after "Stored as". **Read only** marks a variable that only scripts and plugins change.
- **Schedules** say when they run, such as "Every day at 12:30am" or "Every day 30 minutes before
  sunrise", and when they run next: "today at 11:47pm", "tomorrow at 12:30am" or a date. **Off**
  marks one that is switched off and so will not run.
- **Triggers** say what sets them off, such as "When Hall Door turns on", "When the variable
  Lux_Level becomes false" or "When Garage Door reports: Garage Door Still Open". The event's name
  comes from the plugin that sends it. **Off** marks one that is switched off.

The page reads the lists again every 30 seconds while it is open, and a strip across the top says so if
that stops.

## Run now and Switch off

Each schedule and trigger has two buttons (3.103.0):

- **Run now** runs its actions now, as Indigo's Execute Conditional Actions does. A trigger runs as
  if its event had happened. Its conditions still apply, so it may do nothing. The row says "Sent at
  10:52am" rather than claiming the actions ran.
- **Switch off** stops it running until it is switched on again, and **Switch on** starts it again.

**Run now** goes as soon as you press it. It asks first only for a schedule set to delete itself
after it runs (3.103.1). **Switch off** and **Switch on** always ask first, because a schedule
switched off by mistake does nothing and says nothing. When a control PIN is set on the Settings page, the first press on a visit
asks for it, and the plugin checks it on every press, so a page cannot skip it. A wrong PIN is asked
for again on the next press. If the house does not answer within a few seconds the row says the
press may still have happened: look in the event log before pressing again. Each run or switch is written to the Indigo event log, naming the device
that sent it when the browser has been told whose device it is.

## What it does not show

Indigo tells a plugin only part of each schedule and trigger, so the page says less rather than
guess:

- a trigger's or schedule's conditions and its actions,
- the days a schedule keeps to ("On chosen days of the week") and how long a repeating timer waits,
- how far a schedule's random time can move ("at a slightly random time").

Anything set not to show in remote clients in Indigo is left out of the lists, and so are Indigo's
own sunrise and sunset schedules.
