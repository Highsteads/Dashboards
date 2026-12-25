// Filename:    tools/guide_house/house.mjs
// Description: The made-up house in the guide's pictures: its rooms, its
//              devices and what they did this week. Nobody lives in it. Each
//              thing has its habits, and what it reads now, since when, and
//              all that is on record of it come from those, so one page
//              cannot say one thing and the next another.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import { ZONE, addDays, chance, daylight, bright, ymdOf } from "./energy.mjs";

const MIN = 60000, HOUR = 60 * MIN;
const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const partsOf = ms => Object.fromEntries(CLOCK.formatToParts(new Date(ms)).map(p => [p.type, p.value]));
/* A moment as the house writes it: "2026-04-22 14:05:00". */
export const stamp = ms => { const p = partsOf(ms); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; };
/* The moment at which the house's clock says so many minutes past midnight. */
export function atMinute(ymd, minutes) {
    const guess = Date.parse(ymd + "T00:00:00Z") + minutes * MIN;
    return guess - (Date.parse(stamp(guess).replace(" ", "T") + "Z") - guess);
}
export const minuteOf = ms => { const p = partsOf(ms); return p.hour * 60 + Number(p.minute) + p.second / 60; };
const weekday = ymd => new Date(ymd + "T12:00:00Z").getUTCDay();
const r1 = v => Math.round(v * 10) / 10;

export const ROOM_NAMES = ["Kitchen", "Living Room", "Dining Room", "Hall", "Study", "Bathroom", "Bedroom 1", "Bedroom 2", "Garage", "Garden"];

/* ── habits ──────────────────────────────────────────────────────────────────
   What is on, open or seen, and when: "from-to" by the clock, on the days
   named (1 is Monday), "~" minutes either side of it by a made-up chance, and
   for one time in so many days with "%". Over midnight is past 24:00. */
