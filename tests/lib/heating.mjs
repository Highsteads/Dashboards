// Filename:    tests/lib/heating.mjs
// Description: The Heating page (heating.html), run whole in a made-up house
//              with a made-up heating controller. The controller starts and
//              cancels a Boost and the bypass of the summer shut-off, and says
//              so when it is asked, as the real one does: a test presses a
//              button and reads what the page then says. It can also do nothing
//              of what it is told, answer nothing, or refuse.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";
import { DAY, HOUR, MIN, NOW, radiator, sensor, stamp, week } from "./controls.mjs";

export const HOT = { hvacHeaterIsOn: true, heatDemand: 60 };
export const air = (id, name, reads, more = {}) => sensor(id, name, null, { temperature: reads, ...more });

/* Six radiators: one that heats, one that cannot be heard, one that reads its
   own room's sensor, a floor thermostat that measures no room. */
export const HOUSE = () => [
    radiator(1, "Hall Radiator", 17.4, 17), radiator(2, "Kitchen Radiator", 18.8, 19, { ...HOT, timetableData: week([[180, 19], [780, 21], [1290, 16]]) }),
    radiator(3, "Study Radiator", 16.2, 17), radiator(4, "Loft Radiator", 18, 17),
    { ...radiator(5, "Bathroom Floor Thermostat", 21, 14), states: { temperatureInput1: 21, setpointHeat: 14 } },
    air(11, "Hall Temperature Sensor", 18.2), air(12, "Kitchen Temperature Sensor", 19.6),
    air(20, "Outdoor Sensor", 2.6, { humidity: 80, dewPoint: 0, lastUpdate: stamp(NOW - MIN) })];
export const ROOMS = () => ({ sig: "one", rooms: { Hall: { radiators: [1], sensors: [11] }, Kitchen: { radiators: [2], sensors: [12] }, Study: { radiators: [3] }, Loft: { radiators: [4] }, Bathroom: { radiators: [5] } } });

/* What was recorded of a radiator (historyQuery), to the hour asked for: 16 degrees
   at the start, 21 from the middle on; set to 19, and to 16 for the last quarter;
   heating in the second quarter. `reasons`: what the controller asked for. */
export function history({ deviceId = 1, hours = 24 } = {}, { now = NOW, reasons = true, ...more } = {}) {
    const end = Math.floor(now / 1000), start = end - hours * 3600, at = part => Math.round(start + (end - start) * part);
    const seen = []; for (let t = start - 600; t <= end; t += 1800) seen.push({ t, v: t });
    return { ok: true, deviceId, start, end, gapSeconds: 10800, truncated: false, ...more,
        series: { temperatureinput1: [{ t: start - 600, v: 16 }, { t: at(0.5), v: 21 }], temperatureseenepoch: seen, setpointheat: [{ t: start - 600, v: 19 }, { t: at(0.75) + 30, v: 16 }],
                  hvacheaterison: [{ t: start - 600, v: 0 }, { t: at(0.25), v: 1 }, { t: at(0.5), v: 0 }], ...more.series },
        decisions: { available: reasons, items: reasons ? [{ t: at(0.75), target: 16, reason: "Schedule step down" }] : [], ...more.decisions } };
}

/* A chart library of the test's own: it draws nothing and tells what it was given. */
export function chartOf(p) {
    p.drawn = [];
    return class { constructor(_, o) { p.drawn.push(o); this.chartArea = { left: 40, right: 340 }; this.width = 350; } destroy() {}
        static defaults = { font: {}, plugins: { legend: { labels: { generateLabels: c => c.data.datasets.map(d => ({ text: d.label })) } } } }; };
}

/* The page, opened. `about` is what the rest of the house answers and may be
   changed as the test goes on: rooms (a list, a number or an Error), history
   (the same, or (body) => one), and the controller's own state. */
