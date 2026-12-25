// Filename:    tests/lib/history.mjs
// Description: The History section's page (timeline.html), whole, on a made-up
//              house: a day, a night, a diary and the readings of a device,
//              each to be changed by the test that asks. It keeps what the page
//              asked the house for, the charts it drew and its address.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";

export const TODAY = "2026-12-22", MIN = 60000;
/* A moment of the house's own clock in winter: at("18:47"), at("08:00", "2026-12-23"). */
export const at = (time, day = TODAY) => Date.parse(`${day}T${time}:00Z`);

// ── a day ───────────────────────────────────────────────────────────────────
const lane = (key, label, has, devices) => ({ key, label, icon: "", colour: "#101010", kind: "bool", has, devices });
export const thing = (id, name, spans, over = {}) => ({ id, name, spans, ...over });
/* The day as the plugin sends it: a door open since the week before, two that
   were opened, three lamps of which one burned at midnight, two radiators. */
export function day(date, builtMin, over = {}) {
    const start = Date.parse(date + "T00:00:00Z") / 1000;
    return { ok: true, date, builtMin, builtAt: start + builtMin * 60, lanes: [
        lane("presence", "Presence", 3, [thing(11, "Hall Presence Sensor", [[430, 445], [981, 1440]]), thing(12, "Snug Motion Sensor", [[600, 606]])]),
        lane("lights", "Lights", 5, [thing(21, "Hall Lamp", [[0, 60], [960, 1440]], { onSince: start - 3600 }), thing(22, "Porch Light", [[0, 1440]], { onSince: start - 7200 }), thing(23, "Snug Lamp", [[1000, 1100]])]),
        lane("doors", "Doors & windows", 4, [thing(31, "Front Door Contact Sensor", [[480, 482], [700, 701], [720, 725]]), thing(32, "Kitchen Window", [[0, 1440]], { onSince: start - 3 * 86400 }), thing(33, "Back Door", [[500, 510]])]),
        lane("heating", "Heating", 2, [thing(41, "Hall Radiator", [[0, 90], [400, 500]]), thing(42, "Snug Radiator", [[420, 470]])]),
    ], energy: { points: [{ m: 0, soc: 24, pv: null }, { m: 300, soc: 96, socEnd: 96, pv: 0 }, { m: 730, soc: 90, pv: 3100, pvEnd: 2900 }, { m: Math.min(builtMin, 1435), soc: 41, socEnd: 41, pv: 0 }].filter(p => p.m <= builtMin) }, historyAgeSeconds: 60, ...over };
}

// ── a night ─────────────────────────────────────────────────────────────────
/* One night of a room with two sensors, 6pm to 11pm: seen from ten past to ten past seven. */
export const night = (over = {}, summary = {}) => ({ live: false, stats: { a: { hasData: true, occMin: 60, occPct: 20, transitions: 1, longestHold: 40 }, b: { hasData: true, occMin: 60, occPct: 20, transitions: 3, longestHold: 40 } },
    tracks: { a: [[10, 70]], b: [[10, 70]] }, both: { green: [[10, 70]], amber: [] }, activity: { bucketMin: 5, max: 2, points: [{ t: 10, c: 1 }] },
    summary: { firstSeenMin: 10, lastClearMin: 70, occMin: 60, occPct: 20, bothPresent: true, disagreeMin: 0, reportingCount: 2, sensorCount: 2, ...summary }, dropouts: [], ...over });
/* One night of the room somebody sleeps in, half past eight to eight, as Presence_Watch.py 1.7 writes it. */
export const slept = (over = {}, sleep = {}, summary = {}) => night({ spanMin: 690, tracks: { a: [[30, 690]], b: [[30, 690]] }, both: { green: [[30, 690]], amber: [] }, activity: null,
    sleep: { settledMin: 142, upMin: 644, upState: "up", inBedMin: 502, outMin: 12, wakeups: 2, ...sleep }, ...over }, { firstSeenMin: 30, lastClearMin: 690, occMin: 660, occPct: 96, pctSoFar: false, openAtEnd: true, ...summary });
export const room = (title, start, end, from, spanMin, byDate, over = {}) => ({ title, window: { start, end, startMinOfDay: from, spanMin, wrap: spanMin > 400 }, sensorOrder: ["a", "b"], sensorLabels: { a: "Shelf", b: "Door" }, sensorStatus: {}, byDate, ...over });
/* rooms: { snug: {date: night}, bedroom: {date: night} }. The first date is tonight. */
export function nights({ snug, bedroom }, over = {}) {
    const dates = ["2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19"], rooms = {};
    if (snug) rooms.snug = room("Snug", "18:00", "23:00", 1080, 300, snug);
    if (bedroom) rooms.bedroom = room("Bedroom", "20:30", "08:00", 1230, 690, bedroom);
    return { ok: true, dates, labels: { "2026-12-22": "Tonight", "2026-12-21": "Last night", "2026-12-20": "Sun 20 Dec", "2026-12-19": "Sat 19 Dec" }, ageSeconds: 5, generatedLocal: "2026-12-22 18:00:00", rooms, ...over };
}

