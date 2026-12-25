// Filename:    energy-house.mjs
// Description: A made-up house for the tests of the pages under Energy. One
//              small model runs it half hour by half hour, so its status, its
//              plan, its records and its money agree with each other, as a real
//              house's do, at any moment and in any zone. Every name and figure
//              is made up; the shapes are what SigenEnergyManager sends
//              (measured 24-Dec-2026).
//
//                const h = house({ now: "2026-12-10 09:48" });
//                h.E.head(h.src, h.now).say
//
//              Options: now (by the house's clock), zone, battery (kWh, 0 for
//              none), level (per cent at `now`), reserve, sun (kWh by the hour,
//              a number that multiplies the usual one, or (hour, moment) => kW),
//              use (kW, by the hour), fill (per cent at 5am, or (moment) => it), tariff (flux, go, agile, tracker, flexible, none), free
//              (["2026-12-11 08:00", ...]), plan (false: none), hours (of half
//              hours on record), asked (of how many hours the page asked for
//              them; the same), drop ([["2026-12-10 06:00", "2026-12-10 07:00"]],
//              when nothing was recorded), off (the same, when the manager was
//              stopped, so that one record holds it all), silent (the same, when
//              the inverter was), days (on record), edit(src) to change anything.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { moneyToday } from "./money.mjs";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

export const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "Dashboards.indigoPlugin",
                               "Contents", "Resources", "static", "pages");
/* What a page under Energy loads before it draws, in this order. */
export const FILES = ["dashboards-action.js", "dashboards-controls.js", "dashboards-ui.js", "energy-calc.js",
                      "energy-words.js", "plan-view.js", "weather-view.js", "home-view.js", "energy-view.js"];
export const HOUR = 3600000, HALF = 1800000, DAY = 86400000;

/* ── the house's clock ────────────────────────────────────────────────── */
const formats = new Map(), ahead = new Map(), QUARTER = 900000;             // no zone moves its clocks but at a quarter
export function clockOf(ms, zone) {
    const key = zone + Math.floor(ms / QUARTER);
    if (!ahead.has(key)) {
        if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric",
            month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        const p = Object.fromEntries(formats.get(zone).formatToParts(ms).map(x => [x.type, x.value]));
        ahead.set(key, Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000);
    }
    const text = new Date(ms + ahead.get(key)).toISOString();
    return { ymd: text.slice(0, 10), hms: text.slice(11, 19), min: Number(text.slice(11, 13)) * 60 + Number(text.slice(14, 16)) };
}
/* "2026-12-10 09:48" by the house's clock, as a moment. */
export function at(text, zone = "Europe/London") {
    const wall = Date.parse(text.replace(" ", "T") + (text.length < 17 ? ":00Z" : "Z"));
    let t = wall;
    for (let i = 0; i < 3; i++) { const c = clockOf(t, zone); t += wall - Date.parse(c.ymd + "T" + c.hms + "Z"); }
    return t;
}
export const stamp = (ms, zone) => { const c = clockOf(ms, zone); return c.ymd + "T" + c.hms; };
/* A record's two times as SigenEnergyManager writes them: both by the clock,
   but when the clock has gone back between them it starts its length before its
   end (plugin_accounting.py, "the night the clocks go back"). */
function labels(a, b, zone) {
    const from = stamp(a, zone), to = stamp(b, zone), apart = Date.parse(to + "Z") - Date.parse(from + "Z");
    return apart < b - a - 60000 ? [new Date(Date.parse(to + "Z") - (b - a)).toISOString().slice(0, 19), to] : [from, to];
}
const nextDay = ymd => new Date(Date.parse(ymd + "T12:00:00Z") + DAY).toISOString().slice(0, 10);
const iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;

