// Filename:    tests/lib/sessions.mjs
// Description: Made-up Octopus sessions in the shape SigenEnergyManager sends
//              them (its octopus_sessions block), and a made-up plan for the
//              battery, for the tests of the Octopus sessions page. Every
//              figure is round and none is a real house's.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import vm from "node:vm";
import { read } from "./page.mjs";

export const HOUR = 3600000;
// Tuesday 22 December 2026, midday at the house.
export const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
export const at = text => Date.parse(text.replace(" ", "T") + ":00Z");
const iso = ms => new Date(ms).toISOString().replace(".000Z", "+00:00");
const span = (start, hours) => ({ start: iso(at(start)), end: iso(at(start) + hours * HOUR) });

export const free = (start, more = {}) => ({ id: "f " + start, ...span(start, 1), points: 0, direction: "WEEKEND_HAPPY_HOUR", joined: true, capacity: null, ...more });
export const down = (start, more = {}) => ({ id: "d " + start, ...span(start, 1), points: 320, direction: "TURN_DOWN", joined: true, capacity: "AVAILABLE", ...more });

/* One that is over. A Saving Session: usually 4 kWh go out in that hour, this time
   6 did, and Octopus counted 2, for 640 points. A free hour: 10 kWh came in,
   worth £2.50. */
export const was = {
    down: (start, more = {}) => ({ id: "h " + start, ...span(start, 1), direction: "TURN_DOWN", status: "DONE", results: "SUCCESS", points: 640, pence: 80, energy_delta_kwh: 2, baseline_kwh: -4,
                                   consumption_kwh: -6, energy_used_kwh: 0, co2_g: null, results_set_at: iso(at(start) + 72 * HOUR), ...more }),
    free: (start, more = {}) => ({ id: "h " + start, ...span(start, 1), direction: "WEEKEND_HAPPY_HOUR", status: "DONE", results: "SUCCESS", points: 0, pence: 250, energy_delta_kwh: null, baseline_kwh: null,
                                   consumption_kwh: null, energy_used_kwh: 10, co2_g: null, results_set_at: null, ...more }),
};
/* What Octopus owes for one free hour: 10 kWh at 25p. */
export const claim = (start, state, more = {}) => ({ date: start.slice(0, 10), state, ...span(start, 1), windows: [span(start, 1)], hours: 1, kwh: 10, kwh_source: "meter", rate_p: [25], expected_p: 250,
    paid_p: 0, owed_p: 250, days_waiting: 5, credits: [], other_credits: [], ...more });

export const octopus = (more = {}) => ({ windows: [], next_start: null, upcoming: [], history: [], token_balance: 4, points_balance: 4000, free_hour_credits: [], ...more });

/* A plan of half hours made a minute ago. what(start) gives a half hour's own
   figures, and null where the plan has none. */
export function plan(from, hours, what = () => ({}), now = NOW) {
    const slots = [];
    for (let t = at(from); t < at(from) + hours * HOUR; t += HOUR / 2) {
        const own = what(new Date(t).toISOString().slice(11, 16));
        if (own) slots.push({ start: iso(t), end: iso(t + HOUR / 2), action: "self_consumption", socStartPct: 50, socEndPct: 50, pvKwh: 0, houseKwh: 0.5, importKwh: 0, exportKwh: 0, batteryKwh: 0, ...own });
    }
    return { available: true, madeAt: iso(now - 60000), stopped: false, heldBecause: null, noSaleUntil: null, reservePct: 10, summary: {}, runs: [], slots };
}

/* sessions-view.js with the rules it stands on, in a house of this time zone. */
export function words(zone = "Europe/London") {
    const ctx = { INDIGO_CONFIG: { serverTz: zone }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    for (const f of ["dashboards-ui.js", "energy-calc.js", "energy-words.js", "plan-view.js", "sessions-view.js"]) vm.runInContext(read(f), ctx, { filename: f });
    return ctx.SessionsView;
}
