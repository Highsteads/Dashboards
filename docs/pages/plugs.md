---
title: Plugs
parent: Every page
nav_order: 28
---


# Plugs

![Plugs, in my own house: the twelve dearest plugs, with what each takes now and what it cost today, yesterday, in 7 days and in 30](../screenshots/plugs.png)

This page shows what each plug uses now, and what it cost today, yesterday, in the last 7 days and in the last 30.
It finds them itself:

- Shelly plugs added with ShellyDirect,
- Zigbee plugs added with the Zigbee2MQTT Bridge,
- ESPHome power monitors,
- any switch or dimmer that keeps Indigo's own energy total, such as a Z-Wave plug.

So metered wall switches, dimmers and heating circuit switches show too.
Meters that cannot switch anything, such as a whole-house meter, are left out, as are Shelly relays without power measuring.
It is under **Energy** in the list of sections. A **kWh** is the unit electricity is sold in.

## Down the page

**The sentence.** Such as "The plugs have cost £1.45 so far today.", with kWh, the biggest user now and the 30-day total.
While costs are still being added up, or just after midnight, it shows current power instead. Without a price it speaks only of kWh.

**The list.** A row for each thing: power now in watts, then cost and kWh for each period. The first row is all of them together.

- Press a heading to sort by it, biggest first. It starts with 30 days.
- With **Now** chosen, rows stay put while figures change. Press **Now** again to re-sort.
- The first twelve show, or with **Now** those using 10 watts or more. A button shows the rest.
- Anything in red always shows.
- On a phone each row shows just the figure you picked.

A line under the list gives the price used, notes that other times cost more, and counts days with use but no price.

Under a name is its room, then only what you need:

| Words | What they mean |
|---|---|
| Off since Monday at 2:04pm. Normal when the machine is off. | A plug with no power of its own when off at the wall |
| No answer since 5:24pm yesterday | Red means a fault, or something that must stay on. Amber means its plugin cannot reach it. Today's use before then still counts |
| Records from 28 November | History starts partway through the 30 days |
| Counted in Kitchen Extension | Fed through another plug, so counted once |
| Its two readings disagree: its counter says 12.4 kWh for the last 7 full days, and its watts add up to about 6.4. | See [below](#a-meter-that-disagrees-with-its-watts) |
| Feeding in | It sends power into the house, like a balcony panel |

A disabled or deleted plug keeps its past days under "Plugs since removed", until its last day is over 30 days old.
An arrow at the end of a row opens [that meter's page](meter.md).

**Where it goes now.** What the house is using, how much the plugs measure, and the rest, which goes to things with no meter.
The inverter also uses some power itself, to run and to turn battery power into mains power: about 170 W all night in my house, and more while the battery charges fast.
With SigenEnergyManager 5.157.0 or later that is measured and named by itself. Without it, that power is still counted among the things with no meter.
It needs SigenEnergyManager, which reads the whole house from the inverter, the box joining panels and battery. A meter with no reading is left out. If nothing sends watts, this part is not shown.

**Each day.** A bar for each of the last 30 days, today's paler, with the usual, dearest and cheapest days. It starts after three full days.

**Used nothing, or no record.** Names of things that used nothing in 30 days, have never sent energy figures, or keep no count.

**Disabled in Indigo.** Listed only if a meter is. What it last sent is not counted.

**Check the meters.** Compares each meter's voltage with the inverter's over seven days, furthest out first, such as "2.21 V high".
All meters share the mains, so they should agree. None is calibrated and nothing is corrected.
A comparison over twelve hours old gives its date while a new one is made. An impossible voltage, such as 0 V, is amber and comes first.
Without SigenEnergyManager you see each meter's own volts only.

**How the cost is worked out.** Explains the price used and which totals include a meter that disagrees.

## A meter that disagrees with its watts

A plug reports its power now and a running count of energy. If over seven full days the count is 30% more than the watts add up to (and at least 0.2 kWh), the row turns amber.
No figure is changed, so totals use the plug's count. A plug needs seven full days of both before it is judged.
The day after a day with no records is left out.

**Never trust one plug's voltage on its own.** A plug reading high once nearly had me reporting my supply to the network operator.

## One plug fed by another

A plug powered through another is measured twice. Say which in **Settings**, under **Meters fed by other meters**.
For each day the totals use the larger of the feeding plug, or the fed plugs added together, so power is counted once.
Each plug keeps its own row. "Counted in" names the plug that was counted on days where this one was not.
A removed feeding plug still counts for its saved days, shown "(removed)".
Changing the setting re-adds the last 30 days, so some older days may be counted short. Nothing is marked until you say so.

## Where the numbers come from

- **Energy.** A Shelly counts from midnight each day. Zigbee, ESPHome and Z-Wave plugs keep a running total.
  Indigo's SQL Logger records the readings, so a restarted plug still counts in full. Odd jumps and unit changes start a new count.
- **Now.** Watts are read from each device every half minute.
- **Price.** Every kWh is priced at the day's cheapest rate from SigenEnergyManager. With a battery filled at that rate, that is what it costs.
  With half-hourly prices or no battery, the true cost is higher, as it is for power bought from the grid at another time.
  Without published prices you see only kWh, and such days are left out of the money.
- **Past days** need the SQL Logger. Without it you see only today, from each Shelly's own count.

## Worth knowing

- Costs are worked out every five minutes. After twelve minutes it says "Figures as at 6pm." After three minutes without new watts, they are no longer shown as current.
- A stopped meter's last watts are never shown as current or added up.
- A quiet Z-Wave or Zigbee meter is normal if only its changes are sent. Only its plugin saying it cannot be reached marks it.
- A lamp that sends no zero when switched off is taken as off.
- A Zigbee plug's running total reaches Indigo only if it is set to report it. If one in use shows nothing, add reporting in Zigbee2MQTT:
  the device's Reporting tab, cluster `seMetering`, attribute `currentSummDelivered`.
- A day with no record on any meter shows as not recorded, and totals say how many.
- A plug off at the wall uses nothing, and shows nothing.