/* ── prices ───────────────────────────────────────────────────────────── */
const tier = (label, p, ...windows) => ({ label, p, windows: windows.map(w => ({ start: w.slice(0, 5), end: w.slice(6) })) });
const side = (name, ...tiers) => ({ name, banded: tiers.length > 1, now_p: null, tiers });
export const TARIFFS = {
    flux: { name: "Octopus Flux", product_code: "FLUX-IMPORT-23-02-14",
            import_side: side("Octopus Flux Import", tier("Off-peak", 15, "02:00-05:00"), tier("Day", 25, "05:00-16:00", "19:00-02:00"), tier("Peak", 35, "16:00-19:00")),
            export_side: side("Octopus Flux Export", tier("Off-peak", 5, "02:00-05:00"), tier("Day", 10, "05:00-16:00", "19:00-02:00"), tier("Peak", 30, "16:00-19:00")) },
    go: { name: "Octopus Go", product_code: "GO-VAR-22-10-14", import_side: side("Octopus Go"), export_side: null, flat: 28 },
    agile: { name: "Octopus Agile", product_code: "AGILE-24-10-01", import_side: side("Octopus Agile"), export_side: side("Agile Outgoing"), flat: 17.2, sells: 12 },
    tracker: { name: "Octopus Tracker", product_code: "SILVER-25-04-11", import_side: side("Octopus Tracker"), export_side: null, flat: 22.4, tomorrow: 23.1 },
    flexible: { name: "Flexible Octopus", product_code: "VAR-22-11-01", import_side: side("Flexible Octopus"), export_side: null, flat: 26.1 },
    none: { name: "Unknown", product_code: "", import_side: null, export_side: null, flat: null },
};
function priceAt(s, min) {
    for (const t of (s && s.tiers) || []) for (const w of t.windows) {
        const [a, b] = [w.start, w.end].map(x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3)));
        if (a < b ? min >= a && min < b : min >= a || min < b) return t.p;
    }
    return null;
}

/* ── the model ────────────────────────────────────────────────────────── */
const SUN = { 9: 0.2, 10: 0.6, 11: 1.0, 12: 1.2, 13: 1.0, 14: 0.6, 15: 0.2 };       // 4.8 kWh in the day
const USE = h => (h < 6 ? 0.3 : h < 17 ? 0.5 : h < 22 ? 0.8 : 0.4);                 // kW: 12.1 kWh in the day

/* The sun's kW in an hour: a number times the usual day, a list by the hour, or a function of the hour and the moment. */
const sunOf = o => (typeof o.sun === "function" ? o.sun : h => (typeof o.sun === "object" ? o.sun[h] || 0 : (SUN[h] || 0) * o.sun));
export function model(o) {
    const zone = o.zone, cap = o.battery, reserve = o.reserve, bands = (TARIFFS[o.tariff].import_side || {}).tiers || [];
    const sun = sunOf(o), use = typeof o.use === "function" ? o.use : () => o.use, fill = typeof o.fill === "function" ? o.fill : () => o.fill;
    const free = (o.free || []).map(t => at(t, zone));
    return function step(a, b, soc) {
        const h = (b - a) / HOUR, c = clockOf(a, zone), hour = Math.floor(c.min / 60), pv = sun(hour, a) * h, need = use(hour, a) * h;
        const has = Math.max(0, (soc - reserve) / 100 * cap), room = (100 - soc) / 100 * cap;
        const cheap = bands.length > 1 && hour >= 2 && hour < 5, peak = bands.length > 1 && hour >= 16 && hour < 19;
        let action = "self", bat = 0;
        if (cap && free.some(f => a >= f - 60000 && a < f + HOUR)) bat = Math.min(room, 9 * h);
        else if (cap && cheap) {
            const wants = Math.max(0, fill(a) / 100 * cap - soc / 100 * cap);
            action = wants > 0.01 ? "charge" : "hold";
            bat = Math.min(wants, 4 * h);
        } else if (cap && peak) {
            const spare = Math.max(0, (soc - o.keep) / 100 * cap);
            action = spare > 0.01 ? "sell" : "house";
            bat = spare > 0.01 ? -Math.min(spare, 5 * h) : -Math.min(Math.max(0, need - pv), has);
        } else if (cap) bat = pv >= need ? Math.min(pv - need, room) : -Math.min(need - pv, has);
        const net = need + bat - pv;
        return { a, b, h, action, pv, need, bat, bought: Math.max(net, 0), sold: Math.max(-net, 0), soc0: soc, soc1: cap ? soc + bat / cap * 100 : null, min: c.min, ymd: c.ymd };
    };
}
/* Half hours from the house's own, forwards from `soc`. */
function runOn(step, from, to, soc) {
    const out = [];
    for (let a = from; a < to - 1000;) {
        const b = Math.min(to, (Math.floor(a / HALF) + 1) * HALF), s = step(a, b, soc);
        out.push(s); soc = s.soc1 == null ? soc : s.soc1; a = b;
    }
    return out;
}
const WHAT = { charge: "charging from the grid at the cheap rate", sell: "selling to the grid at the peak price", hold: "holding the battery while the grid runs the house",
               house: "running the house from the battery through the peak", self: "running the house on its own" };