// ── a diary ─────────────────────────────────────────────────────────────────
export const line = (time, msg, over = {}) => ({ time, epoch: 0, src: "Lock Plugin", level: "info", msg, cat: "lock", count: 1, ...over });

// ── readings ────────────────────────────────────────────────────────────────
export const DEVICES = [
    { id: 7, name: "Hall Radiator", states: { temperatureInput1: 15.8, "temperatureInput1.ui": "15.8 °C", setpointHeat: 17, "setpointHeat.ui": "17.0 °C", batteryLevel: 80, "batteryLevel.ui": "80%", hvacOperationMode: 1, weekday: "Tue" } },
    { id: 8, name: "Hall Lamp", class: "indigo.DimmerDevice", states: { onOffState: true } },
    { id: 9, name: "Front Door Contact Sensor", class: "indigo.SensorDevice", deviceTypeId: "z2mSensor", states: { onOffState: false } },
    { id: 10, name: "Loft", states: { temperature: 9, "temperature.ui": "9.0 °C" } }];
const KEPT = { 7: { weekday: "text", batterylevel: "int", batterylevel_ui: "text", hvacoperationmode: "int", setpointheat: "float", temperatureinput1: "float" }, 8: { onoffstate: "bool" }, 9: { onoffstate: "bool" }, 10: { temperature: "float" } };
/* What the history answers for each: one figure two hours ago, at 17 between 16 and 18, or a switch's hour. */
export function series(now, id, state, hours = 24, most, off = 0) {
    const end = now / 1000 - off * 3600, type = (KEPT[id] || {})[state] || "float", base = { ok: true, type, now: end, hours, offsetHours: off, bucketSeconds: hours * 15, held: state === "setpointheat" };
    if (type === "bool") return { ...base, before: { t: end - 90000, v: 0 }, points: [{ t: end - 7200, avg: 1, min: 1, max: 1, on: 1, last: 1, lastT: end - 7200 }, { t: end - 3600, avg: 0, min: 0, max: 0, on: 0, last: 0, lastT: end - 3600 }], onoff: { times: 1, onSeconds: 3600, knownSeconds: hours * 3600, spanSeconds: hours * 3600 } };
    return { ...base, before: { t: end - 90000, v: 16 }, points: [{ t: end - 7200, avg: 17, min: 16, max: 18, last: 17.5, lastT: end - 7100 }] };
}

/* openHistory({ view, search, now, ... }) opens it, by default the Day at 6:47pm.
     day, nights, diary   (date, page) => a reply, or an Error, or a promise
     kept, history        what getHistoryStates and getHistory answer */
export async function openHistory({ view = "", search = "", now = at("18:47"), day: aDay, nights: theNights, diary, kept, history, devices, house = {}, config = {}, ...rest } = {}) {
    const q = [view && "view=" + view, search].filter(Boolean).join("&");
    const minutes = page => (page.clock.now() - at("00:00")) / MIN;
    let p = null;
    const clockNow = () => (p ? p.clock.now() : now);
    p = await openPage("timeline.html", { search: q && "?" + q, at: now, config: { scripts: { presence: true }, sigenAvailable: true, ...config }, width: 900, ...rest,
        answer: (what, body, page) => {
            if (what === "timelineDay") return aDay ? aDay(body.date, page) : day(body.date, body.date === TODAY ? Math.floor(minutes(page)) : 1440);
            if (what === "presenceData") return typeof theNights === "function" ? theNights(page) : theNights || nights({ snug: { "2026-12-21": night() } });
            if (what === "activityFeed") return diary ? diary(body && body.date, page) : { ok: true, diary: [], diaryFrom: "" };
            return 404;
        },
        house: { getDevices: async () => (devices || DEVICES),
            getHistoryStates: async id => (kept ? kept(id) : { ok: true, states: Object.keys(KEPT[id] || {}), types: KEPT[id] || {} }),
            getHistory: async (...a) => (history ? history(clockNow(), ...a) : series(clockNow(), ...a)), ...house } });
    return Object.assign(p, { address: () => p.kept, charts: () => p.all(".c-chart").map(b => b._chart.spec), says: () => [p.text("#ans-title"), p.text("#ans-line")], over: () => p.text("#over"),
        asks: what => p.asked.filter(a => a[0] === what).map(a => a[1]), of: (sel, name) => p.all(sel).map(e => (name ? e.getAttribute(name) : e.words)) });
}
