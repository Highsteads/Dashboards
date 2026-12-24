// Filename:    test_energy_view_sweep.mjs
// Description: Every word and sum of the Energy pages (energy-view.js), over
//              many houses, moments and faults: no figure is lost ("NaN",
//              "null"), every sentence is a whole one, nothing is counted
//              wrongly ("1 hours"), and the parts of a sum make the sum.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { checkOk, done } from "./lib/check.mjs";
import { house, HOUR, DAY } from "./lib/energy-house.mjs";

const iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

/* ── what a page would show, all of it ────────────────────────────────── */
function everything({ E, src, now }) {
    const out = {};
    for (const k of ["tariff", "head", "notices", "backup", "power", "coming", "money", "own", "source", "dawn", "planState", "steps", "planTotals",
                     "charge", "level", "battery", "solar", "against", "weeks", "sync", "charger", "doors"]) out[k] = E[k](src, now);
    for (const h of [24, 48, 168, 720]) out["history" + h] = E.history(src, now, h);
    for (const k of ["", "mon", "sat"]) out["usual" + k] = E.usual(src, now, k);
    return out;
}
/* Fields that hold whole sentences. The rest are names, figures and short words. */
const SENTENCES = /^(say|line|old|note|notes|gaps|balance|own|also|how|partial|why|whys|trade|battery|small|events|backup|moved|accuracy|made|most|score|air|miles|likely|spare|over|text)$/;
const NOT = [/^doors\./, /^power\.marks/, /^power\.flows/, /^coming\.\d+\.(?!say)/, /^steps\.\d+\.say$/, /^battery\.(health|inverter|mains|technical)\.\d+\.text/, /^battery\.cuts/, /^solar\.(since|sets)\..*(text|each)$/,
             /^solar\.since\.text/, /^source\.parts/, /^history\d+\.(from|to)\./, /^charge\.rows/, /^tariff\.(now|next|parts|sell)/, /^charger/, /^sync\.rows/, /^weeks\.rows/, /^money\.(line|why|held|figure|title|now|sun)/,
             /^battery\.(health|inverter|mains)\.\d+\.(say)/, /^level\.(low|high|reserve|bands)/, /^dawn\.(when|value|short)/];
