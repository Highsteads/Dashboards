---
title: Meter
parent: Every page
nav_order: 7
---

# Meter — `meter.html?id=N`

![The Meter page as it was before 3.109.0](../screenshots/meter-detail.png)

*The picture shows the layout before 3.109.0.*

The drill-down from Mains. Which meter it shows comes from the query string, and the id is the
Indigo device id:

```
meter.html?id=123456
```

It exists because two identically named plugs can sit on a census with nothing saying which is
which — so this page leads with the things that identify a *physical* device, not just a reading.
Read-only throughout.

## Down the page

**The first card.** Live power in large type, whether it is switched on, and how long ago it was last
heard from. A meter that is not answering shows a dash here and says under it what it last sent.

**Four tiles.** Power, voltage, current and power factor, each as the meter sent it — the last says
"worked out from the other three" when the meter does not send it. A voltage the meter has not sent for over a week is not shown, and the tile says "none for over a week". A current of nought is left out too when the meter is plainly drawing: 10 W or more, or any load at all while its voltage is that old.

**Which one is this?** The Indigo name, room, model, address, channel, device id,
device type, driving plugin and version, and when it last spoke. Two identically named devices never
share an address or an uptime.

Under that, where this meter sits on a scale of every live meter in the house, with its rank. Only
drawn for a meter that is answering — a frozen reading cannot be placed on a scale of live ones.

**The last 24 hours.** Two charts from the SQL Logger history — power and voltage — each with its
lowest, highest and last logged value. They run from 24 hours ago to now, and are drawn again every ten minutes while the page is open. The logger writes a value
only when it changes, so each reading is held until the next one, and the note says plainly that a
flat line means nothing changed, not that nothing was recorded. A reading is held up to now only when
it is one of now: when the meter has stopped answering, or is a lamp switched off that never sends a
nought, the line stops at its last reading and gives the time. When nothing was logged all day, the
card says what the last reading was and how long ago, unless the meter stands at nought or its
voltage shows that it was there. Mains voltage is never still for long, so a meter that sends it and
logs neither figure for over an hour was not reporting. Both lines have a gap there, and the note
says so.

**How far this meter is out.** Its average difference from the reference, the range over the week,
that difference as a percentage, how many ten-minute averages were compared, and the spread across every
meter in the house. Neither instrument is calibrated, so this is a distance between two readings,
not an error. The reference is the Sigenergy inverter, so without SigenEnergyManager this card is
left out.

**Energy and condition.** Used today, used this month (when the plug says its figure is for an earlier day or month, the line names it, as in "Used on Monday 21 December"), how long it has been powered, its own
temperature, and its Wi-Fi signal — whichever of those the device reports.

**Every reading it sends.** Every one the device publishes, as a table. The whole of what the
plugin knows about the device, not a curated subset.

**How it is set up.** A fold with the owning plugin's own stored settings for this device.

In both, anything that looks like a password, a key or a pairing code is named and shown as
"(hidden)".

## Where the numbers come from

`mainsMeter`: the readings and which device it is, from the Indigo device's own state. The charts and the week's
offset from the SQL Logger history, PK-ranged so a heavy query cannot stall the server.

## Refresh

Every 30 s. Identical output writes nothing to the page, so a fold you have opened stays open.

## What you can do here

Nothing — read only. Follow "Mains" back to the full census.

## Worth knowing

- A lifetime energy total and an uptime are the two figures that can never coincidentally match
  between two otherwise identical devices — use them, not the wattage, to tell two plugs apart.
- Every value on a meter that has stopped is a dash, all of them together. Guarding the headline of a reading is not guarding
  the reading: a plug with no mains cannot be measuring 250 V, whatever its last state says.