export async function openHeating(devices = HOUSE(), { rooms = ROOMS(), history = 503, config = {}, house = {}, controller = {}, slowMs = 200, ...rest } = {}) {
    const by = Object.fromEntries(devices.map(d => [d.id, d]));
    let p = null;
    const now = () => p ? p.clock.now() : rest.at || NOW;
    const secs = ms => ms > now() ? Math.floor(ms / 1000) : null;
    // hours, ends: the boost. bypass: when that of the summer ends. In ms. says: what EvoHomeControl 1.36.0 adds.
    const c = { hours: null, ends: 0, bypass: 0, rooms: [], holds: [], obeys: true, instead: null, refuses: null, says: {}, ...controller,
        reply: () => c.instead ?? { ok: true, serverNow: Math.floor(now() / 1000), boostHours: secs(c.ends) && c.hours, boostExpiry: secs(c.ends), summerExpiry: secs(c.bypass), boostRooms: secs(c.ends) ? c.rooms : [], handHolds: c.holds, handHoldMinutes: 60, ...c.says },
        does(id) {
            if (c.refuses !== null) return c.refuses;
            const boost = /^startTimedBoost(\d)h$/.exec(id);
            if (c.obeys && boost) Object.assign(c, { hours: Number(boost[1]), ends: now() + boost[1] * HOUR });
            if (c.obeys && id === "cancelTimedBoost") c.ends = 0;
            if (c.obeys && id === "forceHeatingOn24h") c.bypass = now() + 24 * HOUR;
            if (c.obeys && id === "cancelForcedHeating") c.bypass = 0;
            return { ok: true, action: id };
        } };
    const about = { rooms, history, controller: c };
    p = await openPage("heating.html", { config: { heatingControls: true, notRoomTemp: [5], ...config }, at: NOW,
        answer: (what, body) => what === "rooms.json" ? about.rooms : what === "evoHomeStatus" ? c.reply() : what === "evoHomeAction" ? c.does(body.action_id)
            : what === "historyQuery" ? (typeof about.history === "function" ? about.history(body) : about.history) : 404,
        house: { getDevice: id => structuredClone(by[id]), getDevices: () => structuredClone(devices),
                 setHeatSetpoint: (id, v) => { p.clock.setTimeout(() => { by[id].states.setpointHeat = v; }, slowMs); return { success: true }; }, ...house }, ...rest });
    const kept = [], fetch = p.win.fetch;
    p.win.fetch = (url, o) => { if (o && o.keepalive) kept.push(JSON.parse(o.body).action_id || url); return fetch(url, o); };
    return Object.assign(p, {
        by, about, controller: c,
        kept,                                                                                                    // what the browser was told to send though the page is left
        // The chart library has come, or has not: the page asked for it with a script element of its own.
        library: () => p.all("script").filter(s => s.getAttribute("src") === "chart.umd.min.js" || s.src === "chart.umd.min.js"),
        async libraryComes(ok = true) { const s = p.library().at(-1); if (ok) { p.win.Chart = chartOf(p); s.onload(); } else s.onerror(); await p.pass(20); },
        beat: async () => { await p.readings(devices); return p; },                                        // one poll that is answered
        async wait(ms) { for (let t = 0; t < ms; t += 3000) { await p.beat(); await p.pass(Math.min(3000, ms - t)); } await p.beat(); return p; },
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        cards: (where = "#s-rads") => p.all(where + " .d-rad").map(r => Number(r.getAttribute("data-dsh-act-key").slice(7))),
        card: id => p.one(`[data-dsh-act-key="device:${id}"]`),
        asks: what => p.asked.filter(a => a[0] === what).length,
        // What was asked of the house: the controller's actions and the settings of a radiator, not the question whether this browser may.
        sent: () => [...p.asked.filter(a => a[0] === "evoHomeAction").map(a => a[1].action_id), ...p.commands.filter(x => x[0] !== "gateAny").map(x => x.join(" "))],
        red: () => p.all(".d-waiting").map(e => e.words || e.getAttribute("aria-label")),
        blue: () => p.all('button[aria-pressed="true"]').map(b => b.words),
        hide(on) { p.doc.hidden = on; p.doc.visibilityState = on ? "hidden" : "visible"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); for (const f of p.win.listeners.visibilitychange || []) f({}); },
        async open(sel) { const d = p.one(sel), s = d.querySelector("summary"); await p.press(s); if (d.hasAttribute("open")) d.removeAttribute("open"); else d.setAttribute("open", ""); p.doc.fire(d, "toggle"); },
    });
}