const BAD = [[/NaN|undefined|\bnull\b|Infinity|\[object/, "a figure is lost"], [/ {2}|\s[.,;:](?!\d)|\.\.|,,|,\.|:\./, "stops or spaces"], [/[<>]/, "a mark of HTML"],
             [/(^|[\s(])-\d/, "a hyphen for a minus"], [/\u22120(\.0+)?(?![.\d])/, "minus nothing"], [/(?<![\d.,])1 (hours|days|minutes|places|sets|years|months|more hours)\b/, "one of many"],
             [/(?<![:\d])(?:0|1[3-9]|2\d)(?::\d\d)?[ap]m|:00[ap]m|(?<![:\d])12[ap]m/, "a time nobody says"], [/\b(\w+) \1\b(?! \d)/, "a word twice"], [/today today|, and and| at at /, "words twice"]];
function look(where, v, bad, path = "") {
    if (v == null || typeof v === "boolean" || typeof v === "function") return;
    if (typeof v === "number") { if (!Number.isFinite(v)) bad.push([where, path, "not a number: " + v]); return; }
    if (typeof v === "string") {
        for (const [re, why] of BAD) if (re.test(v)) bad.push([where, path, why + ": " + v]);
        const key = path.split(".").filter(k => !/^\d+$/.test(k)).pop();
        if (v && SENTENCES.test(key) && !NOT.some(re => re.test(path))) {
            if (!/[.!?]$/.test(v)) bad.push([where, path, "no full stop: " + v]);
            if (!/^[A-Z\d\u00a3\u201c]/.test(v)) bad.push([where, path, "no capital: " + v]);
            if (/[.!?] [a-z]/.test(v)) bad.push([where, path, "a small letter after a stop: " + v]);
        }
        return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => look(where, x, bad, path + "." + i)); return; }
    for (const k of Object.keys(v)) look(where, v[k], bad, path ? path + "." + k : k);
}
/* A sum is the sum of what is shown under it, and what is told of one thing in two places is told alike. */
function adds(where, all, bad) {
    const off = (name, parts, whole, slack = 0.051) => { const s = parts.reduce((t, x) => t + x, 0); if (Math.abs(s - whole) > slack) bad.push([where, name, `${parts.join(" + ")} is not ${whole}`]); };
    const c = all.charge;
    if (c && c.rows.length) {
        const row = k => c.rows.filter(r => r.key === k).map(r => Number(r.text.replace("\u2212", "-").replace(" kWh", ""))), into = row("into")[0], bought = row("bought")[0];
        const named = c.rows.slice(0, c.rows.findIndex(r => r.key === "into")).map(r => Number(r.text.replace("\u2212", "-").replace(" kWh", "")));
        if (named.length) off("charge", named, into, 0.001);
        if (bought != null) off("charge bought", [into, ...row("meanwhile")], bought, 0.001);
    }
    if (all.source && all.source.parts.length) off("source", all.source.parts.map(p => p.kwh), Number(all.source.usedText.replace(" kWh", "")), 0.001);
    // The house's own sun is what came straight from it and a part of what the battery gave, so it is never less than the one nor more than the two.
    if (all.source && all.source.parts.length && all.own) {
        const part = k => (all.source.parts.find(p => p.key === k) || { kwh: 0 }).kwh, own = v => v / 100 * all.source.used;
        if (own(all.own.low) < part("sun") - 0.051) bad.push([where, "own", `${all.own.say} is less than the ${part("sun")} of ${all.source.used} straight from the sun`]);
        if (own(all.own.high) > part("sun") + part("battery") + 0.101) bad.push([where, "own", `${all.own.say} is more than the ${part("sun")} and ${part("battery")} of ${all.source.used}`]);
    }
    for (const h of [24, 48, 168, 720]) {
        const x = all["history" + h];
        if (x && x.state === "ok") { off("history" + h + " from", x.from.map(p => p.kwh), x.total, 0.001); off("history" + h + " to", x.to.map(p => p.kwh), x.total, 0.001); }
    }
}

/* ── houses, moments and faults ───────────────────────────────────────── */
const HOUSES = {
    usual: {}, "no battery": { battery: 0 }, "no panels": { sun: 0 }, neither: { battery: 0, sun: 0 }, "small battery": { battery: 5 }, "large battery": { battery: 40, use: 2 },
    go: { tariff: "go" }, agile: { tariff: "agile" }, tracker: { tariff: "tracker" }, flexible: { tariff: "flexible" }, "no tariff": { tariff: "none" }, "no plan": { plan: false },
    "free hours": { free: ["2026-12-10 08:00", "2026-12-10 13:00", "2026-12-11 08:00"] }, "a stop, a gap and a silent inverter": { off: [["2026-12-09 20:00", "2026-12-09 22:00"]], drop: [["2026-12-10 06:00", "2026-12-10 07:30"]], silent: [["2026-12-10 09:00", "2026-12-10 11:00"]] },
    "much sun": { sun: 12 }, "hardly any sun": { sun: 0.01 }, "uses a lot": { use: 4 },
};
const MOMENTS = ["2026-12-10 00:00", "2026-12-10 00:05", "2026-12-10 02:00", "2026-12-10 03:00", "2026-12-10 05:10", "2026-12-10 08:15", "2026-12-10 12:00", "2026-12-10 12:40", "2026-12-10 15:55",
                 "2026-12-10 16:05", "2026-12-10 17:00", "2026-12-10 19:05", "2026-12-10 23:59", "2027-01-01 00:20", "2027-01-01 13:00", "2027-03-27 23:30", "2027-03-28 00:40", "2027-03-28 02:10",
                 "2027-03-28 20:00", "2027-10-30 23:30", "2027-10-31 01:20", "2027-10-31 03:00", "2027-10-31 18:00"];
const set = o => s => { for (const [k, v] of Object.entries(o)) Object.assign(s.status[k], v); };
const FAULTS = {
    "status three minutes old": s => { s.statusAtMs -= 3 * 60000; }, "manager stopped an hour ago": s => { s.statusAtMs -= HOUR; s.statusErr = s.planErr = { status: 502, message: "" }; },
    "status from yesterday": s => { s.statusAtMs -= DAY; s.device.lastChanged = "2026-12-01 10:00:00"; }, "device silent": s => { s.readAtMs -= 3 * HOUR; s.statusAtMs -= 3 * HOUR; },
    "nothing yet": s => { Object.assign(s, { status: null, statusAtMs: 0, plan: null, slots: null, days: null, device: null, devices: [], forecast: null }); },
    "all refused": s => { const e = { status: 503, body: { reason: "sigen_pending", pending: true } }; Object.assign(s, { status: null, statusAtMs: 0, plan: null, slots: null, days: null, device: null, devices: [], statusErr: e, planErr: e, slotsErr: e, daysErr: e }); },
    "no manager": s => { Object.assign(s, { status: null, statusAtMs: 0, plan: null, slots: null, days: null, available: false }); }, guest: s => { Object.assign(s, { status: null, statusAtMs: 0, plan: null, slots: null, days: null, guest: true }); },
    "inverter silent": set({ flags: { modbus_connected: false } }), "mains off": set({ power_cut: { ongoing: true, events: ["2026-12-10 00:31 UTC \u2014 grid LOST"] } }),
    "after a cut": (s, o) => { set({ power_cut: { lockout_active: true, export_suppressed: true, lockout_soc_floor: 50, events: ["2026-12-09 12:31 UTC \u2014 grid LOST", "2026-12-09 12:44 UTC \u2014 grid RESTORED (duration 780 s)"] } })(s); if (s.plan) s.plan.noSaleUntil = iso(o.at + 3 * HOUR); },
    storm: set({ storm: { level: "amber", export_suppressed: true } }), "a storm that the plan knows of": s => { set({ storm: { level: "amber" } })(s); if (s.plan) s.plan.standingAside = "a storm warning (amber)"; },
    paused: s => { if (s.plan) s.plan.standingAside = "the manager is paused"; }, "the mains just back": s => { if (s.plan) s.plan.standingAside = "the grid is down and the house is running on the battery"; }, "grid event on": (s, o) => set({ vpp: { state: "active", active: true, event_str: "17:00-18:00", next_event: { start_utc: iso(o.at - HOUR / 2), end_utc: iso(o.at + HOUR) } } })(s),
    "grid event coming": (s, o) => set({ vpp: { state: "announced", event_str: "17:00-18:00", next_event: { start_utc: iso(o.at + 2 * HOUR), end_utc: iso(o.at + 3 * HOUR) } } })(s), "grid event feed failing": set({ vpp: { api_status: "ERROR" } }),
    "Saving Session not joined": (s, o) => { s.status.octopus_sessions.upcoming = [{ id: 7, start: iso(o.at + 3 * HOUR), end: iso(o.at + 4 * HOUR), points: 72, direction: "TURN_DOWN", joined: false, capacity: "AVAILABLE" }]; },
    "Saving Session on": (s, o) => { s.status.octopus_sessions.upcoming = [{ id: 7, start: iso(o.at - HOUR / 2), end: iso(o.at + HOUR / 2), points: 72, direction: "TURN_DOWN", joined: true }]; s.status.decision.action = "saving_session"; },
    "credit owed": s => { s.status.octopus_sessions.free_hour_credits = [{ date: "2026-12-06", state: "late", owed_p: 62 }]; s.status.octopus_sessions.token_balance = 1; },
    "plan 20 minutes old": (s, o) => { if (s.plan) s.plan.madeAt = iso(o.at - 20 * 60000); }, "plan two hours old": (s, o) => { if (s.plan) s.plan.madeAt = iso(o.at - 2 * HOUR); },
    "plan held": (s, o) => { if (s.plan) Object.assign(s.plan, { heldBecause: "the prices could not be read", madeAt: iso(o.at - 25 * 60000) }); }, "plan stopped": s => { s.plan = { available: false, stopped: "it has no prices for tomorrow", slots: [] }; },
    "an older manager": s => { ["soc_at_dawn_basis", "soc_at_dawn_pct", "soc_at_dawn_after_charge", "dawn_at", "dawn_viable"].forEach(k => delete s.status.decision[k]); ["vpp", "storm", "octopus_sessions", "grid_quality", "inverter_health", "forecast_accuracy", "flux"].forEach(k => delete s.status[k]); delete s.status.economics.whole_house; s.plan = null; s.planErr = { status: 404 }; },
    "every figure missing": s => { const none = o => { for (const k in o) if (typeof o[k] === "number") o[k] = null; else if (o[k] && typeof o[k] === "object") none(o[k]); }; none(s.status); none(s.device.states); (s.slots || []).forEach(none); s.days.forEach(none); if (s.plan) none(s.plan); },
    "blocks missing": s => { s.status = { battery: s.status.battery }; }, "empty status": s => { s.status = {}; s.plan = {}; s.slots = []; s.days = []; },
    "spare tomorrow, and a count that began late": s => { Object.assign(s.status.solar || {}, { tomorrow_surplus_kwh: 3.2, tomorrow_revenue_gbp: 0.42 }); s.status.today_summary.partial = true; },
    "a Savings report, and the inverter against Octopus": s => { s.savings = { periods: { "1m": { selfSufficiencyPct: 27.4 } } }; const row = (date, a, b, p, status) => ({ date, sigen_kwh: a, octopus_kwh: b, diff_kwh: b == null ? null : a - b, diff_pct: p, status });
        s.sync = { available: true, reason: "", rows: [row("2026-12-01", 9.28, 8.25, 11.1, "drift"), row("2026-12-02", 7.28, 7.25, 0.4, "ok"), row("2026-12-03", 4.07, null, null, "unsettled"), row("2026-12-04", 2, 4.4, -54.5, "partial")],
                   summary: { days_compared: 2, days_unsettled: 1, days_partial: 1, avg_diff_pct: 5.8, worst: { date: "2026-12-01", diff_pct: 11.1 } } }; },
    "a day in part": s => { if (s.days.length) { s.partly = [{ date: s.days[s.days.length - 1].date, unread: [] }]; s.days[0].home_kwh = null; } }, "first forecast": (s, o) => { const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: o.zone }).format(o.at); s.status.first_forecast = { date: ymd, seen: "00:45", kwh: 4, hours: { "09:00": 0.2, "10:00": 0.6, "11:00": 1, "12:00": 1.2, "13:00": 0.8, "14:00": 0.2 }, late: false }; },
};
let bad = [], n = 0;
const run = (name, options) => {
    let h, all;
    try { h = house(options); all = everything(h); } catch (e) { bad.push([name, "", "it threw: " + String(e.stack).split("\n").slice(0, 3).join(" ")]); return null; }
    n++;
    look(name, all, bad); adds(name, all, bad);
    return all;
};
// Every house at every other moment, turn about, and every fault in the usual house through a day and in three others by day and by night.
Object.entries(HOUSES).forEach(([h, o], i) => MOMENTS.forEach((now, j) => { if (h === "usual" || (i + j) % 2) run(`${h}, ${now}`, { ...o, now, days: 40, hours: 96 }); }));
for (const [f, edit] of Object.entries(FAULTS)) for (const h of ["usual", "no battery", "no panels", "agile"]) for (const now of ["2026-12-10 00:05", "2026-12-10 03:00", "2026-12-10 12:40", "2026-12-10 17:00", "2026-12-10 23:10"])
    if (h === "usual" || /12:40|23:10/.test(now)) run(`${f}, ${h}, ${now}`, { ...HOUSES[h], now, days: 40, edit });
