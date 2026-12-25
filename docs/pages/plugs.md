---
title: Plugs
parent: Every page
nav_order: 28
---

# Plugs — `plugs.html`

![Plugs, in a made-up house: eight plugs with what each takes now and what it cost today, yesterday, in 7 days and in 30, and a bar for each day](../screenshots/plugs.png)

What every plug takes now, and what it has cost today, yesterday, over the last 7 days and over the last 30. It finds them itself: Shelly plugs added with ShellyDirect, Zigbee plugs added with the Zigbee2MQTT Bridge, ESPHome power monitors, and any other switch or dimmer that keeps Indigo's own energy total, such as a Z-Wave plug. So it is not only plugs: a metered wall switch, a dimmer and the switch on a heating circuit are here too. A meter that cannot switch anything, such as one for the whole house, is left off, and so is a Shelly relay with no power monitoring. It is under **Energy** in the list of sections.

Until 3.113.0 the watts and the volts had a page of their own, called Mains. It is part of this one now, and a bookmark to it opens **Check the meters** here.

## Down the page

**The sentence.** "The plugs have cost £1.45 so far today.", and under it the kWh, what takes the most now and what the last 30 days, with today, came to. While the plugin is still adding up the costs it says what the plugs are using, and the list is there with its watts. It does the same for a few minutes after midnight, until the new day has its first figure, and Today and Yesterday then stand empty. Without a price it speaks of kWh all through.

**The list.** A row for each thing, with its watts now and its cost and kWh for each time. The first row is all of them together, and says what the list is in order of: "The dearest in 30 days first". Each heading has a small arrow, because it is a button that puts the list in order by that figure, the most first. It opens on 30 days. The sentence at the top is about today, whichever you choose. With **Now** chosen the rows stay where they are while the figures change, so that nothing moves under your finger. One that starts comes out under the ones that are shown, and one that stops keeps its place. Press **Now** again to put them in order again. The first twelve are shown, or with **Now** those that take 10 watts or more, and a button shows the rest: "Show the other 27, £8.53 between them". When a plug here is counted in another the button gives no sum for the costs, because it may be so for only some of the days. A thing in red is always shown, even when it has used nothing. On a phone the five headings stand above the list, and each row has the one figure you chose.

A line under the list gives the price the costs go by, says that anything bought at another time costs more, and counts the days on which something was used and no price is on record.

Under a name is its room, and then only what you need to know:

