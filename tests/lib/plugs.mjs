// Filename:    tests/lib/plugs.mjs
// Description: A made-up house of plugs for the tests of Plugs and of a meter's
//              own page (3.113.0): from one list of things, the plugin's
//              replies to plugCosts and mainsMeters, short, whole or for one
//              thing, each adding up as the server's own does. open() runs a
//              page of its own on them.
//
//              A thing: { id, name, room, each: kWh of each day, today last (null is
//              not recorded), rate: its pence a unit, w: its watts, on, volts, off:
//              how far its volts are out, in: the id it is fed through, gone: the
//              names of plugs since removed, dead: "old" or "fault", disabled,
//              bare: no count, blind: no watts }
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";

const SPANS = [["today", 0, 1], ["yesterday", 1, 1], ["week", 0, 7], ["month", 0, 30]];
export const NOON = Date.UTC(2026, 11, 22, 12, 0, 0);
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
const round = v => (v === null ? null : Math.round(v * 1e6) / 1e6);
const sum = list => { const has = list.filter(v => v !== null && v !== undefined); return has.length ? round(has.reduce((a, v) => a + v, 0)) : null; };

export const THINGS = [
    { id: 1, name: "Fridge Plug", room: "Kitchen", each: [1.1, 1, 0.9, 1, 1.2, 1, 1, 0.5], w: 80, on: true, volts: 241.2, off: 1.2 },
    { id: 2, name: "Kettle Plug", room: "Kitchen", each: [0.3, 0.2, 0.4, 0.3, 0.2, 0.3, 0.4, 0.1], w: 0, on: false, volts: 239.1, off: -0.9 },
    { id: 3, name: "Desk Lamp", room: "Study", each: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.05], w: 6.4, on: true, volts: 240.0, off: 0 },
    { id: 4, name: "Pump Plug", room: "Shed", each: [2, 2, 2, 2, 2, 2, 2, 1.5], w: 300, on: true, volts: 240.6, off: 0.6 },
];

