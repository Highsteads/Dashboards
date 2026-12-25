// Filename:    tests/test_card_and_page_agree.mjs
// Description: One silent thing is told in one way: a room's card on Home and on
//              Every room is red when, and only when, a row on the room's own
//              page is, and says that something does not answer when the page
//              does. Every kind of thing a room can hold, in every way it can
//              fail to be read, by itself and all of them in one room. And a
//              card never says that all is off where the page says what is on,
//              nor that a thing is silent which has only sent no figure yet.
//              Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_card_and_page_agree.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { HOUR, MIN, NOW, dimmer, radiator, relay, sensor, stamp } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { read } from "./lib/page.mjs";

const heard = ms => new Date(NOW - ms).toISOString();
const says = (id, name, states = {}) => sensor(id, name, false, { lastSeen: heard(5 * MIN), battery: 90, ...states }, { deviceTypeId: "z2mOccupancySensor" });
const contact = (id, name) => ({ ...says(id, name), deviceTypeId: "z2mContactSensor" });
const gauge = (id, name, states) => sensor(id, name, null, { lastSeen: heard(5 * MIN), ...states }, { supportsOnState: false });
const blank = d => ({ ...d, states: { ...d.states, temperatureInput1: 0, temperatureSeenEpoch: 0 } });
const door = { id: 1, name: "Garage Door", class: "indigo.Device", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "closed", direction: "" } };
const lock = { ...relay(1, "Hall Door Lock", true, { lockState: "locked" }), deviceTypeId: "zwLockType" };
const wall = radiator(1, "Hall Thermostat", 19, 18);
["trvStatus", "trvBattery", "timetableData", "heatDemand"].forEach(k => delete wall.states[k]);
// Beside each stands a lamp that is off and answers.
const KINDS = {
    "a lamp": [{ lights: [1] }, relay(1, "Hall Lamp", false)],
    "a fan": [{ lights: [1] }, dimmer(1, "Hall Ceiling Fan", false, {}, { brightness: 0 })],
    "a plug": [{ plugs: [1] }, relay(1, "Hall Radio Plug", false, { curEnergyLevel: 0 })],
    "a plug that must stay on": [{ plugs: [1] }, relay(1, "Hall Router Plug", true, { curEnergyLevel: 9 }), { mustStayOn: [1] }],
    "a switch": [{ switches: [1] }, relay(1, "Hall Pump", false)],
    "a window that counts": [{ windows: [1] }, contact(1, "Hall Window Contact Sensor")],
    "an inside door": [{ windows: [1] }, contact(1, "Hall Cupboard Door Contact Sensor"), { openings: [99] }],
    "a lock": [{ switches: [1] }, lock],
    "a garage door": [{ doors: [{ label: "Garage Door", deviceId: 1, openAction: 11, closeAction: 12 }] }, door],
    "a door on a relay": [{ doors: [{ label: "Side Door", relayIds: [3], pulseRelay: 3, pulseMs: 500, statusContactId: 1, openWhenContactOnState: true }] }, contact(1, "Hall Side Door Contact Sensor")],
    "a radiator": [{ radiators: [1] }, radiator(1, "Hall Radiator", 19, 18)],
    "a wall thermostat": [{ radiators: [1] }, wall],
    "a movement sensor": [{ motion: [1] }, says(1, "Hall Presence Sensor")],
    "a leak sensor": [{ motion: [1] }, says(1, "Hall Leak Sensor")],
    "a thermometer": [{ sensors: [1] }, says(1, "Hall Shelf Sensor", { temperature: 18.2, humidity: 50 })],
    "a radio fire": [{ lights: [1], openLoop: [1] }, relay(1, "Hall Fire On/Off", false)],
    "a fire that is measured": [{ fire: [1] }, relay(1, "Hall Fire On/Off", false, { measuredState: "off" })],
    "a TV": [{ tv: [1] }, relay(1, "Hall TV Plug", false)],
    "a speaker": [{ tv: [1] }, relay(1, "Hall Bose Speaker Plug", false)],
    "a washing machine's plug": [{ appliances: [{ label: "Washing Machine", monitorId: 1 }] }, relay(1, "Hall Washing Machine Plug", false, { curEnergyLevel: 0 })],
    "a washing machine": [{ appliances: [{ label: "Washing Machine", cycleId: 1 }] }, relay(1, "Hall Washing Machine Monitor", false, { cycleState: "idle" })],
    "a fridge": [{ appliances: [{ label: "Fridge", cycleId: 1 }] }, relay(1, "Hall Fridge Monitor", true, { health: "ok", runState: "resting", status: "Working normally" })],
    "a freezer's door, which Night check does not count": [{ windows: [1] }, contact(1, "Hall Freezer Door Contact Sensor"), { openings: [99] }],
    "an air purifier": [{ extras: [1] }, relay(1, "Hall Air Purifier", true, { deviceOnline: true, mode: "auto", fanLevel: 2, pm25: 4, airQuality: 1, filterLife: 81, lastUpdate: stamp(NOW - 2 * MIN) })],
    "a door's sensor among the sensors": [{ sensors: [1] }, contact(1, "Hall Meter Door Contact Sensor")],
    "a leak sensor among the sensors": [{ sensors: [1] }, says(1, "Hall Boiler Leak Sensor")],
    "a thermometer among the movement sensors": [{ motion: [1] }, gauge(1, "Hall Loft Sensor", { temperature: 12.1, humidity: 70 })],
    "a battery's meter": [{ sensors: [1] }, gauge(1, "Hall Bell Battery Monitor", { voltage: 12.6 })],
    "a light meter": [{ sensors: [1] }, gauge(1, "Hall Light Sensor", { illuminance: 40 })],
    "a TV box that must stay on": [{ tv: [1] }, relay(1, "Hall TV Box Plug", true), { mustStayOn: [1] }],
    "a freezer's plug that must stay on, with no monitor": [{ appliances: [{ label: "Freezer", monitorId: 1 }] }, relay(1, "Hall Freezer Plug", true, { curEnergyLevel: 40 }), { mustStayOn: [1] }],
    "a leak sensor that sends its voltage": [{ sensors: [1] }, says(1, "Hall Tank Leak Sensor", { voltage: 3.0 })],
    "a leak sensor that sends a temperature": [{ sensors: [1] }, says(1, "Hall Sink Leak Sensor", { temperature: 19.1, humidity: 40 })],
    "a window's sensor that sends its voltage": [{ sensors: [1] }, { ...contact(1, "Hall Roof Window Contact Sensor"), states: { lastSeen: heard(5 * MIN), battery: 90, voltage: 3.0 } }],
    "a thermometer that says off": [{ sensors: [1] }, says(1, "Hall Hot Water Sensor", { temperature: 51.2 })],
    "a window in two of the lists": [{ windows: [1], sensors: [1], motion: [1] }, contact(1, "Hall Side Window Contact Sensor")],
    "a floor's thermostat, which measures no room": [{ radiators: [1] }, { ...wall, name: "Hall Floor Thermostat" }, { notRoomTemp: [1] }],
};
// A thing that is on, open or wet, which is another matter in each of them.
const ON = { "a garage door": { states: { doorState: "open", direction: "" } }, "a lock": { onState: false, states: { lockState: "unlocked" } }, "a fridge": { states: { health: "notRunning", status: "The compressor has not run" } },
    "a fire that is measured": { onState: true, states: { measuredState: "on" } }, "a plug that must stay on": { onState: false }, "a washing machine": { states: { cycleState: "running" } },
    "a TV box that must stay on": { onState: false }, "a freezer's plug that must stay on, with no monitor": { onState: false }, "a thermometer that says off": { onState: false } };