| Words | What they mean |
|---|---|
| Off since Monday at 2:04pm. Normal when the machine is off. | A plug that has only gone quiet, because it has no power of its own when it is switched off at the wall |
| No answer since 5:24pm yesterday | In red a fault, or a thing that must stay on. In amber its plugin cannot reach it. What it had used today before it went quiet still stands |
| Records from 28 November | Its history starts part way through the 30 days |
| Counted in Kettle Extension | It is fed through another plug, and is added up once |
| Its two readings disagree: its counter says 12.4 kWh for the last 7 full days, and its watts add up to about 6.4. | See [below](#a-meter-that-disagrees-with-its-watts) |
| Feeding in | It sends power into the house, as a panel on a balcony does |

A plug that has since been disabled or deleted keeps its past days in the totals, under one row at the end called "Plugs since removed" that names them. The row goes once its last day is more than 30 days old. A row with an arrow at its end opens [the page of that meter](meter.md), and the link at the top of that page brings you back to the list as you left it.

**Where it goes now.** What the house is using, how much of it the plugs measure, and what is left: things with no meter and, with a battery, what is lost as it fills and empties. It is only here with SigenEnergyManager, which reads the whole house from the inverter. A plug fed through another is counted once, whichever of the two is larger, and a meter with no reading is left out. In a house where nothing sends its watts, only kWh, this part is not there.

**Each day.** A bar for each of the last 30 days, today's paler because it is not over, with a sentence that says what they cost a day, the dearest day and the cheapest. It starts when there are three finished days.

**Used nothing, or no record.** The names of what used nothing in 30 days, of what has never sent an energy figure, and of what measures its power but keeps no count.

**Disabled in Indigo.** Only there when a meter is. What it last sent is not counted.

**Check the meters.** How far apart the voltages are that the meters read. They are all on the same mains, so they should read the same, and none of them is calibrated. Each one that sends its volts is compared with the inverter over seven days, in averages of ten minutes, and the furthest out come first: "2.21 V high". The comparison is made again every few hours while somebody looks. One that is more than twelve hours old says the day it was made (from 3.114.0), and a new one is made as you look. Nothing is corrected, because the inverter is only the best instrument there is and not the truth. A voltage that cannot be right, such as 0 V from a plug that is working, is amber and comes first of all. Without SigenEnergyManager each meter's own volts are all there is.

**How the cost is worked out.** Why it is that rate, and which totals hold a meter that disagrees with its watts.

## A meter that disagrees with its watts

A plug reports two things, what it is drawing now and a running count of energy used. If over the last seven full days the count says much more than the watts add up to (30% more, and at least 0.2 kWh in all), the row says so in amber with both figures. No figure is changed, so the totals still carry the plug's count. A plug needs seven full days of both before it is judged. The day after one on which nothing was recorded is left out, because the count catches up on that day and the watts do not. A count that a setting on the plug scales down is taken as a new starting line, not as a restart.

**Never trust the voltage from one plug on its own.** A single plug that read high nearly had me report my supply to the network operator, and it was the plug.

## One plug fed by another

A plug that gets its power through another plug is measured twice. Say which in **Settings**, under **Meters fed by other meters**. Each plug keeps its own row and figures. For each day the totals and the chart take whichever is larger, what the feeding plug measured or what the plugs fed through it measured between them, so the electricity is counted once and a total is never less than one of its parts. A plug whose figure was not added up on one of the days says "Counted in" and the name of the one that was. A feeding plug that has since been disabled or deleted still counts for the days saved for it, and is named with "(removed)". On a day with no figure for it, the fed plug counts itself. Changing the setting adds up the past 30 days again, so days from before a plug was moved there can be counted short. Nothing is marked until you say so.

## Where the numbers come from

- **Energy.** A Shelly counts its energy from midnight each day. A Zigbee plug, an ESPHome monitor or a Z-Wave plug keeps a running total. The plugin works out each day's use from the readings the SQL Logger records, so a plug that restarted part way through a day is still counted in full. A small step back in a reading, which Shelly plugs make many times a day, is ignored rather than taken for a restart. A count that changes unit (a newly paired Zigbee plug reports watt-hours, then kilowatt-hours) and a jump no supply could carry are taken as a new starting line, not as energy used.
- **Now.** The watts come straight from each device, read when the page asks, every half minute.
- **Price.** Every kWh is priced at the cheapest rate that SigenEnergyManager publishes for the day. With a battery that is what it costs, because the house runs from a battery that is filled then. On a tariff with a price for each half hour, or in a house with no battery, the true cost is higher, and the part called **How the cost is worked out** says so. Each day is priced at the rate published for that day, so a price change moves only the days after it. Electricity drawn from the grid at another time costs more than the page shows. Without published prices the page shows the kWh alone, and a day with no published prices on record shows its kWh and is left out of the money.
- **Past days** need the SQL Logger. Without it the page shows today alone, from each Shelly's own count. A finished day is worked out once and kept, so the page stays quick after its first load.

## Worth knowing

- The costs are worked out every five minutes, and the page asks for them as often. When they are more than twelve minutes old it says "Figures as at 6pm." The watts are asked for every half minute, and after three minutes without an answer the page no longer shows them as what anything takes now.
- A meter that has stopped keeps its last watts in Indigo. They are never shown as what it takes now, and never added up.
- A meter that speaks only when something changes, as most Z-Wave and Zigbee ones do, is not out of order because it has been quiet. Only its own plugin's word that it cannot be reached makes a row say so.
- A lamp may never send its nought when it is switched off. Its switch is believed, and not the watts it last sent.
- A Zigbee plug's running total reaches Indigo only when the plug is set to report it. If a Zigbee plug that is clearly in use shows nothing, add reporting for its energy in Zigbee2MQTT: the device's Reporting tab, cluster `seMetering`, attribute `currentSummDelivered`.
- A finished day on which no listed meter recorded anything at all, because the SQL Logger was off for example, shows as not recorded rather than nought, and the totals say how many such days they hold.
- A plug that is switched off at the wall shows nothing for the days it was off, which is right: it used nothing.