export function house(things = THINGS, more = {}) {
    const at = more.at || NOON, n = Math.max(...things.map(t => (t.each || []).length), more.days || 1), rate = more.rate === undefined ? 15 : more.rate;
    const days = Array.from({ length: n }, (_, i) => isoDay(at - (n - 1 - i) * 86400000));
    const kwh = t => days.map((_, i) => { const own = t.each || [], v = own[own.length - n + i]; return v === undefined ? null : v; });
    const pence = t => kwh(t).map(v => (v === null || rate === null ? null : round(v * (t.rate || rate))));
    const span = (list, [, back, len]) => list.slice(Math.max(0, n - back - len), n - back);
    const spans = (k, p) => Object.fromEntries(SPANS.map(s => [s[0], { kwh: sum(span(k, s)), pence: sum(span(p, s)), unpriced: rate === null, missing: 0 }]));
    const nameOf = id => (things.find(t => t.id === id) || { name: "" }).name;
    const counted = things.filter(t => t.each && !t.in);
    const daily = days.map((_, i) => ({ kwh: sum(counted.map(t => kwh(t)[i])), pence: sum(counted.map(t => pence(t)[i])) }));
    const totals = spans(daily.map(d => d.kwh), daily.map(d => d.pence));
    const top = { ok: true, at: Math.round(at / 1000) - 60, days, totals, daily, rate: rate === null ? null : { pence: rate, words: rate + "p a unit, the 2am to 5am rate", kind: "few" }, unpricedDays: 0, history: true, ...more.costs };
    const whole = t => { const k = kwh(t), first = k.findIndex(v => v !== null); return { id: t.gone ? 0 : t.id, name: t.name, room: t.room || "", answering: !t.dead, removed: !!t.gone, names: t.gone || [], countedIn: nameOf(t.in), meterDisagrees: t.disagrees || null,
        ...spans(k, pence(t)), since: first > 0 && !t.gone ? "a day" : null, sinceDay: first > 0 && !t.gone ? days[first] : "", days: days.map((_, i) => ({ kwh: k[i], pence: pence(t)[i] })) }; };
    const lean = t => { const f = whole(t), o = { id: f.id, name: f.name, kwh: SPANS.map(s => f[s[0]].kwh), pence: SPANS.map(s => f[s[0]].pence) };
        for (const k of ["room", "removed", "names", "countedIn", "meterDisagrees", "sinceDay"]) if (f[k] && f[k].length !== 0) o[k] = f[k];
        if (!f.answering) o.answering = false;
        return o; };
    const mine = things.filter(t => t.each), measured = things.filter(t => !t.blind && !t.gone);
    const metered = sum(measured.filter(t => !t.in && !t.dead && !t.disabled).map(t => t.w)) || 0, houseW = more.house === undefined ? 500 : more.house, un = houseW === null ? null : houseW - metered;
    const dev = t => ({ enabled: !t.disabled, errorState: t.dead === "fault" ? "no answer" : "", lastChanged: "2026-12-21T14:04:00", states: t.dead === "fault" ? {} : { deviceOnline: !t.dead } });
    const wrong = t => (t.disabled ? { state: "dead", why: "the device is disabled in Indigo" } : t.dead ? { state: "dead", why: "the device is not answering" } : { state: "live", why: "" });
    const reference = houseW === null && !more.keepsReference ? null : { id: 99, name: "Inverter", houseWatts: houseW, volts: 240, stale: null, battery: true, ...more.reference };
    const meterOf = t => ({ id: t.id, name: t.name, enabled: !t.disabled, watts: t.w, volts: t.volts === undefined ? null : t.volts, amps: null, pf: null, onState: t.on === undefined ? null : t.on, countedIn: nameOf(t.in), voltsImplausible: !!t.oddVolts, ...wrong(t) });
    const offsets = { ok: true, days: 7, meters: Object.fromEntries(measured.filter(t => t.off !== undefined).map(t => [t.id, { mean: t.off, min: t.off - 0.5, max: t.off + 0.5 }])), spread: null, ...more.offsets };
    const offs = Object.values(offsets.meters).map(o => o.mean);
    if (offs.length > 1 && more.offsets === undefined) offsets.spread = { low: Math.min(...offs), high: Math.max(...offs), spread: Math.max(...offs) - Math.min(...offs), meters: offs.length };
    return {
        days, top,
        costs: body => (body && body.id ? { ...top, plug: mine.some(t => t.id === body.id) ? whole(mine.find(t => t.id === body.id)) : null }
            : { ...top, ...(body && body.brief ? { brief: true } : {}), plugs: mine.map(body && body.brief ? lean : whole) }),
        meters: body => ({ ok: true, meteredWatts: metered, reference, unmeteredWatts: un === null || un < 0 ? null : un, unmeteredWhy: un === null ? "no whole-house reading" : "",
            meters: measured.map(t => (body && body.brief ? { id: t.id, name: t.name, watts: t.w, on: t.on === undefined ? null : t.on, ...(t.in ? { countedIn: nameOf(t.in) } : {}), ...(t.dead || t.disabled ? { ...wrong(t), enabled: !t.disabled, dev: dev(t) } : {}) } : meterOf(t))),
            ...(body && body.brief ? { brief: true } : { offsets }) }),
    };
}

/* Plugs, run whole on such a house. old: the plugin from before 3.113.0, which
   knows nothing of brief. p.h can be changed while it is open, and p.fails
   names what is refused, by how. */
export async function openPlugs(h = house(), { old = false, fails = {}, rooms = 404, ...at } = {}) {
    const say = { h, fails };
    const answer = (what, body) => {
        if (say.fails[what] !== undefined) return say.fails[what];
        if (what === "rooms.json") return rooms;
        const b = old ? {} : body;
        return what === "mainsMeters" ? say.h.meters(b) : what === "plugCosts" ? say.h.costs(b) : 404;
    };
    const p = await openPage("plugs.html", { at: NOON, width: 1100, ...at, answer });
    await p.pass(100);
    return Object.assign(p, { say });
}
// Each row of the table as [name, now, today, yesterday, 7 days, 30 days], its money only.
export const table = p => p.all(".p-table tbody tr").map(tr => { const td = tr.childNodes.filter(c => /^t[hd]$/.test(c.localName)); return [(td[0].querySelector(".d-b") || td[0]).words, ...td.slice(1).map(c => (c.querySelector("span") || c).words)]; });