/* The reasons in SigenEnergyManager's own form of words. */
const k1 = v => `${v.toFixed(1)} kWh`;
function reasonOf(run, o) {
    const into = r1((run.socEndPct - run.socStartPct) / 100 * o.battery), kept = Math.min(1, into), sale = r1((into - kept) / 2), house = r1(into - kept - sale);
    return { charge: `cheap window - buying about ${k1(into)} at 15.0p to ${Math.round(run.socEndPct)}%, of which ${k1(house)} is what the house and its commitments need, and ${k1(sale)} is for the peak window at a 10.0p margin, and ${k1(kept)} is kept back as a margin`,
             sell: `peak window - about ${k1(run.exportKwh)} is spare above what the house needs before 2am, selling at 30.0p for a 10.0p margin after losses and wear, holding ${o.keep}% back`,
             hold: "the cheap window is open and the battery already holds everything the day ahead needs, so the grid runs the house",
             house: "peak window, but the 0.3 kWh still spare is too little to be worth selling, so the battery runs the house",
             self: "outside the Flux windows - the battery runs the house, and self consumption and solar overflow are the existing manager's job, so Flux is not holding the inverter" }[run.action];
}

export function planOf(o, step, soc) {
    const list = runOn(step, o.at, o.at + DAY, soc), runs = [];
    const slots = list.map(s => ({ start: iso(s.a), end: iso(s.b), action: s.action, socStartPct: r1(s.soc0), socEndPct: r1(s.soc1), pvKwh: s.pv, houseKwh: s.need,
                                   importKwh: s.bought, exportKwh: s.sold, batteryKwh: s.bat, eventExportKwh: 0 }));
    slots.forEach(s => {
        const last = runs[runs.length - 1];
        if (last && last.action === s.action) {
            ["pvKwh", "houseKwh", "importKwh", "exportKwh"].forEach(k => { last[k] += s[k]; });
            last.end = s.end; last.socEndPct = s.socEndPct;
        } else runs.push({ action: s.action, what: WHAT[s.action], start: s.start, end: s.end, reason: "", socStartPct: s.socStartPct, socEndPct: s.socEndPct,
                           pvKwh: s.pvKwh, houseKwh: s.houseKwh, importKwh: s.importKwh, exportKwh: s.exportKwh, eventExportKwh: 0 });
    });
    // The low point is where the level turns, as SigenEnergyManager's own summary has it.
    const levels = [[slots[0].start, slots[0].socStartPct], ...slots.map(s => [s.end, s.socEndPct])];
    let turn = levels.length - 1;
    while (turn > 0 && levels[turn - 1][1] > levels[turn][1]) turn--;
    const falling = turn < levels.length - 1, low = falling && turn === 0 ? [null, levels[levels.length - 1][1]] : levels.slice(0, turn + 1).reduce((x, y) => (y[1] < x[1] ? y : x));
    const high = levels.reduce((x, y) => (y[1] > x[1] ? y : x)), sum = k => r2(slots.reduce((t, s) => t + s[k], 0));
    return { version: 1, madeAt: iso(o.at - 60000), available: true, stopped: "", pricesAssumedFrom: null, noSaleUntil: null, reservePct: o.reserve, ownReservePct: o.reserve,
             slotMinutes: 30, notInPlan: ["grid events that have not been announced yet"], sentences: ["The plan from now."], headline: "Running the house on its own.", heldBecause: "", standingAside: "",
             runs: runs.map(r => ({ ...r, reason: reasonOf(r, o), pvKwh: r2(r.pvKwh), houseKwh: r2(r.houseKwh), importKwh: r2(r.importKwh), exportKwh: r2(r.exportKwh) })), slots,
             summary: { from: slots[0].start, to: slots[slots.length - 1].end, socNowPct: slots[0].socStartPct, fullNow: slots[0].socStartPct >= 99.5,
                        lowestPct: low[1], lowestAt: low[0], minPct: Math.min(...levels.map(l => l[1])), fallingAtEnd: falling, highestPct: high[1], highestAt: high[0],
                        endPct: levels[levels.length - 1][1], pvKwh: sum("pvKwh"), houseKwh: sum("houseKwh"), importKwh: sum("importKwh"), exportKwh: sum("exportKwh"), eventExportKwh: 0 } };
}