const HABITS = {
    // lights
    101: ["06:50-08:05 ~9", "17:35-19:25 ~15", "21:50-22:05 ~6"], 102: ["18:00-20:55 ~12"], 103: ["19:35-22:45 ~10"], 104: ["20:10-22:40 ~8"], 105: ["18:25-19:15 ~6"],
    106: ["06:45-07:25 ~5", "19:50-22:50 ~6"], 107: ["09:05-17:10 ~7 d12345"], 108: ["06:55-07:20 ~5", "21:55-22:20 ~8"], 109: ["22:20-23:05 ~9"], 110: ["19:55-21:05 ~7"], 111: ["17:40-17:55 ~5 d135"], 112: ["20:15-23:00 ~2"],
    // somebody there
    201: ["06:48-08:10 ~8", "10:32-10:48 ~5", "12:20-13:05 ~8", "17:30-19:20 ~10", "21:45-22:00 ~4"], 202: ["16:20-16:45 ~9", "19:40-22:40 ~8"], 203: ["18:27-19:10 ~6"], 204: ["06:44-06:58 ~3", "08:18-08:24 ~3 d12345", "13:28-13:33 ~2", "17:20-17:29 ~4", "22:41-22:48 ~3"],
    205: ["09:02-10:30 ~5 d12345", "10:50-12:18 ~5 d12345", "13:36-17:08 ~4 d12345"], 206: ["06:58-07:18 ~5", "21:56-22:18 ~6"], 207: ["22:18-30:42 ~9"], 208: ["20:00-31:05 ~8"],
    // doors and windows
    301: ["08:20-08:22 ~1 d12345", "13:29-13:30 ~1", "17:22-17:24 ~2"], 302: ["07:55-07:57 ~6", "12:40-13:05 ~9", "18:40-18:43 ~9"], 303: ["12:25-13:20 ~8 %3"], 304: ["15:10-16:20 ~15 d06"], 305: ["07:20-07:55 ~6 %2"], 306: ["10:05-11:40 ~10 d06"], 307: ["17:41-17:43 ~5 d135"],
    // the lock is on while it is locked; the garage door while it is open
    320: ["17:26-32:18 ~1 d12345", "08:24-13:27 ~1 d12345", "13:32-17:19 ~1 d12345", "00:00-24:00 d6", "00:00-32:18 ~1 d0"], 321: ["08:26-08:30 ~2 d12345", "17:14-17:19 ~1 d12345"],
    // a radiator's valve is open
    401: ["06:20-07:15 ~8", "16:55-17:50 ~9"], 402: ["17:05-18:35 ~9"], 403: ["17:10-17:55 ~9"], 404: ["06:25-07:05 ~8", "17:00-17:35 ~9"], 405: ["08:15-08:55 ~8 d12345"], 406: ["06:15-07:10 ~6", "20:55-21:30 ~6"], 407: ["06:10-06:50 ~8"], 408: ["18:55-19:40 ~8"],
    // plugs that somebody switches, and the two machines
    503: ["10:40-12:05 ~20 d1356"], 504: ["21:10-22:22 ~8"], 505: ["19:42-22:38 ~7"], 506: ["09:00-17:12 ~7 d12345"],
    // the cameras
    601: ["08:27-08:28 ~3 d12345", "10:52-10:53 ~18", "17:12-17:14 ~4 d12345"], 602: ["11:03-11:05 ~2 d1235", "15:20-15:22 ~25 d46"], 603: ["08:21-08:22 ~3 d12345", "11:07-11:08 ~1 d1235", "13:28-13:29 ~1", "17:20-17:21 ~4"], 604: ["12:42-12:58 ~9", "18:41-18:42 ~9"],
    // the phones, while they are home
    701: ["00:00-08:25 ~2 d12345", "17:14-24:00 ~3 d12345", "00:00-24:00 d06"], 702: ["00:00-24:00"],
};
const clock = t => { const [h, m] = t.split(":"); return h * 60 + Number(m); };
const spansOf = new Map();
function daySpans(id, ymd) {
    const key = id + ymd;
    if (!spansOf.has(key)) spansOf.set(key, (HABITS[id] || []).flatMap((habit, i) => {
        const [, from, to] = habit.match(/^(\d\d:\d\d)-(\d\d:\d\d)/), loose = Number((habit.match(/~(\d+)/) || [0, 0])[1]), days = (habit.match(/ d(\d+)/) || [])[1], often = (habit.match(/%(\d)/) || [])[1];
        if (days && !days.includes(String(weekday(ymd))) || often && chance("often", id, i, ymd) > 1 / often) return [];
        const by = end => (loose ? (chance(id, i, end, ymd) * 2 - 1) * loose : 0), start = atMinute(ymd, clock(from) + by("from"));
        return [[start, Math.max(start + 20000, atMinute(ymd, clock(to) + by("to")))]];
    }));
    return spansOf.get(key);
}
/* When a thing was on between two moments: [[from, to], ...], a span that runs on into the next joined to it. */
export function spans(id, from, to) {
    const all = [];
    for (let d = addDays(ymdOf(from), -1); d <= ymdOf(to); d = addDays(d, 1)) all.push(...daySpans(id, d));
    return all.sort((a, b) => a[0] - b[0]).reduce((out, s) => { const last = out.at(-1); if (last && s[0] - last[1] < 1000) last[1] = Math.max(last[1], s[1]); else out.push([...s]); return out; }, [])
        .filter(s => s[1] > from && s[0] < to);
}
export const isOn = (id, now) => spans(id, now - 1, now + 1).length > 0;
/* When it last changed: the start of what it is doing, or the end of what it did. */
export function changedAt(id, now) {
    const all = spans(id, now - 9 * 24 * HOUR, now), last = all.at(-1);
    return !last ? now - 9 * 24 * HOUR : last[1] > now ? last[0] : last[1];
}

/* ── the weather and the air ─────────────────────────────────────────────── */
const wave = (ms, peak) => Math.cos((minuteOf(ms) / 60 - peak) / 24 * 2 * Math.PI);
const drift = (what, ms) => { const h = ms / HOUR, a = Math.floor(h), f = h - a, s = f * f * (3 - 2 * f); return (chance(what, a) * (1 - s) + chance(what, a + 1) * s) * 2 - 1; };
export const outside = ms => r1(10.2 + 5.1 * wave(ms, 14.6) * (0.75 + 0.35 * bright(ymdOf(ms))) + 0.35 * drift("out", ms));
const humidOut = ms => Math.round(66 - 17 * wave(ms, 14.6) + 2 * drift("damp", ms));
const dew = (t, h) => r1(t - (100 - h) / 5.2);
const WARM = { Kitchen: 20.6, "Living Room": 20.4, "Dining Room": 19.7, Hall: 19.1, Study: 20.9, Bathroom: 20.8, "Bedroom 1": 18.7, "Bedroom 2": 19.2, Garage: 13.8 };
const DAMP = { Kitchen: 48, "Living Room": 45, "Dining Room": 46, Hall: 49, Study: 44, Bathroom: 56, "Bedroom 1": 51, "Bedroom 2": 50, Garage: 58 };
export const inside = (room, ms) => r1(WARM[room] + (room === "Garage" ? 1.4 : 0.8) * wave(ms, room.startsWith("Bedroom") ? 20 : 17.5) + 0.16 * drift(room, ms));
export const damp = (room, ms) => Math.round(DAMP[room] - 2 * wave(ms, 16) + 1.5 * drift("damp" + room, ms) + (room === "Bathroom" && isOn(206, ms) ? 9 : 0));
// A radiator's valve sits in the warm air above it: it reads a little more than the room.
export const valve = (room, ms) => r1(inside(room, ms) + 0.5 + 0.4 * chance("valve", room));
const dust = ms => Math.max(1, Math.round(3 + 2 * drift("dust", ms) + (spans(101, ms - 40 * MIN, ms).length ? 5 * chance("fry", Math.floor(ms / HOUR)) : 0)));
// The rain gauge: what fell each day. The week's count starts again on Sunday.
const RAIN = { "2026-04-14": 3.2, "2026-04-15": 0.4, "2026-04-16": 0, "2026-04-17": 1.6, "2026-04-18": 2.2, "2026-04-19": 0, "2026-04-20": 3.4, "2026-04-21": 0.2, "2026-04-22": 0 };
const rained = (from, to) => { let sum = 0; for (let d = from; d <= to; d = addDays(d, 1)) sum += RAIN[d] ?? 0; return sum; };
const sunday = ymd => addDays(ymd, -weekday(ymd));

