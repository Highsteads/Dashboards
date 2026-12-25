// Filename:    test_home_view.mjs
// Description: Node contract test for HomeView (home-view.js), the words and
//              sums of the Home page. It loads the real rules the module
//              leans on, so a door, a radiator or a plan run is read exactly
//              as its own page reads it. Every name and figure is made up.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_home_view.mjs   (exit 0 = pass)

import { today, NONE } from "./lib/money.mjs";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ZONE = "Europe/London";
const NOW = Date.parse("2026-12-22T17:37:00Z");
const SIGEN_ID = 900;

function load(now) {
    const ctx = { INDIGO_CONFIG: { serverTz: ZONE, sigenDeviceId: SIGEN_ID, contactSilent: { hours: 24 } },
                  console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${now};`, ctx);
    for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "energy-calc.js",
                     "nightcheck-view.js", "floorplan-view.js", "plan-view.js", "weather-view.js", "alerts-view.js", "home-view.js"]) {
        vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx, { filename: f });
    }
    return ctx;
}
const ctx = load(NOW);
const H = ctx.HomeView;
check(!!H, "home-view.js loads after the rules it leans on");

// Values built inside the vm have its own prototypes: compare as JSON.
const eq = (got, want, what) => {
    const a = JSON.stringify(got), b = JSON.stringify(want);
    check(a === b, what + (a === b ? "" : "  got " + a + " want " + b));
};
const text = segs => segs.map(s => s.t).join("");
const iso = ms => new Date(ms).toISOString();
const at = s => Date.parse(s);
const stamp = ms => {
    const p = {};
    for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date(ms))) p[x.type] = x.value;
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
};

/* ── a made-up house ─────────────────────────────────────────────── */
const seen = stamp(NOW - 60000);
const dev = (id, name, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "x",
    onState: null, states: {}, lastChanged: seen }, o);
const contact = (id, name, open, o) => dev(id, name, Object.assign({ deviceTypeId: "z2mContactSensor", onState: open,
    states: { contact: !open, lastSeen: seen } }, o));
const lock = (id, name, locked) => dev(id, name, { deviceTypeId: "zwLockType", onState: locked, states: { onOffState: locked } });
const garage = (id, state) => dev(id, "Garage Door", { deviceTypeId: "garageDoor", states: { doorState: state } });
const zone = (id, name, o) => dev(id, name, { deviceTypeId: "ramsesZoneThermostat", states: Object.assign({
    temperatureInput1: 18.5, setpointHeat: 18, hvacHeaterIsOn: false, temperatureSeenEpoch: NOW / 1000 - 60 }, o) });
const light = (id, name, on, o) => dev(id, name, Object.assign({ deviceTypeId: "z2mLight", onState: on }, o));
const presence = (id, name, where, o) => dev(id, name, Object.assign({ deviceTypeId: "unifiClient", states: { presence: where } }, o));
const motion = (id, name, on) => dev(id, name, { deviceTypeId: "z2mMotion", onState: on, states: { lastSeen: seen } });
const thermo = (id, name, t) => dev(id, name, { deviceTypeId: "z2mSensor", states: { temperature: t, lastSeen: seen } });

const CHOSEN = { openings: [1, 2], locks: [10], garages: [20] };
const doors = o => {
    o = o || {};
    return [contact(1, "Kitchen Window", !!o.window), contact(2, "Front Door", !!o.front),
            lock(10, "Front Door Lock", o.lock === undefined ? true : o.lock),
            garage(20, o.garage || "closed")];
};
const night = (devices, o) => Object.assign({ devices, setup: CHOSEN, lastGoodMs: NOW - 5000, fromCache: false, down: false, nowMs: NOW }, o);
const say = (devices, o, parts) => H.answer(night(devices, o), Object.assign({ siteName: "Our House", devices }, parts));

/* ── the sentence ────────────────────────────────────────────────── */
let a = say(doors());
eq([a.kind, a.title, text(a.line), a.href], ["shut", "Everything is shut and locked.", "", "nightcheck.html"], "all shut and locked");
a = H.answer(night(doors(), { setup: { openings: [1, 2], locks: [], garages: [] } }), { devices: doors() });
eq(a.title, "Everything is shut.", "no lock in the list: no claim about locks");
a = say(doors({ window: true }));
eq([a.title, text(a.line)], ["The kitchen window is open.", "Everything else is shut."], "one thing open");
eq(a.told, [1], "the open thing is named as told");
a = say(doors({ window: true, lock: false }));
eq([a.title, text(a.line)], ["Two things are open or unlocked.", "The front door is unlocked and the kitchen window is open."], "two things: the lock is named first");
a = say(doors({ window: true, front: true, lock: false }));
eq(a.title, "Three things are open or unlocked.", "three things");
a = say(doors({ window: true, front: true }));
eq(a.title, "Two things are open.", "nothing unlocked: the word is left out");
for (const [state, words] of [["open", "The garage door is open."], ["stuck", "The garage door is stuck part way."],
                              ["opening", "The garage door is opening."], ["closing", "The garage door is closing."]]) {
    eq(say(doors({ garage: state })).title, words, "garage " + state);
}
/* How long it has been open, from the plugin's own record, and a line that
   stays a line however much is open. */
const sinceAt = (zone, map) => zone.DashUI.noteOpenSince(Object.fromEntries(Object.entries(map).map(([k, ms]) => [k, ms / 1000])), NOW / 1000, NOW);
sinceAt(ctx, { 1: at("2026-12-22T16:10:00Z"), 2: at("2026-12-21T21:00:00Z") });
eq(text(say(doors({ window: true })).line), "It has been open since 4:10pm. Everything else is shut.", "one thing open, and since when");
eq(text(say(doors({ window: true, front: true, lock: false })).line),
   "The front door is unlocked, the kitchen window has been open since 4:10pm and the front door has been open since 9pm yesterday.", "three things, those that are timed with their times");
eq(text(say(doors({ garage: "opening" })).line), "Everything else is shut.", "a door on its way is not given a time");
sinceAt(ctx, { 1: at("2026-12-20T09:30:00Z") });
eq(text(say(doors({ window: true })).line), "It has been open since Sunday at 9:30am. Everything else is shut.", "days ago");
sinceAt(ctx, {});
const twelve = Array.from({ length: 11 }, (_, i) => contact(200 + i, "Window " + (i + 1), true)).concat(garage(20, "open"), lock(10, "Front Door Lock", true));
const wide = { openings: twelve.slice(0, 11).map(d => d.id), locks: [10], garages: [20] };
sinceAt(ctx, { 200: at("2026-12-22T16:10:00Z") });
a = say(twelve, { setup: wide });
eq([a.title, text(a.line)], ["Twelve things are open.", "The garage door, the window 1, the window 2 and nine more."],
   "twelve things open: three are named, the garage door among them");
eq([a.open.length, a.told.length], [12, 12], "and all of them are handed on, to be listed");
let listed = H.things({ nowMs: NOW, devices: twelve, devicesAt: NOW }, a.told, a.open);
eq([listed.items.length, listed.pill, listed.tone, listed.count], [12, "See all 12", "bad", 0], "the list that opens has all twelve");
eq([listed.items[0].say, listed.items[1].say, listed.items[1].detail, listed.items[2].detail],
   ["The garage door is open", "The window 1 is open", "Since 4:10pm.", ""], "each with its time where it is known");
listed = H.things({ nowMs: NOW, devices: twelve.concat(dev(70, "Hall Plug", { errorState: "no ack" })), devicesAt: NOW }, a.told, a.open);
eq([listed.pill, listed.items.length, listed.items[12].say], ["See all 12, and 1 other thing to look at", 13, "Hall Plug is reporting an error"], "and whatever else there is, after them");
sinceAt(ctx, {});
let silent = doors({ lock: null });
silent[2] = dev(10, "Front Door Lock", { deviceTypeId: "zwLockType", errorState: "no ack", onState: true, states: { onOffState: true } });
a = say(silent);
eq([a.kind, a.title, text(a.line)], ["unknown", "Cannot tell if the house is shut.",
    "No answer from the front door lock. Everything else is shut."], "a silent lock: never 'shut'");
const both = silent.slice();
both[0] = contact(1, "Kitchen Window", true);
a = say(both);
eq([a.title, text(a.line)], ["The kitchen window is open.", "No answer from the front door lock."], "something open wins; the silent one follows");
eq(H.answer(night(doors(), { asking: true }), { devices: doors() }).kind, "waiting", "which doors count is not known yet: nothing is said");
/* Water on a floor is said before any door, here and on Night check. */
{
    const rooms = [{ name: "En Suite", wet: true, href: "room.html?room=En%20Suite" }, { name: "Bedroom 2", wet: true, href: "x" }, { name: "Hall", wet: false }];
    const one = H.answer(night(doors()), { devices: doors(), rooms: rooms.slice(0, 1) }), two = H.answer(night(doors({ window: true })), { devices: doors(), rooms });
    eq([one.title, text(one.line), one.href], ["Water was found in the En Suite.", "Everything is shut and locked.", "room.html?room=En%20Suite"], "one wet room: the doors after it, and the way to that room");
    eq([two.title, two.href], ["Water was found in the En Suite and in Bedroom 2.", "menu.html?g=rooms"], "two: the way to every room");
    check(text(two.line).startsWith("The kitchen window is open. "), "and what is open is still said: " + text(two.line));
    eq([one.plain.title, one.plain.href], ["Everything is shut and locked.", "nightcheck.html"], "the answer without it is kept, for the page that says it itself");
    const none = H.answer(night(doors(), { guest: true }), { siteName: "Our House", devices: doors(), rooms: rooms.slice(0, 1) });
    eq([none.title, text(none.line)], ["Water was found in the En Suite.", ""], "a house whose doors are not told of: the water alone, and not the house's name after it");
    eq(H.answer(night(doors(), { lastGoodMs: NOW - 5 * 60000 }), { devices: doors(), rooms }).title, "Cannot tell: the readings have stopped.", "readings that have stopped say nothing of water either");
}
check(!/counted for now/.test(text(H.answer(night(doors(), { unread: true }), { devices: doors() }).line)), "all shut is all shut, whichever ones count");
const gone = H.answer(night(doors(), { setup: { openings: [1, 2, 777], locks: [10], garages: [] } }), { devices: doors() });
eq([gone.title, text(gone.line)], ["Cannot tell if the house is shut.", "A chosen sensor is no longer in the house. Everything else is shut."],
   "a chosen sensor that has gone is not shut");
a = say([light(30, "Hall Lamp", true)], { setup: null });
eq([a.kind, a.title], ["site", "Our House"], "nothing with an opening: the site's name");
a = say(doors(), { setup: null });
eq(a.title, "Everything is shut and locked.", "without a chosen list, Night check's default");
a = say(doors(), { fromCache: true });
eq([a.kind, a.title], ["stopped", "Cannot tell: the readings have stopped."], "a cached copy");
a = say(doors(), { lastGoodMs: NOW - 31000 });
eq(a.kind, "stopped", "no good reading for 31 seconds");
eq(say(doors(), { lastGoodMs: NOW - 29000 }).kind, "shut", "29 seconds is still live");
a = say(doors({ window: true }), { lastGoodMs: NOW - 120000 });
check(a.title === "Cannot tell: the readings have stopped." && text(a.line) === "No reading has come for 2 minutes. It last read something open at 5:35pm.", "stopped, with what was last seen");
// Hours later every sensor in the old list would seem silent: what was made
// of it while it was fresh is what is told, with its day.
const was = (hours, o) => text(say(doors({ window: true }), Object.assign({ lastGoodMs: NOW - hours * 3600000, down: true }, o)).line);
eq(was(9, { lastVerdict: { level: "good" } }), "The house cannot be reached. It last read all shut at 8:37am.", "what the last reading was taken for");
eq(was(24, { lastVerdict: { level: "good" } }), "The house cannot be reached. It last read all shut at 5:37pm yesterday.", "with its day");
eq(was(72, { lastVerdict: { level: "good" } }), "The house cannot be reached. It last read all shut on Saturday at 5:37pm.", "days ago");
const heard30h = doors({ window: true }).map(d => d.states.lastSeen ? Object.assign(d, { states: { contact: d.states.contact, lastSeen: stamp(NOW - 30 * 3600000) } }) : d);
eq(text(say(heard30h, { lastGoodMs: NOW - 29 * 3600000, down: true }).line), "The house cannot be reached. It last read something open at 12:37pm yesterday.",
   "a list first judged now is judged as it was read: its sensors had not gone silent then");
a = say(doors());
eq([a.verdict.level, say(doors({ window: true })).verdict.level, say(doors(), { lastGoodMs: NOW - 31000, lastVerdict: a.verdict }).verdict], ["good", "bad", a.verdict], "each answer hands it on");
// Shown again on a slow line: the house has been asked, and has not stopped.
a = say(doors({ window: true }), { lastGoodMs: NOW - 9 * 3600000, openedMs: NOW - 8000, lastVerdict: { level: "good" } });
eq([a.kind, a.title, text(a.line)], ["stopped", "Cannot tell yet: asking the house.", "It last read all shut at 8:37am."], "asked, and not answered yet");
eq([{ openedMs: NOW - 21000 }, { openedMs: NOW - 8000, down: true }, { openedMs: NOW - 10 * 3600000 }].map(o => say(doors(), Object.assign({ lastGoodMs: NOW - 9 * 3600000 }, o)).title),
   Array(3).fill("Cannot tell: the readings have stopped."), "after twenty seconds, with a house out of reach, or on a page that stayed in view they have");
eq(say(null, { lastGoodMs: 0 }).kind, "waiting", "nothing read yet says nothing");
eq(say(null, { lastGoodMs: 0, down: true }).title, "Cannot tell: the readings have stopped.", "nothing read and Indigo unreachable");
eq(say(null, { lastGoodMs: 0, openedMs: NOW - 19000 }).kind, "waiting", "nor for twenty seconds after the page is opened");
a = say(null, { lastGoodMs: 0, openedMs: NOW - 21000 });
eq([a.kind, a.title, text(a.line)], ["stopped", "Cannot tell: no reading yet.", "The house has not sent its readings since this page was opened. Still asking."], "after that it says that none has come");
eq(say(null, { lastGoodMs: 0, openedMs: NOW - 21000, down: true }).title, "Cannot tell: the readings have stopped.", "a house out of reach keeps its own words");
eq(say(doors(), { lastGoodMs: NOW - 1000, openedMs: NOW - 3600000 }).kind, "shut", "a page open for an hour with a reading is not waiting");

/* ── the line under it ───────────────────────────────────────────── */
const room = (name, temp, o) => Object.assign({ name, temp, marked: false, outside: false, unheated: false }, o);
const weather = { temp: 2.6, tempText: "2.6°", source: "station" };
const heatHouse = (n, extra) => doors().concat(Array.from({ length: 3 }, (_, i) => zone(50 + i, "Zone " + i + " Radiator", { hvacHeaterIsOn: i < n })), extra || []);
const rj = { rooms: { Lounge: { radiators: [50, 51, 52] } } };
const rooms2 = [room("Lounge", 18), room("Study", 16.6), room("Garden", 3, { outside: true }), room("Garage", 8, { unheated: true }),
                room("Hall", 25, { marked: true })];
a = say(heatHouse(2), null, { rooms: rooms2, weather, roomsJson: rj });
eq(text(a.line), "17.3° indoors on average and 2.6° outside. Two radiators are heating.", "temperatures and radiators");
eq(a.line.filter(s => s.b).map(s => s.t), ["17.3°", "2.6°"], "the figures are marked strong");
eq([a.indoorRooms, a.calling], [["Lounge", "Study"], 2], "only warmed rooms with their own sensor are averaged");
eq(text(say(heatHouse(1), null, { roomsJson: rj }).line), "One radiator is heating.", "singular");
eq(text(say(heatHouse(0), null, { roomsJson: rj }).line), "No radiators are heating.", "none calling");
const oneRoom = say(doors(), null, { rooms: [room("Lounge", 18)], weather: { temp: null, tempText: "" } });
eq(text(oneRoom.line), "18.0° indoors.", "one room, no outside reading, no radiators");
eq(text(say(doors(), null, { weather: { temp: 0, tempText: "0.0°", source: "station" } }).line), "0.0° outside.", "exactly nought");
const minus = say(doors(), null, { rooms: [room("Lounge", -0.04)] });
eq(text(minus.line), "0.0° indoors.", "never -0.0");
const cold = heatHouse(2);
cold[cold.length - 1] = zone(52, "Zone 2 Radiator", { temperatureSeenEpoch: NOW / 1000 - 4 * 3600, hvacHeaterIsOn: true });
eq(text(say(cold, null, { roomsJson: rj }).line), "Two radiators are heating. One radiator is not answering.", "a silent radiator is not counted and is said");
eq(text(say(doors().concat(zone(50, "A", { trvStatus: "silent" })), null, { roomsJson: { rooms: { L: { radiators: [50] } } } }).line),
   "Cannot tell if any radiator is heating.", "all silent: no claim");
const late = heatHouse(2);
late[late.length - 1] = zone(52, "Zone 2 Radiator", { temperatureSeenEpoch: NOW / 1000 - 4 * 3600, hvacHeaterIsOn: true, lastSeen: seen });
eq(text(say(late, null, { roomsJson: rj }).line), "Two radiators are heating. One radiator has sent no temperature for hours.", "one that answers and has not measured is not called silent, as on Heating");
eq(text(say(late.concat(zone(53, "Zone 3 Radiator", { trvStatus: "silent" })), null, { roomsJson: { rooms: { Lounge: { radiators: [50, 51, 52, 53] } } } }).line),
   "Two radiators are heating. One radiator is not answering. One radiator has sent no temperature for hours.", "one of each");
{
    // A floor's own thermostat (Settings, "Not a room temperature") is no radiator.
    const floor = on => zone(54, "Bathroom Floor Heating", { hvacHeaterIsOn: on }), rj4 = { rooms: { Lounge: { radiators: [50, 51, 52, 54] } } };
    const says = (n, on, r) => text(say(heatHouse(n, floor(on)), null, { roomsJson: r || rj4 }).line);
    ctx.INDIGO_CONFIG.notRoomTemp = [54];
    eq([says(2, true), says(0, true), says(1, false)], ["Two radiators are heating. The Bathroom Floor Heating is on.", "No radiators are heating. The Bathroom Floor Heating is on.", "One radiator is heating."],
       "a floor is told of by its name while it is on, and never counted as a radiator");
    eq(say(heatHouse(2, floor(true)), null, { roomsJson: rj4 }).calling, 2, "nor in the count that other pages read");
    eq([true, false].map(on => says(0, on, { rooms: { Bath: { radiators: [54] } } })), ["The heating is running.", "The heating is not running."],
       "unless it is all the heating there is, and then it is not called a radiator");
    delete ctx.INDIGO_CONFIG.notRoomTemp;
}

/* ── greeting and people ─────────────────────────────────────────── */
const people = [presence(60, "Presence - Alex", "home"), presence(61, "Presence - Sam", "home")];
let o = H.over(NOW, people);
eq([o.greeting, o.date, o.people, o.clock], ["Good evening.", "Tuesday 22 December.", "Alex and Sam are at home.", "5:37pm"], "greeting, date, two at home");
eq(o.text, "Good evening. Tuesday 22 December.", "joined");
people[1] = presence(61, "Presence - Sam", "away");
eq(H.over(NOW, people).people, "Alex is at home, Sam is out.", "one in, one out");
people[0] = presence(60, "Presence - Alex", "away");
eq(H.over(NOW, people).people, "Alex and Sam are out.", "both out");
eq(H.over(NOW, [presence(60, "Presence - Alex", "home"), presence(61, "Presence - Sam", "unknown")]).people, "Alex is at home.", "cannot say: left out");
eq(H.over(NOW, [presence(60, "Alex iPhone 9", "home"), presence(61, "Presence - Sam", "home", { enabled: false })]).people, "Alex is at home.", "disabled left out; phone words trimmed");
eq(H.over(NOW, [presence(60, "Presence - Alex", "home", { errorState: "x" })]).people, "", "a device in error cannot say");
eq(H.over(NOW, []).people, "", "no presence devices");
const greet = z => H.over(at(z), []).greeting;
eq([greet("2026-12-22T04:59:00Z"), greet("2026-12-22T05:00:00Z"), greet("2026-12-22T12:00:00Z"), greet("2026-12-22T17:00:00Z")],
   ["Good night.", "Good morning.", "Good afternoon.", "Good evening."], "the four greetings");
o = H.over(at("2026-06-22T23:30:00Z"), []);
eq([o.greeting, o.date, o.clock], ["Good night.", "Tuesday 23 June.", "12:30am"], "summer time: the house's clock, past midnight");

/* ── things to look at ───────────────────────────────────────────── */
const src = o => Object.assign({ nowMs: NOW, devices: doors(), devicesAt: NOW - 1000, battery: { ok: true, items: [], history: true, threshold: 20 },
    batteryAt: NOW - 1000, log: { errors: 0, rows: [] }, logAt: NOW - 1000, insights: { ok: true, generated: NOW / 1000 - 60, insights: [],
    checked: { devices: 14, sensors: 31, batteries: 60, rooms: 1 } }, insightsAt: NOW - 1000, hasCameras: false, heavyStarted: true }, o);
let t = H.things(src());
eq([t.count, t.pill, t.tone, t.unchecked], [0, "", "", []], "nothing to look at");
eq(t.notes, ["Nothing out of the ordinary in devices, battery levels, the Indigo log and the usual behaviour of 14 devices, 31 sensors, 60 batteries and the temperature in 1 room."],
   "F-008: the usual-behaviour check says how much it covered");
const err = doors().concat(dev(70, "Hall Plug", { errorState: "no ack" }));
t = H.things(src({ devices: err }));
eq([t.count, t.pill, t.items[0].kind, t.items[0].href], [1, "1 thing to look at", "error", "system-health.html"], "one thing");
eq(t.items[0].say, "Hall Plug is reporting an error", "named");
eq(t.tone, "bad", "something that has failed is red");
const later = o => H.things(src(o)).tone;
/* Out of reach: the tile says "Not answering", and the list says the same of it. It turned the button red
   whenever the car with the battery monitor in it was out (23-12-2026). */
const noAnswer = (id, name) => dev(id, name, { errorState: "unreachable", onState: true });
t = H.things(src({ devices: doors().concat(noAnswer(71, "Car Battery Monitor")) }));
eq([t.pill, t.tone, t.items[0].say, t.items[0].href], ["1 thing to look at", "warn", "Car Battery Monitor is not answering", "system-health.html"], "a device out of reach can wait");
{
    const radiator = Object.assign(noAnswer(74, "Den Radiator"), { class: "indigo.ThermostatDevice" });
    eq([noAnswer(71, "Car Battery Monitor"), radiator, Object.assign(noAnswer(75, "Den Lock"), { deviceTypeId: "zwLockType", states: { lockState: "locked" } })].map(d => H.things(src({ devices: doors().concat(d) })).tone),
       ["warn", "bad", "bad"], "out of reach can wait, but not a radiator or a lock: each is red on its own row");
}
t = H.things(src({ devices: doors().concat(noAnswer(71, "Car Battery Monitor"), noAnswer(72, "Shed Plug")) }));
eq([t.count, t.items[0].say, t.items[0].detail], [1, "2 devices are not answering", "Car Battery Monitor and Shed Plug."], "two of them, named");
t = H.things(src({ devices: err.concat(noAnswer(71, "Car Battery Monitor")), battery: { ok: true, items: [{ name: "Door Sensor" }], history: true, threshold: 20 } }));
eq([t.tone, t.items.map(x => x.say)], ["bad", ["Hall Plug is reporting an error", "Car Battery Monitor is not answering", "The battery in Door Sensor is running low"]], "beside one that has failed: the failure first");
eq(H.things(src({ devices: doors().concat(noAnswer(71, "Car Battery Monitor")) }), [71]).count, 0, "not said again when the sentence has named it");
eq(H.things(src({ devices: doors().concat(dev(73, "Old Plug", { errorState: "unreachable", enabled: false })) })).count, 0, "one switched off in Indigo is not counted");
eq(later({ battery: { ok: true, items: [{ name: "Door Sensor" }], history: true, threshold: 20 } }), "warn", "a battery running low is not: have a look when you can");
eq(later({ insights: { ok: true, generated: NOW / 1000 - 60, checked: {}, insights: [{ level: "info", title: "Warmer than usual", detail: "" }] } }), "warn", "nor is something unusual");
eq(later({ devices: err, battery: { ok: true, items: [{ name: "Door Sensor" }], history: true, threshold: 20 } }), "bad", "one failure among them is enough");
eq(later({ log: { errors: 1, rows: [{ level: "error", source: "Web Server", message: "gone" }] } }), "bad", "an error in the log is a failure");
eq(H.things(src({ devices: doors({ window: true }) }), [1], [{ id: 1, words: "the kitchen window is open", since: "" }]).items, [],
   "what the sentence names is not listed again");
t = H.things(src({ devices: err }), [1]);
eq(t.pill, "1 other thing to look at", "the sentence already names an open thing");
t = H.things(src({ devices: err }), [70]);
eq([t.count, t.pill], [0, ""], "a thing told by the sentence is not told twice");
t = H.things(src({ devices: err, battery: { ok: true, items: [{ name: "Door Sensor" }], history: true, threshold: 20 } }), [1]);
eq([t.pill, t.items[1].kind], ["2 other things to look at", "battery"], "plural, a low battery is listed (F-005)");
t = H.things(src({ insights: { ok: true, generated: NOW / 1000 - 25 * 60, checked: {}, insights: [{ level: "warn", title: "Old news", detail: "" }] } }));
eq([t.count, t.askAgain, t.unchecked], [0, ["insights"], ["insights"]], "F-009: an old reply is neither shown nor called checked");
check(t.notes.some(n => /Not checked just now/.test(n)), "and it says so");
t = H.things(src({ insights: { ok: true, generated: NOW / 1000 - 19 * 60, insights: [], checked: {} } }));
eq([t.askAgain, t.unchecked], [[], []], "nineteen minutes old still counts");
t = H.things(src({ logAt: 0, log: null }));
eq([t.count, t.pill, t.unchecked], [0, "", ["log"]], "a failed check is not a clean bill");
check(t.notes.includes("Not checked just now: the Indigo log."), "today's wording");
t = H.things(src({ batteryAt: 0, battery: null }));
eq(t.notes, ["Nothing out of the ordinary in devices, the Indigo log and the usual behaviour of 14 devices, 31 sensors, 60 batteries and the temperature in 1 room.",
             "Not checked just now: battery levels."], "the levels not read, though the batteries' usual behaviour was: the two lines do not deny each other");
t = H.things(src({ insights: { ok: true, generated: NOW / 1000, checked: {}, insights: [
    { level: "info", kind: "temp", deviceId: 1, title: "Already said", detail: "" },
    { level: "warn", kind: "battery", deviceId: 1, title: "Battery falling fast", detail: "" }] } }), [1]);
eq(t.items.map(i => i.say), ["Battery falling fast"], "a told device's battery is still news");

/* ── battery ─────────────────────────────────────────────────────── */
const run = (action, start, end, a1, b) => ({ action, start: iso(start), end: iso(end), socStartPct: a1, socEndPct: b });
const planOf = runs => ({ available: true, stopped: "", madeAt: iso(NOW - 60000), slots: [{}], ownReservePct: 15, reservePct: 50, runs,
    summary: { fullNow: false, fullAt: null, lowestAt: iso(at("2026-12-23T02:00:00Z")), lowestPct: 21 } });
const status = (o) => Object.assign({ battery: { soc_pct: 54 }, solar: {}, grid: {}, home: {} }, o);
const bat = (plan, s, o) => H.battery(s || status(), plan, NOW, o);
let b = bat(planOf([run("self", NOW - 3600000, at("2026-12-23T02:00:00Z"), 54, 21), run("charge", at("2026-12-23T02:00:00Z"), at("2026-12-23T05:00:00Z"), 21, 100)]));
eq([b.pct, b.pctText, b.reservePct, b.low, b.line, b.stale], [54, "54%", 15, false, "About 21% at 2am, then it charges.", false],
   "the reserve is the battery's own, not the power cut's hold");
eq(bat(planOf([run("charge", NOW - 3600000, at("2026-12-22T19:00:00Z"), 21, 100)])).line, "Charging at the cheap rate until 7pm.", "charging");
eq(bat(planOf([run("sell", NOW - 3600000, at("2026-12-22T19:00:00Z"), 80, 43)])).line, "Selling until 7pm, then about 43%.", "selling");
eq(bat(planOf([run("hold", NOW - 3600000, at("2026-12-22T19:00:00Z"), 80, 80)])).line, "Holding its charge until 7pm.", "holding");
eq(bat(planOf([run("self", NOW - 3600000, at("2026-12-22T18:00:00Z"), 54, 50), run("sell", at("2026-12-22T18:00:00Z"), at("2026-12-22T19:00:00Z"), 50, 30)])).line,
   "Selling from 6pm to 7pm.", "a sale still to come");
for (const [who, line] of [["a storm warning (yellow)", "The plan waits: a storm warning (yellow)."], ["a free hour", "Selling from 6pm to 7pm."]])
    eq(bat({ ...planOf([run("self", NOW - 3600000, at("2026-12-22T18:00:00Z"), 54, 50), run("sell", at("2026-12-22T18:00:00Z"), at("2026-12-22T19:00:00Z"), 50, 30)]), standingAside: who }).line,
       line, "no sale is promised while a warning has the inverter: " + who);
eq(bat(planOf([])).line, "About 21% at 2am.", "no charge ahead: the lowest point");
eq(bat(null).line, "The battery plan has not arrived.", "no plan");
eq(bat({ available: false, stopped: "x" }).line, "There is no battery plan at the moment.", "no plan at the moment");
eq(bat({ ...planOf([]), madeAt: iso(NOW - 3 * 3600000) }).line, "The battery plan is out of date.", "old plan");
eq(bat(planOf([]), status({ battery: { soc_pct: 18 } })).low, true, "near its reserve");
eq(bat(planOf([]), status({ battery: { soc_pct: 19 } })).low, false, "not near it");
eq(bat(planOf([]), status({ battery: { soc_pct: 0 } })).pctText, "0%", "nought per cent is a reading");
b = H.battery(null, planOf([]), NOW);
eq([b.pctText, b.stale, b.line], ["—", true, "Not live: SigenEnergyManager is not answering."], "no status");
b = H.battery(status(), planOf([]), NOW, { statusAtMs: NOW - 121000 });
eq([b.pctText, b.stale], ["—", true], "an old status is not shown as now");
eq(H.battery(status(), null, NOW, { available: false }), null, "no battery, no card");

/* ── money ───────────────────────────────────────────────────────── */
const day = (o, more) => status({ money_today: today({ date: "2026-12-22", std: 464, bought: 500, sold: 184, held: 164, heldKwh: 10, ...o }), ...more });
let m = H.money(day(), NOW);
eq([m.title, m.figure, m.value, m.good, m.cost], ["Better off today", "£2.51", 2.51, true, 3.77], "the plugin's own figure: standard, less the cost, and what the battery holds");
eq([m.costLabel, m.costText, m.standardText, m.heldText], ["Cost so far", "£3.77", "£4.64", "£1.64"], "and its parts");
eq([m.line, m.why], ["Cost £3.77 so far, against £4.64 on the standard tariff.", "Held in the battery, worth £1.64."], "in words");
// What is read on a phone adds up to the headline, to the penny.
const sumOf = x => { const n = [...(x.line + " " + x.held).matchAll(/(?:£(\d+\.\d\d)|(\d+)p)/g)].map(q => q[1] ? Math.round(Number(q[1]) * 100) : Number(q[2]));
    return n[1] - (/^Paid you/.test(x.line) ? -n[0] : n[0]) + (/^Held/.test(x.held) ? n[2] : /^Taken/.test(x.held) ? -n[2] : 0); };
for (const o of [{}, { held: -121, heldKwh: -8 }, { held: 0, heldKwh: 0 }, { sold: 900 }, { sold: 900, held: -30 }, { std: 1, bought: 0, sold: 0, standing: 61 }, { bought: 47, sold: 0, standing: 0 }]) {
    const x = H.money(day(o), NOW);
    eq(sumOf(x), Math.round(x.value * 100), "the sentence adds up to the headline: " + JSON.stringify(o));
}
// The bars agree with it: from the end of the solid part to the end of the standard tariff's is what the house is better off by.
eq(m.bars, { cost: 46, held: 35, standard: 100 }, "what is held is the end of the cost's bar");
eq(H.money(day({ held: -121, heldKwh: -8 }), NOW).bars, { cost: 76, held: 24, standard: 93 }, "and what was taken from the battery is added to it");
eq(H.money(day({ held: 500 }), NOW).bars, { cost: 0, held: 81, standard: 100 }, "all of what was bought, and more, is still there");
eq(H.money(day({ sold: 900 }), NOW).bars, { cost: 0, held: 0, standard: 100 }, "a day that paid has no bar of cost");
eq(H.money(day({ held: 0, heldKwh: 0 }), NOW).why, "", "a battery that is level: nothing to add");
eq(H.money(day({ sold: 900, held: -30 }), NOW).bars, { cost: 0, held: 0, standard: 100 }, "nor has one that paid with less left in the battery");
eq(H.money(day({ sold: 600, held: -100 }), NOW).bars, { cost: 0, held: 13, standard: 100 }, "but where the battery gave more than the day paid, the rest is a cost");
m = H.money(day({ held: -121, heldKwh: -8 }), NOW);
eq([m.title, m.figure, m.good, m.why], ["Worse off today", "34p", false, "Taken from the battery, worth £1.21."], "worse off: no green, and why");
m = H.money(day({ sold: 900 }), NOW);
eq([m.costLabel, m.costText, m.line], ["Paid you so far", "£3.39", "Paid you £3.39 so far, where the standard tariff would have cost £4.64."], "a day that has paid");
eq([H.money(day({ std: 377, held: 0 }), NOW)].map(x => [x.title, x.figure, x.good]), [["Better off today", "0p", false]], "nought is not worse, and not green");
for (const why of ["no_region", "no_prices"]) {
    m = H.money(day({ state: why, std: null, better: null, unitP: null }), NOW);
    eq([m.title, m.figure, m.value, m.why, m.bars, m.standardText], ["Electricity today", "£3.77", null, "There is no standard price to compare it with.", null, ""], "no price to compare with: the cost, and no saving of nought. " + why);
    eq(H.money(day({ state: why, std: null, better: null, sold: 900 }), NOW).title, "Electricity paid you today", "and a day that paid");
}
for (const block of [undefined, { ...NONE, date: "2026-12-22", state: "adding" }]) {
    m = H.money(status({ money_today: block, octopus_sessions: { free_hour_credits: [{ date: "2026-12-22", state: "awaiting", hours: 1, owed_p: 250 }] } }), NOW);
    eq([m.title, m.figure, m.why, m.line, m.bars, m.costText], ["Better off today", "—", "Adding it up.", "", null, ""], "the first seconds after a start: a dash and no figure to be changed a moment later");
}
m = H.money(day({ state: "failed", std: null, better: null, unitP: null }), NOW);
eq([m.title, m.figure, m.value, m.line, m.why, m.bars], ["Better off today", "—", null, "Cost £3.77 so far.", "Today’s saving could not be worked out.", null], "the sum could not be done: the cost, and why there is no more");
eq([H.money(status({ money_today: null }), NOW)].map(x => [x.figure, x.why]), [["—", "Today’s saving could not be worked out."]], "nor is a block that is null still being added up");
m = H.money(day({ state: "partial", better: null }), NOW);
eq([m.figure, m.value, m.why, m.costText], ["—", null, "Only part of today was counted, so there is no saving to give.", "£3.77"], "part of a day");
m = H.money(day({ state: "partial", better: null, held: null, heldKwh: null, missing: ["battery"] }), NOW);
eq([m.why, m.bars, m.held], ["What the battery holds is not known, so there is no saving to give yet.", { cost: 81, held: 0, standard: 100 }, ""], "the battery not read");
eq(H.money(day({ state: "partial", better: null, std: null, missing: ["house"] }), NOW).why, "A reading is missing, so there is no saving to give yet.", "another not read");
eq(H.money(day({ state: "partial", ...NONE, standing: 61, missing: ["import", "export", "house", "battery"] }), NOW).why, "Today\u2019s figures are not ready yet.", "none read");
eq(H.money(null, NOW).figure, "—", "no status");
eq(H.money(day(), NOW, { statusAtMs: NOW - 121000 }).figure, "—", "old status");
eq(H.money(day(), NOW, { available: false }), null, "no battery manager, no card");

/* ── what Octopus owes for a free hour ───────────────────────────── */
{
    const claim = (date, state, hours, o) => ({ date, state, hours, expected_p: 305, paid_p: 0, owed_p: 305, ...o });
    const due = (rows, days, more) => H.owed({ octopus_sessions: { free_hour_credits: rows, upcoming: [], ...more } }, NOW, days);
    const D = "2026-12-22";
    eq(due([claim(D, "awaiting", 1)]), { pence: 305, hours: 1, say: "Not in this yet: about £3.05 that Octopus owes for a free hour." }, "one hour today");
    eq(due([claim(D, "awaiting", 2, { owed_p: 610 })]).say, "Not in this yet: about £6.10 that Octopus owes for two free hours.", "two");
    eq(due([claim(D, "short", 2, { owed_p: 84 })]).say, "Not in this yet: about 84p that Octopus owes for two free hours.", "part of it paid: what is left");
    eq([due([claim(D, "paid", 1)]), due([claim(D, "nothing_due", 1)]), due([]), H.owed(null, NOW), H.owed({}, NOW)], [null, null, null, null, null], "paid, nothing due, none: no words");
    eq(due([claim(D, "measuring", 2, { expected_p: null, owed_p: null })]), { pence: null, hours: 2, say: "Not in this yet: what Octopus owes for two free hours." }, "not worked out yet: no figure");
    const old = [claim("2026-12-20", "late", 1), claim("2026-12-06", "paid", 2), claim("2026-11-01", "awaiting", 1, { owed_p: 100 })];
    eq([due(old), due(old, { from: "2026-12-01", to: "2026-12-31" }).pence, due(old, { from: "2026-11-01", to: "2026-12-21" })], [null, 305, { pence: 405, hours: 2, say: "Not in this yet: about £4.05 that Octopus owes for two free hours." }], "only the days that the figure has in it");
    // An hour is a claim once it is over. While it runs the booking says so.
    const hour = (from, joined = true) => ({ direction: "WEEKEND_HAPPY_HOUR", joined, start: new Date(NOW + from * 3600000).toISOString(), end: new Date(NOW + (from + 1) * 3600000).toISOString() });
    eq(due([], null, { upcoming: [hour(-0.5)] }).say, "Not in this yet: what Octopus owes for a free hour.", "running now");
    eq([due([], null, { upcoming: [hour(0.5)] }), due([], null, { upcoming: [hour(-0.5, false)] })], [null, null], "still to come, or not booked: nothing yet");
    eq(due([claim(D, "awaiting", 1)], null, { upcoming: [hour(-1.5), hour(-0.5)] }), { pence: null, hours: 2, say: "Not in this yet: what Octopus owes for two free hours." }, "the second of two running, the first worked out");
    eq(due([claim(D, "awaiting", 1)], null, { upcoming: [hour(-1.5)] }).pence, 305, "the same hour is not counted twice");
    m = H.money(day({ held: 40 }, { octopus_sessions: { free_hour_credits: [claim(D, "awaiting", 1)], upcoming: [] } }), NOW);
    eq([m.owed, m.why], ["Not in this yet: about £3.05 that Octopus owes for a free hour.", "Held in the battery, worth 40p. Not in this yet: about £3.05 that Octopus owes for a free hour."], "and Home says it beside the figure that it makes look bad");
    m = H.money(day({ held: 0, event: true }), NOW);
    eq([m.owed, m.why], ["Not in this yet: what Axle pays for today’s grid event.", "Not in this yet: what Axle pays for today’s grid event."], "a grid event of today");
    m = H.money(day({ held: 0, event: true }, { octopus_sessions: { free_hour_credits: [claim(D, "awaiting", 1)], upcoming: [] } }), NOW);
    eq(m.owed, "Not in this yet: about £3.05 that Octopus owes for a free hour, and what Axle pays for today’s grid event.", "and a free hour: one sentence");
    eq(H.money(status({ money_today: { ...NONE, state: "adding", event: true } }), NOW).owed, "", "not while there is no figure at all");
}

/* ── power now ───────────────────────────────────────────────────── */
const sigen = o => dev(SIGEN_ID, "Plant", { states: Object.assign({ pvPowerWatts: 0, homePowerWatts: 800, gridPowerWatts: -200,
    batteryPowerWatts: -1000, batterySoc: 54, pvDailyKwh: 4 }, o), lastChanged: stamp(NOW - 60000) });
let p = H.power(status({ solar: { today_kwh: 8 } }), sigen(), NOW);
eq([p.live, p.note, p.house.w, p.battery.word, p.grid.word, p.solar.w, p.today.text, p.today.forecast, p.today.share],
   [true, "", 800, "Running the house and selling", "Selling", 0, "4.0 kWh", 8, 50], "live power");
{
    const batt = o => H.power(status(), sigen(o), NOW).battery.word;
    eq([batt({ gridPowerWatts: 0, batteryPowerWatts: -800 }), batt({ gridPowerWatts: 300, batteryPowerWatts: -500 }), batt({ gridPowerWatts: -30, batteryPowerWatts: -830 })],
       ["Running the house", "Running the house", "Running the house"], "nothing sold: it runs the house");
    eq(batt({ gridPowerWatts: -7900, batteryPowerWatts: -9350, homePowerWatts: 1450 }), "Running the house and selling", "the evening sale does both");
    eq(batt({ gridPowerWatts: -7900, batteryPowerWatts: -7000, homePowerWatts: 1000, pvPowerWatts: 1900 }), "Selling", "with the sun running the house it only sells");
    eq(batt({ gridPowerWatts: -300, batteryPowerWatts: -100, homePowerWatts: 1000, pvPowerWatts: 1200 }), "Giving", "a little beside the sun's own is named neither for the house nor as a sale");
    eq([199, 200].map(w => batt({ gridPowerWatts: -w, batteryPowerWatts: -800 - w })), ["Running the house", "Running the house and selling"], "a sale is named from 200 W, as in the sentence on Now");
    eq(batt({ gridPowerWatts: -300, batteryPowerWatts: 20, homePowerWatts: 1000, pvPowerWatts: 1300 }), "Not used", "the sun's alone is not the battery's");
    eq(batt({ gridPowerWatts: -300, batteryPowerWatts: -500, homePowerWatts: null }), "Running the house", "the house not known: nothing is guessed");
}
p = H.power(status(), sigen({ gridPowerWatts: 200, batteryPowerWatts: 1000 }), NOW);
eq([p.grid.word, p.battery.word], ["Buying", "Charging"], "the other way");
eq(H.power(status(), sigen({ gridPowerWatts: 10 }), NOW).grid.word, "Not used", "nothing crossing");
p = H.power(status(), sigen(), NOW, {});
eq(p.today.share, null, "no forecast, no share");
p = H.power(null, sigen(), NOW);
check(p.live === true, "the device alone is enough while it changes");
const stale = sigen(); stale.lastChanged = stamp(NOW - 3600000);
p = H.power(status(), stale, NOW);
eq([p.live, p.note], [false, "Not live: the Sigen readings have stopped changing. Last change at 4:37pm."], "stopped readings are said");
p = H.power(status({ solar: { from_arrays: true, power_w: 300 } }), sigen({ pvPowerWatts: 0, gridPowerWatts: 0, batteryPowerWatts: -500 }), NOW);
eq([p.solar.w, p.house.w], [300, 800], "shownPair: the arrays' figure, and a house that adds up");
p = H.power(null, null, NOW);
eq([p.live, p.house.text, p.note], [false, "—", "Not live: SigenEnergyManager is not answering."], "nothing to show");
eq(H.power(status(), sigen(), NOW, { available: false }), null, "no plant, nothing");

/* A list that has stopped coming is judged as it was read, and is not blamed
   on the battery, the energy plugin or the weather station. */
{
    const later = NOW + 9 * 3600000, was = { statusAtMs: NOW, readAtMs: NOW };
    p = H.power(status(), sigen(), later, was);
    eq([p.live, p.old, p.note, p.house.w], [false, true, "", 800], "power, nine hours on: the last figures, with no fault named");
    b = H.battery(status(), planOf([]), later, { ...was, device: sigen() });
    eq([b.pctText, b.old, b.known, b.stale, b.low, b.line], ["54%", true, true, true, false, ""], "and the battery");
    eq(H.battery(status(), planOf([]), NOW, { ...was, device: sigen() }).old, false, "not while it is fresh");
    b = H.battery(status(), planOf([]), later, { statusAtMs: later, readAtMs: NOW, device: sigen() });
    eq([b.old, b.stale], [false, false], "nor while the energy plugin still answers");
    b = H.battery(null, null, later, { statusAtMs: 0, readAtMs: later, device: { ...sigen(), lastChanged: stamp(later - 60000) } });
    eq([b.old, b.line], [false, "The battery plan has not arrived."], "a fresh list by itself is live");
    p = H.power(status(), stale, later, was);
    eq(p.note, "Not live: the Sigen readings have stopped changing. Last change at 4:37pm yesterday.", "a device that had stopped before that is still said, with its day");
    b = H.battery(status(), planOf([]), NOW, { statusAtMs: NOW - 121000, readAtMs: NOW, device: sigen() });
    eq([b.known, b.line], [false, "Not live: SigenEnergyManager is not answering. Last change at 5:36pm."], "the energy plugin alone gone: said, with the time of its last reading");
    eq(H.money(day(), later, was).why, "No reading since 5:37pm yesterday.", "money: when it was last known");
    eq(H.money(day(), NOW, { statusAtMs: NOW - 121000, readAtMs: NOW }).why, "SigenEnergyManager is not answering.", "the plugin alone gone");
}

/* ── weather ─────────────────────────────────────────────────────── */
const wx = (o) => [dev(80, "Outdoor", { states: Object.assign({ temperature: "2.6", temperatureUnit: "degC", humidity: "91", dewPoint: "2", lastUpdate: stamp(NOW - 60000) }, o) }),
    dev(81, "Wind", { states: { windSpeed: "5", windGust: "7", windSpeedUnit: "m/s", windDirectionCardinal: "WSW", lastUpdate: stamp(NOW - 60000) } }),
    dev(82, "Rain", { states: { rainDaily: "0", rainUnit: "mm", lastUpdate: stamp(NOW - 60000) } })];
const fc = { _writeTs: NOW / 1000 - 600, sunrise: at("2026-12-22T08:30:00Z") / 1000, sunset: at("2026-12-22T15:38:00Z") / 1000,
             today_min: 3, today_max: 6.6, today_summary: "Clear Sky", now_uvi: 0, now_conditions: "Clear Sky" };
let w = H.weather(fc, wx(), NOW);
eq([w.tempText, w.source, w.sourceNote, w.wind, w.rain, w.humidity, w.sky, w.sunrise, w.sunset],
   ["2.6°", "station", "", "11 mph WSW", "Dry", "91%", "Clear sky today.", "8:30am", "3:38pm"], "station first");
// NOW is 5:37pm, after sunset, when the station has measured what the day was.
eq(H.weather({ ...fc, sunset: NOW / 1000 + 60 }, wx(), NOW).sky, "Clear sky today, 3° to 7°.", "the forecast's range, until sunset");
eq([w.uv, w.uvNote], ["0", "forecast"], "F-018: a forecast UV says it is one");
check(w.feels !== "" && w.feels !== w.tempText, "wind chill said when it differs");
eq(H.weather(fc, wx({ temperature: "-0.04" }), NOW).tempText, "0.0°", "F-133: never -0");
eq(H.weather(fc, wx({ temperature: "0" }), NOW).tempText, "0.0°", "nought");
eq(H.weather(fc, wx({ temperature: "15" }), NOW).feels, "", "no chill when warm");
w = H.weather(fc, wx({ deviceOnline: false }), NOW);
eq([w.temp, w.source, w.wind], [null, "forecast", ""], "an offline station is not read");
check(/offline/.test(w.stale) && w.sourceNote === "From the forecast", "and it says so, and says where the words come from");
w = H.weather(fc, [], NOW);
eq([w.source, w.sourceNote, w.tempText, w.stale], ["forecast", "From the forecast", "", ""], "no station");
{
    const later = NOW + 9 * 3600000;
    w = H.weather(null, wx(), later, NOW);
    eq([w.tempText, w.wind, w.rain, w.humidity, w.stale], ["2.6°", "11 mph WSW", "Dry", "91%", ""], "a list read nine hours ago: the station is judged as it was then");
    check(/not live/.test(H.weather(null, wx(), later, later).stale), "a station that has itself stopped is still said, in a fresh list");
    check(/not live/.test(H.weather(null, wx(), later).stale), "and where the page does not say when it read");
}
eq(H.weather({ ...fc, _writeTs: NOW / 1000 - 4 * 3600 }, [], NOW), null, "an old forecast is nothing");
eq(H.weather(null, [], NOW), null, "nothing at all");

/* ── rooms ───────────────────────────────────────────────────────── */
const rd = [light(100, "Lounge Ceiling Light", true), light(101, "Lounge Lamp", true), contact(102, "Lounge Window", true),
    motion(103, "Lounge Motion", true), thermo(104, "Lounge Sensor", "17.6"), dev(105, "Lounge Plug", { onState: true }),
    light(110, "Front Garden Porch Light", true), light(111, "Front Garden Drive Lights", true),
    zone(120, "Attic Radiator", { temperatureInput1: 14, hvacHeaterIsOn: true }), zone(121, "Study Left Radiator", { temperatureInput1: 15 }),
    zone(122, "Study Right Radiator", { temperatureInput1: 17 }),
    dev(130, "Utility Plug", { errorState: "no ack", onState: true }), thermo(131, "Utility Sensor", "12"),
    light(140, "Bed Lamp", false), motion(141, "Bed Motion", false)];
const roomsJson = { rooms: {
    "Study": { radiators: [121, 122] }, "Attic": { radiators: [120] },
    "Lounge": { lights: [100, 101], windows: [102], motion: [103], sensors: [104], plugs: [105] },
    "Front Garden": { lights: [110, 111] }, "Utility Room": { plugs: [130], sensors: [131] },
    "Bedroom": { lights: [140], motion: [141] }, "Cupboard": { lights: [999] }, "Gadgets": { extras: [105] }, "Living Room": { lights: [140] } } };
const R = H.rooms(rd, roomsJson, { nowMs: NOW });
eq(R.map(r => r.name), ["Living Room", "Attic", "Bedroom", "Cupboard", "Front Garden", "Lounge", "Study", "Utility Room"],
   "Living Room first, then A to Z; a folder with nothing but extras is left out");
const by = n => R.find(r => r.name === n);
eq(by("Lounge").states.map(s => s.text), ["Window open", "2 lights on"], "two states, in order");
eq([by("Lounge").tempText, by("Lounge").tempFrom, by("Lounge").marked, by("Lounge").fault], ["17.6°", "sensor", false, true], "own sensor");
eq(by("Lounge").say, "Window open, 2 lights on", "one line");
eq([by("Lounge").on, by("Front Garden").on, by("Bedroom").on], [false, true, false], "one mark for the line: not beside a fault, and not in a quiet room");
eq(H.rooms([light(100, "Den Lamp", true), dev(105, "Den Plug", { onState: true }), dev(106, "Den TV", { onState: true, states: {} })],
    { rooms: { Den: { lights: [100], plugs: [105] } } }, { nowMs: NOW })[0].states.map(s => [s.text, s.tone]), [["1 light on", "on"], ["1 plug on", "on"]], "two things on");
/* Night check's windows and doors are the only ones that are a fault when
   open: a bathroom or cupboard door is said in plain words. */
{
    const den = [contact(150, "Den Window", true), contact(151, "Den Cupboard Door", true), thermo(152, "Den Sensor", "18")];
    const file = { rooms: { Den: { windows: [150, 151], sensors: [152] }, Hall: { windows: [151], sensors: [152] } } };
    const chosen = { openings: [150], locks: [], garages: [] };
    const [d, h] = H.rooms(den, file, { nowMs: NOW, setup: chosen });
    eq([d.states.map(x => [x.text, x.tone]), d.fault], [[["Window open", "bad"]], true], "beside a window that counts, the cupboard's door is not said");
    eq([h.states.map(x => [x.text, x.tone]), h.fault, H.roomLine(h)], [[["Inside door open", ""]], false, { text: "18.0\u00b0, inside door open", bad: false }], "an inner door alone is plain words, and says that it is one");
    eq(H.rooms(den, file, { nowMs: NOW, setup: null }).map(r => r.fault), [true, true], "where nothing has been chosen every door counts, as it does in the sentence");
    eq(H.rooms(den, file, { nowMs: NOW }).map(r => r.fault), [true, true], "and where the choice is not known");
}
/* A card is red for what its room's page shows in red, and for nothing else. */
{
    const gone = { errorState: "unreachable" }, mute = { states: { onOffState: false, deviceOnline: false } }, chosen = { openings: [170], locks: [], garages: [] };
    const card = (d, key, o) => { const r = H.rooms([d, light(179, "Den Lamp", false)], { rooms: { Den: { lights: [179], [key]: [d.id] } } }, { nowMs: NOW, setup: chosen, ...o })[0]; return [r.fault, /not answering/i.test(r.say)]; };
    eq([card(thermo(171, "Den Sensor", "18"), "sensors")[0], card(dev(171, "Den Sensor", { states: { temperature: "18", lastSeen: seen }, ...gone }), "sensors")], [false, [false, true]],
       "a thermometer that is only out of reach is said, not in red");
    eq(card(dev(171, "Den Sensor", { states: { temperature: "18", lastSeen: seen }, errorState: "no ack" }), "sensors"), [true, true], "one in error is red");
    eq([card(contact(170, "Den Window", false, mute), "windows"), card(contact(172, "Den Cupboard Door", false, mute), "windows"), card(contact(172, "Den Cupboard Door", false, gone), "windows")],
       [[true, true], [false, true], [false, true]], "a window that counts is red whether or not its plugin calls it an error; an inside door is not");
    eq(card(Object.assign(lock(173, "Den Lock", true), { states: { onOffState: true, deviceOnline: false } }), "switches"), [true, true], "nobody can tell how a silent lock stands");
}
/* A fan with speeds is filed with the switches, and its room is not called quiet. */
eq(H.rooms([dev(180, "Den Ceiling Fan", { class: "indigo.SpeedControlDevice", onState: true, states: { speedIndex: 2 } })], { rooms: { Den: { switches: [180] } } }, { nowMs: NOW })[0].say, "Fan on", "a fan that runs is on");
/* A plug that is on is news only while its machine is at work. */
{
    const plug = (id, name, watts, states, o) => dev(id, name, { class: "indigo.RelayDevice", onState: true, states: { onOffState: true, ...(watts == null ? {} : { power: watts }), ...states }, ...o });
    const room = (plugs, more, others = []) => H.rooms([...plugs, ...others], { rooms: { Den: { plugs: plugs.map(d => d.id), ...more } } }, { nowMs: NOW })[0];
    const say = (...a) => room(...a).say, locked = { meteringOnlyMode: true };
    eq([say([plug(1, "Den Dehumidifier Plug", 180)]), say([plug(1, "Den Dehumidifier Plug", 10)]), say([plug(1, "Den Dehumidifier Plug", 9.9)])], ["Dehumidifier on", "Dehumidifier on", "Quiet"], "one that measures: what is on it, while it draws 10 W or more");
    eq([say([plug(1, "Den Chair Plug", 0), plug(2, "Den Clock Plug", 4)]), room([plug(1, "Den Chair Plug", 0)]).on], ["Quiet", false], "a socket with nothing in it and a clock are no news, and nothing is marked as on");
    eq([say([plug(1, "Den Chair Plug")]), say([plug(1, "Den Chair Plug"), plug(2, "Den Desk Plug")])], ["1 plug on", "2 plugs on"], "one that measures nothing is counted");
    eq([say([plug(1, "Den Kettle Plug", 2000), plug(2, "Den Desk Plug", 60), plug(3, "Den Clock Plug", 4)]), say([plug(1, "Den Kettle Plug", 2000), plug(2, "Den Desk Plug")])], ["2 plugs in use", "2 plugs in use"], "several are counted, without the ones that do nothing");
    eq([say([plug(1, "Den Freezer Plug", 90)]), say([plug(1, "Den Boiler Plug", 5, locked)]), say([plug(1, "Den Boiler Plug", null, locked)]), say([plug(1, "Den Boiler Plug", 60, locked)])], ["Quiet", "Quiet", "Quiet", "Boiler on"], "a freezer's is always on, and one that its own setting holds on is news by its watts alone");
    ctx.INDIGO_CONFIG.mustStayOn = [1];
    eq(say([plug(1, "Den Pump Plug", 90)]), "Quiet", "and so is one marked Must stay on");
    delete ctx.INDIGO_CONFIG.mustStayOn;
    eq([say([plug(1, "Den Sony TV Plug", 14)]), say([plug(1, "Den Sony TV Plug", 60)])], ["Quiet", "Sony TV on"], "a TV on standby is not on");
    eq([say([plug(1, "Den Plug", 60)]), say([plug(1, "Den Left Plug", 60)])], ["1 plug on", "Left plug on"], "a name that says only that it is a plug, or which");
    eq(say([plug(1, "Den Chair Plug", 0, null, { onState: false })]), "All off", "and all that is off is off");
    const lit = [light(100, "Den Lamp", true)], warm = [thermo(104, "Den Sensor", "18")];
    eq([say([plug(1, "Den Dehumidifier Plug", 180)], { lights: [100] }, lit), say([plug(1, "Den Sony TV Plug", 60)], { lights: [100] }, lit)], ["1 light on, dehumidifier on", "1 light on, Sony TV on"], "second in the line, a name keeps the capital it has");
    const line = (...p) => H.roomLine(room(p, { sensors: [104] }, warm)).text;
    eq([line(plug(1, "Den Sony TV Plug", 60)), line(plug(1, "Den Kettle Plug", 2000), plug(2, "Den Desk Plug", 60)), line(plug(1, "Den Clock Plug", 4))],
       ["18.0\u00b0, Sony TV on", "18.0\u00b0", "18.0\u00b0"], "a favourite that opens the room names one, and passes over a count");
    eq(H.keepOn("Sony TV on, 2 plugs in use"), "Sony TV on, 2\u00a0plugs\u00a0in\u00a0use", "and a count is not broken across two lines");
}
/* Beside a temperature "fire on" reads as warmth. */
{
    const card = heavyLoad => { const r = H.rooms([dev(1, "Den Fire", { onState: true, states: { measuredState: "on", ...(heavyLoad === undefined ? {} : { heavyLoad }) } }), thermo(104, "Den Sensor", "18")],
        { rooms: { Den: { fire: [1], sensors: [104] } } }, { nowMs: NOW })[0]; return [r.say, H.roomLine(r).text]; };
    eq([card("True"), card(true)], [["Fire heater on", "18.0\u00b0, fire heater on"], ["Fire heater on", "18.0\u00b0, fire heater on"]], "its heater runs");
    eq([card("False"), card(false)], [["Flames on", "18.0\u00b0, flames on"], ["Flames on", "18.0\u00b0, flames on"]], "only its flames");
    eq([card(undefined), card("")], [["Fire on", "18.0\u00b0, fire on"], ["Fire on", "18.0\u00b0, fire on"]], "a fire that does not say which");
    const [r] = H.rooms([dev(1, "Den Stove", { onState: true, states: { measuredState: "on", heavyLoad: "False" } })], { rooms: { Den: { fire: [1] } } }, { nowMs: NOW });
    eq(r.say, "Den Stove on", "one that is not called a fire keeps its name");
}
/* A wall thermostat beside a radiator is not called one. */
{
    const wall = dev(191, "Den Thermostat", { class: "indigo.ThermostatDevice", states: { temperatureInput1: 19.5, setpointHeat: 18 }, temperatures: [19.5] }), rad = zone(190, "Den Radiator", { trvStatus: "ok" });
    const say = l => H.rooms(l, { rooms: { Den: { radiators: l.map(d => d.id) } } }, { nowMs: NOW })[0].states.map(s => s.text).join("|");
    eq([say([rad, wall]), say([rad, zone(192, "Den Door Radiator", { trvStatus: "ok", temperatureInput1: 17 })])], ["18.5\u00b0 at radiator and 19.5\u00b0 at thermostat", "18.5\u00b0 and 17.0\u00b0 at radiators"], "each by its own name");
}
/* What a card calls not answering is in the list, or the list says why not. */
{
    const away = [dev(160, "Den Plug", { onState: true, states: { deviceOnline: false } }), dev(161, "Den Fan Plug", { onState: true, errorState: "no ack" }),
                  dev(162, "Den Lamp Plug", { onState: true }), contact(163, "Den Window", false, { states: { onOffState: false, deviceOnline: false } })];
    const [d] = H.rooms(away, { rooms: { Den: { plugs: [160, 161, 162], windows: [163] } } }, { nowMs: NOW });
    eq([d.states[0].text, d.quiet.map(q => q.id)], ["2 devices not answering", [163, 160]], "one in error is the list's already, and a plug that is off with its machine is not counted");
    const t = H.things({ nowMs: NOW, devices: away, devicesAt: NOW, quiet: d.quiet }, [163]);
    eq([t.items.map(i => i.kind), t.count, t.notes.filter(n => /not answering/.test(n))],
       [["error"], 1, []], "a plug that is off with its machine is not in the list either, nor is what the sentence has told of");
    const [k] = H.rooms([dev(160, "Den Plug", { onState: true, states: { deviceOnline: false } }), light(100, "Den Lamp", true)],
                        { rooms: { Den: { plugs: [160], lights: [100] } } }, { nowMs: NOW });
    eq([k.say, k.fault, k.on, k.states.map(s => s.tone), k.quiet.map(q => q.id)], ["1 light on", false, true, ["on"], [160]], "such a plug is no news on the card, as it is none on the room's own page");
    {
        // Any other that has gone quiet, with no error from its plugin: not counted, but the list says so, and how that comes about.
        const off = { states: { onOffState: false, deviceOnline: false } }, said = (list, def, setup) => {
            const [r] = H.rooms(list, { rooms: { Den: def } }, { nowMs: NOW, setup }), t = H.things({ nowMs: NOW, devices: list, devicesAt: NOW, quiet: r.quiet }, []);
            return [t.count, t.notes.filter(n => /not answering/.test(n))];
        };
        eq(said([light(100, "Den Lamp", false, off)], { lights: [100] }), [0, ["The den lamp is not answering. It may be switched off at the wall."]], "a lamp");
        eq(said([light(100, "Den Lamp", false, off), light(101, "Den Left Lights", false, off)], { lights: [100, 101] }), [0, ["The den lamp and the den left lights are not answering. They may be switched off at the wall."]], "two");
        eq(said([light(101, "Den Left Lights", false, off)], { lights: [101] }), [0, ["The den left lights are not answering. They may be switched off at the wall."]], "one whose name is plural");
        eq(said([contact(163, "Den Hatch", false, off)], { windows: [163] }, { openings: [1], locks: [], garages: [] }), [0, ["The den hatch is not answering."]], "a sensor on a battery has no switch on the wall");
        const flat = H.things({ nowMs: NOW, devices: [], devicesAt: NOW, batteryAt: NOW, battery: { ok: true, history: true, threshold: 20, items: [{ name: "Porch PIR", battery: 20, now: 20, alarm: false }] } }, []);
        eq(flat.items.map(i => i.detail), ["At 20%. Change it soon."], "a low battery's own figure comes through from the plugin's list");
        eq(said([dev(1, "Den Freezer Plug", off)], { plugs: [1] })[1].length + said([dev(1, "Den Freezer Plug", off)], { plugs: [1] })[0], 1, "a freezer's plug is never passed over");
    }
    // Out of reach is amber on the list, so the room is not red for it, unless nobody can tell how a window or a freezer stands.
    const room = (d, def) => H.rooms([].concat(d), { rooms: { Den: def } }, { nowMs: NOW })[0], off = (id, name) => dev(id, name, { onState: true, errorState: "unreachable" });
    const m = room([off(160, "Den Plug"), light(100, "Den Lamp", true)], { plugs: [160], lights: [100] });
    eq([m.say, m.fault, m.states.map(s => s.tone), m.quiet], ["1 light on, a plug is not answering", false, ["on", ""], []], "nor does one that is only out of reach, which the list names already");
    eq(room(contact(163, "Den Window", false, { errorState: "unreachable" }), { windows: [163] }).fault, true, "a window out of reach does");
    eq(room([off(160, "Den Plug"), dev(161, "Den Fan Plug", { onState: true, errorState: "no ack" })], { plugs: [160, 161] }).fault, true, "and one in error beside it");
    ctx.INDIGO_CONFIG.mustStayOn = [160];
    eq(room(off(160, "Den Plug"), { plugs: [160] }).fault, true, "and what must stay on");
    delete ctx.INDIGO_CONFIG.mustStayOn;
    const four = [1, 2, 3, 4, 5].map(i => ({ id: i, name: "Plug " + i }));
    eq(H.things({ nowMs: NOW, devices: [], devicesAt: NOW, quiet: four }, []).notes.pop(),
       "The plug 1, the plug 2, the plug 3 and two more are not answering. They may be switched off at the wall.", "three are named");
}
{
    const [d] = H.rooms([zone(120, "Den Radiator", { temperatureInput1: 14, hvacHeaterIsOn: true }), dev(105, "Den Plug", { onState: true })],
                        { rooms: { Den: { radiators: [120], plugs: [105] } } }, { nowMs: NOW });
    eq([d.say, d.on, H.roomLine(d).text], ["1 plug on, heating", true, "14.0\u00b0, heating"], "the mark at the front stands beside what is on");
}
/* A favourite that opens a room says something of the room. */
const lineOf = n => H.roomLine(by(n));
eq(lineOf("Lounge"), { text: "17.6°, window open", bad: true }, "how warm it is, and what is wrong there");
eq(lineOf("Attic"), { text: "14.0°, heating", bad: false }, "how warm it is, and that it is heating");
eq(lineOf("Front Garden").text, "Porch and drive lights on", "no temperature: what is on");
eq(lineOf("Bedroom").text, "Quiet", "nothing else to say");
eq(H.roomLine({ tempText: "18.0°", states: [{ text: "Quiet", tone: "" }] }).text, "18.0°", "a quiet room is only its temperature");
eq(H.roomLine({ tempText: "18.0°", states: [{ text: "TV on", tone: "on" }] }).text, "18.0°, TV on", "letters that are a name keep their capitals");
eq(H.roomLine({ tempText: "18.0°", states: [{ text: "2 plugs on", tone: "on" }] }).text, "18.0°", "plugs left on are not news");
eq(H.roomLine({ tempText: "18.0°", states: [{ text: "1 plug on", tone: "on" }, { text: "movement", tone: "" }] }).text, "18.0°, movement", "but what follows them may be");
eq(H.roomLine({ tempText: "", states: [{ text: "1 plug on", tone: "on" }] }).text, "1 plug on", "with no temperature they are all there is");
eq(H.roomLine(undefined), { text: "", bad: false }, "a room that is not in the house's list");
eq(by("Front Garden").states.map(s => s.text), ["Porch and drive lights on"], "outdoor places name them");
eq([by("Front Garden").outside, by("Attic").unheated], [true, false], "outside marked; an attic with a radiator is warmed");
eq([by("Attic").tempText, by("Attic").marked, by("Attic").states.map(s => s.text)], ["14.0°", true, ["Heating"]], "a radiator's temperature is marked");
eq(by("Study").states.map(s => s.text), ["15.0° and 17.0° at radiators"], "two radiators, two temperatures");
{
    const spare = o => H.rooms([zone(120, "Den Radiator", { temperatureInput1: 14 }), dev(105, "Den Plug", { onState: true }), motion(141, "Den Motion", false)],
                               { rooms: { Den: Object.assign({ radiators: [120], motion: [141] }, o) } }, { nowMs: NOW })[0];
    const [bare, busy] = [spare({}), spare({ plugs: [105] })];
    eq([bare.say, bare.marked, bare.saysRadiator, H.roomLine(bare).text], ["At radiator", true, true, "14.0\u00b0 at radiator"], "with nothing else to say the words are what the grey means");
    eq([busy.say, busy.marked, busy.saysRadiator, H.roomLine(busy).text], ["1 plug on", true, false, "14.0\u00b0"], "and not where something is on");
}
{
    const [inside, out] = ["Sun Room", "Garden"].map(name => H.rooms([dev(181, name + " Fan", { onState: true }), dev(182, name + " Light", { onState: true })],
        { rooms: { [name]: { lights: [181, 182] } } }, { nowMs: NOW })[0].states.map(s => [s.text, s.tone]));
    eq([inside, out], [[["1 light on", "on"], ["fan on", "on"]], [["1 light on", "on"], ["fan on", "on"]]], "a fan among a room's lights is said by its name, and is not counted with them");
}
eq(by("Study").tempText, "", "and no average");
eq([by("Utility Room").states[0].text, by("Utility Room").fault], ["A plug is not answering", true], "a silent plug");
eq(by("Bedroom").states.map(s => s.text), ["Quiet"], "quiet where there is a sensor");
eq(by("Living Room").states.map(s => s.text), ["All off"], "all off where there is none");
{
    // A presence sensor sees somebody who sits still, so its room is occupied; one for movement says movement (3.110.1).
    const who = (...l) => H.rooms([light(100, "Den Lamp", false)].concat(l), { rooms: { Den: { lights: [100], motion: l.map(d => d.id) } } }, { nowMs: NOW })[0].states.map(s => s.text).join();
    const [seen, none, moved, still] = [["Den Presence", true], ["Den Presence", false], ["Den Motion", true], ["Den Motion", false]].map(([n, on]) => motion(/Motion/.test(n) ? 141 : 142, n, on));
    eq([who(seen), who(moved), who(moved, seen), who(moved, none), who(still, seen), who(still, none)], ["Occupied", "Movement", "Occupied", "Movement", "Occupied", "Quiet"], "who is there, by the kind of sensor that says so");
}
eq(by("Lounge").href, "room.html?room=Lounge", "address");
eq(by("Front Garden").href, "room.html?room=Front%20Garden", "address with a space");
eq(H.rooms(null, roomsJson, {}), [], "nothing read yet");
eq(H.rooms(rd, null, {}), [], "no rooms file");
eq(H.rooms(rd, { rooms: { Shed: { sensors: [131] } } }, { nowMs: NOW })[0].unheated, true, "an unwarmed shed");

eq([Date.UTC(2026, 11, 22, 12), Date.UTC(2026, 11, 22, 0)].map(ms => H.atWords(ms, NOW)), ["at noon", "at midnight"], "a time is at noon and at midnight, never on them");
eq([NOW - 60000, NOW - 24 * 3600000, NOW - 4 * 24 * 3600000, NOW - 30 * 24 * 3600000].map(ms => H.atWords(ms, NOW)),
   ["at 5:36pm", "at 5:37pm yesterday", "on Friday at 5:37pm", "on 22 November"], "when something was read, however long ago");

/* ── coming up ───────────────────────────────────────────────────── */
const tt = JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, [[360, 19], [540, 16], [1350, 14]]])));
const zt = (id, name, o) => zone(id, name, Object.assign({ timetableData: tt }, o));
const tariff = { import_side: { tiers: [{ p: 15.473, windows: [{ start: "02:00", end: "05:00" }] }, { p: 25.6, windows: [{ start: "05:00", end: "02:00" }] }] },
                 export_side: { tiers: [{ p: 27.5, windows: [{ start: "16:00", end: "19:00" }] }] } };
const cplan = planOf([run("charge", at("2026-12-23T02:00:00Z"), at("2026-12-23T05:00:00Z"), 21, 100),
                      run("sell", at("2026-12-23T16:00:00Z"), at("2026-12-23T19:00:00Z"), 80, 30)]);
const cs = status({ tariff, solar: { tomorrow_kwh: 8.4, today_kwh: 9, remaining_kwh: 0 } });
let c = H.coming({ plan: cplan, status: cs, forecast: { ...fc, sunrise: at("2026-12-22T08:30:00Z") / 1000 },
    devices: [zt(50, "Kitchen Radiator"), zt(51, "Study Radiator")], roomsJson: { rooms: { Kitchen: { radiators: [50] }, Study: { radiators: [51] } } } }, NOW);
eq(c.map(x => [x.when, x.say]), [
    ["10:30pm", "Heating changes in 2 rooms."],
    ["2am", "The battery charges at the cheap rate, 15.5p."],
    ["5am", "Charging ends at about 100%."],
    ["8:30am", "Sunrise. 8.4 kWh of sun forecast."],
    ["4pm", "The battery sells at the peak price, 27.5p, until 7pm."]], "time order, a day ahead");
eq(c[0].detail, [{ when: "10:30pm", text: "Kitchen 14° and Study 14°" }], "the heating's detail");
const atEleven = JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, [[360, 19], [1380, 14]]])));
eq(H.coming({ devices: [zt(50, "Kitchen Radiator"), zone(51, "Study Radiator", { timetableData: atEleven })] }, NOW).map(x => [x.when, x.say]),
   [["10:30pm", "Heating changes in 2 rooms by 11pm."]], "changes near each other are one line, with both their times");
{
    // 5:37pm now. The Kitchen changes at 7pm and again at 10pm, the Study at 9pm, and both once more at 6am.
    const week = day => JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, day])));
    const house = [zone(50, "Kitchen Radiator", { timetableData: week([[360, 19], [540, 16], [1140, 20], [1320, 14]]) }), zone(51, "Study Radiator", { timetableData: week([[360, 18], [1260, 15]]) })];
    const [line, ...rest] = H.coming({ devices: house }, NOW);
    eq([line.when, line.say, rest], ["7pm", "Heating changes in 2 rooms by 10pm.", []], "a room that changes twice in an evening: the last change is the last, not the last room's first");
    eq(line.detail, [{ when: "7pm", text: "Kitchen 20\u00b0" }, { when: "9pm", text: "Study 15\u00b0" }, { when: "10pm", text: "Kitchen 14\u00b0" }], "each with its time and figure");
    eq(H.coming({ devices: house.slice(0, 1) }, NOW).map(x => [x.say, x.detail.length]), [["Heating changes in the Kitchen by 10pm.", 2]], "one room twice is one room");
}
check(c.every(x => x.atMs >= NOW && x.atMs <= NOW + 86400000), "nothing before now or beyond a day");
/* "Full" is the plan's word and the plan's time, never worked out from a charge. */
const fullPlan = o => H.coming({ plan: { ...cplan, summary: { ...cplan.summary, ...o } }, status: cs }, NOW).map(x => x.when + " " + x.say).filter(x => /full|ends/.test(x));
eq(fullPlan({ fullAt: iso(at("2026-12-23T05:00:00Z")) }), ["5am The battery is about full."], "full as the charge ends: one line");
eq(fullPlan({ fullAt: iso(at("2026-12-23T04:30:00Z")) }), ["4:30am The battery is about full."], "full before the charge ends");
eq(fullPlan({ fullAt: iso(at("2026-12-23T13:00:00Z")) }), ["5am Charging ends at about 100%.", "1pm The battery is about full."], "filled later, by the sun");
eq(fullPlan({ fullNow: true, fullAt: iso(NOW + 1800000) }), [], "full already: nothing to come");
const many = H.coming({ plan: planOf([0, 1, 2, 3, 4, 5, 6].map(i => run("sell", NOW + (i + 1) * 3600000, NOW + (i + 1.5) * 3600000, 50, 40))), status: cs }, NOW);
eq(many.length, 6, "six lines at most");
for (const [who, left] of [
    ["", ["2am The battery charges at the cheap rate, 15.5p.", "5am Charging ends at about 100%.", "4pm The battery sells at the peak price, 27.5p, until 7pm."]],
    ["a storm warning (yellow)", ["2am The battery charges at the cheap rate, 15.5p."]],
    ["the manager is paused", []], ["flood prevention is holding a discharge floor", []], ["the grid is down and the house is running on the battery", []]])
    eq(H.coming({ plan: { ...cplan, standingAside: who }, status: cs }, NOW).map(x => x.when + " " + x.say), left, "what is still to come of the plan: " + (who || "nothing in the way"));
/* A warning through a night and a day, as SigenEnergyManager tells it: the plan names it at every hour but
   the cheap ones, when it is in charge itself and names nothing. The status has the level all along. */
{
    const warn = level => ({ ...cs, storm: { level, export_suppressed: false } }), T2 = at("2026-12-23T02:00:00Z"), T5 = at("2026-12-23T05:00:00Z");
    const seen = (t, who, level, runs) => {
        const plan = { ...cplan, madeAt: iso(t - 60000), standingAside: who, ...(runs ? { runs } : {}), summary: { ...cplan.summary, to: iso(t + 86400000) } };
        return [H.battery(warn(level), plan, t, { statusAtMs: t }).line, H.coming({ plan, status: warn(level), statusAtMs: t }, t).map(x => x.when + " " + x.say)];
    };
    const word = "a storm warning (yellow)", waits = "The plan waits: a storm warning (yellow).", ends = "5am Charging ends at about 100%.";
    eq(seen(T2 - 3600000, word, "yellow"), [waits, ["2am The battery charges at the cheap rate, 15.5p."]], "1am, under a warning");
    eq(seen(T2 + 60000, word, "yellow"), ["Charging at the cheap rate until 5am.", [ends]], "2:01am, with the plan of 2am");
    eq(seen(T2 + 3600000, "", "yellow"), ["Charging at the cheap rate until 5am.", [ends]], "3am: it charges, and no sale is promised");
    eq(seen(T2 + 3600000, "", "amber", [run("hold", T2, T5, 98, 98), cplan.runs.find(r => r.action === "sell")]), ["Holding its charge until 5am.", []], "3am, full enough");
    eq(seen(T2 + 3600000, "", "red", [run("self", T2, T5, 70, 66), cplan.runs.find(r => r.action === "sell")]), ["The plan waits: a storm warning (red).", []], "3am, with nothing to buy");
    eq(seen(T5 + 60000, "", "yellow"), [waits, []], "5:01am, with the plan of 5am");
    eq(seen(T5 + 3600000, word, "yellow"), [waits, []], "6am");
    for (const none of ["none", "clear", "", null, undefined])
        eq(seen(T2 + 3600000, "", none)[1].slice(-1), ["4pm The battery sells at the peak price, 27.5p, until 7pm."], "no warning, " + none + ": the sale stands");
    eq(H.coming({ plan: { ...cplan, madeAt: iso(T2), standingAside: "the manager is paused" }, status: warn("yellow"), statusAtMs: T2 + 60000 }, T2 + 60000), [], "a pause holds the charge as well");
}
{
    const day = [run("self", at("2026-12-22T19:00:00Z"), at("2026-12-23T02:00:00Z"), 60, 20), ...cplan.runs, run("self", at("2026-12-23T05:00:00Z"), at("2026-12-23T16:00:00Z"), 100, 80)].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    const soon = at("2026-12-23T15:57:00Z"), plan = { ...cplan, runs: day, madeAt: iso(soon - 60000), summary: { ...cplan.summary, to: iso(soon + 86400000) } };
    eq(H.battery(cs, plan, soon, { statusAtMs: soon }).line, "Selling from 4pm to 7pm.", "three minutes before the sale it is still what comes next");
    const dark = at("2026-12-23T01:57:00Z"), night = { ...cplan, runs: day, madeAt: iso(dark - 60000), summary: { ...cplan.summary, to: iso(dark + 86400000) } };
    check(/^2am The battery charges at the cheap rate/.test(H.coming({ plan: night, status: cs, statusAtMs: dark }, dark).map(x => x.when + " " + x.say)[0]), "and at 1:57am the charge");
    check(H.coming({ plan, status: cs, statusAtMs: soon }, soon).some(x => /^The battery sells at the peak price/.test(x.say)), "and still in Coming up");
}
const short = { ...cplan, summary: { to: iso(at("2026-12-23T17:30:00Z")) },
    runs: [cplan.runs[0], run("sell", at("2026-12-23T16:00:00Z"), at("2026-12-23T17:30:00Z"), 80, 57)] };
eq(H.coming({ plan: short, status: cs }, NOW).map(x => x.say).slice(-1), ["The battery sells at the peak price, 27.5p."],
   "a sale the plan's end cuts off is given no end");
eq(bat({ ...planOf([run("sell", NOW + 3600000, NOW + 7200000, 50, 30)]), summary: { to: iso(NOW + 7200000) } }).line,
   "Selling from 6:37pm.", "nor on the battery's line");
c = H.coming({ devices: [zt(50, "Kitchen Radiator", { zoneOverrideUntil: stamp(NOW + 6 * 3600000).slice(0, 16), zoneMode: "temporary override" })] }, NOW);
eq(c.map(x => [x.when, x.detail[0].text]), [["11:37pm", "Kitchen 14\u00b0"]], "in a house with no heating controller an override is somebody's: the change is when it ends");
eq(c[0].say, "Heating changes in the Kitchen.", "one room");
eq(H.coming({ devices: [zt(50, "K Radiator", { zoneMode: "permanent override" })] }, NOW), [], "held for good: nothing");
/* A heating controller holds every radiator with an override of an hour or two and changes it on the
   timetable all the same. Home passed over every change before the override's end, and at midday told
   six rooms of twelve a later one (23-12-2026). */
{
    const Z = ctx.DashTile.zone, held = o => zt(50, "Kitchen Radiator", { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 6 * 3600000).slice(0, 16), setpointHeat: 12, ...o });
    const next = (d, reply) => { Z.setStatus(reply === undefined ? { ok: true, handHolds: [] } : reply); return H.coming({ devices: [d || held()] }, NOW).map(x => x.when + ": " + x.detail.map(y => y.text).join()); };
    ctx.INDIGO_CONFIG.heatingControls = true;
    eq(next(), ["10:30pm: Kitchen 14\u00b0"], "the controller's own override does not hide the timetable's next change");
    eq(next(held({ setpointHeat: 19 }), { ok: true, handHolds: [{ id: 50, until: (NOW + 3600000) / 1000 }] }), ["6:37pm: Kitchen 16\u00b0,Kitchen 14\u00b0"], "set by hand: back to the plan when the hour is over, and then the plan's own change at 10:30pm");
    eq(next(held({ setpointHeat: 16 }), { ok: true, handHolds: [{ id: 50, until: (NOW + 3600000) / 1000 }] }), ["10:30pm: Kitchen 14\u00b0"], "held at what the plan wants anyway: the change after that");
    eq(next(held({ setpointHeat: 19 }), { ok: true, handHolds: [{ id: 50, until: (NOW + 7 * 3600000) / 1000 }] }), ["12:37am: Kitchen 14\u00b0"], "held past a change of the plan: that one does not happen");
    eq(next(held({ setpointHeat: 19 }), { ok: true, handHolds: [{ id: 50, until: null }] }), [], "held until somebody changes it: nothing to say");
    eq(next(held({ setpointHeat: 22 }), { ok: true, boostExpiry: (NOW + 1800000) / 1000, boostRooms: [{ id: 50, requested: 22 }] }), ["6:07pm: Kitchen 16\u00b0"], "a Boost: when it ends");
    eq(next(held(), null), ["10:30pm: Kitchen 14\u00b0"], "no answer from the controller: the timetable");
    const flat = JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, [[0, 14], [1430, 14]]])));
    eq(next(held({ timetableData: flat })), [], "a timetable of one figure never changes");
    Z.setStatus({ ok: true, handHolds: [] }); delete ctx.INDIGO_CONFIG.heatingControls;
}
eq(H.coming({ devices: [zone(50, "K Radiator")] }, NOW), [], "no timetable: nothing invented");
eq(H.coming({ devices: [zt(50, "K Radiator", { trvStatus: "silent" })] }, NOW).map(c => c.say), ["Heating changes in the K."], "one that has sent no temperature for hours is set by its timetable all the same, and Heating lists it too");
eq(H.coming({ devices: [{ ...zt(50, "K Radiator"), errorState: "timeout" }] }, NOW), [], "the timetable of one that does not answer is not quoted");
c = H.coming({ forecast: fc, status: status({ solar: { remaining_kwh: 1.26 } }) }, at("2026-12-22T12:00:00Z"));
eq(c.map(x => [x.when, x.say]), [["3:38pm", "Sunset. About 1.3 kWh of sun still to come."]], "only the next of sunrise and sunset");
{
    // Noon, and a forecast half an hour old: the hours that are left say it, not the manager's own remainder.
    const s = status({ solar: { actual_today_kwh: 0.9, remaining_kwh: 1.2, today_kwh: 2.1 }, hourly_forecast: { "11:00": 0.4, "12:00": 0.5, "13:00": 0.4, "14:00": 0.1 } }), noon = at("2026-12-22T12:00:00Z");
    eq([H.coming({ forecast: fc, status: s }, noon)[0].say, H.power(s, null, noon).today.text + " of " + H.power(s, null, noon).today.forecastText], ["Sunset. About 1.0 kWh of sun still to come.", "0.9 kWh of 1.9 kWh forecast"], "the sun made, still to come and forecast add up");
    eq(H.power(s, null, at("2026-12-22T18:00:00Z")).today.forecastText, "2.1 kWh forecast", "after dark the forecast is the manager's, and not what was made");
}
const oct = { upcoming: [{ id: 1, start: iso(NOW + 3600000), end: iso(NOW + 7200000), direction: "TURN_DOWN", joined: false, points: 100 },
                         { id: 2, start: iso(NOW + 9 * 3600000), end: iso(NOW + 10 * 3600000), direction: "WEEKEND_HAPPY_HOUR", joined: true }] };
c = H.coming({ status: status({ octopus_sessions: oct, vpp: { state: "announced", active: false, event_str: "", next_event: { seconds_until_start: 1800 } } }) }, NOW);
eq(c.map(x => x.say), ["A grid event tonight.", "A Saving Session tonight until 7:37pm. You have not joined it. It pays 13p a kWh extra.", "Free electricity tonight until 3:37am."],
   "events ahead, with their day and their price");
const events = (upcoming, more, now) => H.coming({ status: status({ octopus_sessions: { upcoming }, ...more }) }, now || NOW).map(x => [x.when, x.say]);
const session = (from, to, direction, o) => ({ start: from, end: to, direction, joined: true, points: 0, ...o });
eq(events([session("2026-12-23T17:00:00Z", "2026-12-23T18:00:00Z", "TURN_DOWN", { points: 120 })]),
   [["5pm", "A Saving Session tomorrow until 6pm, and you have joined it. It pays 15p a kWh extra."]], "the price of a session");
eq(events([session("2026-12-22T17:00:00Z", "2026-12-22T18:00:00Z", "TURN_DOWN", { points: 6 })], {}, at("2026-12-22T09:00:00Z"))[0][1],
   "A Saving Session tonight until 6pm, and you have joined it. It pays 0.8p a kWh extra.", "under a penny");
eq(events([session("2026-12-22T14:00:00Z", "2026-12-22T15:00:00Z", "TURN_UP")], {}, at("2026-12-22T09:00:00Z")), [["2pm", "A Power Up today until 3pm."]], "today");
// A booked free hour is told as soon as it is known, a line for each day.
const happy = (d, h, n) => session(`2026-12-${d}T${h}:00:00Z`, `2026-12-${d}T${String(Number(h) + (n || 1)).padStart(2, "0")}:00:00Z`, "WEEKEND_HAPPY_HOUR");
eq(events([happy(25, "08"), happy(25, "15"), happy(27, "11"), { ...happy(26, "11"), joined: false }]),
   [["Fri 8am", "Free electricity until 9am and from 3pm to 4pm."], ["Sun 11am", "Free electricity until noon."]], "days away, with their day; one not booked is left out");
eq(events([session("2026-12-30T08:00:00Z", "2026-12-30T09:00:00Z", "WEEKEND_HAPPY_HOUR")]), [["30 Dec 8am", "Free electricity until 9am."]], "from a week ahead by its date");
eq(events([], { vpp: { state: "announced", active: false, event_str: "24/12 17:00-18:00", next_event: { start_utc: "2026-12-24T17:00:00+00:00", end_utc: "2026-12-24T18:00:00+00:00", seconds_until_start: 170580 } } }),
   [["Thu 5pm", "A grid event until 6pm."]], "a grid event days away");
eq(events([], { vpp: { state: "announced", active: false, event_str: "19:00-20:00", next_event: { start_utc: "2026-12-22T19:00:00+00:00", end_utc: "2026-12-22T20:00:00+00:00", seconds_until_start: 4980 } } }),
   [["7pm", "A grid event tonight until 8pm."]], "a grid event tonight, by the clock and not by the plugin's own text");
eq(events([], { vpp: { state: "pre_charging", active: false, event_str: "19:00-20:00", next_event: { start_utc: "2026-12-22T19:00:00+00:00", end_utc: "2026-12-22T20:00:00+00:00", seconds_until_start: 1500 } } }),
   [["7pm", "A grid event tonight until 8pm."]], "it stays in the half hour before it starts, which the manager calls pre-charging");
const full7 = H.coming({ plan: planOf([0, 1, 2, 3, 4, 5, 6].map(i => run("sell", NOW + (i + 1) * 3600000, NOW + (i + 1.5) * 3600000, 50, 40))),
    status: { ...cs, octopus_sessions: { upcoming: [happy(25, "08")] } } }, NOW);
eq([full7.length, full7[5].when, full7[6].when], [7, "11:37pm", "Fri 8am"], "a full day ahead keeps its six lines, and it follows them");
const busy = H.coming({ plan: planOf([0, 1, 2, 3, 4, 5, 6].map(i => run("sell", NOW + (i + 1) * 3600000, NOW + (i + 1.5) * 3600000, 50, 40))),
    status: { ...cs, octopus_sessions: { upcoming: [happy(23, "15"), happy(25, "08"), happy(26, "08"), happy(27, "08")] } } }, NOW);
eq(busy.map(x => x.when).slice(4), ["10:37pm", "3pm", "Fri 8am", "Sat 8am"], "an event in the day ahead is never the one left out; two at most beyond it");
const wash = { ok: true, generated: iso(NOW - 600000), appliances: [{ label: "the washing machine", state: "planned", start: iso(NOW + 1380000), finish: iso(NOW + 5040000) },
    { label: "the dryer", state: "unmeasured" }] };
c = H.coming({ laundry: wash }, NOW);
eq(c.map(x => [x.when, x.say]), [["6pm", "Best time to start the washing machine, done about 7:01pm."]], "the washing machine's best time");
eq(H.coming({ laundry: { ...wash, generated: iso(NOW - 3 * 3600000) } }, NOW), [], "an old laundry plan is left out");
eq(H.coming({ laundry: { ok: false } }, NOW), [], "no laundry plan");
eq(H.coming({}, NOW), [], "no sources");
eq(H.coming({ plan: { ...cplan, madeAt: iso(NOW - 3 * 3600000) } }, NOW), [], "an old plan says nothing");
// The clocks go forward on 28 March: 6am is still 6am.
const march = load(at("2027-03-27T21:00:00Z"));
c = march.HomeView.coming({ devices: [zone(50, "K Radiator", { timetableData: JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, [[360, 19], [1200, 15]]]))),
    temperatureSeenEpoch: at("2027-03-27T20:59:00Z") / 1000 })] }, at("2027-03-27T21:00:00Z"));
eq(c.map(x => [x.when, iso(x.atMs)]), [["6am", "2027-03-28T05:00:00.000Z"]], "a change over the night the clocks go forward");

/* ── running now ─────────────────────────────────────────────────── */
const ev = o => H.event(status(o), NOW);
eq(ev({}), null, "nothing running");
eq(ev({ power_cut: { ongoing: true }, storm: { export_suppressed: true } }).say, "Power cut. The house is running on the battery.", "a cut comes first");
eq(ev({ power_cut: { export_suppressed: true } }).kind, "hold", "after a cut");
eq(ev({ power_cut: { lockout_active: true } }).kind, "hold", "reserve raised");
eq(ev({ storm: { export_suppressed: true } }).kind, "storm", "storm");
eq(ev({ vpp: { active: true, event_str: "Export 5pm to 6pm" } }).say, "A grid event is running: Export 5pm to 6pm.", "grid event");
eq(ev({ vpp: { active: true, event_str: "17:00-18:00", next_event: { start_utc: "2026-12-22T17:00:00+00:00", end_utc: "2026-12-22T18:00:00+00:00" } } }).say,
   "A grid event is running until 6pm.", "and until when, as a person says it");
const live = (direction, joined) => ({ octopus_sessions: { upcoming: [{ start: iso(NOW - 60000), end: iso(NOW + 3600000), direction, joined }] } });
eq(ev(live("WEEKEND_HAPPY_HOUR", true)).say, "Electricity is free until 6:37pm.", "free hour");
eq(ev(live("TURN_DOWN", false)).say, "A Saving Session is running until 6:37pm, and you have not joined it.", "not opted in");
eq(ev(live("TURN_DOWN", true)).tone, "warn", "saving session");
eq(ev(live("NEW_THING", true)).say, "A session, \"NEW_THING\", is running until 6:37pm.", "a new kind is shown, not dropped");
eq(H.event(status({ power_cut: { ongoing: true } }), NOW, { statusAtMs: NOW - 121000 }), null, "an old status raises no notice");
eq(H.event(null, NOW), null, "no status");

/* The plugin being restarted while the page has had no list: said at once (F-192), and only then. */
{
    const say = o => { const a = H.answer({ devices: null, lastGoodMs: 0, openedMs: NOW - 1000, nowMs: NOW, restarting: true, ...o }, { siteName: "Home", devices: [] }); return [a.title, a.line.map(s => s.t).join("")]; };
    eq(say(), ["The dashboard is restarting.", "This page will fill in by itself."], "a page opened while the plugin restarts says so at once");
    check(!/restarting/.test(say({ restarting: false })[0]), "not without a reason to: " + say({ restarting: false })[0]);
    check(!/restarting/.test(say({ lastGoodMs: NOW - 4000, devices: doors(), setup: CHOSEN })[0]), "a page with readings keeps its answer: " + say({ lastGoodMs: NOW - 4000, devices: doors(), setup: CHOSEN })[0]);
}
/* A long log line is cut at a word, and shows that it was. */
{
    const says = m => H.things({ nowMs: NOW, devices: [], devicesAt: NOW, log: { errors: 1, rows: [{ level: "error", source: "Made Up", message: m }] }, logAt: NOW }, [], []).items.map(i => i.detail).filter(x => /^Made Up/.test(x || ""))[0];
    eq(says("It stopped."), "Made Up: It stopped.", "a short line as it stands");
    const long = "Exception in web server request: " + "the plugin has no action by that name ".repeat(4);
    for (const more of ["", "x", "xx", "xxx", "xxxx", "xxxxx"]) {
        const m = more + long, cut = says(m).slice("Made Up: ".length, -1);
        check(says(m).endsWith("\u2026") && says(m).length <= 121 && m.startsWith(cut) && m[cut.length] === " ", "a long one ends at a word with an ellipsis: " + says(m));
    }
    check(says("x".repeat(300)).length <= 121 && says("x".repeat(300)).endsWith("\u2026"), "one long word is cut all the same");
}
done();
