---
title: Mains
parent: Every page
nav_order: 6
---

# Mains — `mains.html`

![The Mains page as it was before 3.109.0](../screenshots/mains.png)

*The picture shows the layout before 3.109.0.*

Every mains meter in the house — every device that reports watts — and how far each one disagrees
with the others. None of them are calibrated. Rather than pretend one of them is right, the page
leads with how far they disagree, and shows every reading just as the meter sent it, with how far that
meter usually reads from the others beside it. On the house it was built on they span 3.7 V.

The reference the meters are measured against, and the whole-house figure, come from the Sigenergy
inverter. Without SigenEnergyManager the page is simply the meters: how far they disagree, House now,
Unmeasured and what nothing is measuring are left out, the strip keeps Measured and Meters, and the
meters' own cards say nothing of how far out they are.

## Down the page

**How far the meters disagree.** The headline is the spread, not a reading: how many volts apart,
across how many voltage meters, measured against the inverter. Chips give the lowest and the highest,
and what was compared: seven days of ten-minute averages. The note
underneath says why nothing here is corrected: a corrected number would claim an authority none of
these meters has.

**Four figures.** What the house is drawing according to the reference, what the meters below account
for between them, what nothing measures, and how many meters exist against how many are not
answering. A meter disabled in Indigo is counted as switched off, not as one that has stopped
answering, and a Shelly relay with no power monitoring is not a meter at all. A meter marked in Settings as fed by another is counted once: whichever is larger is
added, the feeding meter's reading or the fed meters' readings together. The card of one that is not
added says "counted in" and the other's name. A meter with no live reading is left out of that.

**The meters.** Every meter as its own card, the heaviest first: its watts, its voltage and how far out
that usually is ("1.31 V high"), its current and its power factor. A plug's own figure for a day is shown at the foot, naming the day when it is not today's. A
meter reading exactly 0.0 W still shows volts and amps — it is switched off, not absent. A card leaves out a voltage the meter has not sent for over a week, and a current of nought beside a load that is plainly drawing. The "Not
answering" group under them, in pale red, gives the last value sent and why it stopped: no acknowledgement, or
its owning plugin is not running.

**What nothing is measuring.** The total draw, what the meters account for, and the remainder in watts
and as a percentage, with a line saying that the gap is appliances with no meter of their own.

## Where the numbers come from

`mainsMeters`: every device that reports `powerWatts`, `curEnergyLevel`, plain `power`, or a
sensor value alongside a mains-range voltage, read directly from Indigo rather than from history —
so a card here is exactly what the live device state says right now. How far each one
is out comes from the SQL Logger history: ten-minute averages of the meter and of the reference,
compared over the last seven days.

## Refresh

Every 30 s.

## What you can do here

Tap any meter to open [its own page](meter.md). Nothing here is a control.

## Worth knowing

- **Never trust the voltage from one plug on its own** — that is exactly the mistake this page
  exists to prevent. A single plug reading high nearly reached a wrong over-voltage report to a
  network operator before this page existed to show the whole spread.
- A meter that reports only on change (most Z-Wave and Zigbee devices) is not stale just because it
  has been quiet. The page tells "not answering" from "nothing has changed to report", judging the
  first by the owning plugin's own reachability flag, and only that turns a card red.
- A meter disabled in Indigo is off on purpose. It is counted and listed as switched off, apart from
  the ones that are not answering, and its card is plain, not red.
- A meter that has stopped shows a dash, and what it last sent is given as that and nothing more. An
  Indigo device state is a last known value, so its voltage and power are old readings, and showing one
  of them beside a dash would make it look like a live one.
- A meter that reports on change may never send its zero: a dimmer that reports its draw when the
  load comes on and never a final nought sits frozen at the last real figure. The page believes the
  switch over the frozen number for meters that do not poll, and says "off since it drew 75.9 W"
  rather than losing the figure.