/* ── the timetable of each radiator ──────────────────────────────────────── */
const PLAN = { 401: [[380, 20], [540, 18.5], [1010, 20], [1320, 17]], 402: [[420, 18], [1020, 20.5], [1330, 16.5]], 403: [[420, 17], [1030, 19.5], [1200, 16.5]], 404: [[385, 19], [540, 17], [1020, 19], [1320, 16]],
    405: [[495, 20], [1030, 17]], 406: [[375, 21], [480, 18.5], [1255, 20.5], [1320, 17]], 407: [[370, 18.5], [480, 16.5], [1260, 18], [1380, 16]], 408: [[420, 17], [1135, 19], [1290, 17]] };
export function setTo(id, ms) {
    const m = minuteOf(ms), plan = PLAN[id], now = plan.filter(p => p[0] <= m).at(-1) || plan.at(-1);
    return now[1];
}

/* ── the devices ─────────────────────────────────────────────────────────── */
const PLUGIN = { zigbee: ["com.example.zigbee", "Zigbee Bridge"], heat: ["com.example.radiators", "Radiator Controller"], weather: ["com.clives.indigoplugin.ecowitt", "Ecowitt Weather"], wifi: ["com.example.wifi", "Wi-Fi Health"],
    plugs: ["com.example.plugs", "Smart Plugs"], camera: ["com.example.cameras", "Camera Alerts"], car: ["com.clives.indigoplugin.zappi", "Zappi"], air: ["com.example.purifier", "Air Purifier"], power: ["com.example.inverter", "Solar and Battery"], machine: ["com.example.machines", "Appliance Watch"], doors: ["com.example.doors", "Doors and Locks"] };
export const PLUGINS = PLUGIN;

/* What each plug takes. One that is switched, or that runs a machine: the watts while it is `on`, and otherwise `w`.
   One that is never switched: the watts now, and the kWh of a whole day, as it comes and goes by itself. */
export const PLUGS = [
    { id: 501, name: "Fridge Freezer Plug", room: "Kitchen", w: 62, day: 0.92, stay: true }, { id: 502, name: "Kettle Plug", room: "Kitchen", w: 0, day: 0.31 }, { id: 503, name: "Washing Machine Plug", room: "Kitchen", w: 0, on: 480 },
    { id: 504, name: "Dishwasher Plug", room: "Kitchen", w: 0, on: 740 }, { id: 505, name: "Television Plug", room: "Living Room", w: 1, on: 96 }, { id: 506, name: "Computer Plug", room: "Study", w: 3, on: 88 },
    { id: 507, name: "Router Plug", room: "Hall", w: 11, day: 0.26, stay: true }, { id: 508, name: "Garage Freezer Plug", room: "Garage", w: 38, day: 0.61, stay: true } ];
export const wattsOf = (plug, now) => (plug.on && isOn(plug.id, now) ? plug.on : plug.w);
/* What a plug took on a day, up to a moment of it: its watts by the hour where it is switched, the rest evenly. */
export function plugKwh(plug, ymd, until) {
    const a = atMinute(ymd, 0), b = atMinute(addDays(ymd, 1), 0), end = Math.max(a, Math.min(b, until));
    if (!plug.on) return plug.day * (0.86 + 0.28 * chance("plug", plug.id, ymd)) * (end - a) / (b - a) * (plug.id === 502 && until < b ? 1.25 : 1);
    const used = spans(plug.id, a, end).reduce((t, s) => t + Math.min(s[1], end) - Math.max(s[0], a), 0);
    return (plug.on * used + plug.w * (end - a - used)) / HOUR / 1000;
}

