---
title: Heating
parent: Every page
nav_order: 10
---

# Heating — `heating.html`

![The Heating page as it was before 3.109.0](../screenshots/heating.png)

*The picture shows the layout before 3.109.0.*

Every radiator zone with its live temperature and a working setpoint control, plus the two
timed controls where the heating plugin supports them.

## Down the page

**Controls card.** Drawn only when the EvoHomeControl plugin is installed and enabled — the buttons
are wired to that plugin's own actions. Two rows: *Timed boost* (22 °C for one hour, 22 °C for two
hours, Cancel boost) and *Summer shut-off override* (bypass summer shut-off for 24 hours, Cancel override, and a link that
writes the current heating state into the Indigo event log). Each of them asks for the control
PIN, once per session, when any heating zone on the page is on the PIN list (Settings → Security),
as the zones' own buttons do. Before 3.46.0 they skipped it.

The button of a running timer is solid blue and shows the time left, counting down every second. Both a
boost and the summer bypass can run together. These are the controller's saved timers, so they
survive a page reload. The two cancel buttons are there while something is running, or while its status
cannot be read, and then the page says so. A blue button means that the timer is running, not that a
radiator must be heating. A button is red only while your press is on its way.

While a boost runs, a line for each boosted room says what it is set to: set to 22 degrees until
the time the boost ends and confirmed by Evohome, sent and waiting for Evohome to confirm, or
waiting for the heating controller's next check (usually a second or two). Confirmed means the
radiator's own setpoint now matches what was sent. When every room has its boost, one line at
the top says so. A room you set by hand during the boost shows the radiator's own setting and
when the boost will leave it alone until. A room that is not boosted says so and why: an open
window or outside door, away mode, or the Conservatory's sliding door being shut. The lines
need EvoHomeControl 1.26.0 or later, and 1.30.0 or later for a boost that holds every room at
22 degrees for the whole time (3.73.0).

**Summary strip.** Zones calling for heat, the house average, the coldest zone with its name, the
warmest with its name, and the outside temperature. A thermostat ticked on the Settings page as not
measuring a room's air (an underfloor probe) is left out of the average, coldest and warmest
(3.74.0). A line underneath says that these are read at the radiators, which can differ from the rooms,
and names what is left out. A radiator that has not been heard from is named there in amber.

**Zone grid.** One card per zone: the name, the current temperature large, a setpoint stepper with
minus and plus, the heat-demand status, and how long ago its temperature was measured (a zone that only says when it was last heard from shows that instead). A zone that is disabled in Indigo, in error, not answering or behind an offline heating gateway says so, greyed, and claims no call for heat. The temperature is coloured in the four bands that every
page uses: blue under 16°, plain from 16° to 21°, amber from 21° to 24° and red from 24°.

**Calling for heat.** A radiator is calling when its own call-for-heat flag is on or its heat
demand is above nought, and the tile gives the demand where there is one: "Calling for heat, 67%".
The count at the top, Home, the floor plan and the room pages use the same rule. The room can
already read at or above its setting while the radiator still calls. This is what the heating plugin
reports for the valve, and after a setting is turned down it may go on saying it until the valve next
reports, usually within minutes. A radiator whose reading is old, or whose valve is not answering, is
not counted, and its card says neither "Calling" nor "Not calling". A thermostat that reports neither
a flag nor a demand is not said to be calling or not calling either.

## Where the numbers come from

| Part | Source |
|---|---|
| Zone temperatures, setpoints, heat demand, last heard | Indigo thermostat devices via `/v2/api`, through the shared delta cache |
| Room membership and titles | `rooms.json` |
| Timer status | `evoHomeStatus`, reading only the timer fields from EvoHomeControl's saved state |
| Boost and summer bypass buttons | `evoHomeAction`, which passes the call through to the EvoHomeControl plugin |

Zone temperatures and setpoints work with any Indigo thermostat device. Only the boost and
summer bypass buttons are plugin-specific.

## Refresh

Zone readings and timer status refresh every three seconds. The countdown ticks every second.

## What you can do here

- Step any zone's setpoint up or down. Steps are whole degrees, because Indigo's REST setpoint call
  is integer-only.
- Boost the rooms configured in EvoHomeControl for one or two hours. With EvoHomeControl 1.23.0 or later, Cancel boost sets all radiators to 12 degrees until each room's next scheduled temperature change, and open-window protection still wins. A boost that runs to its end returns to the schedule.
- Bypass summer shut-off for 24 hours, allowing normal scheduled heating, and cancel it.
- Write the current heating status to the Indigo log.

## Worth knowing

- A setpoint change is read back repeatedly after being sent. A stopped heating plugin swallows the command
  without an error, so the tile would otherwise show the new number as if it had landed when
  nothing moved.
- "Measured" is the honest clock for a battery radiator valve: it is when the valve last reported a
  temperature, which a change of setpoint does not move (from 3.73.5, before which it was when the valve
  was last heard from at all). One that has not reported for hours
  is a valve to go and look at, whatever its temperature reads.

## A room's heating history

Tap anywhere on a room tile apart from its temperature buttons to open its history. It starts
with the last 24 hours. The room selector and arrows move between zones. Each radiator keeps
its own graph, including rooms with two radiators. The small **Heating** link over the title returns to the
overview.

The line under the room's name gives the temperature and how long ago it was measured, such as
"16.4°C, measured 3m ago". A reading more than three hours old says "Old reading", and a room that
is disabled, in error, not answering or behind an offline heating gateway says which first. A
temperature is rounded the same way on every page.

- The violet line is the room temperature. The dashed amber line is its target.
- The strip underneath is amber while the thermostat reports calling for heat, grey when it
  reports no demand, and striped when the readings are unknown. A sentence under it adds the time up. It
  does not measure radiator heat or prove the boiler is firing.
- Select **Outside temperature** to add the weather sensor's recorded temperature, when available.
- Choose **6 hours**, **24 hours** or **7 days**. The history refreshes once a minute.
- Plum dots and **What changed** show EvoHomeControl's recorded requests and reasons, when
  its decision logs are available, one line a change with the newest first. **Show all** adds the ones
  before the last twelve. A change that the controller asked for and the thermostat then reported is one
  line, and a request that the thermostat has not reported says so.
  A requested target is not confirmation that it reached the thermostat.

The graph needs SQL Logger history. The reader keeps individual target changes and short
heating calls rather than averaging them. Readings more than three hours old are treated as
unknown, using the temperature-report heartbeat where it is recorded. Missing history is
left as a gap. An unusually busy history or decision log says when a read limit is reached.
Repeated autumn-hour decision times cannot be placed reliably and are omitted with a note.
The graph's elapsed time remains correct across the clock changes.

## Temperature changes and confirmation

The buttons show the requested temperature straight away, with **Waiting for confirmation**
below them. The dashboard checks every five seconds for up to five minutes, allowing the radio
controller time to report back. A confirmed temperature replaces the waiting message. If it
cannot confirm, it says what the controller still reports, without hiding the room or its
buttons. A schedule or window rule can still change the target, so an unconfirmed request alone
does not prove a radio fault. PIN protection and read-only guest access still apply.
