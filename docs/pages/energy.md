---
title: Energy
parent: Every page
nav_order: 3
---

# Energy — `energy.html`

![The Energy page as it was before 3.109.0](../screenshots/energy.png)

*The picture shows the layout before 3.109.0.*

Everything the solar and battery system knows, on one long page under headings. The list calls it **Now**,
under Energy, and the Battery card on Home opens it. **Needs the SigenEnergyManager plugin.** Without it
the list leaves the page out, Home leaves out its battery and money cards, and a bookmark to this page
opens Home instead. The other pages work without it, some with less to show.

## Down the page

**Notices.** A card at the top, there only when it has something to say, one line each: a grid event
or an Octopus session coming or under way, a booked free hour, money Octopus still owes, a storm
watch, a charge from the grid, or an inverter that is not answering.

**Live power flow.** Solar, grid, home and battery joined through the inverter, with three chips above: the state of the
grid, how long the battery would run the house in a power cut, and what the battery manager is doing. Each of the four
shows its watts now and today's running total. The battery also shows percentage and kWh
stored. Dots travel along each line in the direction the power is going, faster and thicker
the more there is, easing when it changes and slowing to a stop before a flow turns round. Four tiles under it: self-sufficiency today (which says "grid charged the battery" when a night's cheap-rate charge is why it reads low), solar today against forecast, what was saved today,
and battery state of charge with what it is doing.

**Solar.** Today's kWh against forecast with a progress bar, remaining, expected total, tomorrow
and the correction the forecast is given. Then the stacked hourly chart: elapsed hours at what the meter counted in
them, shared between the arrays, each with a dashed forecast tick at the height it was promised. A
stack topping or missing its tick is the verdict, drawn as geometry rather than colour so it
survives colour-blindness, and a line counts the daylight hours that were level with their forecast
or above it. Future hours are pale forecast bars. Where a past hour has no history it stays a gap
rather than becoming a fabricated zero. Below that a cumulative chart, solid for banked so far and
dashed for the corrected forecast, and beside its title how far ahead or behind today is.
Then tiles for now, tomorrow's spare sun and what it is worth, yield per kWp, forecast accuracy and lifetime generation.
Then a per-array strip with each array's share of its own rating, live watts and kWh today.

**Today's energy flow.** A Sankey (a diagram whose bands are as wide as the energy they stand for) of where every kWh since midnight came from and went. The totals are the day's
own counters. The split between them is worked out half hour by half hour from the plugin's record,
so a battery that filled at noon and sold at 5pm is shown doing both. Just after midnight, or when the
record accounts for less than four fifths of the day's totals, it falls back to a best fit from the
totals alone. The note under it says which, and neither is a metered figure.

**Battery.** A ring for state of charge, what it is doing now in kW, and a 24 h sparkline with its low and
high, the level now included. Then a grid of tiles: state of health, pack temperature with the cell spread,
pack balance, grid frequency and voltage banded against the statutory range (the limit comes from the
plugin, never hardcoded), inverter temperature, PV insulation resistance shown with no verdict because the
manufacturer's threshold is not public, the inverter's own alarm state, cell voltage, and today's charge
and discharge. A tile that cannot know does not appear. A voltage up to 3 volts over the limit is amber.
Selling to the grid lifts it by a few volts, and the inverter goes on selling. Further over it is red, because
the inverter may then stop. The dawn
reserve is on the Manager card.

**Car charger** (from 3.55.0, only when Indigo has a myenergi Zappi from the Zappi plugin). The
charger's own status line, then tiles for the car (unplugged, plugged in, charging, charge
complete or a fault), the mode (Fast, Eco, Eco+ or Stopped), the power going into the car, what
this session has added, and **House battery**: whether the battery is selling to the grid, and
whether the car is held back for it. When the Zappi plugin's export guard has stopped the charger
for a sale, the card says that the car waits and names the mode it goes back to. If
myenergi cannot reach the charger, or it has not reported for ten minutes, the card says which
and shows no readings, because an old "charging at 7 kW" is worse than none. With two chargers,
each gets its own block under its name.
Under the tiles are Fast, Eco, Eco+ and Stopped buttons (from 3.57.0), with the current mode lit.
A press waits, marked, until the charger itself reports the new mode, and after 45 seconds without
that the card says it was not confirmed. The buttons are off while the readings are held back.
Below them is a Boost row (from 3.58.0): 5, 10 or 20 kWh at full power, or Stop boost while one
is set. It is confirmed the same way, by the charger reporting the boost, and a Boost tile then
shows its size. A boost only runs in Eco or Eco+, so in Fast or Stopped the amounts are off and
the card says why.

**Money.** Saved today against what a grid-only day would have cost, with solar, the battery and the
cheap rate all counting (from
SigenEnergyManager 5.148.0, the house's use priced half hour by half hour at the rate in force when it
was used, and before that it was priced at the average rate of what was bought, which on a tariff with a
cheap window made the saving look about half what it was), with
import paid, export earned and net grid, and a link across to the [Cost](cost.md) page for the full
breakdown. With SigenEnergyManager's newer reply a line under the figure gives the battery's part
("Counts £1.20 for the 7.3 kWh more in the battery than at midnight.", or "After taking off" when it
holds less), and the figure is a dash when that is not known. Energy only: standing charges and gas
are on the Cost page.