export const CAMERAS = [{ host: "192.168.1.61", key: "drive", name: "Drive", room: "Garden" }, { host: "192.168.1.62", key: "porch", name: "Front Porch", room: "Hall" }, { host: "192.168.1.63", key: "garage", name: "Garage", room: "Garage" },
    { host: "192.168.1.64", key: "garden", name: "Back Garden", room: "Garden" }, { host: "192.168.1.65", key: "side", name: "Side Gate", room: "Garden" }];

/* The devices at a moment, as the pages are given them. `power` is what the model of the sun and the battery says of that moment. */
export function devices(now, power) {
    const today = ymdOf(now), heard = (id, most = 9) => stamp(now - (0.4 + chance("heard", id) * most) * MIN);
    const make = (cls, plugin, id, name, more = {}) => ({ id, name, class: "indigo." + cls, pluginId: PLUGIN[plugin][0], deviceTypeId: "", enabled: true, errorState: "", onState: null, address: "", description: "", folderId: 0,
        lastChanged: HABITS[id] ? stamp(changedAt(id, now)) : heard(id), lastSuccessfulComm: heard(id), ...more, states: more.states || {} });
    const lamp = (id, name, level, colour) => { const on = isOn(id, now); return make("DimmerDevice", "zigbee", id, name, { deviceTypeId: "z2mLight", onState: on, brightness: on ? level : 0, ...(colour ? { supportsRGB: true, supportsWhiteTemperature: true, whiteTemperature: colour } : {}),
        states: { onOffState: on, brightnessLevel: on ? level : 0, lastSeen: heard(id), ...(colour ? { colorMode: "color_temp" } : {}) } }); };
    const there = (id, room, kind) => { const on = isOn(id, now), t = inside(room, now), h = damp(room, now); return make("SensorDevice", "zigbee", id, `${room} ${kind} Sensor`, { deviceTypeId: "z2mOccupancySensor", onState: on,
        states: { onOffState: on, occupancy: on, temperature: t, "temperature.ui": t.toFixed(1) + " °C", humidity: h, "humidity.ui": h + "%", tempAndHumiditySampling: true, battery: 74 + Math.round(24 * chance("battery", id)), lastSeen: heard(id) } }); };
    const contact = (id, name) => { const open = isOn(id, now); return make("SensorDevice", "zigbee", id, name + " Contact Sensor", { deviceTypeId: "z2mContactSensor", onState: open, states: { onOffState: open, contact: !open, battery: 70 + Math.round(29 * chance("battery", id)), lastSeen: heard(id, 35) } }); };
    const radiator = (id, room) => { const hot = isOn(id, now), t = valve(room, now), set = setTo(id, now); return make("ThermostatDevice", "heat", id, room + " Radiator", { deviceTypeId: "evoZone", hvacMode: "Heat", onState: null, setpointHeat: set, states: { temperatureInput1: t, "temperatureInput1.ui": t.toFixed(1) + " °C", setpointHeat: set, "setpointHeat.ui": set.toFixed(1) + " °C",
        heatDemand: hot ? 55 : 0, hvacHeaterIsOn: hot, trvStatus: "answering", trvBattery: 60 + Math.round(38 * chance("battery", id)), gatewayStatus: "online", temperatureSeenEpoch: Math.round(now / 1000 - 60 - 400 * chance("heard", id)), timetableData: JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, PLAN[id]]))) } }); };
    const plug = p => { const w = wattsOf(p, now), sofar = Math.round(plugKwh(p, today, now) * 1000) / 1000; return make("RelayDevice", "plugs", p.id, p.name, { deviceTypeId: "plug", onState: true, lastChanged: stamp(now - 40 * 24 * HOUR), energyCurLevel: w, states: { onOffState: true, curEnergyLevel: w, powerWatts: w, "powerWatts.ui": w + " W", voltage: r1(241.2 + 2.4 * chance("volts", p.id)), energyToday: sofar, deviceOnline: true, lastSeen: heard(p.id, 1) } }); };
    const machine = (id, name, plugId, minutes, peak, kwh) => { const on = isOn(plugId, now), last = spans(plugId, now - 9 * 24 * HOUR, now).filter(s => s[1] <= now).at(-1); return make("RelayDevice", "machine", id, name + " Monitor", { deviceTypeId: "cycleMonitor", onState: on, lastChanged: stamp(changedAt(plugId, now)),
        states: { onOffState: on, cycleState: on ? "running" : "idle", lastCycleMinutes: minutes, lastCyclePeakWatts: peak, lastCycleEnergyKwh: kwh, lastCycleCostGbp: r1(kwh * 2.2) / 10, lastCycleEnd: last ? stamp(last[1]) : "" } }); };
    const saw = (id, name) => { const on = isOn(id, now), last = spans(id, now - 9 * 24 * HOUR, now).at(-1); return make("SensorDevice", "camera", id, name, { deviceTypeId: "dahuaDetection", onState: on, states: { onOffState: on, lastDetection: last ? stamp(last[0]) : "" } }); };
    const phone = (id, who) => { const home = isOn(id, now); return make("Device", "wifi", id, `Presence - ${who} iPhone`, { deviceTypeId: "unifiClient", lastChanged: stamp(id === 702 ? now - 6 * 24 * HOUR : changedAt(id, now)), states: { presence: home ? "home" : "away" } }); };
    const eco = (id, name, states) => make("Device", "weather", id, name, { deviceTypeId: "ecowittSensor", lastChanged: stamp(now - 12000), states: { deviceOnline: true, lastUpdate: stamp(now - 12000), ...states } });
    const t = outside(now), h = humidOut(now), wind = 2.1 + 0.6 * drift("wind", now), sun = Math.round(power.pv / 6000 / 0.86 * 1000), falls = v => String(r1(v));
    const lock = isOn(320, now), garage = isOn(321, now), shut = spans(321, now - 9 * 24 * HOUR, now).at(-1);
    const point = (id, name, states, clients) => make("SensorDevice", "wifi", id, name + " Access Point", { deviceTypeId: "unifiAP", onState: true, address: "02:00:5e:00:00:" + String(id - 730).padStart(2, "0"), lastChanged: stamp(now - 40000), lastSuccessfulComm: stamp(now - 40000),
        states: { apModel: "Wi-Fi 6 ceiling", uplinkType: "wire", auditFlags: "", numClients: clients.length, uptimeSeconds: 23 * 86400 + 5000 + id * 61, rebooted: false, band24Width: 20, band24Satisfaction: 98, band24Clients: clients.filter(c => c.b === "2.4").length, band24TxPower: "auto", band24MinRssiOn: false,
            band5Width: 80, band5Satisfaction: 99, band5Clients: clients.filter(c => c.b === "5").length, band6Channel: "", firmwareVersion: "7.0.4", firmwareUpgradable: false, cpuPct: 3, memPct: 41, uplinkSpeedMbps: 1000, uplinkMaxMbps: 1000, uplinkUnderspeed: false, uplinkDevice: "Hall Switch", neighbourCount: 4, loadAvg1: 0.4, clientsJson: JSON.stringify(clients), ...states } });
    const on = (n, b, sat, sig) => ({ n, b, sat, sig });
    const points = [
        point(731, "Hall", { band24Channel: "1", neighbourCount: 6, band24Utilisation: 21, band5Channel: "36", band5Utilisation: 9, throughputKbps: 2140, uplinkPort: 2 }, [on("Kitchen Tablet", "5", 99, -52), on("Sam phone", "5", 99, -47), on("Television", "5", 100, -49), on("Front Porch camera", "5", 97, -58), on("Air Purifier", "2.4", 98, -55), on("Heating Controller", "2.4", 100, -44), on("Kettle Plug", "2.4", 100, -48), on("Dishwasher Plug", "2.4", 99, -57), on("Television Plug", "2.4", 100, -50), on("Doorbell", "2.4", 96, -61)].filter(c => c.n !== "Sam phone" || isOn(701, now))),
        point(732, "Study", { band24Channel: "6", band24Utilisation: 17, band5Channel: "44", band5Utilisation: 14, throughputKbps: 5320, uplinkPort: 3 }, [on("Study Laptop", "5", 100, -43), on("Alex phone", "5", 99, -46), on("Back Garden camera", "5", 95, -63), on("Printer", "2.4", 99, -51), on("Computer Plug", "2.4", 100, -42), on("Weather Station", "2.4", 97, -60)]),
        point(733, "Garage", { band24Channel: "11", neighbourCount: 3, band24Utilisation: 12, band5Channel: "149", band5Utilisation: 6, throughputKbps: 3870, uplinkPort: 5 }, [on("Drive camera", "5", 98, -55), on("Garage camera", "5", 100, -40), on("Side Gate camera", "5", 96, -62), on("Car Charger", "2.4", 99, -53), on("Garage Freezer Plug", "2.4", 100, -45)]) ];
    const wireless = points.reduce((n, p) => n + p.states.numClients, 0), wired = 9;
    return [
        lamp(101, "Kitchen Ceiling Lights", 80), lamp(102, "Kitchen Table Lamp", 55, 2700), lamp(103, "Living Room Floor Lamp", 45, 2600), lamp(104, "Living Room Shelf Lights", 30), lamp(105, "Dining Room Table Light", 70), lamp(106, "Hall Light", 60),
        lamp(107, "Study Desk Lamp", 65, 4000), lamp(108, "Bathroom Light", 100), lamp(109, "Bedroom 1 Bedside Lamp", 25, 2500), lamp(110, "Bedroom 2 Lamp", 40, 2700), lamp(111, "Garage Light", 100), lamp(112, "Garden Lights", 50),
        there(201, "Kitchen", "Presence"), there(202, "Living Room", "Presence"), there(203, "Dining Room", "Motion"), there(204, "Hall", "Motion"), there(205, "Study", "Presence"), there(206, "Bathroom", "Motion"), there(207, "Bedroom 1", "Presence"), there(208, "Bedroom 2", "Presence"),
        contact(301, "Front Door"), contact(302, "Kitchen Back Door"), contact(303, "Kitchen Window"), contact(304, "Living Room Patio Door"), contact(305, "Bathroom Window"), contact(306, "Bedroom 1 Window"), contact(307, "Garage Side Door"),
        make("RelayDevice", "doors", 320, "Front Door Lock", { deviceTypeId: "zwLockType", onState: lock, states: { onOffState: lock, lockState: lock ? "locked" : "unlocked", batteryLevel: 84 }, batteryLevel: 84 }),
        make("Device", "doors", 321, "Garage Door", { deviceTypeId: "garageDoor", states: { doorState: garage ? "open" : "closed", isOpen: garage, direction: "", lastOpened: shut ? stamp(shut[0]) : "", lastClosed: shut ? stamp(shut[1]) : "" } }),
        make("SensorDevice", "zigbee", 330, "Garage Temperature Sensor", { deviceTypeId: "z2mTemperature", sensorValue: inside("Garage", now), states: { temperature: inside("Garage", now), humidity: damp("Garage", now), battery: 88, lastSeen: heard(330) } }),
        radiator(401, "Kitchen"), radiator(402, "Living Room"), radiator(403, "Dining Room"), radiator(404, "Hall"), radiator(405, "Study"), radiator(406, "Bathroom"), radiator(407, "Bedroom 1"), radiator(408, "Bedroom 2"),
        ...PLUGS.map(plug), machine(520, "Washing Machine", 503, 84, 2080, 0.7), machine(521, "Dishwasher", 504, 72, 1960, 0.9),
        make("RelayDevice", "air", 530, "Bedroom 1 Air Purifier", { deviceTypeId: "purifier", onState: true, energyCurLevel: 5, states: { onOffState: true, curEnergyLevel: 5, powerWatts: 5, "powerWatts.ui": "5 W", deviceOnline: true, mode: "auto", autoPreference: "default", fanLevel: 1, pm25: dust(now), airQuality: 1, filterLife: 72, childLock: false, displayOn: false, lastUpdate: stamp(now - 20000) } }),
        saw(601, "Drive Person"), saw(602, "Drive Vehicle"), saw(603, "Front Porch Person"), saw(604, "Back Garden Person"), phone(701, "Sam"), phone(702, "Alex"),
        make("Device", "wifi", 730, "Wi-Fi Controller", { deviceTypeId: "unifiController", lastChanged: stamp(now - 40000), lastSuccessfulComm: stamp(now - 40000), states: { status: "Connected", numAPs: 3, numClients: wireless + wired, numWireless: wireless, numWired: wired, numLegacyClients: 0, worstApUtilisation: 21, auditIssues: 0, apsNeedingUpdate: 0, wanStatus: "ok", wanIp: "",
            speedtestDown: 148.6, speedtestUp: 31.2, speedtestStatus: "Success", speedtestAgeHours: 8, internetLatencyMs: 11, gatewayCpu: 9, gatewayMem: 48, wifiGenJson: JSON.stringify({ 6: 7, 5: wireless - 15, 4: 8 }), worstClientsJson: "[]", rfJson: JSON.stringify({ ch24: { 1: 6, 6: 4, 11: 3 } }) } }), ...points,
        eco(801, "Garden Thermometer", { temperature: String(t), temperatureUnit: "degC", humidity: String(h), dewPoint: String(dew(t, h)), vpd: "0.7", feelsLike: String(t) }),
        eco(802, "Garden Wind", { windSpeed: wind.toFixed(1), windGust: (wind * 1.7).toFixed(1), maxDailyGust: "6.9", windDirection: "238", windDirectionCardinal: "WSW", windSpeedUnit: "m/s" }),
        eco(803, "Garden Rain", { rainDaily: falls(RAIN[today]), rainEvent: "0", rainWeekly: falls(rained(sunday(today), today)), rainMonthly: "28.4", rainYearly: "196.8", rainRate: "0", rainUnit: "mm", batteryLow: false }),
        eco(804, "Garden Sunlight", { solarRadiation: String(sun), uvIndex: String(Math.round(sun / 150)) }),
        eco(805, "Weather Station Indoor", { temperature: String(inside("Study", now)), temperatureUnit: "degC", humidity: String(damp("Study", now)), pressureAbsolute: "1003.1", pressureRelative: String(r1(1019.4 + 0.8 * drift("glass", now))), pressureRelativeUnit: "hPa" }),
        eco(806, "Weather Station", { stationType: "Weather Station V2", model: "WS-6", connectionStatus: "Live", frequency: "868M", interval: "16", runtime: "2419200" }),
        make("Device", "car", 850, "Car Charger", { deviceTypeId: "zappi", states: { online: true, status: "Connected, Eco+", lastReport: stamp(now - 15000), plugState: "connected", chargeState: "paused", chargePowerW: 0, sessionKwh: 0, mode: "ecoPlus", minGreenLevel: 100, guardState: "watching", guardPausedFrom: "", boostActive: false, boostKwh: 0, boostTimers: "None" } }),
        power.device ];
}