/* What SigenEnergyManager sends where it makes no plan, which is so on every tariff but Flux. */
export const noPlan = why => ({ version: 1, available: false, slots: [], runs: [], summary: null, standingAside: "", heldBecause: "", stopped: why,
                                headline: `No plan: ${why}.`, sentences: [`There is no plan at the moment: ${why}.`] });
/* The usual day by the half hour (/api/day-patterns): the model's own, but that a Monday uses a tenth more. */
export function patternsOf(o) {
    const use = typeof o.use === "function" ? o.use : () => o.use, day = share => Array.from({ length: 48 }, (_, i) => use(Math.floor(i / 2)) * 0.5 * share);
    const kind = (key, label, weekdays, share, used) => ({ key, label, weekdays, own_pattern: used >= 6, days_used: used, min_days: 6, total_kwh: r2(day(share).reduce((t, v) => t + v, 0)),
                                                           kwh: day(share), everyday_kwh: day(1) });
    return { available: true, away: false, reason: "", window_days: 126, today_weekday: (new Date(clockOf(o.at, o.zone).ymd + "T12:00:00Z").getUTCDay() + 6) % 7,
             groups: [kind("mon", "Mondays", [0], 1.1, 18), kind("tue-fri", "Tuesdays to Fridays", [1, 2, 3, 4], 1, 70), kind("sat", "Saturdays", [5], 1, 3), kind("sun", "Sundays", [6], 0.9, 18)] };
}

