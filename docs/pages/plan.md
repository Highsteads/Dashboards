---
title: Battery plan
parent: Every page
nav_order: 30
---

# Battery plan — `plan.html`

What the battery is planned to do over the next day, half hour by half hour, and why. Needs SigenEnergyManager 5.152.0 or later with its Flux strategy switched on. It is under **Energy** in the list of sections, and the Energy page's Manager decision card and the Coming up list on Home link to it.

The plan is SigenEnergyManager's own. It works it out every five minutes from the battery level, the solar forecast, how the house usually uses electricity and the Flux prices, and this page only shows it. Nothing on the page changes what the battery does.

## Down the page

**The headline**, in SigenEnergyManager's own words, such as "Running the house on its own until 4pm, then selling to the grid at the peak price". Under it: the battery level now, about when it will be full (or that it does not fill), its lowest point, and how much it will sell to the grid or buy from it. When the plan ends lower than its lowest turning point, a second chip says so (for example "Then 26% and still falling at the end"), as SigenEnergyManager's own headline does. Whichever figure comes within three points of the reserve turns amber.

**Battery level**: a line of the battery level from now to the end of the plan, with a coloured band behind it for each step, the reserve as a dashed line and the lowest point marked. Hours are the house's clock, so the plan reads the same on a phone set to another time zone.

**Step by step**: each step with its times, what the battery does, the battery level at its start and end, and the energy it buys, sells or takes from the sun. A step that sends energy to the grid without being a sale says why: a grid event, or spare sun. Tap **Why** for SigenEnergyManager's reason, such as how much was spare to sell and at what margin.

**Over the whole plan**: what the house uses, the sun forecast, and what is bought from and sold to the grid. A figure that did not come is a dash.

**The small print**: the time from which the plan goes by today's prices, while Octopus has not sent tomorrow's (they come late in the morning), why it stops early if it does, and what it leaves out: the daytime manager's own moves outside the 2am and 4pm windows, grid events and free hours not announced yet, and tomorrow's prices where they differ from today's.

## When there is no plan

- With the Flux strategy off, or on another tariff, the page says there is no plan and gives SigenEnergyManager's reason.
- When a new plan could not be made for a passing reason, such as a missed reading, the last good plan stays for up to half an hour and the page says why.
- A plan more than 15 minutes old says how old it is, with the time it was made in place of "now". After an hour its top card turns amber. Read on a later day, the headline says when it was said, because its "tomorrow" is that day's.
- With a SigenEnergyManager older than 5.152.0 the page says which version it needs.

## Where the numbers come from

SigenEnergyManager's `/api/plan` (the same plan it writes to `forward_plan.json`), through the Dashboards plugin, every minute while the page is open.