const WAYS = {
    "answers": d => d,
    "is on, open or wet": (d, kind) => (ON[kind] || typeof d.onState === "boolean" ? { ...d, onState: true, ...ON[kind] } : null),
    "reports an error": d => ({ ...d, errorState: "no ack" }),
    "is out of reach, an error to its plugin": d => ({ ...d, errorState: "unreachable", states: { ...d.states, availability: "offline" } }),
    "does not answer, no error to its plugin": d => ({ ...d, states: { ...d.states, availability: "offline", ...("deviceOnline" in d.states ? { deviceOnline: false } : {}) }, lastChanged: stamp(NOW - 5 * HOUR) }),
    "is disabled in Indigo": d => ({ ...d, enabled: false }),
    "has sent no figure yet": d => ("temperature" in d.states ? { ...d, states: { ...d.states, temperature: 0, humidity: 0 } } : /Thermostat/.test(d.class) ? blank(d) : null),
    "was last heard from 30 hours ago": d => ("lastSeen" in d.states ? { ...d, states: { ...d.states, lastSeen: heard(30 * HOUR) } } : null),
};
function rules(config) {
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London", ...config }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${NOW};`, ctx);
    ["dashboards-ui", "dashboards-action", "dashboards-controls", "nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view"].forEach(f => vm.runInContext(read(f + ".js"), ctx, { filename: f }));
    return ctx;
}
const SILENT = /not answer|cannot tell|no answer|not reading|need a look|needs a look/i;
const table = process.argv.includes("--table");
// The room's card, and what its own page draws and says.
async function both(room, things, o) {
    const setup = { openings: o.openings || [1], locks: [1], garages: [1] }, config = { mustStayOn: o.mustStayOn || [], notRoomTemp: o.notRoomTemp || [] };
    const card = rules(config).HomeView.rooms(things, { rooms: { Hall: room } }, { nowMs: NOW, setup, notRoomTemp: config.notRoomTemp })[0];
    const p = await openRoom(room, things, { config, replies: { nightCheck: { ok: true, setup } } });
    await p.pass(300);
    return { card, p, red: p.all(".d-fault:not(.d-later), .d-bad").length > 0, amber: p.all(".d-later").length > 0, top: p.text("#ans-title") + " " + p.text("#ans-line") };
}
const beside = [relay(2, "Hall Shelf Light", false), relay(3, "Hall Side Door Opener", false)];
for (const [kind, [def, thing, o = {}]] of Object.entries(KINDS)) {
    const room = { ...def, lights: [2].concat(def.lights || []) };
    for (const [way, make] of Object.entries(WAYS)) {
        const d = make(JSON.parse(JSON.stringify(thing)), kind);
        if (!d) continue;
        const { card, red, amber, top } = await both(room, [d].concat(beside), o);
        const got = [card.fault, SILENT.test(card.say), /^(All off|Quiet)$/.test(card.say) && /\b(is|are) (on|running)\b/.test(top), /no temperature/i.test(card.say)],
            want = [red, SILENT.test(top), false, /temperature cannot be read/.test(top) && !SILENT.test(top)];
        if (table) console.log((String(got) === String(want) ? "   " : "XX ") + (kind + " " + way).padEnd(68), "card", card.fault ? "RED " : "    ", card.say.padEnd(44), "| page", red ? "RED " : amber ? "amb " : "    ", top.slice(0, 90));
        else checkEq(kind + " " + way + ": the card is red, and speaks, as the page does", got, want);
    }
}