const rooms = {
    Kitchen: { lights: [101, 102], motion: [201], radiators: [401], windows: [302, 303], plugs: [501, 502], appliances: [{ label: "Washing machine", monitorId: 503, cycleId: 520 }, { label: "Dishwasher", monitorId: 504, cycleId: 521 }] },
    "Living Room": { lights: [103, 104], motion: [202], radiators: [402], windows: [304], tv: [505] },
    "Dining Room": { lights: [105], motion: [203], radiators: [403] },
    Hall: { lights: [106], motion: [204], radiators: [404], windows: [301], plugs: [507] },
    Study: { lights: [107], motion: [205], radiators: [405], plugs: [506] },
    Bathroom: { lights: [108], motion: [206], radiators: [406], windows: [305] },
    "Bedroom 1": { lights: [109], motion: [207], radiators: [407], windows: [306], extras: [530] },
    "Bedroom 2": { lights: [110], motion: [208], radiators: [408] },
    Garage: { lights: [111], windows: [307], sensors: [330], plugs: [508], doors: [{ label: "Garage door", deviceId: 321, openAction: 901, closeAction: 902 }] },
    Garden: { lights: [112] } };
export const ROOMS = { sig: "guide", rooms: Object.fromEntries(ROOM_NAMES.map(n => [n, { lights: [], motion: [], radiators: [], windows: [], sensors: [], switches: [], plugs: [], extras: [], cameras: CAMERAS.filter(c => c.room === n).map(({ host, name }) => ({ host, name })), ...rooms[n] }])) };
export const NIGHT = { ok: true, setup: { openings: [301, 302, 303, 304, 305, 306, 307], locks: [320], garages: [321] }, rev: 1 };

