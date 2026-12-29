// Filename:    tools/guide_house/replies.mjs
// Description: What the made-up house answers, message by message, in the
//              plugin's own shapes. Nothing is made up twice: devices, the
//              day, the nights, the diary, the charts and the recordings all
//              come from the same habits (house.mjs), and the energy and the
//              money from one model (energy.mjs).
//                world(now).answer(name, body)   a reply, or undefined for a
//                                                message that nobody knows
//                COMMANDS                        what is never answered at all
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import { house as plugHouse } from "../../tests/lib/plugs.mjs";
import { ZONE, addDays, chance, energy, sunKw, ymdOf } from "./energy.mjs";
import * as H from "./house.mjs";

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

/* Whatever switches, saves or sends. The tool refuses these, and says so. */
export const COMMANDS = new Set(["saveAlertRules", "sendTestAlert", "automationControl", "saveNightCheck", "evoHomeAction", "levoitControl", "pulseRelay", "chargerMode", "chargerBoost", "applyColour", "tripDelete", "saveDashboardsConfig", "burnSetupToken", "laundryDeadline", "verifyPin"]);

export function world(now) {
    const E = energy(now), today = ymdOf(now), S = Math.floor(now / 1000), midnight = ymd => H.atMinute(ymd, 0);
    // The sun and the battery at any moment, off the same half hours.
    const slots = E.slotsAll.map(s => ({ at: H.atMinute(s.t.slice(0, 10), Number(s.t.slice(11, 13)) * 60 + Number(s.t.slice(14, 16))), soc: s.soc_end }));
    const socAt = ms => { const i = slots.findIndex(s => s.at >= ms), b = slots[i] || slots.at(-1), a = slots[Math.max(0, (i < 0 ? slots.length : i) - 1)]; return b.at === a.at ? b.soc : r1(a.soc + (b.soc - a.soc) * Math.max(0, Math.min(1, (ms - a.at) / (b.at - a.at)))); };
    const inHour = a => sunKw(Math.floor(H.minuteOf(a) / 60), a), sunAt = ms => { const m = ms - HOUR / 2, a = Math.floor(m / HOUR) * HOUR, f = (m - a) / HOUR; return Math.round(1000 * (inHour(a + 1) * (1 - f) + inHour(a + HOUR + 1) * f)); };
    const st = E.src.status, live = { pv: st.solar.power_w, device: { ...E.src.device, pluginId: H.PLUGINS.power[0], class: "indigo.Device", lastChanged: H.stamp(now - 5000), lastSuccessfulComm: H.stamp(now - 5000), errorState: "", enabled: true } };
    const listAt = ms => H.devices(ms, { pv: sunAt(ms), device: { ...live.device, states: { ...live.device.states, batterySoc: socAt(ms), pvPowerWatts: sunAt(ms) } } });
    const list = H.devices(now, live), by = Object.fromEntries(list.map(d => [d.id, d])), named = id => by[id].name;

    /* ── history ─────────────────────────────────────────────────────────── */
    const TEXT = /\.ui$|epoch$|data$|json$|lastseen|lastupdate|status|mode|state$|unit$/i;
    const valueOf = (d, state) => { const k = Object.keys(d.states).find(x => x.toLowerCase() === state.toLowerCase()), v = k === undefined ? undefined : d.states[k]; return typeof v === "boolean" ? Number(v) : v === "" || v === undefined || v === null ? null : Number.isFinite(Number(v)) ? Number(v) : null; };
    const SWITCH = new Set(["onoffstate", "contact", "occupancy", "hvacheaterison"]);
    function series({ deviceId, state, hours = 24, maxPoints = 240, offsetHours = 0 }) {
        const d = by[deviceId], end = S - offsetHours * 3600, start = end - hours * 3600, name = String(state || "").toLowerCase();
        if (!d || valueOf(d, name) === null) return { ok: false, error: "no such state" };
        const base = { ok: true, now: end, hours, offsetHours, held: name === "setpointheat" };
        if (SWITCH.has(name)) {
            const flips = H.spans(deviceId, start * 1000, end * 1000), at = (ms, v) => { const t = Math.round(ms / 1000), on = name === "contact" ? 1 - v : v; return { t, avg: on, min: on, max: on, on, last: on, lastT: t, n: 1 }; };
            const points = flips.flatMap(([a, b]) => [...(a > start * 1000 ? [at(a, 1)] : []), ...(b < end * 1000 ? [at(b, 0)] : [])]), first = flips[0] && flips[0][0] <= start * 1000 ? 1 : 0;
            return { ...base, type: "bool", bucketSeconds: Math.max(60, hours * 15), before: { t: start - 900, v: name === "contact" ? 1 - first : d.id >= 501 && d.id < 540 ? 1 : first }, points: d.id >= 501 && d.id < 540 ? [at(start * 1000 + 60000, 1)] : points,
                onoff: { times: flips.filter(f => f[0] > start * 1000).length, onSeconds: Math.round(flips.reduce((t, f) => t + Math.min(f[1], end * 1000) - Math.max(f[0], start * 1000), 0) / 1000), knownSeconds: hours * 3600, spanSeconds: hours * 3600 } };
        }
        const n = Math.min(maxPoints, 288, Math.round(hours * 12)), step = hours * 3600 / n, points = [];
        for (let i = 0; i < n; i++) { const t = start + i * step, v = [0.15, 0.85].map(f => valueOf(listAt((t + step * f) * 1000).find(x => x.id === deviceId), name)); points.push({ t: Math.round(t), avg: r2((v[0] + v[1]) / 2), min: Math.min(...v), max: Math.max(...v), last: v[1], lastT: Math.round(t + step * 0.85), n: 2 }); }
        const last = points.at(-1), nowIs = offsetHours ? last.last : valueOf(d, name);
        Object.assign(last, { last: nowIs, max: Math.max(last.max, nowIs), min: Math.min(last.min, nowIs) });
        return { ...base, type: "float", bucketSeconds: Math.round(step), before: { t: start - 600, v: points[0].avg }, points };
    }
    function states(id) {
        const d = by[id], types = {};
        if (d) for (const [k, v] of Object.entries(d.states)) if (!TEXT.test(k) || k === "onOffState") if (typeof v === "boolean") types[k.toLowerCase()] = "bool"; else if (v !== "" && Number.isFinite(Number(v))) types[k.toLowerCase()] = "float";
        return { ok: true, states: Object.keys(types), types };
    }
    function heating({ deviceId = 401, hours = 24 }) {
        const start = S - hours * 3600, room = named(deviceId).replace(/ Radiator$/, ""), seen = [], temp = [], set = [];
        for (let t = start - 600; t <= S; t += 900) { seen.push({ t, v: t }); temp.push({ t, v: H.valve(room, t * 1000) }); const v = H.setTo(deviceId, t * 1000); if (!set.length || set.at(-1).v !== v) set.push({ t, v }); }
        const hot = H.spans(deviceId, start * 1000, now).flatMap(([a, b]) => [{ t: Math.round(a / 1000), v: 1 }, ...(b < now ? [{ t: Math.round(b / 1000), v: 0 }] : [])]);
        return { ok: true, deviceId, start, end: S, gapSeconds: 10800, truncated: false, series: { temperatureinput1: temp, temperatureseenepoch: seen, setpointheat: set, hvacheaterison: [{ t: start - 600, v: 0 }, ...hot.filter(h => h.t > start - 600)] },
            decisions: { available: true, items: set.slice(1).map((s, i) => ({ t: s.t, target: s.v, reason: s.v > set[i].v ? "Schedule step up" : "Schedule step down" })) } };
    }

    /* ── a day, a night and the diary ────────────────────────────────────── */
    const rooms = Object.values(H.ROOMS.rooms), all = k => rooms.flatMap(r => r[k]);
    function day(ymd) {
        const a = midnight(ymd), b = midnight(addDays(ymd, 1)), end = Math.min(b, now);
        const lane = (key, label, colour, ids) => ({ key, label, colour, has: ids.length, devices: ids.map(id => { const s = H.spans(id, a, end); return s.length && a < now && { id, name: named(id), ...(id === 321 ? { state: "doorstate_open" } : {}), ...(s[0][0] < a ? { onSince: Math.round(s[0][0] / 1000) } : {}),
            spans: s.map(([x, y]) => [r1(Math.max(0, (x - a) / MIN)), r1(Math.min(1440, (Math.min(y, end) - a) / MIN))]) }; }).filter(Boolean).sort((x, y) => x.name.localeCompare(y.name)) });
        const rise = H.minuteOf(E.src.forecast.sunrise * 1000), sets = H.minuteOf(E.src.forecast.sunset * 1000), points = []; for (let t = a; t < end; t += 5 * MIN) points.push({ m: Math.round((t - a) / MIN), soc: socAt(t), pv: H.minuteOf(t) < rise || H.minuteOf(t) > sets ? 0 : sunAt(t) });
        return { ok: true, date: ymd, builtAt: S, builtMin: now >= b ? 1440 : Math.floor((now - a) / MIN), historyAgeSeconds: 40, energy: { points },
            lanes: [lane("presence", "Presence", "#34a0d6", all("motion")), lane("lights", "Lights", "#ff9f0a", all("lights")), lane("doors", "Doors & windows", "#af52de", [...all("windows"), 321]), lane("heating", "Heating", "#ff453a", all("radiators"))] };
    }
    function nights() {
        const dates = [0, 1, 2, 3, 4, 5, 6].map(n => addDays(today, -n)), labels = Object.fromEntries(dates.map((d, i) => [d, i === 0 ? "Tonight" : i === 1 ? "Last night" : new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })]));
        // As Presence_Watch.py writes it: times to a tenth of a minute, lengths to the minute, and `amber` where one sensor alone saw somebody.
        const night = (id, ymd, from, span, sleeps, labels_) => {
            const a = H.atMinute(ymd, from), end = a + span * MIN; if (a > now) return null;
            const to = Math.min(end, now), clip = l => l.map(([x, y]) => [r1((Math.max(x, a) - a) / MIN), r1((Math.min(y, to) - a) / MIN)]).filter(s => s[1] > s[0]), one = clip(H.spans(id, a, to));
            // The second sensor sees the same person a minute or so later, and now and then misses one who sits still.
            const other = one.flatMap(([x, y], i) => { const gap = r1(x + (y - x) * (0.35 + 0.3 * chance("gap", ymd, i))), long = y - x > 60; return long ? [[r1(x + 1.2), gap], [r1(gap + 4 + 6 * chance("miss", ymd, i)), r1(y - 0.8)]] : [[r1(Math.min(x + 1, (x + y) / 2)), y]]; });
            const sum = l => l.reduce((t, s) => t + s[1] - s[0], 0), long = l => Math.round(sum(l)), stat = l => ({ hasData: true, occMin: long(l), occPct: Math.round(100 * sum(l) / span), transitions: l.length * 2, longestHold: Math.round(Math.max(0, ...l.map(s => s[1] - s[0]))) });
            const both = one.flatMap(([x, y]) => other.map(([p, q]) => [Math.max(x, p), Math.min(y, q)]).filter(s => s[1] > s[0])), amber = one.flatMap(([x, y]) => { const inside_ = both.filter(s => s[0] >= x && s[1] <= y); let at = x; const out = []; for (const s of inside_) { if (s[0] > at) out.push([at, s[0]]); at = s[1]; } if (at < y) out.push([at, y]); return out; });
            const dropouts = amber.map(([x, y]) => ({ startMin: x, endMin: y, mins: Math.round(y - x), held: labels_[0], dropped: labels_[1], is: r1(y - x) })).filter(d => d.is >= 2).sort((x, y) => y.is - x.is).slice(0, 3).map(({ is, ...d }) => d);
            // The night is from the first stay of half an hour to the end of the last; a break is three minutes or more with nobody seen.
            const stays = one.filter(s => s[1] - s[0] >= 30), first = stays.length ? stays[0][0] : 0, up = one.length ? one.at(-1)[1] : 0, breaks = one.slice(1).map((s, i) => [one[i][1], s[0]]).filter(s => s[0] >= first && s[1] - s[0] >= 3), still = first + 34 + 25 * chance("settle", ymd);
            return { live: end > now, spanMin: span, stats: { a: stat(one), b: stat(other) }, tracks: { a: one, b: other }, both: { green: both, amber: amber.map(s => [...s, [0]]) }, dropouts,
                activity: { bucketMin: 5, max: 4, points: one.flatMap(([x, y]) => Array.from({ length: Math.floor((y - x) / 5) }, (_, i) => ({ t: x + i * 5, c: sleeps && x + i * 5 > still ? (chance("turn", ymd, i) > 0.86 ? 1 : 0) : 1 + Math.floor(3 * chance("move", id, ymd, i)) })).filter(p => p.c)) },
                ...(sleeps && stays.length ? { sleep: { settledMin: first, upMin: up, upState: end > now ? "there" : "up", inBedMin: Math.round(up - first), outMin: long(breaks), wakeups: breaks.length } } : {}),
                summary: { firstSeenMin: one[0] ? one[0][0] : null, lastClearMin: up, occMin: long(one), occPct: Math.round(100 * sum(one) / span), bothPresent: true, disagreeMin: long(amber), reportingCount: 2, sensorCount: 2, pctSoFar: end > now, openAtEnd: false } };
        };
        const room = (title, id, start, end, from, span, sleeps, labels_) => ({ title, window: { start, end, startMinOfDay: from, spanMin: span, wrap: from + span > 1440 }, sensorOrder: ["a", "b"], sensorLabels: { a: labels_[0], b: labels_[1] }, sensorStatus: {}, byDate: Object.fromEntries(dates.map(d => [d, night(id, d, from, span, sleeps, labels_)]).filter(x => x[1])) });
        const rooms_ = { living: room("Living Room", 202, "18:00", "23:30", 1080, 330, false, ["Shelf", "Door"]), bedroom: room("Bedroom 1", 207, "21:30", "08:00", 1290, 630, true, ["Bed", "Window"]) };
        return { ok: true, dates, labels, ageSeconds: 20, generatedLocal: H.stamp(now - 20000), rooms: rooms_ };
    }
    function diary(ymd) {
        const a = midnight(ymd), b = Math.min(midnight(addDays(ymd, 1)), now), rows = [], add = (ms, src, msg, cat, done) => { if (ms >= a && ms < b) rows.push({ ms, src, level: "info", msg, cat, count: 1, ...(done ? { done } : {}) }); };
        for (const [x, y] of H.spans(320, a, b)) { const h = H.minuteOf(y) / 60; add(y, "Doors and Locks", `Front door unlocked ${h > 16 ? "with a code by Sam" : h < 10 ? "by hand" : "with a code by Alex"}`, "lock", "unlock"); add(x, "Doors and Locks", "Front door locked itself", "lock", "relock"); }
        for (const [x, y] of H.spans(321, a, b)) { add(x, "Doors and Locks", "Garage door opened", "lock", "open"); add(y, "Doors and Locks", "Garage door closed", "lock", "shut"); }
        for (const [id, what] of [[503, "The washing machine"], [504, "The dishwasher"]]) for (const [, y] of H.spans(id, a, b)) add(y + 2 * MIN, "Appliance Watch", what + " has finished", "house");
        for (const [x] of H.spans(603, a, b)) if (Math.abs(H.minuteOf(x) - 667) < 25) add(x + 9000, "Camera Alerts", "The doorbell was pressed", "house");
        add(H.atMinute(ymd, 187), "Indigo", 'Started plugin "Air Purifier"', "system");
        return { ok: true, diaryFrom: "", diary: rows.sort((x, y) => y.ms - x.ms).map(({ ms, ...e }) => ({ time: H.stamp(ms).slice(11, 16), epoch: Math.round(ms / 1000), ...e })) };
    }

    /* ── the computers, for Devices ──────────────────────────────────────── */
    function machines() {
        const node = (id, name, os, more) => ({ id, name, os, online: true, seen: null, expires: null, expired: false, way: "", self: false, ...more }), busy = k => Array.from({ length: 60 }, (_, i) => [S - (60 - i) * 60, Math.round(12 + 9 * Math.sin(i / k) + (i * 7 % 5) + (i % 23 === 0 ? 30 : 0)), null]);
        const helper = (id, name, more) => ({ id, name, at: S - 20, cpu: 17, mem_total: 24 * 2 ** 30, mem_used: 13 * 2 ** 30, pressure: 1, disk_total: 1e12, disk_free: 412e9, boot: S - 6 * 86400, os: "15.4", power: "mains", ...more });
        return { ok: true, now: S, at: S - 5, mac: { ...health.mac, cpu: 9, os: health.mac.macos }, checks: { nas: true }, cameras: H.CAMERAS.map(c => ({ name: c.name, state: "ok", at: S - 4 })),
            tail: { state: "ok", machines: [node("house", "Indigo Mac mini", "macOS", { self: true }), node("studio", "Studio Mac mini", "macOS"), node("nas", "NAS", "linux"), node("sam-laptop", "Sam's MacBook Air", "macOS", { way: "direct" }), node("alex-laptop", "Alex's MacBook Pro", "macOS", { online: false, seen: S - 3 * 3600 }), node("sam-iphone", "localhost", "iOS"), node("alex-iphone", "localhost", "iOS"), node("kitchen-ipad", "localhost", "iOS")] },
            reports: { studio: helper("studio", "Studio Mac mini"), "sam-laptop": helper("sam-laptop", "Sam's MacBook Air", { cpu: 31, mem_total: 16 * 2 ** 30, mem_used: 11 * 2 ** 30, disk_total: 5e11, disk_free: 62e9, battery: 74, power: "battery" }) },
            trends: { "": busy(6), studio: busy(9), "sam-laptop": busy(4) }, setting: { machines: { nas: { name: "The NAS", kind: "nas" } } } };
    }

    /* ── today's log, a line for what the diary and the habits say ──────── */
    function eventLog({ words = "", hide = [], bad = false, from, before }) {
        const a = midnight(today), lines = [], add = (ms, source, text, level = "") => { if (ms >= a && ms < now) lines.push({ ms, source, text, level }); };
        diary(today).diary.forEach(d => add(d.epoch * 1000, d.src, d.msg + "."));
        for (const d of list.filter(x => /Dimmer|Relay/.test(x.class) && /light|lamp/i.test(x.name))) for (const [x, y] of H.spans(d.id, a, now)) { add(x, "Z-Wave", `sent "${d.name}" on`); add(y, "Z-Wave", `sent "${d.name}" off`); }
        for (const [x] of H.spans(320, a, now)) add(x - 60000, "Trigger", "Hall light as the front door opens");
        add(H.atMinute(today, 360) + 4000, "Schedule", "Heating up for the morning");
        add(now - 12 * MIN, "Weather Forecast", "The forecast did not come. It is asked for again in ten minutes.", "warning");
        add(now - 2 * MIN, "Weather Forecast", "The forecast is here again.");
        lines.sort((x, y) => x.ms - y.ms);
        const all = lines.map(({ ms, ...l }, i) => ({ at: i, time: H.stamp(ms).slice(11), ...l })), sources = {}, want = words.toLowerCase().split(/\s+/).filter(Boolean), last = all.filter(l => l.level).at(-1);
        all.forEach(l => { sources[l.source] = (sources[l.source] || 0) + 1; });
        const rows = all.filter(l => (l.level || !hide.includes(l.source)) && (l.level || !bad) && want.every(w => `${l.source} ${l.text}`.toLowerCase().includes(w)) && l.at >= (from || 0) && l.at < (before ?? Infinity)).reverse();
        return { ok: true, day: today, fresh: from === undefined && before === undefined, rows, end: all.length, oldest: 0, more: false, lines: all.length, errors: 0, warnings: all.filter(l => l.level).length, sources, whole: true, last: last ? { time: last.time, source: last.source, level: last.level } : null };
    }

    /* ── the plugs ───────────────────────────────────────────────────────── */
    const back = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
    const plugs = plugHouse(H.PLUGS.map(p => { const w = H.wattsOf(p, now); return { id: p.id, name: p.name, room: p.room, w, on: true, volts: Number(by[p.id].states.voltage), off: r1(-0.6 + 1.2 * chance("offset", p.id)), each: back.map(d => Math.round(H.plugKwh(p, d, now) * 1000) / 1000) }; }), { at: now, rate: 15, house: st.home.load_w, reference: { id: 900, name: "Inverter", volts: 241.6 } });
    function meter(id) {
        const d = by[id], p = H.PLUGS.find(x => x.id === id); if (!p) return { ok: false, error: "no such meter" };
        const w = H.wattsOf(p, now), volts = Number(d.states.voltage), amps = r3(w / volts / 0.95), pf = volts * amps > 5 ? r3(w / (volts * amps)) : null, one = (name, value, display) => ({ name, value, display });
        return { ok: true, meter: { state: "live", why: "", watts: w, volts, amps, pf, pfSource: pf === null ? "load too small to judge" : "derived", onState: true, lastKnownWatts: null, voltsImplausible: false, voltsNote: null, ago: "20 seconds", todayOf: null, totalMonthOf: null, sources: { watts: "powerWatts", volts: "voltage", amps: "current", today: "energyToday", total: null } },
            identity: { id, name: d.name, folder: p.room, enabled: true, model: "Smart Plug", subModel: "", address: "guide-" + id, deviceTypeId: "plug", pluginName: H.PLUGINS.plugs[1], pluginVersion: "2.1.0", pluginRunning: true, errorState: "", lastSuccessfulComm: d.lastSuccessfulComm, lastChanged: d.lastSuccessfulComm.replace(" ", "T") },
            states: [one("powerWatts", w, w + " W"), one("voltage", volts, volts + " V"), one("energyToday", d.states.energyToday, d.states.energyToday.toFixed(3) + " kWh"), one("wifiRssi", -48, ""), one("deviceTempC", 31, "31 °C")], props: { model: "Smart Plug" }, offset: { mean: 0.4, min: -0.1, max: 0.9 }, offsetDays: 7, offsetBuilding: false };
    }

    /* ── the cameras' recordings ─────────────────────────────────────────── */
    const SAW = [[601, "drive", "person"], [602, "drive", "vehicle"], [603, "porch", "person"], [604, "garden", "person"]], hostOf = k => H.CAMERAS.find(c => c.key === k).host;
    function recordings(q) {
        const ymd = q.date || today, a = midnight(ymd) / 1000, z = midnight(addDays(ymd, 1)) / 1000, end = Math.min(z, S);
        const base = { ok: true, enabled: true, cameras: H.CAMERAS.map(({ host, name }) => ({ host, name })), now: S };
        const seen = SAW.flatMap(([id, key, kind]) => H.spans(id, a * 1000, end * 1000).map(s => ({ at: Math.round(s[0] / 1000), kind, host: hostOf(key) }))).filter(s => s.at >= a).sort((x, y) => x.at - y.at);
        const span = { dayStart: a, dayEnd: z, detectionsFrom: a - 20 * 86400, detectionsLatestFrom: a - 20 * 86400, oldest: a - 20 * 86400 };
        if (q.all) return { ...base, ...span, all: true, detections: seen };
        if (!q.host) return base;
        const clips = []; for (let t = a, i = 1; t < end; t += 1800, i++) clips.push({ id: i, start: t, stop: Math.min(t + 1800, end), recording: t + 1800 > end, src: "/recording/" + i });
        return { ...base, ...span, clips, gaps: [], detections: seen.filter(s => s.host === q.host).map(({ at, kind }) => ({ at, kind })) };
    }
    const TRIPS = [[3, "10:47am", "12:52pm", 18, "Harbourton and Ashby Cross", [["1", "Harbourton", "11:07am to 12:10pm"], ["2", "Ashby Cross", "12:18pm to 12:35pm"]]], [4, "2:05pm", "4:40pm", 11, "Longmere", [["1", "Longmere", "2:22pm to 4:21pm"]]], [10, "9:30am", "5:02pm", 22, "Harbourton and two more", [["1", "Harbourton", "9:52am to 11:30am"], ["2", "Ashby Cross", "11:39am to 1:20pm"], ["3", "Longmere", "1:27pm to 4:45pm"]]], [17, "11:10am", "1:05pm", 12, "Longmere", [["1", "Longmere", "11:26am to 12:48pm"]]]];
    const trips = () => ({ ok: true, total: TRIPS.length, more: false, trips: TRIPS.map(([ago, from, to, miles, title, stops]) => { const way = ["near", "far", "round"][stops.length - 1], ymd = addDays(today, -ago), id = `${ymd} ${from.replace(/[:apm]+/g, ".")}to ${to.replace(/[:apm]+/g, ".")}`.replace(/\.$/, "");
        return { id, when: H.atMinute(ymd, 700) / 1000, big: `/trip/big/${way}/${ago}`, phone: `/trip/phone/${way}/${ago}`, small: `/trip/small/${way}/${ago}`, words: { version: 1, name: "Sam", kind: "trip", journey: null, zone: "", from, to, miles, title, lines: [{ mark: "H", text: "Left home", time: from }, ...stops.map(([mark, text, time]) => ({ mark, text, time })), { mark: "H", text: "Back home", time: to }] } }; }) });

    /* ── the house's own affairs ─────────────────────────────────────────── */
    const next = (minutes, days) => { for (let n = 0; ; n++) { const d = addDays(today, n), at = H.atMinute(d, minutes), wd = new Date(d + "T12:00:00Z").getUTCDay(); if (at > now && (!days || days.includes(wd))) return H.stamp(at).replace(" ", "T"); } };
    const set = Math.floor(H.minuteOf(E.src.forecast.sunset * 1000)), sch = (id, name, folder, when, nxt, more) => ({ id, name, folder, enabled: true, when, next: nxt, description: "", ...more }), trg = (id, name, folder, when, more) => ({ id, name, folder, enabled: true, when, description: "", ...more });
    const automation = { ok: true, pin: H.PIN.set, hidden: 0, unread: 0,
        schedules: [sch(1, "Blinds down at dusk", "Living Room", "Every day at sunset.", next(set)), sch(2, "Garden lights on", "Garden", "Every day 10 minutes before sunset.", next(set - 10)), sch(3, "Garden lights off", "Garden", "Every day at 11pm.", next(1380)), sch(4, "Good night", "Hall", "Every day at 11:15pm.", next(1395)), sch(5, "Heating up for the morning", "Heating", "Monday to Friday at 6am.", next(360, [1, 2, 3, 4, 5])),
            sch(6, "Bins reminder", "Hall", "Every Thursday at 7:30am.", next(450, [4])), sch(7, "Weekly report", "Server", "Every Monday at 8am.", next(480, [1])), sch(8, "Holiday lights", "Living Room", "Every day at 7:30pm.", null, { enabled: false })],
        triggers: [trg(21, "Hall light as the front door opens", "Hall", "When Front Door Contact Sensor turns on."), trg(22, "Lock the front door again", "Hall", "When Front Door Contact Sensor turns off."), trg(23, "Bathroom light", "Bathroom", "When Bathroom Motion Sensor turns on."), trg(24, "Garage left open", "Garage", "When Garage Door becomes open."), trg(25, "Washing has finished", "Kitchen", "When Washing Machine Monitor turns off."), trg(26, "Doorbell", "Hall", "When Front Porch Person turns on."), trg(27, "Porch light in winter", "Hall", "When Front Porch Person turns on.", { enabled: false })],
        variables: [{ id: 41, name: "house_mode", folder: "", value: "home", description: "home, away or asleep" }, { id: 42, name: "last_backup", folder: "Server", value: H.stamp(H.atMinute(today, 187)), description: "" }, { id: 43, name: "hall_light_minutes", folder: "Hall", value: "3", description: "How long the hall light stays on" }, { id: 44, name: "guests_staying", folder: "", value: "false", description: "" }] };
    // What Health asks of the same lists: what is next, and what is switched off.
    const ahead = () => { const { schedules, triggers } = automation, off = (l, kind) => l.filter(x => !x.enabled).map(x => ({ name: x.name, kind }));
        const next = schedules.filter(s => s.enabled && s.next).map(s => { const at = H.atMinute(s.next.slice(0, 10), Number(s.next.slice(11, 13)) * 60 + Number(s.next.slice(14, 16))); return { name: s.name, epoch: at / 1000, when: s.next.slice(11, 16), in_min: Math.round((at - now) / MIN) }; }).sort((x, y) => x.epoch - y.epoch).slice(0, 8);
        return { ok: true, now: S, automation: { next, watchers: [], disabled: [...off(schedules, "schedule"), ...off(triggers, "trigger")], codes: [], counts: { schedules: schedules.length, schedules_off: off(schedules).length, triggers: triggers.length, triggers_off: off(triggers).length } } }; };
    const rule = more => ({ kind: "device", cond: "on", enabled: true, channels: ["pushover"], own: false, target: "ok", now: "OFF", ...more }), titled = (id, more) => rule({ id, name: named(id), targetName: named(id), ...more });
    const alerts = { ok: true, rev: 7, max: 100, active: true, defaultEmail: "", emailSource: "", recordings: true, linkBase: "", linkBaseNow: "http://indigo.local:8176", channels: { pushover: { ready: true, status: "ready" }, email: { ready: false, status: "", source: "" } }, defaultChannels: ["pushover", "browser"],
        sounds: ["pushover", "vibrate", "none"], holdMax: 1440, limitMax: 1e9, seq: 2, now: S, browserWindow: 600,
        rules: [titled(301, { cond: "on", name: "The front door has been left open", own: true, hold: 15, priority: 1 }), titled(302, { hours: { mode: "only", from: "23:00", to: "06:00" }, priority: 1 }), titled(508, { cond: "below", state: "powerWatts", limit: 5, hold: 60, name: "The garage freezer has stopped", own: true, now: "38" }), titled(520, { cond: "off", name: "The washing has finished", own: true, channels: ["pushover", "browser"] }), titled(330, { cond: "below", state: "temperature", limit: 4, now: String(by[330].states.temperature) })],
        firings: H.spans(503, now - 6 * DAY, now).filter(s => s[1] < now).slice(-3).reverse().map((s, i) => ({ seq: 9 - i, t: Math.round(s[1] / 1000) + 120, text: "The washing has finished", name: "The washing has finished", kind: "device", id: 520, cond: "off", channels: ["pushover", "browser"], delivered: ["pushover"], failed: [], pending: false })) };
    const watched = now - 22 * MIN, logErrors = { ok: true, now: S, lastRun: H.stamp(watched), feed: { generatedLocal: H.stamp(watched), _writeTs: Math.floor(watched / 1000), errors: 0, warnings: 0, rows: [] } };
    const counts = Object.values(H.PLUGINS).map(([plugin, name]) => ({ plugin, name, count: list.filter(d => d.pluginId === plugin).length, running: true, pluginEnabled: true })).map(p => ({ ...p, enabled: p.count })).sort((a, b) => b.count - a.count);
    const ok = (label, say) => ({ label, ok: true, optional: false, say }), boot = H.atMinute(addDays(today, -23), 372);
    const health = { ok: true, now: S, mac: { hostname: "indigo.local", macos: "15.4", python: "3.13.2", arch: "arm64", cores: 10, indigo: "2025.2", api: "3.8", load: [1.2, 1.1, 1], disk: { total_gb: 494, used_gb: 151, free_gb: 343, used_pct: 31 }, ram: { total_gb: 16, used_gb: 8.2, free_gb: 7.8, used_pct: 51, swap_total_mb: 0, swap_used_mb: 0, pressure: "normal" }, boot_epoch: Math.round(boot / 1000), uptime_text: "23 days" },
        storage: { sql_history_gb: 2.6, history: { backend: "sqlite", gb: 2.6, quiet_days: 0 }, logs_total_gb: 0.4, top_items: [] }, services: { plugin_version: "", go2rtc: true, proxy: true, cameras: H.CAMERAS.length },
        devices: { total: list.length, known: list.length, not_used: 0, enabled: list.length, disabled: 0, stale_hours: 48, low_batt_pct: 20, low_batt_history: true, stale: [], stale_count: 0, in_error: [], not_answering: [], low_battery: [], by_plugin: counts },
        setup: { ok: true, passed: 5, of: 5, checks: [ok("Settings", "Kept by the Settings page."), ok("Rooms", `${H.ROOM_NAMES.length} rooms, from Indigo's device folders.`), ok("Camera video", "Running."), ok("The history", "Written to within the last minute."), ok("The recordings", "The Synology answers.")] } };
    const settings = () => { const devs = list.map(d => ({ id: d.id, name: d.name, folder: H.ROOM_NAMES.find(n => Object.values(H.ROOMS.rooms[n]).flat().includes(d.id)) || "" })), pick = f => list.filter(f).map(({ id, name }) => ({ id, name }));
        return { ok: true, source: "store", rev: "1.1", guestToken: "", devices: devs, actionGroups: H.SCENES.folders.flatMap(f => f.scenes.map(s => ({ id: s.id, name: s.name, folder: f.name }))), folders: H.ROOM_NAMES, roomFoldersEffective: H.ROOM_NAMES, thermostats: pick(d => d.class === "indigo.ThermostatDevice"), meterDevices: pick(d => d.deviceTypeId === "plug"),
            stayOnDevices: H.PLUGS.map(p => ({ id: p.id, name: p.name, itself: !!p.stay })), cameraLoginHosts: H.CAMERAS.map(c => c.host), cameraOwnLoginHosts: [], cameraMakes: [{ id: "dahua", label: "Dahua", main: "rtsp://{host}:554/m", sub: "rtsp://{host}:554/s" }, { id: "hikvision", label: "Hikvision", main: "rtsp://{host}:554/M", sub: "rtsp://{host}:554/S" }],
            config: { cameras: H.CAMERAS.map((c, i) => ({ host: c.host, name: c.name, vendor: i < 3 ? "dahua" : "hikvision", stream: "sub", room: c.room })), mainCameras: H.cameraConfig().mainCameras, swapOutHost: H.cameraConfig().swapOutHost, homePicture: H.cameraConfig().homePicture,
                roomExtras: { Garage: { doors: H.ROOMS.rooms.Garage.doors, plugs: [508] }, Kitchen: { appliances: H.ROOMS.rooms.Kitchen.appliances, plugs: [501, 502] }, "Living Room": { tv: [505] } }, hiddenScenes: [], controlPin: "", controlPinSet: H.PIN.set, pinRequired: H.PIN.devices, favourites: H.config(now).favourites, customLinks: [], roomFolders: H.ROOM_NAMES, siteName: H.config(now).siteName,
                savings: { systemCost: 14800, installDate: "2025-03-03", quoteAnnualSaving: 1500, quoteAnnualKwh: 4900, quotePaybackYears: 10, exportLimitKw: 5 }, vehicles: [], notRoomTemp: [], deviceNames: ["Kitchen tablet", "Sam's phone", "Alex's phone"], contactSilent: { hours: 26, byDevice: {} }, floorPlan: H.FLOOR, nightCheck: H.NIGHT.setup, meterFedBy: {}, mustStayOn: {}, runsAbove: {}, arrayKwp: 6, actionWatch: {}, stillsIdleMinutes: 5, livePoolSize: 6, guestVariables: [] } }; };
    const cost530 = { ok: true, plug: { id: 530, name: named(530) }, today: { kwh: r2(0.12 * H.minuteOf(now) / 1440), pence: r1(1.8 * H.minuteOf(now) / 1440) }, week: { kwh: 0.81, pence: 12.2, since: "", unpriced: false }, rate: { pence: 15, words: "15p a unit" } };
    function stringHours() {
        const hour = Math.floor(H.minuteOf(now) / 60), site = Array(24).fill(null);
        for (let i = 0; i <= hour; i++) site[i] = 0;
        E.slotsAll.filter(s => s.start.slice(0, 10) === today).forEach(s => { site[Number(s.start.slice(11, 13))] += s.pv_kwh; });
        site[hour] += Math.max(0, st.solar.actual_today_kwh - site.reduce((t, v) => t + v, 0));          // the half hour that is not over
        return { ok: true, date: today, site: site.map(v => (v === null ? null : r2(v))), hours: site.map((v, h) => { if (v === null) return null; const west = Math.max(0.15, Math.min(0.85, 0.5 + 0.09 * (h + 0.5 - 13))); return [r2(v * (1 - west)), r2(v * west), 0, 0]; }) };
    }

    /* ── the energy plugin's figures, as energy_feed.py cuts them ────────── */
    function sigen({ path, part, query = {}, fields, back: pairs, have }) {
        // As energy_feed.py: a page that asks for the path alone gets what the energy plugin wrote.
        const whole = data => (!part && !fields && !pairs && have === undefined ? data : { stamp: `${path}.${part || ""}.1`, whole: true, data }), only = rows => (fields ? rows.map(r => Object.fromEntries(["start", "t", "date", ...fields].filter(k => k in r).map(k => [k, r[k]]))) : rows);
        if (path === "status") { const full = { ...st, first_forecast: { date: today, seen: "00:50", kwh: E.first.kwh, late: false, hours: Object.fromEntries(Object.entries(st.hourly_forecast).map(([k, v]) => [k, r2(v * 0.97)])) } }; return whole(!part || part === "live" ? full : st[part] || {}); }
        if (path === "history") { const from = H.stamp(now - (query.hours || 24) * HOUR).replace(" ", "T"); return { ...whole({ hours: query.hours || 24, slots: only(E.slotsAll.filter(s => s.t > from)) }), missing: [] }; }
        if (path === "daily") { const l = E.src.days, picked = pairs ? l.filter((_, i) => pairs.some(([a, b]) => l.length - 1 - i >= a && l.length - 1 - i <= b)) : l.slice(-(query.days || 30)); return whole({ records: only(picked) }); }
        const other = { plan: E.src.plan, vpp: E.vpp, bills: E.bills, "export-sync": E.sync, "day-patterns": E.patterns }[path];
        return other ? whole(other) : undefined;
    }
    const kept = {}, once = (k, f) => (kept[k] ??= f());
    const ANSWERS = {
        changedSince: q => (q.v === 2 && q.of === undefined || !q.since ? { ok: true, v: 2, all: true, devices: list, doors: {}, n: list.length, now: S, of: "guide" } : { ok: true, v: 2, n: 0, now: S, of: "guide" }),
        scenes: () => H.SCENES, nightCheck: () => H.NIGHT, floorPlan: () => ({ ok: true, plan: H.FLOOR }), evoHomeStatus: () => ({ ok: true, serverNow: S, boostHours: null, boostExpiry: null, summerExpiry: null, boostRooms: [], handHolds: [], handHoldMinutes: 60 }),
        homeInsights: () => ({ ok: true, generated: S - 300, insights: [], checked: { batteries: 24, sensors: 8, rooms: 9, devices: 1 } }), lowBatteries: () => ({ ok: true, threshold: 20, built: S - 60, ageSec: 60, items: [], history: true }), laundryPlan: () => ({ ok: false }),
        timelineDay: q => once("day" + q.date, () => day(q.date)), presenceData: () => once("nights", nights), activityFeed: q => (q && q.only === "automation" ? ahead() : diary((q && q.date) || today)), historyQuery: q => once(JSON.stringify(q), () => (q.action === "states" ? states(q.deviceId) : q.action === "heating" ? heating(q) : series(q))),
        plugCosts: q => plugs.costs(q), mainsMeters: q => plugs.meters(q), mainsMeter: q => meter(q.id), levoitEnergy: () => cost530, solarStringHours: () => stringHours(), savingsReport: () => E.report, sigenApi: sigen,
        cameraStills: () => ({ ok: true, imagePattern: "stills-guide/cam-{host}.jpg", thumbPattern: "stills-guide/cam-{host}-thumb.jpg" }), watchCameras: q => ({ ok: true, watching: q.hosts || [], ttlSeconds: 60 }), recordings, trips, deviceNames: () => ({ ok: true, names: ["Kitchen tablet", "Sam's phone", "Alex's phone"] }),
        automationLists: () => automation, eventLog, machines, alertRules: () => alerts, logErrors: () => logErrors, systemHealth: () => health, getDashboardsConfig: settings, pulseState: () => ({ ok: true }) };
    return { now, E, list, by, health, evening: now > E.src.forecast.sunset * 1000,
        weather: { ...E.src.forecast, _writeTs: S - 540, today_min: 4.7, today_max: 15.6, today_summary: "Sunny Intervals", today_icon: "02d", now_uvi: 3.1, now_conditions: "Few Clouds", now_icon: "02d", tz_offset: 3600 },
        streams: ms => ({ _writeTs: Math.floor(ms / 1000), _go2rtcUp: true, _cameraHealth: Object.fromEntries(H.CAMERAS.map(c => [c.host, { state: "ok" }])) }),
        answer: (name, body) => (ANSWERS[name] ? ANSWERS[name](body || {}) : undefined) };
}
export { ZONE };