// All of them in one room: the same number of silent things on both.
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const inOne = { lights: [2] }, all = [], also = { openings: [], mustStayOn: [], notRoomTemp: [] };
Object.entries(KINDS).forEach(([kind, [def, thing, o = {}]], i) => {
    const id = 101 + i, own = v => (v === 1 ? id : v), move = v => (Array.isArray(v) ? v.map(move) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /Action$/.test(k) ? x : move(x)])) : own(v));
    Object.entries(move(def)).forEach(([key, list]) => { inOne[key] = (inOne[key] || []).concat(list); });
    (o.openings ? [] : [id]).forEach(x => also.openings.push(x));
    (o.mustStayOn || []).forEach(() => also.mustStayOn.push(id));
    (o.notRoomTemp || []).forEach(() => also.notRoomTemp.push(id));
    all.push([kind, { ...thing, id }]);
});
for (const way of ["answers", "reports an error", "is out of reach, an error to its plugin", "does not answer, no error to its plugin", "is disabled in Indigo"]) {
    const { card, red, top } = await both(inOne, all.map(([kind, d]) => WAYS[way](JSON.parse(JSON.stringify(d)), kind)).concat(beside), also);
    const n = Number((/(\d+) devices not answering/.exec(card.say) || [])[1] || (/not answering/.test(card.say) ? 1 : 0));
    const told = [...top.matchAll(/(\w+)(?: more)? things are not answering/gi)].reduce((sum, m) => sum + (Number(m[1]) || NUMBERS.indexOf(m[1].toLowerCase())), 0) + (top.match(/Cannot tell if/g) || []).length;
    if (table) console.log("in one room", way.padEnd(44), "card", card.fault ? "RED " : "    ", n, card.say.padEnd(60), "| page", red ? "RED " : "    ", told, top.slice(0, 200));
    else checkEq("every kind in one room, and it " + way + ": the card counts what the page counts, and is as red", [card.fault, n], [red, told]);
}
if (!table) done("a room's card and its page");