const box = (room, x, y, w, h, more) => ({ room, points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...more });
const PLAN_OF_IT = { width: 1200, height: 760,
    rooms: [box("Living Room", 0, 0, 400, 320, { size: "5.2m x 4.1m" }), box("Dining Room", 400, 0, 280, 320, { size: "3.6m x 4.1m" }), box("Kitchen", 680, 0, 320, 320, { size: "4.1m x 4.1m" }), box("Garage", 1000, 0, 200, 440, { size: "2.6m x 5.7m" }),
        { room: "Hall", at: [560, 385], points: [[260, 320], [1000, 320], [1000, 440], [620, 440], [620, 760], [500, 760], [500, 440], [260, 440]] }, box("Bathroom", 0, 320, 260, 180, { size: "3.4m x 2.3m" }),
        { room: "Bedroom 1", size: "6.4m x 4.1m", points: [[0, 500], [260, 500], [260, 440], [500, 440], [500, 760], [0, 760]] }, box("Bedroom 2", 620, 440, 280, 320, { size: "3.6m x 4.1m" }), box("Study", 900, 440, 300, 320, { size: "3.9m x 4.1m" })],
    openings: [{ id: 304, from: [140, 0], to: [290, 0], kind: "sliding" }, { id: 303, from: [720, 0], to: [820, 0] }, { id: 302, from: [890, 0], to: [960, 0] }, { id: 305, from: [0, 370], to: [0, 440] }, { id: 306, from: [170, 760], to: [280, 760] }, { id: 301, from: [530, 760], to: [595, 760] }, { id: 307, from: [1200, 300], to: [1200, 365] }, { id: 321, from: [1030, 0], to: [1170, 0], kind: "overhead" }],
    marks: [{ id: 103, at: [60, 262] }, { id: 104, at: [352, 48] }, { id: 105, at: [540, 252] }, { id: 101, at: [840, 252] }, { id: 102, at: [742, 262] }, { id: 107, at: [1150, 700] }, { id: 109, at: [48, 712] }, { id: 110, at: [850, 712] }, { id: 111, at: [1160, 402] }],
    shapes: [{ label: "Wardrobe", points: [[400, 440], [500, 440], [500, 500], [400, 500]] }] };