const kinds = new Map();
bad.forEach(([where, path, why]) => { const k = path.replace(/\.\d+/g, "") + " " + why.replace(/\d+/g, "#").slice(0, 60); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push([where, path, why]); });
[...kinds.values()].slice(0, 40).forEach(l => console.log(`  ${l.length} x  [${l[0][0]}] ${l[0][1]}: ${l[0][2].slice(0, 260)}`));
checkOk(!bad.length, `${n} houses, moments and faults: every sentence is whole and every sum adds up`, bad.length ? bad.length + " faults of " + kinds.size + " kinds" : "");

/* ── the sentence at the top, against the meters ──────────────────────── */
// Read back from its words, by nothing but the four powers and the plan's own half hours.
const untrue = [], heard = new Set(), NAMED = 200;                          // the least, in watts, that is named beside the main thing
let asked = 0;
const share = (part, whole) => (whole > 0 ? part / whole : 0);
for (const [now, o] of [["2026-12-10 03:00"], ["2026-12-10 08:40"], ["2026-12-10 09:48"], ["2026-12-10 12:40"], ["2026-12-10 13:20", { levelNow: 100 }], ["2026-12-10 17:00"], ["2026-12-10 22:00"], ["2026-12-10 22:00", { levelNow: 15 }],
                        ["2026-12-10 12:40", { plan: false }], ["2026-12-10 12:40", { tariff: "agile" }], ["2026-12-10 11:00", { battery: 0 }], ["2026-12-10 23:00", { use: 0.15 }]]) {
    const h = house({ now, ...o });
    for (const sun of [0, 60, 300, 700, 2500]) for (const home of [0, 80, 400, 900, 6000]) for (const bat of h.o.battery ? [-5000, -800, -300, -150, -90, 0, 90, 300, 3000] : [0]) {
        const grid = home + bat - sun, from = { sun: Math.min(sun, home) };
        from.battery = Math.min(Math.max(-bat, 0), home - from.sun); from.grid = home - from.sun - from.battery;
        Object.assign(h.src.device.states, { pvPowerWatts: sun, homePowerWatts: home, gridPowerWatts: grid }, h.o.battery ? { batteryPowerWatts: bat } : {});
        const say = h.E.head(h.src, h.now).say, first = say.split(/ until |, then |\.$/)[0], no = why => untrue.push(`${now} ${JSON.stringify(o || {})} sun ${sun} house ${home} battery ${bat} grid ${grid}: ${why}: ${say}`);
        asked++; heard.add(first.replace(/[\d.]+ k?W/, "# W"));
        const runs = /running/.test(first) && (/on the grid$/.test(first) ? ["grid"] : ["sun", "battery", "grid"].filter(n => new RegExp("the " + n + "\\b(?!, and)(?=[^.]* running the house)", "i").test(first.replace(/^The battery is (full|down[^,]*), (and|so) /, ""))));
        if (runs) {
            const most = Object.keys(from).sort((a, b) => from[b] - from[a])[0];
            if (!runs.length) no("nobody runs it");
            if (!runs.includes(most)) no("the most comes from the " + most);
            for (const n of runs) if (share(from[n], home) < 0.1) no("the " + n + " gives none of it");
            for (const n of runs) if (n !== most && from[n] < NAMED) no("the " + n + " gives too little to be named");
            if (!runs.includes("battery") && share(from.battery, home) >= 0.1 && from.battery >= NAMED) no("the battery gives a part");
            if (!runs.includes("grid") && share(from.grid, home) >= 0.1 && from.grid >= NAMED && !/selling|filling/.test(first)) no("the grid gives a part");
        }
        if (/filling the battery/.test(first) !== (bat > 100 && grid <= bat / 2) && !/charging/.test(first)) no("the sun and the battery");
        if (/charging/.test(first) && !(bat > 100 && grid > 0)) no("it does not charge");
        if (/selling/.test(first) ? !(grid <= -NAMED && -bat - from.battery >= NAMED) : grid <= -NAMED && -bat - from.battery >= NAMED) no("the sale");
        if (/what is over is sold/.test(first) && !(grid <= -NAMED)) no("nothing is sold");
        if (/at rest/.test(first) && Math.abs(bat) > 100) no("it does not rest");
        if (/no power/.test(first) && home > 0) no("the house uses power");
        if (/down to its reserve/.test(first) && !(h.o.levelNow === 15)) no("it is not at its reserve");
        // "Until": what runs the house now still runs it, by the plan, through every half hour to then.
        const end = / until (about )?([\d:]+)(am|pm)/.exec(say);
        if (runs && end && h.src.plan) {
            const clock = (Number(end[2].split(":")[0]) % 12 + (end[3] === "pm" ? 12 : 0)) * 60 + Number(end[2].split(":")[1] || 0), min = ms => { const p = new Date(ms); return p.getUTCHours() * 60 + p.getUTCMinutes(); };
            const list = h.src.plan.slots.filter(s => Date.parse(s.end) > h.now), stop = list.findIndex(s => min(Date.parse(s.end)) === clock), part = list.slice(0, stop + 1), sum = k => part.reduce((t, s) => t + s[k], 0);
            if (stop < 0) no("no half hour of the plan ends then");
            else if (runs.includes("sun") && sum("pvKwh") < sum("houseKwh") * 0.45) no("the sun goes before that");
            else if (runs.join() === "battery" && -sum("batteryKwh") < sum("houseKwh") * 0.1) no("the battery stops before that");
            else if (runs.join() === "grid" && sum("importKwh") < sum("houseKwh") * 0.45) no("the grid stops before that");
        }
    }
}
untrue.slice(0, 12).forEach(x => console.log("  " + x.slice(0, 300)));
checkOk(!untrue.length, `the sentence is true by the meters, whatever was planned: ${asked} readings, ${heard.size} different sentences`, untrue.length + " are not");
checkOk(heard.size > 14, "and there is more than one of them", [...heard].join(" | "));

done("energy-view.js, many houses");