/* ── what a page would have read ──────────────────────────────────────── */
export function sourceOf(options) {
    const o = { zone: "Europe/London", now: "2026-12-10 09:48", battery: 20, level: 60, reserve: 15, sun: 1, use: USE, tariff: "flux", fill: 80, keep: 45, hours: 96, days: 0, sets: 2, ...options };
    o.at = typeof o.now === "number" ? o.now : at(o.now, o.zone);
    const step = model(o), here = clockOf(o.at, o.zone), T = TARIFFS[o.tariff], midnight = at(here.ymd + " 00:00", o.zone);
    // Backwards the same model is run from a level that is guessed, then scaled so that it ends at the level now.
    const span = Math.max(o.hours, (o.days + 1) * 24) * HOUR, begin = Math.floor((o.at - span) / HALF) * HALF;
    const past = runOn(step, begin, Math.floor(o.at / HALF) * HALF, o.level);
    const spans = list => (list || []).map(d => d.map(t => at(t, o.zone))), gone = spans(o.drop), off = spans(o.off), silent = spans(o.silent);
    // Stopped for up to three hours it writes one record of all of it; while the inverter is silent, noughts, and then all of it.
    const kept = past.filter(s => s.b > o.at - o.hours * HOUR && !gone.some(([a, b]) => s.a >= a && s.a < b)).reduce((list, s) => {
        const last = list[list.length - 1], adds = ["pv", "bought", "sold", "need", "bat"], none = { pv: 0, bought: 0, sold: 0, need: 0, bat: 0 };
        const stop = off.find(([a, b]) => s.a >= a && s.a < b), hush = silent.find(([a, b]) => s.a >= a && s.a < b);
        if (last && last.stop) { adds.forEach(k => { last[k] += s[k]; }); last.b = s.b; last.soc1 = s.soc1; last.stop = !!stop; }
        else if (stop) list.push({ ...s, stop: true });
        else if (hush) list.push({ ...s, ...none, soc1: s.soc0, owes: adds.reduce((o2, k) => ({ ...o2, [k]: s[k] + ((last && last.owes) || none)[k] }), {}) });
        else if (last && last.owes) list.push({ ...s, ...adds.reduce((o2, k) => ({ ...o2, [k]: s[k] + last.owes[k] }), {}), soc0: last.soc1 });
        else list.push(s);
        return list;
    }, []);
    const slots = kept.map(s => ({
        start: labels(s.a, s.b, o.zone)[0], t: stamp(s.b, o.zone), soc_start: s.soc0 == null || !o.battery ? null : r1(s.soc0), soc_end: s.soc1 == null ? null : r1(s.soc1),
        pv_kwh: r2(s.pv), import_kwh: r2(s.bought), export_kwh: r2(s.sold), home_kwh: r2(s.need), action: "self_consumption", charge_kwh: r2(Math.max(s.bat, 0)), discharge_kwh: r2(Math.max(-s.bat, 0)) })).sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));      // by the text, as its own list is
    const level = o.battery ? o.levelNow == null ? past[past.length - 1].soc1 : o.levelNow : null, cur = step(o.at, o.at + 60000, level == null ? 0 : level), per = 60000 / HOUR;
    const w = v => Math.round(v / per * 1000), today = past.filter(s => s.a >= midnight - 1000), sum = (l, k) => r2(l.reduce((t, s) => t + (k === "in" ? Math.max(s.bat, 0) : k === "out" ? Math.max(-s.bat, 0) : s[k]), 0));
    const buys = m => (T.flat != null ? T.flat : priceAt(T.import_side, m)), sells = m => (T.sells != null ? T.sells : priceAt(T.export_side, m)) || 0;
    const money = l => {
        const cost = l.reduce((t, s) => t + s.bought * (buys(s.min) || 0), 0) / 100, got = l.reduce((t, s) => t + s.sold * sells(s.min), 0) / 100, without = l.reduce((t, s) => t + s.need * (buys(s.min) || 0), 0) / 100;
        const grew = o.battery && l.length ? r2(((l === today ? level : l[l.length - 1].soc1) - l[0].soc0) / 100 * o.battery) : 0, bought = l.reduce((t, s) => t + s.bought, 0), sold = l.reduce((t, s) => t + s.sold, 0);
        return { import_rate_p: bought ? r2(cost / bought * 100) : null, export_rate_p: sold ? r2(got / sold * 100) : null, grid_only_rate_p: 25, import_cost_gbp: r2(cost), export_revenue_gbp: r2(got), no_solar_cost_gbp: r2(without),
                 net_today_gbp: r2(got - cost), benefit_without_battery_gbp: r2(without + got - cost), solar_benefit_gbp: r2(without + got - cost + grew * 0.16), battery_change_kwh: grew, battery_change_gbp: r2(grew * 0.16), battery_change_rate_p: 16 };
    };
    const hours = Object.fromEntries(Array.from({ length: 24 }, (_, h) => [String(h).padStart(2, "0") + ":00", sunOf(o)(h, at(here.ymd + ` ${String(h).padStart(2, "0")}:00`, o.zone))])), tomorrow = Object.values(hours).reduce((t, v) => t + v, 0);
    const left = Object.keys(hours).reduce((t, k) => { const h = Number(k.slice(0, 2)); return t + hours[k] * Math.max(0, Math.min(1, (h * 60 + 60 - here.min) / 60)); }, 0), made = sum(today, "pv");
    const flux = { charge: "charge", sell: "export", hold: "hold", house: "supply_house" }[cur.action] || "", kwp = o.sun ? 5 : 0, sale = T.sells != null || !!T.export_side;
    // Without a plan the manager goes by its own sum, which leaves out any charge and so never says that the battery does not last (plugin_dashboard.py, _dawn_outlook).
    const ahead = o.battery ? planOf(o, step, level) : null, planned = o.tariff === "flux", plan = o.plan === false || !ahead ? null : planned ? ahead : noPlan("the Flux strategy is switched off"), rise = [here.ymd, nextDay(here.ymd)].map(d => at(d + " 08:15", o.zone)).find(t => t > o.at);
    const night = plan ? ahead.slots.filter(s => Date.parse(s.start) < rise) : [], atRise = night[night.length - 1], way = night.map(s => s.socEndPct);     // forward_plan.at_sunrise
    const src = {
        status: {
            timestamp: here.hms, snapshot_age_s: 5,
            battery: o.battery ? { soc_pct: r1(level), power_w: w(cur.bat), capacity_kwh: o.battery, rated_capacity_kwh: o.battery + 1, temp_c: 18, temp_max_c: 19, temp_min_c: 17, cell_v: 3.3, soh_pct: 99, pack_count: 2,
                                   pack_balance: { spread_c: 2, middle_c: 18, hot_gap_c: 1, cold_gap_c: 1, verdict: "even", packs: 2 } } : {},
            grid_quality: { frequency_hz: 50, voltage_v: 240, current_a: 3, statutory_max_v: 253, statutory_min_v: 216.2 },
            inverter_health: { pcs_temp_c: 35, insulation_mohm: 1.5, alarm: "clear", alarm_names: [] },
            solar: o.sun ? { power_w: w(cur.pv), today_kwh: r1(tomorrow), tomorrow_kwh: r1(tomorrow), bias_factor: 0.95, remaining_kwh: r2(left), tomorrow_surplus_kwh: 0, tomorrow_revenue_gbp: 0, export_rate_p: sale ? sells(here.min) : null,
                             actual_today_kwh: made, peak_w: 1200, peak_time: "12:10", lifetime_kwh: 5000, total_kwp: kwp,
                             strings: Array.from({ length: o.sets }, (_, i) => ({ n: i + 1, label: ["Front", "Back", "Side"][i], v: 200, a: 1, w: Math.round(w(cur.pv) / o.sets), kwp: kwp / o.sets })) } : { power_w: 0, strings: [], total_kwp: 0, export_rate_p: null },
            grid: { power_w: w(cur.bought - cur.sold), status: "On-grid" }, home: { load_w: w(cur.need) },
            decision: { action: "self_consumption", reason: "enough until morning", dawn_at: iso(rise), soc_at_dawn_basis: atRise ? planned ? "plan" : "no-charge" : null, soc_at_dawn_pct: atRise ? atRise.socEndPct : null,
                        soc_at_dawn_kwh: atRise ? r1(atRise.socEndPct / 100 * o.battery) : null, soc_at_dawn_after_charge: atRise ? night.some(s => s.action === "charge" && s.batteryKwh > 0.05) : null, dawn_viable: !atRise ? null : planned ? Math.min(level, ...way) > o.reserve : atRise.socEndPct > o.reserve ? true : null },
            flux: { owns: !!flux, mode: flux, status: "", standing_aside: "" },
            tariff: { name: T.name, product_code: T.product_code, today_p: T.flat != null ? T.flat : buys(here.min), tomorrow_p: T.tomorrow || null,
                      import_side: T.import_side && { ...T.import_side, now_p: buys(here.min) }, export_side: T.export_side && { ...T.export_side, now_p: sells(here.min) } },
            today_summary: { pv_kwh: made, import_kwh: sum(today, "bought"), export_kwh: sum(today, "sold"), home_kwh: sum(today, "need"), peak_soc: 90, min_soc: 20, self_suff: 0,
                             battery_charge_kwh: sum(today, "in"), battery_discharge_kwh: sum(today, "out"), balance_kwh: 0, partial: false },
            vpp: { state: "idle", active: false, event_str: "", next_event: null, api_status: "OK" }, storm: { level: "none", export_suppressed: false },
            power_cut: { events: [], ongoing: false, lockout_active: false, export_suppressed: false, lockout_soc_floor: 85 },
            forecast_accuracy: { days: 7, mape_pct: 20, over_count: 4, under_count: 3 },
            economics: { today: money(today), whole_house: { today: { electric_standing_gbp: 0.6 }, yesterday: { import_kwh: 20, export_kwh: 5 } } },
            flags: { modbus_connected: true },
            octopus_sessions: { windows: [], upcoming: (o.free || []).map((t, i) => ({ id: 50 + i, start: iso(at(t, o.zone)), end: iso(at(t, o.zone) + HOUR), points: 0, direction: "WEEKEND_HAPPY_HOUR", joined: true, capacity: "AVAILABLE" })),
                                history: [], token_balance: null, points_balance: null, free_hour_credits: [] },
            hourly_forecast: hours,
        },
        statusAtMs: o.at - 5000, readAtMs: o.at - 5000, plan, slots, slotHours: o.asked || o.hours, days: [], devices: [], available: true, patterns: patternsOf(o),
        forecast: { sunrise: at(here.ymd + " 08:15", o.zone) / 1000, sunset: at(here.ymd + " 15:50", o.zone) / 1000, _writeTs: o.at / 1000 },
    };
    const byDay = new Map();
    past.forEach(s => { if (!byDay.has(s.ymd)) byDay.set(s.ymd, []); byDay.get(s.ymd).push(s); });
    src.days = [...byDay].filter(([d, l]) => d < here.ymd && l.length > 40).slice(-o.days || 9999).map(([date, l]) => ({ date, pv_kwh: sum(l, "pv"), home_kwh: sum(l, "need"), grid_import_kwh: sum(l, "bought"), grid_export_kwh: sum(l, "sold"),
        battery_charge_kwh: sum(l, "in"), battery_discharge_kwh: sum(l, "out"), energy_unknown: [] }));
    src.first = src.days.length ? src.days[0].date : null; src.partly = [];
    src.device = { id: 900, name: "Inverter", enabled: true, errorState: "", deviceTypeId: "inverter", onState: true, lastChanged: stamp(o.at - 20000, o.zone).replace("T", " "), states: { ...(o.battery ? { batterySoc: r1(level), batteryPowerWatts: w(cur.bat) } : {}),
                   ...(o.sun ? { pvPowerWatts: w(cur.pv) } : {}), homePowerWatts: w(cur.need), gridPowerWatts: w(cur.bought - cur.sold) } };
    src.devices = [src.device];
    if (o.edit) o.edit(src, o);
    if (src.status && src.status.money_today === undefined) src.status.money_today = moneyToday(src.status, here.ymd);     // the plugin's own block
    return { src, now: o.at, o };
}

/* The pages' own code, as a page loads it. `zone` is the house's; the computer's is the one the test runs in. */
const scripts = new Map();
export function load(now, zone = "Europe/London", config = {}, files = FILES) {
    const ctx = { INDIGO_CONFIG: { serverTz: zone, sigenDeviceId: 900, contactSilent: { hours: 24 }, ...config }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${now};`, ctx);
    for (const f of files) {
        if (!scripts.has(f)) scripts.set(f, new vm.Script(fs.readFileSync(path.join(PAGES, f), "utf8"), { filename: f }));
        scripts.get(f).runInContext(ctx);
    }
    return ctx;
}
export function house(options = {}) {
    const { src, now, o } = sourceOf(options), ctx = load(now, o.zone, o.config);
    return { src, now, o, ctx, E: ctx.EnergyView };
}