// Its outer walls are half a line wide outside the rooms: the plan has a margin for them.
const moved = v => (Array.isArray(v) ? (typeof v[0] === "number" ? v.map(n => n + 8) : v.map(moved)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x && typeof x === "object" ? moved(x) : x])) : v);
export const FLOOR = { ...moved(PLAN_OF_IT), width: 1216, height: 776 };

const scene = (id, name, about = "") => ({ id, name, about });
export const SCENES = { ok: true, hidden: 0, folders: [
    { name: "Garage", folder: true, scenes: [scene(902, "Garage Door Close"), scene(901, "Garage Door Open")] },
    { name: "Garden", folder: true, scenes: [scene(912, "Garden Lights Off"), scene(911, "Garden Lights On")] },
    { name: "Kitchen", folder: true, scenes: [scene(921, "Cooking", "The ceiling lights full on, and the table lamp low.")] },
    { name: "Living Room", folder: true, scenes: [scene(931, "Film night", "The shelf lights at 10 per cent, and the rest off."), scene(932, "Reading", "The floor lamp bright, and the shelf lights low.")] },
    { name: "", folder: false, scenes: [scene(941, "Everything off", "Every light in the house and the garden."), scene(942, "Good night", "Locks the front door, and puts out all but the bedside lamp.")] }] };