**Octopus sessions** (from 3.49.0). Octopus's Power Downs, when it pays for using less, or sending
out more, than usual, and its free hours, from the account's own records. Three tiles: how many free hours the account
can still book, what its OctoPoints are worth, and what Octopus still owes for free hours that have been.
Then the credits for free hours, what is coming up in the next eight days, and a table of past sessions with
the result, what was usual, what was counted and what was paid. It shows the latest eight, with a button for
the rest. The card is there only when SigenEnergyManager has something to put in it.

**Manager.** What the energy plugin is deciding and why: the current mode, whether the battery lasts until
sunrise, how much should be in it then (with the time, and whether that is after the 2am charge) and the
reasoning, nearly all of it in the plugin's own words, with a link to the [battery plan](plan.md). The
tariff, with tomorrow's rate and direction, or the next change of price on a tariff with bands. And the
system card — whether the inverter is answering, grid events, the storm watch, whether selling is held off,
and the last few power cuts, one line each with how long it lasted.

The former Laundry and Grid Carbon card was removed in 3.69.2. Old Laundry and Carbon bookmarks open this page.

**Environment.** Lifetime CO₂ avoided, expressed several ways.

**History.** Energy per half-hour as a stacked chart above and below the axis — supplied above, used below
— for the last 24 hours, 48 hours or 7 days. Where nothing was recorded for more than ten minutes the chart
is left empty, and a line under it says for how long. To go back through one day, use the
[History](timeline.md) page. Then daily totals for the last 30 days, then week on week against the previous
week and the same week last year (the year-on-year column stays empty until a full year exists, and says
so). A week that bought more than the house used has no self-sufficiency figure: "None: the grid also
charged the battery".

**Through the day** (from 3.51.0). How much electricity the house uses in each hour of a typical
day, for each kind of day: Monday, Tuesday to Friday, Saturday and Sunday, with a button for each.
It opens on today. The bars are the pattern SigenEnergyManager plans the battery with, which it
works out from the last 18 weeks. They add up to what it plans for, not to a measured day. The dashed line is the everyday pattern, an
average over the whole week, set to the same daily total, so the gap between the two is what that
day does differently. A sentence above the chart says where the day uses more and where less, and a
table view is folded underneath. Tuesday to Friday share one pattern because they are too alike to
tell apart. A kind of day with fewer than six whole days recorded shows the everyday pattern and
says how many it has. Needs SigenEnergyManager 5.122.0 or later. With an older one the card stays
hidden.

**Records.** Export sync — the plugin's own reading against the supplier's, day by day, with the
difference and whether the two agree.

## Where the numbers come from

Almost all of it arrives through one endpoint: `sigenApi`, the plugin's server-side proxy to
SigenEnergyManager's data API. It is a proxy rather than a direct call so the page works away from
home as well as on the LAN — the browser never needs to reach the energy plugin itself. The path is
allow-listed and the upstream host is fixed.

The car charger card reads the Zappi device straight from Indigo, on the same 20-second device
poll as the battery tiles. Its mode buttons call `chargerMode`, which checks the device really is a
charger and the mode is one of the four, then hands it to the Zappi plugin's own Set Mode action.
The boost buttons call `chargerBoost` the same way, which also refuses a start outside Eco or Eco+.

The stacked hourly chart reads `solarStringHours`, built from the SQL Logger history. An hour's
height is what the inverter's solar meter went up by in that hour, and the four arrays' own readings
only decide how it is shared between them. An hour with no readings, and the next one if the meter
rose over the gap, is left empty.

## Refresh

- Live flow, the tiles and everything SigenEnergyManager says about now, every 5 s.
- The car charger card and the battery's own readings every 20 s.
- The hourly solar chart and the half-hourly history every 5 minutes.
- Daily totals every 30 minutes.
- Through the day every 30 minutes (the patterns change once a day).
- Week on week and the export records hourly.

## What you can do here

Control of the battery lives in the energy plugin itself. What can be pressed here is the chart range
buttons, the links to the Cost page and the battery plan and, with a Zappi, the car charger's
mode and boost buttons.

## Worth knowing

- Octopus sends tomorrow's prices late in the morning. Until then the plan ahead goes by today's,
  which on Flux are nearly always the same, so the battery at sunrise is there all day. For a minute or
  two after a restart there is no fresh plan and the card says "not known yet", because all that is
  left is a simpler sum that leaves out the evening sale and tonight's charge. From 7pm, with the sale over, that sum is used
  when there is no plan. If the battery would last even so, the card says yes and gives the figure
  ("even without tonight's charge"). If not, "Lasts until sunrise" stays "not known yet", and the
  figure is given only as what it would be without the charge. SigenEnergyManager before
  5.154.2 has no figure from sunrise until tomorrow's prices arrive, and before 5.154.0 the figure
  carries "not counting any charge still to come".
- The Sankey is a picture of the day rather than a meter reading. The meters say how much went in and
  out of each thing, not which source fed which.
- Forecast accuracy compares the day's forecast against what arrived, so a low number after an
  unusual sky is the forecast being wrong rather than the array underperforming.
- The manager's reasoning line is worth reading before wondering why the battery is doing what it
  is doing. It says which of the plugin's rules is currently in charge.
- On a day the battery sold at the peak and the grid fed the house, the energy flow shows both (from
  3.73.5). Before that it put that energy down as losses and said that the counters disagreed. With the inverter link down the page says so and is not marked live.
