---
title: Automation
parent: Every page
nav_order: 34
---

# Automation — `automation.html`

Every Indigo variable, schedule and trigger in plain lists, so you can see what the house is set to
do without the Indigo client (3.102.0). The **Automation** tile is on the menu under Setup. The page
only reads: nothing on it changes anything.

## What it shows

Three buttons at the top switch between **Variables**, **Schedules** and **Triggers**, each with how
many there are. Under them, a search box keeps only the rows with every word you type, in any order:
it looks at the name, the folder, the Indigo description and what the row says (a variable's value,
or when a schedule or trigger goes off). For a very long value, only the start shown is searched. Rows are grouped by their Indigo folder, with any that have no folder last.

- **Variables** show their value as it is now. An empty one says "(empty)", and a very long one shows
  its start and says so. **Read only** marks a variable that only scripts and plugins change.
- **Schedules** say when they run, such as "Every day at 12:30am" or "Every day 30 minutes before
  sunrise", and when they run next: "today at 11:47pm", "tomorrow at 12:30am" or a date. **Off**
  marks one that is switched off and so will not run.
- **Triggers** say what sets them off, such as "When Hall Door turns on", "When the variable
  Lux_Level becomes false" or "When Garage Door reports: Garage Door Still Open". The event's name
  comes from the plugin that sends it. **Off** marks one that is switched off.

The page reads the lists again every 30 seconds while it is open, and the line under the title turns
amber if that stops.

## What it does not show

Indigo tells a plugin only part of each schedule and trigger, so the page says less rather than
guess:

- a trigger's or schedule's conditions and its actions;
- the days a schedule keeps to ("On chosen days of the week") and how long a repeating timer waits;
- how far a schedule's random time can move ("at a slightly random time").

Anything set not to show in remote clients in Indigo is left out of the lists.