/* The PIN: this house has none. Settings, Automation and every other page are told so from here. */
export const PIN = { set: false, devices: [] };

export function config(now) {
    const off = Math.round((Date.parse(stamp(now).replace(" ", "T") + "Z") - now) / MIN);
    return { baseURL: "http://indigo.local:8176", siteName: "The Old Orchard", sigenDeviceId: 900, sigenAvailable: true, levoitAvailable: true, heatingControls: true, weather: true, charger: true, recordings: true, trips: true, floorPlan: true, scenes: true, scripts: { presence: true, laundry: false }, catalog: false, forecast: true,
        favourites: [{ type: "scene", id: 942, label: "Good night" }, { type: "scene", id: 931, label: "Film night" }, { type: "door", id: 321, openAction: 901, closeAction: 902, state: "doorState", label: "Garage door" }, { type: "device", id: 112, label: "Garden lights" }, { type: "device", id: 103, label: "Living room lamp" }, { type: "scene", id: 941, label: "Everything off" }],
        customLinks: [], colourPresets: [], vehicles: [], notRoomTemp: [], pinRequired: PIN.devices, contactSilent: { hours: 26, byDevice: {} }, askDevice: false, mustStayOn: PLUGS.filter(p => p.stay).map(p => p.id), poweredBy: {}, paidOnTop: true, runsAbove: {}, carbon: true, reflectorBlock: true, arrayKwp: 6, actionWatch: {},
        serverTz: ZONE, serverUtcOffsetMin: off, lanURL: "" };
}
export const cameraConfig = () => ({ hosts: CAMERAS.map(c => c.host), names: Object.fromEntries(CAMERAS.map(c => [c.host, c.name])), slugs: Object.fromEntries(CAMERAS.map(c => [c.host, c.key])), thumbWidth: 480, pollSeconds: 2, proxyPort: 8177, webrtcPath: "/webrtc/{host}", livePoolSize: 6,
    mainCameras: CAMERAS.slice(0, 4).map(c => c.host), swapOutHost: CAMERAS[3].host, homePicture: CAMERAS[2].host });
export { daylight };
