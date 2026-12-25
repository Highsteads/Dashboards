// Filename:    test_whatson_view.mjs
// Description: Node contract test for WhatsOnView (whatson-view.js), the words
//              and sums of What's on: which group a thing stands in, what is
//              counted, what is measured, and every sentence. It loads the real
//              rules the module leans on, so a lock, a plug or the house's own
//              total is read as the other pages read it. Every name and figure
//              is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_whatson_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq as eq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const NOW = Date.UTC(2026, 11, 22, 18, 0, 0);          // a Tuesday, 6pm by the house's clock
const ENERGY = 900;

const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London", sigenDeviceId: ENERGY, mustStayOn: [70, 71, 72, 73] }, console, setTimeout, clearTimeout };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(`Date.now = () => ${NOW};`, ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "energy-calc.js", "nightcheck-view.js",
                 "floorplan-view.js", "plan-view.js", "weather-view.js", "home-view.js", "whatson-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx, { filename: f });
}
const V = ctx.WhatsOnView;
check("whatson-view.js loads after the rules it leans on", !!V);

/* ── a made-up house ─────────────────────────────────────────────── */
const stamp = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");      // the house's clock, in winter
const make = cls => (id, name, onState, states = {}, more = {}) =>
    ({ id, name, class: "indigo." + cls, enabled: true, errorState: "", onState, states, lastChanged: stamp(NOW - 3600000), ...more });
const relay = make("RelayDevice"), dimmer = make("DimmerDevice"), sensor = make("SensorDevice"), fan = make("SpeedControlDevice");
const lamp = (id, name, level, more = {}) => dimmer(id, name, level > 0, {}, { brightness: level, ...more });
const plug = (id, name, w, more = {}) => relay(id, name, true, { powerWatts: w }, more);
const lock = (id, name, state, states = {}) => relay(id, name, state === "locked", { lockState: state, ...states }, { deviceTypeId: "zwLockType" });
const gone = d => ({ ...d, states: { ...d.states, deviceOnline: false }, lastChanged: stamp(NOW - 7200000) });
const broken = d => ({ ...d, errorState: "timeout" });

const ROOMS = { rooms: {
    Hall:          { lights: [1, 2], plugs: [30] },
    Kitchen:       { lights: [3], plugs: [31, 40], extras: [50] },
    "Living Room": { lights: [4, 5, 6], plugs: [41], tv: [42], fire: [60], openLoop: [6] },
    Garage:        { lights: [7], plugs: [32], doors: [{ label: "Garage", relayIds: [80, 81], pulseRelay: 82 }] },
} };
const HOUSE = [
    lamp(1, "Hall Light", 60), lamp(2, "Hall Lamp", 0), relay(3, "Kitchen Ceiling", true), relay(4, "Living Room Strip Lights", false),
    lamp(5, "Living Room Corner Lamp", 30), relay(6, "Living Room Fire Glow", true), gone(relay(7, "Garage Light", true)),
    relay(30, "Hall Router Plug", true), plug(31, "Kettle Plug", 1850), gone(plug(32, "Tumble Dryer Plug", 5)),
    plug(40, "Fish Tank Plug", 170), plug(41, "Reading Lamp Plug", 0.4), plug(42, "Samsung TV", 95), lamp(50, "Kitchen Extractor Fan", 40),
    relay(60, "Living Room Fire", true, { measuredState: "on", measuredWatts: "12" }),
    plug(70, "Garage Freezer Plug", 60), sensor(71, "Server Meter", null, { sensorValue: 34, "sensorValue.ui": "34 W" }), relay(72, "Network Switch", true),
    relay(73, "Garage Fridge Plug", false, { powerWatts: 0 }),
    relay(80, "Garage Up", false), relay(81, "Garage Down", false), relay(82, "Garage Button", false),
    lock(90, "Back Door Lock", "locked"),
    { ...relay(91, "Sam Geofence", true), deviceTypeId: "geofenceSwitch" }, relay(99, "Holiday Switch", true), relay(92, "Shed Heater", null), broken(plug(93, "Pond Pump Plug", 25)),
    relay(94, "Old Plug", true, {}, { enabled: false }), relay(95, "Status Panel", true, {}, { supportsOnState: false }),
    sensor(96, "Hall Motion", true), relay(97, "Loft Fan", true), fan(98, "Bedroom Ceiling Fan", true),
];
const read = (list, rooms = ROOMS, now = NOW) => V.read(list, rooms, now);
const names = list => list.map(t => t.name);
const by = things => Object.fromEntries(things.map(t => [t.id, t]));
const line = a => a.line.map(p => p.b || p.t).join("");
const things = read(HOUSE), T = by(things), G = V.place(things);

/* ── which things are here ───────────────────────────────────────── */
eq("what cannot be commanded, what has no on and off, a sensor and a door's own relays are not here",
    [94, 95, 96, 80, 81, 82].filter(id => T[id]), []);
// A geofence is on while somebody is at home, and a press would tell the house that they had gone out (3.110.1).
check("nor is a geofence, on or off; a switch that is only a setting is", !T[91] && !read([{ ...relay(91, "Sam Geofence", false), deviceTypeId: "geofenceSwitch" }]).length && T[99] && T[99].switches);
check("a thing that must stay on is here though it has no switch", T[71] && !T[71].switches && T[71].must);
check("a fan with speeds is here, for it can be switched", T[98] && T[98].switches);
eq("a door, a window or a lock that nobody has looked at yet is no news: only the lock is kept, to say so",
    read([{ ...lock(1, "Back Door Lock", null), onState: null, checking: true }, { ...relay(2, "Gate", null), checking: true }]).map(t => [t.id, t.lock]), [[1, true]]);

/* ── which of them are lights ────────────────────────────────────── */
eq("a light is what the rooms call one", things.filter(t => t.light).map(t => t.id), [1, 2, 3, 4, 5, 7]);
check("a thing that only says what was last sent to it is no light that is on (the fire's glow)", !T[6].light);
check("a plug is a plug, whatever it feeds, and a fan that dims is a fan", !T[41].light && !T[50].light && !T[97].light);
const bare = by(read([lamp(1, "Corner", 40), relay(2, "Porch Light", true), relay(3, "Porch Light Plug", true), relay(4, "Slide Projector", true),
    lamp(5, "Ceiling Fan", 40), relay(6, "LED Strip", false), relay(7, "Spotless Dishwasher", true)], null));
eq("with no rooms a dimmer is a light, and so is a relay named as one", [1, 2, 3, 4, 5, 6, 7].filter(id => bare[id].light), [1, 2, 6]);
{
    // Home counts what each room lists; What's on must not say another number (but for a fan a room lists as a light).
    const devs = HOUSE.map(d => ({ ...d, states: { ...d.states } })), Plan = ctx.FloorPlanView, byId = Object.fromEntries(devs.map(d => [d.id, d]));
    const home = Object.values(ROOMS.rooms).reduce((n, def) => n + Plan.summarise(def, byId, { now: NOW }).lightsOn, 0);
    eq("Home's rooms count the same lights", home, things.filter(t => t.light && V.isOn(t)).length);
    check("and there are some to count", home === 3, String(home));
    const named = ["Ceiling Fan", "Ceiling Fan Light", "Fan Lamp", "Fans", "Fancy Uplighter", "Extractor fan", "Infant Night Lamp", "Loft FAN"];
    eq("a fan is a fan and its light a light, by the one rule of Home and the Floor plan",
        read(named.map((n, i) => lamp(i + 1, n, 40)), { rooms: { Den: { lights: named.map((_, i) => i + 1) } } }).map(t => t.light), named.map(n => !Plan.isFan({ name: n })));
}

/* ── one group each ──────────────────────────────────────────────── */
const where = Object.fromEntries(V.GROUPS.flatMap(g => G[g].map(t => [t.id, g])));
eq("every thing stands in one group and in no other", V.GROUPS.reduce((n, g) => n + G[g].length, 0), things.length);
eq("a light that is on", names(G.lights), ["Hall Light", "Kitchen Ceiling", "Living Room Corner Lamp"]);
eq("what draws a watt or more, the biggest first; the fire by its measured plug", names(G.using),
    ["Kettle Plug", "Fish Tank Plug", "Samsung TV", "Living Room Fire"]);
eq("what is on and draws nothing, or is not measured", names(G.idle), ["Bedroom Ceiling Fan", "Hall Router Plug", "Holiday Switch", "Kitchen Extractor Fan",
    "Living Room Fire Glow", "Loft Fan", "Reading Lamp Plug"]);
eq("what must stay on, the biggest first", names(G.always), ["Garage Freezer Plug", "Server Meter", "Network Switch"]);
eq("what must stay on and is off stands by itself, before everything", names(G.down), ["Garage Fridge Plug"]);
eq("what is off", names(G.off), ["Hall Lamp", "Living Room Strip Lights"]);
eq("locks are in none of the lists", [names(G.locks), where[90]], [["Back Door Lock"], "locks"]);
eq("what does not answer: a fault first, then what gives no reading, then a light, then a plug that is off with its machine",
    G.silent.map(t => [t.name, V.isFault(t), V.byDesign(t)]),
    [["Pond Pump Plug", true, false], ["Shed Heater", true, false], ["Garage Light", false, false], ["Tumble Dryer Plug", false, true]]);
eq("a thing that must stay on and does not answer is a fault, never normal",
    (([t]) => [V.groupOf(t), V.isFault(t), V.byDesign(t)])(read([gone(plug(70, "Garage Freezer Plug", 60))])), ["silent", true, false]);
eq("a meter that must stay on and has no on and off is on, not without a reading", V.groupOf(T[71]), "always");
eq("a lamp that does not answer comes before a machine that is off at the wall, whatever their names",
    names(V.place(read([gone(plug(1, "Airer Plug", 5)), gone(relay(2, "Zoo Lamp", true))], null)).silent), ["Zoo Lamp", "Airer Plug"]);
eq("what is only out of reach comes after what reports an error, and before what its own plugin calls no fault; what must stay on never waits",
    names(V.place(read([gone(relay(1, "A Lamp", true)), { ...relay(2, "B Lamp", true), errorState: "unreachable" }, broken(relay(3, "C Lamp", true)), { ...plug(70, "Garage Freezer Plug", 60), errorState: "unreachable" }]), null).silent),
    ["C Lamp", "Garage Freezer Plug", "B Lamp", "A Lamp"]);
eq("a watt is power; under a watt is almost nothing", read([plug(101, "Clock Plug", 1), plug(102, "Radio Plug", 0.99)]).map(V.groupOf), ["using", "idle"]);

/* ── its power ───────────────────────────────────────────────────── */
eq("a plug says its watts in one of four ways", ["powerWatts", "power", "curEnergyLevel", "activePower"].map(k => read([relay(1, "Plug", true, { [k]: "12.5" })])[0].watts), [12.5, 12.5, 12.5, 12.5]);
eq("a meter's own figure counts when it is in watts, and not when it is anything else",
    ["34 W", "34.0 W", "0.03 kW", "34%", "34 °C", ""].map(ui => read([sensor(71, "Meter", null, { sensorValue: 34, "sensorValue.ui": ui })])[0].watts), [34, 34, null, null, null, null]);
eq("the fire's figure is its plug's, which is a thing of its own: it is not counted a second time", [T[60].size, T[60].watts], [12, null]);
eq("a fire that is off by its measured plug is off, whatever its last command says",
    V.groupOf(read([relay(60, "Living Room Fire", true, { measuredState: "off" })])[0]), "off");

/* ── a thing and its own plug (3.110.1) ──────────────────────────── */
{
    // An air purifier that names its plug stood there twice: "Air Purifier 4 W", and "On" among those that do not measure their power.
    const air = (id, on, more = {}) => relay(id, "Bedroom Air Cleaner", on, {}, more), its = (w, more = {}) => plug(202, "Air Cleaner Plug", w, more);
    const having = (by, f) => { ctx.INDIGO_CONFIG.poweredBy = by; try { return f(); } finally { delete ctx.INDIGO_CONFIG.poweredBy; } };
    const groups = (list, by = { 201: 202 }) => having(by, () => read(list, null).map(t => [t.name, V.groupOf(t), t.watts]));
    eq("a thing and the plug it says it is on are one row, with the plug's watts", groups([air(201, true), its(4.2)]), [["Bedroom Air Cleaner", "using", 4.2]]);
    eq("counted once", having({ 201: 202 }, () => V.drawn(read([air(201, true), its(4.2), plug(31, "Kettle Plug", 40)], null), null).words), "44 W on the 2 that measure it");
    eq("where the plug draws next to nothing the thing is on and using almost nothing", groups([air(201, true), its(0.3)]), [["Bedroom Air Cleaner", "idle", 0.3]]);
    const both = (a, b) => [["Bedroom Air Cleaner", ...a], ["Air Cleaner Plug", ...b]];
    eq("the plug keeps its row while the thing is off, or cannot be read", [groups([air(201, false), its(1.4)]), groups([gone(air(201, true)), its(4.2)])], [both(["off", null], ["using", 1.4]), both(["silent", null], ["using", 4.2])]);
    eq("and where the plug is off, silent, or measures nothing, or must stay on", [its(0, { onState: false }), gone(its(4.2)), relay(202, "Air Cleaner Plug", true)].map(p => groups([air(201, true), p]).map(g => g[1])).concat([groups([air(201, true), plug(70, "Air Cleaner Plug", 4)], { 201: 70 }).map(g => g[1])]),
        [["idle", "off"], ["idle", "silent"], ["idle", "idle"], ["idle", "always"]]);
    eq("a plug that two things name is neither one's", groups([air(201, true), { ...air(203, true), name: "Study Air Cleaner" }, its(9)], { 201: 202, 203: 202 }).map(g => g[1]), ["idle", "idle", "using"]);
    // A fire sent by radio names the plug that measures it. The plug's own switch would leave the fire dead to its button.
    const fire = (measured, w) => relay(205, "Den Fire", true, { measuredState: measured, measuredWatts: String(w), heavyLoad: "false" }), feeds = w => plug(206, "Den Fire Plug", w);
    eq("a fire and the plug that measures it are one row, with the plug's watts", groups([fire("on", 37), feeds(37)], { 205: 206 }), [["Den Fire", "using", 37]]);
    eq("counted once, as before", having({ 205: 206 }, () => V.drawn(read([fire("on", 37), feeds(37), plug(31, "Kettle Plug", 40)], null), null).words), "77 W on the 2 that measure it");
    eq("the fire's own figure and its plug's stand apart when one of them is old", [groups([fire("on", 37), feeds(1)], { 205: 206 }), groups([fire("on", 37), feeds(43)], { 205: 206 }), groups([fire("on", 37), feeds(42)], { 205: 206 }), groups([fire("on", 1460), feeds(1500)], { 205: 206 })].map(g => g.length), [2, 2, 1, 1]);
    eq("two that are both lights are two, as on every other page", having({ 210: 211 }, () => read([relay(210, "Den Corner Lamp", true, { measuredState: "on", measuredWatts: 12 }), plug(211, "Den Corner Light Plug", 12)], { rooms: { Den: { lights: [210, 211] } } }).map(t => t.name)), ["Den Corner Lamp", "Den Corner Light Plug"]);
    eq("a lamp worked by radio and a plug that is no light are one", having({ 210: 211 }, () => read([relay(210, "Den Corner Lamp", true, { measuredState: "on", measuredWatts: 12 }), plug(211, "Den Corner Socket", 12)], { rooms: { Den: { lights: [210], plugs: [211] } } }).map(t => [t.name, t.watts])), [["Den Corner Lamp", 12]]);
    eq("while the fire is off its plug has a row", groups([fire("off", 1.4), feeds(1.4)], { 205: 206 }).map(g => g[1]), ["off", "using"]);
    eq("with no such list, or one that names what is not here, all is as it was", [null, {}, { 201: 999 }, { 999: 202 }].map(by => groups([air(201, true), its(4.2)], by).map(g => g[1])), Array(4).fill(["idle", "using"]));
}

/* ── a plug that its own setting holds on (3.110.1) ──────────────── */
{
    // A Zigbee plug in its metering-only mode cannot be switched off by anybody: "On, using nothing" listed five of them, each with a switch.
    const held = (id, name, w, on = true, mode = true) => relay(id, name, on, { ...(w == null ? {} : { powerWatts: w }), meteringOnlyMode: mode });
    const at = list => read(list, null).map(V.groupOf);
    eq("with a watt or more it is using power, with less it stands with what must stay on", at([held(1, "Boiler Plug", 7.6), held(2, "Bridge Plug", 0), held(3, "Chair Plug", 0.6), held(4, "Desk Plug", null)]), ["using", "always", "always", "always"]);
    eq("one that is off, silent or no longer held is a plug like any other", at([held(1, "Boiler Plug", 0, false), gone(held(2, "Bridge Plug", 0)), held(3, "Chair Plug", 0, true, false), held(4, "Desk Plug", 0, true, "false")]), ["off", "silent", "idle", "idle"]);
    eq("a lamp held on is a light that is on", at([held(1, "Hall Lamp", 0)]), ["lights"]);
    const all = V.place(read([held(2, "Bridge Plug", 0), held(3, "Chair Plug", 0.6), plug(5, "Iron Plug", 0)], null));
    eq("what is on and using nothing does not count it", [names(all.idle), V.idleWords(all.idle).words], [["Iron Plug"], "One plug is switched on and drawing nothing."]);
    const own = all.always, both = V.place(read([held(2, "Bridge Plug", 0), held(3, "Chair Plug", 0.6), plug(70, "Freezer Plug", 60)], null)).always;
    eq("the list says so in its own words", [V.alwaysWords(own), V.alwaysNote(own), V.alwaysNote(own.slice(1))],
        ["Two things, using almost nothing now.", "None of them has a switch here: their own settings keep them on.", "It has no switch here: its own setting keeps it on."]);
    eq("beside what the user chose, too", [V.alwaysWords(both), V.alwaysNote(both), V.alwaysNote(both.slice(0, 2))], ["Three things, using 61 W now.",
        "None of them has a switch here, so that a stray tap cannot turn one off. Two of them are kept on by their own settings.",
        "None of them has a switch here, so that a stray tap cannot turn one off. One of them is kept on by its own setting."]);
    eq("one that the user says must stay on is the user's, held or not", V.alwaysNote(read([held(70, "Freezer Plug", 60)])), "It has no switch here, so that a stray tap cannot turn it off.");
}

/* ── names ───────────────────────────────────────────────────────── */
eq("a plug is called by what it feeds", [31, 40, 42].map(id => T[id].short), ["Kettle", "Fish Tank", "Samsung TV"]);
eq("but keeps its name where that would be a lamp's, a room's, or another thing's", [
    T[41].short, ...read([plug(1, "Kitchen Socket", 3), relay(2, "Toaster", true), plug(3, "Toaster Plug", 3)]).map(t => t.short)],
    ["Reading Lamp Plug", "Kitchen Socket", "Toaster", "Toaster Plug"]);
eq("a thing that is called Plug and no more is still called something", read([plug(1, "Plug", 3), plug(2, " Plug", 3)]).map(t => t.short), ["Plug", " Plug"]);
eq("Plug (Shelly) and Smart Plug go too", read([plug(1, "Iron Plug (Shelly)", 1), plug(2, "Iron 2 Smart Plug", 1), plug(3, "Slow Cooker Socket", 1)], null).map(t => t.short), ["Iron", "Iron 2", "Slow Cooker"]);
eq("in a sentence only names keep their capitals", ["Hall Lamp", "Samsung TV", "Christmas Lights", "En Suite Towel Rail", "Alex's Lamp", "The Pond Pump"].map(V.said),
    ["the hall lamp", "the Samsung TV", "the Christmas lights", "the en suite towel rail", "Alex's lamp", "The pond pump"].map(s => s.replace("The pond", "the pond")));

/* ── off, by room ────────────────────────────────────────────────── */
{
    const off = read([relay(4, "Living Room Strip Lights", false), relay(2, "Hall Lamp", false), relay(1, "Hall Light", false), relay(31, "Kettle Plug", false),
        relay(99, "Aerial Amplifier", false), relay(98, "Kitchen Radio", false)]);
    eq("the living room first, then the rooms by name, and last what is in none", V.byRoom(off).map(r => [r.room, r.rows.map(x => x.name)]),
        [["Living Room", ["Strip Lights"]], ["Hall", ["Lamp", "Light"]], ["Kitchen", ["Kettle", "Radio"]], ["Elsewhere", ["Aerial Amplifier"]]]);
    eq("two rooms have their headings, and one has none", [[31, 2, 1, 98], [2, 1]].map(ids => V.byRoom(off.filter(t => ids.includes(t.id))).map(r => r.room)), [["Hall", "Kitchen"], [""]]);
    eq("three or fewer are one plain list", V.byRoom(off.slice(0, 3)).map(r => [r.room, r.rows.map(x => x.name)]), [["", ["Hall Lamp", "Hall Light", "Living Room Strip Lights"]]]);
    const lone = read([1, 2, 3, 4].map(n => relay(200 + n, "Thing " + n, false)), null);
    eq("so is a house with no rooms", V.byRoom(lone).map(r => [r.room, r.rows.length]), [["", 4]]);
    eq("a list of three is not folded, a list of four is", [V.folds(lone.slice(0, 3)), V.folds(lone)], [false, true]);
}
{
    const long = n => Array.from({ length: n }, (_, i) => i), cut = n => { const s = V.split(long(n)); return [s.first.length, s.rest.length]; };
    eq("fourteen are shown whole; of more, the first twelve", [cut(1), cut(14), cut(15), cut(60)], [[1, 0], [14, 0], [12, 3], [12, 48]]);
}

/* ── nothing moves under a finger ────────────────────────────────── */
{
    const before = [lamp(1, "Hall Light", 60), lamp(5, "Living Room Corner Lamp", 30), plug(31, "Kettle Plug", 1850), plug(40, "Fish Tank Plug", 170)];
    const first = V.place(read(before));
    const after = [lamp(1, "Hall Light", 0), before[1], plug(31, "Kettle Plug", 2), before[3], relay(3, "Kitchen Ceiling", true), relay(99, "Amber Beacon", true)];
    const held = V.place(read(after), first, true), let_go = V.place(read(after), held, false);
    eq("while somebody is at the page, each row stays in its group and in its place", [names(held.lights), names(held.using), names(held.off)],
        [["Hall Light", "Living Room Corner Lamp", "Kitchen Ceiling"], ["Kettle Plug", "Fish Tank Plug"], []]);
    eq("what is new goes to the end of its group", names(held.idle), ["Amber Beacon"]);
    eq("then each goes where it belongs", [names(let_go.lights), names(let_go.using), names(let_go.off)],
        [["Kitchen Ceiling", "Living Room Corner Lamp"], ["Fish Tank Plug", "Kettle Plug"], ["Hall Light"]]);
    eq("the sentence never waits: it says what is so now", V.answer(read(after)).title, "Two lights are on: kitchen ceiling and living room corner lamp.");
}
{
    const two = (a, b) => read([plug(1, "Aerial Plug", a), plug(2, "Beacon Plug", b)], null);
    const first = V.place(two(5, 5.4)), next = V.place(two(5.4, 5), first);
    eq("two that show the same figure do not change places", [names(first.using), names(next.using)], [["Aerial Plug", "Beacon Plug"], ["Aerial Plug", "Beacon Plug"]]);
    const other = V.place(two(5, 7)), same = V.place(two(5.4, 5), other);
    eq("nor do two that come to show the same", [names(other.using), names(same.using)], [["Beacon Plug", "Aerial Plug"], ["Beacon Plug", "Aerial Plug"]]);
    const more = V.place(read([plug(1, "Beacon Plug", 5), plug(2, "Aerial Plug", 5), relay(3, "Clock Plug", false)], null), V.place(read([plug(1, "Beacon Plug", 5), relay(3, "Clock Plug", false)], null)));
    eq("a new one that shows the same goes by its name", names(more.using), ["Aerial Plug", "Beacon Plug"]);
    eq("a whole watt does move one", names(V.place(two(5, 7), first).using), ["Beacon Plug", "Aerial Plug"]);
}

/* ── what is measured, and the house's own total (F-143) ─────────── */
const energy = (w, more = {}) => ({ id: ENERGY, name: "Energy", enabled: true, errorState: "", lastChanged: stamp(NOW - 60000), states: { homePowerWatts: w }, ...more });
{
    const d = V.drawn(things, 3200);
    eq("the total says how many it is of, and the house's stands beside it", d, { w: 1850 + 170 + 95 + 0.4 + 60 + 34, n: 6, words: "2.21 kW on the 6 that measure it", house: "of the house\u2019s 3.20 kW" });
    eq("one, many and none", [[plug(1, "Kettle Plug", 40)], Array.from({ length: 23 }, (_, i) => plug(i + 1, "Plug " + i, 25)), [plug(1, "Kettle Plug", 0)], [relay(1, "Porch Light", true)]]
        .map(l => (V.drawn(read(l), null) || {}).words), ["40 W on the one that measures it", "575 W on the 23 that measure it", "Nothing on the one that measures it", undefined]);
    eq("without the house's own figure nothing is compared", V.drawn(things, null).house, "");
    eq("nor with one that is less than its part", V.drawn(things, 500).house, "");
    const watt = read([plug(1, "Clock Plug", 1)], null);
    eq("a single watt is a figure like any other", [V.drawn(watt, 1), line(V.answer(watt, "")), V.alsoCounts(V.place(read([plug(70, "Freezer Plug", 1)], null)))],
        [{ w: 1, n: 1, words: "1 W on the one that measures it", house: "of the house\u2019s 1 W" }, "The biggest that is measured is the clock, at 1 W.", "The total also counts what must stay on."]);
    eq("what does not answer keeps its last watts and is not counted, nor is what is off or a lock",
        V.drawn(read([gone(plug(1, "Dryer Plug", 5)), relay(2, "Iron Plug", false, { powerWatts: 9 }), lock(3, "Back Door Lock", "locked", { powerWatts: 9 }), plug(4, "Radio Plug", 7)]), null).words,
        "7 W on the one that measures it");
    eq("under the list it is said what else was counted", V.alsoCounts(G), "The total also counts what must stay on.");
    eq("a light that is measured, too", V.alsoCounts(V.place(read([plug(1, "Hall Light", 8), plug(70, "Freezer Plug", 60)], null))), "The total also counts the lights and what must stay on.");
    eq("and nothing where the list is all of it", V.alsoCounts(V.place(read([plug(31, "Kettle Plug", 40)]))), "");
}
{
    const cases = [["read a minute ago", energy(1180)], ["a quarter of an hour old", energy(1180, { lastChanged: stamp(NOW - 15 * 60000) })],
        ["older", energy(1180, { lastChanged: stamp(NOW - 16 * 60000) })], ["disabled", energy(1180, { enabled: false })], ["reporting an error", energy(1180, { errorState: "offline" })]];
    for (const [name, d] of cases) {
        const home = ctx.HomeView.energyFreshness(d, 0, NOW, NOW) === "";
        eq("the house's total is believed as Home believes it: " + name, V.house([d], ENERGY, NOW), home ? 1180 : null);
    }
    eq("Home's own rule still tells them apart", cases.map(([, d]) => ctx.HomeView.energyFreshness(d, 0, NOW, NOW) === ""), [true, true, false, false, false]);
    eq("no energy device, none by that number, no figure in it, or one that cannot be", [V.house([energy(1180)], undefined, NOW), V.house([energy(1180)], 901, NOW), V.house([energy("")], ENERGY, NOW), V.house([energy(-20)], ENERGY, NOW)], [null, null, null, null]);
    eq("its number may come as words", V.house([energy("1180")], String(ENERGY), NOW), 1180);
}

/* ── what nothing here measures (3.110.1) ────────────────────────── */
{
    // "The biggest user is the dehumidifier, at 180 W", while the cooker, which has no meter, took more than 2 kW.
    const on = [relay(1, "Hall Light", true), plug(31, "Dehumidifier Plug", 180), plug(32, "Router Plug", 20)];
    const says = (list, rest) => line(V.answer(read(list, null), "", rest)), most = "The biggest that is measured is the dehumidifier, at 180 W.";
    eq("what uses more than the biggest that is measured is said beside it, and roughly", [2438, 996, 612, 181].map(w => says(on, w)),
        ["2.4 kW", "1 kW", "610 W", "180 W"].map(w => most + " About " + w + " is going to things that do not measure it."));
    eq("not when it is no more than that, nor where the house's own figure is not there", [180, 3, -40, null, undefined].map(w => says(on, w)), Array(5).fill(most));
    eq("it is said also where nothing that measures is using any, but not of old readings", [says([plug(31, "Kettle Plug", 0)], 640), line(V.answer(read(on, null), "at 5:45pm", 2438))],
        ["Nothing that measures its power is using any. About 640 W is going to things that do not measure it.", "The house has not answered since. Everything here is as it was then."]);
    eq("where nothing measures its power there is nothing to set it against", says([relay(1, "Hall Light", true)], 2438), "Nothing else is switched on.");

    const at = (w, ms, more) => energy(w, { lastChanged: stamp(ms), ...more }), ask = V.beyond(), t = (...l) => read(l, null), S = 1000;
    const heater = w => plug(33, "Heater Plug", w, { onState: w > 0 }), other = plug(32, "Router Plug", 200);
    eq("it is the house's figure less what is measured", ask(t(heater(2000), other), [at(2500, NOW - 5 * S)], ENERGY, NOW), 300);
    eq("a heater that has just gone off is still in the house's figure, and is not said to go to things without a meter", ask(t(heater(0), other), [at(2500, NOW - 5 * S)], ENERGY, NOW + 3 * S), 300);
    eq("until the house has been read again", ask(t(heater(0), other), [at(480, NOW + 4 * S)], ENERGY, NOW + 6 * S), 280);
    eq("no energy device, or one that has stopped: nothing is known", [V.beyond()(t(other), [], ENERGY, NOW), V.beyond()(t(other), [at(2500, NOW - 16 * 60 * S)], ENERGY, NOW), V.beyond()(t(other), [at(2500, NOW)], undefined, NOW)], [null, null, null]);
}

/* ── the answer ──────────────────────────────────────────────────── */
const says = (list, at = "", rooms = null) => { const a = V.answer(read(list, rooms), at); return [a.title, line(a)]; };
const lights = n => Array.from({ length: n }, (_, i) => relay(300 + i, ["Hall Light", "Porch Light", "Shed Light", "Attic Light", "Cellar Light", "Study Light"][i], true));
eq("none", says([relay(1, "Hall Light", false), plug(2, "Fish Tank Plug", 170)]), ["No lights are on.", "The biggest that is measured is the fish tank, at 170 W."]);
eq("one", says(lights(1))[0], "The hall light is on.");
eq("a number is a word as far as twelve", [5, 12, 13, 14].map(n => says(Array.from({ length: n }, (_, i) => relay(400 + i, "Light " + i, true)))[0]),
    ["Five lights are on.", "Twelve lights are on.", "13 lights are on.", "14 lights are on."]);
eq("one that is several", says([relay(1, "Christmas Lights", true)])[0], "The Christmas lights are on.");
eq("names stand in counting order", [10, 2, 1].map(n => relay(n, "Lamp " + n, true)).map(d => d.name) && V.place(read([10, 2, 1].map(n => relay(n, "Lamp " + n, true)))).lights.map(t => t.name), ["Lamp 1", "Lamp 2", "Lamp 10"]);
eq("three are named, in order", says([lamp(1, "Garage Light", 20), lamp(2, "Front Door Light", 20), lamp(3, "Back Door Light", 20)])[0], "Three lights are on: back door, front door and garage.");
eq("four are named, five are counted", [says(lights(4))[0], says(lights(5))[0]], ["Four lights are on: attic, hall, porch and shed.", "Five lights are on."]);
eq("no comma before and", /, and /.test(says(lights(4))[0]), false);
eq("nothing that measures uses any", says([relay(1, "Hall Light", true), plug(2, "Kettle Plug", 0.2)])[1], "Nothing that measures its power is using any.");
eq("nothing measures: what else is on is counted", [[relay(1, "Hall Light", true)], [relay(1, "Hall Light", true), relay(2, "Radio", true)], [relay(1, "Hall Light", false), relay(2, "Radio", true), relay(3, "Kettle", true)]].map(l => says(l)[1]),
    ["Nothing else is switched on.", "One other thing is on.", "Two other things are on."]);
eq("a light that does not answer is not said to be off", says([relay(1, "Hall Light", false), gone(relay(2, "Porch Light", true))])[0], "No lights are on, but the porch light is not answering.");
eq("nor two", says([relay(1, "Hall Light", false), gone(relay(2, "Porch Light", true)), relay(3, "Shed Light", null)])[0], "No lights are on, but two are not answering.");
eq("beside lights that are on it stands in the quiet line", says([relay(1, "Hall Light", true), gone(relay(2, "Porch Light", true)), plug(3, "Kettle Plug", 40)]),
    ["The hall light is on.", "The porch light is not answering. The biggest that is measured is the kettle, at 40 W."]);
eq("two of them", says([relay(1, "Hall Light", true), gone(relay(2, "Porch Light", true)), gone(relay(3, "Shed Light", true))])[1], "Two other lights are not answering. Nothing else is switched on.");
eq("no light answers at all", [says([gone(relay(2, "Porch Light", true))])[0], says([gone(relay(2, "Porch Light", true)), gone(relay(3, "Shed Light", true))])[0]],
    ["The porch light is not answering.", "Neither of the two lights is answering."]);
eq("and its quiet line says nothing twice", says([relay(1, "Radio", true)])[1], "");
eq("a house with no lights speaks of its other things", [[relay(1, "Radio", false)], [relay(1, "Radio", true)], [relay(1, "Radio", true), relay(2, "Kettle", true)]].map(l => says(l)[0]),
    ["Nothing is on.", "The radio is on.", "Two things are on."]);
eq("a fire that draws nothing is not said to be on: its plug is", [0, 0.4, 1450].map(w => says([plug(1, "Study Fire Plug", w)])[0]),
    ["The study fire plug is on.", "The study fire plug is on.", "The study fire is on."]);
eq("and a house with nothing at all says so", says([]), ["There are no lights or switches to show.", "Whatever Indigo can switch on and off is listed here."]);
eq("a lock is no light and no thing that is on", says([lock(1, "Back Door Lock", "locked"), relay(2, "Radio", false)])[0], "Nothing is on.");

/* The lights outside (3.110.1). Many burn all night on purpose, and every night
   they were counted among the lights somebody had left on. */
const YARD = { rooms: { Hall: { lights: [1, 2] }, Garden: { lights: [11] }, Drive: { lights: [12, 13] } } };
const yard = (...on) => [relay(1, "Hall Light", on.includes(1)), relay(2, "Hall Lamp", on.includes(2)), relay(11, "Garden Lamp", on.includes(11)), relay(12, "Porch Light", on.includes(12)), relay(13, "Gate Light", on.includes(13))];
{
    const g = V.place(read(yard(1, 11, 12), YARD));
    eq("a light in the garden or on the drive stands apart from those indoors", [names(g.lights), names(g.outside), V.GROUPS.indexOf("outside") - V.GROUPS.indexOf("lights")], [["Hall Light"], ["Garden Lamp", "Porch Light"], 1]);
    eq("one that is off stands with what is off", names(g.off), ["Gate Light", "Hall Lamp"]);
    const places = ["Hall", "Drive", "Driveway", "Back Garden", "Garden Room", "Patio", "Front Porch", "Yard", "Outside", "Outdoor", "Terrace", "Balcony", "Deck", "Lawn", "Garage", "Shed", "Backyards", "Study", "Garden Office", "Gardens", "Garden Roomba"];
    eq("a place outside is one by the rule Home has", places.map(p => read([relay(1, "Lamp", true)], { rooms: { [p]: { lights: [1] } } })[0].outside), places.map(p => ctx.HomeView.outdoor(p)));
    eq("a room in the garden is a room: only these are outside", places.filter(p => ctx.HomeView.outdoor(p)), ["Drive", "Driveway", "Back Garden", "Patio", "Front Porch", "Yard", "Outside", "Outdoor", "Terrace", "Balcony", "Deck", "Lawn", "Backyards", "Gardens", "Garden Roomba"]);
    eq("a lamp that a room indoors lists as well is one of the lights indoors", read([relay(1, "Porch Lamp", true)], { rooms: { Garden: { lights: [1] }, Hall: { lights: [1] } } })[0].outside, false);
    eq("a night light keeps the word that names it", says([relay(1, "Hall Night Light", true), relay(2, "Hall Table Light", true)])[0], "Two lights are on: hall night light and hall table.");
    eq("a light that no room lists is not said to be outside, whatever its name", read([relay(5, "Garden Light", true)], null).map(t => t.outside), [false]);
}
eq("the title counts and names the lights indoors, and the quiet line begins with the others", [says(yard(1, 2, 11, 12, 13), "", YARD), says(yard(1, 11), "", YARD)],
    [["Two lights are on: hall lamp and hall.", "Three more are on outside. Nothing else is switched on."], ["The hall light is on.", "One more is on outside. Nothing else is switched on."]]);
eq("none indoors: only those outside", [says(yard(11, 12, 13), "", YARD)[0], says(yard(12), "", YARD)[0]], ["Only the outside lights are on.", "Only an outside light is on."]);
eq("\u201conly\u201d is not said while a light gives no reading", says([gone(relay(1, "Hall Light", true)), ...yard(11, 12).slice(1)], "", YARD), ["The outside lights are on.", "The hall light is not answering. Nothing else is switched on."]);
eq("nor is it lost beside the lights that are on, and outside comes first", says([gone(relay(2, "Hall Lamp", true)), ...yard(1, 11, 12).filter(d => d.id !== 2)], "", YARD)[1], "Two more are on outside. The hall lamp is not answering. Nothing else is switched on.");
eq("old readings speak of the past there too", [says(yard(11, 12), "at 5:45pm", YARD)[0], says(yard(12), "at 5:45pm", YARD)[0], says(yard(1, 11), "at 5:45pm", YARD)],
    ["Only the outside lights were on at 5:45pm.", "Only an outside light was on at 5:45pm.", ["The hall light was on at 5:45pm.", "The house has not answered since. Everything here is as it was then."]]);
eq("a light outside that is measured counts among the lights in the total", V.alsoCounts(V.place(read([plug(11, "Garden Lamp", 8), plug(31, "Kettle Plug", 40)], YARD))), "The total also counts the lights.");

/* When the house stops answering, nothing here is known to be so any more. */
const THEN = "at 5:45pm", OLD = "The house has not answered since. Everything here is as it was then.";
eq("old readings speak of the past", [lights(5), lights(2), lights(1), [relay(1, "Hall Light", false)], [relay(1, "Christmas Lights", true)]].map(l => says(l, THEN)),
    [["Five lights were on at 5:45pm.", OLD], ["Two lights were on at 5:45pm: hall and porch.", OLD], ["The hall light was on at 5:45pm.", OLD], ["No lights were on at 5:45pm.", OLD], ["The Christmas lights were on at 5:45pm.", OLD]]);
eq("and so do a lamp that was silent then, and a house with no lights", [says([relay(1, "Hall Light", false), gone(relay(2, "Porch Light", true))], THEN)[0], says([gone(relay(2, "Porch Light", true))], THEN)[0], says([relay(1, "Radio", true)], THEN)[0]],
    ["No lights were on at 5:45pm, but the porch light was not answering.", "The porch light was not answering at 5:45pm.", "The radio was on at 5:45pm."]);

/* ── the words of the groups ─────────────────────────────────────── */
eq("what must stay on, and what it uses now (3.110.1: it was called what draws power every day)", [G.always, G.always.slice(0, 2), G.always.slice(0, 1), G.always.slice(2)].map(V.alwaysWords),
    ["Three things, using 94 W now. Two of them measure it.", "Two things, using 94 W now.", "One thing, using 60 W now.", "One thing. It does not measure its power."]);
eq("at nought, and where none of several measures", [[plug(70, "Freezer Plug", 0), plug(71, "Server Plug", 0)], [relay(70, "Freezer Plug", true), relay(72, "Switch", true)]].map(l => V.alwaysWords(read(l))),
    ["Two things, using nothing now.", "Two things. None of them measures its power."]);
eq("one that is not answering, or went off a moment ago, is not in the sum", V.alwaysWords(read([plug(70, "Freezer Plug", 60), gone(plug(71, "Server Plug", 34)), relay(73, "Fridge Plug", false, { powerWatts: 9 })])),
    "Three things, using 60 W now. One of them measures it.");
eq("each of them, in figures", G.always.map(V.usesWords).concat(read([plug(70, "Freezer Plug", 0), plug(72, "Bridge Plug", 0.4)]).map(V.usesWords)), ["60 W", "34 W", "Not measured", "Nothing now", "Almost nothing"]);
eq("one that went off or silent while its row was held says so", read([relay(73, "Fridge Plug", false, { powerWatts: 0 }), gone(plug(70, "Freezer Plug", 60))]).map(V.usesWords), ["Off", "Not answering"]);
eq("why it has no switch", [V.alwaysNote(G.always.slice(1, 2)), V.alwaysNote(G.always)], ["It has no switch here, so that a stray tap cannot turn it off.",
    "None of them has a switch here, so that a stray tap cannot turn one off."]);
eq("on, not running (its title until 3.113.0 was On, using nothing)", V.idleWords(G.idle), { title: "On, not running", words: "One plug is switched on and drawing nothing, or almost nothing. Six more are on and do not measure their power." });
const idle = list => V.idleWords(read(list, null));
eq("all of them measured, and at nought", idle([plug(1, "Iron Plug", 0), plug(2, "Radio Plug", 0)]).words, "Two plugs are switched on and drawing nothing.");
eq("not all of them plugs", idle([plug(1, "Iron Plug", 0), plug(2, "Radio", 0), relay(3, "Kettle", true)]).words, "Two things are switched on and drawing nothing. One more is on and does not measure its power.");
eq("none of them measured: the heading does not say they use nothing", [idle([relay(1, "Radio", true)]), idle([relay(1, "Radio", true), relay(2, "Kettle", true)])],
    [{ title: "Also on", words: "One thing is on and does not measure its power." }, { title: "Also on", words: "Two things are on and do not measure their power." }]);
eq("nor is one that has begun to draw power a moment ago called off", [["Iron Plug"], ["Iron Plug", "Kettle Plug"]].map(l => V.idleWords(read(l.map((n, i) => plug(i + 1, n, 900)), null)).words),
    ["This one is using power now.", "These are using power now."]);
eq("a row put out a moment ago stands there still, and is not counted", V.idleWords(read([relay(1, "Radio", false), relay(2, "Kettle", false)], null)).words, "None of these is on now.");
eq("off", [[relay(1, "Hall Light", false), relay(2, "Porch Light", false), relay(3, "Radio", false)], [relay(1, "Hall Light", false)], [relay(3, "Radio", false), relay(4, "Kettle", false)], [relay(1, "Hall Light", false), relay(3, "Radio", false), relay(4, "Kettle", false)], [relay(3, "Radio", true)]]
    .map(l => V.offWords(read(l, null))), ["Two lights and one other thing are off.", "One light is off.", "Two things are off.", "One light and two other things are off.", "None of these is off now."]);
eq("the rest of a long list", [V.restWords(read([plug(1, "Radio Plug", 3)])), V.restWords(read([plug(1, "Radio Plug", 3), plug(2, "Clock Plug", 2)]))], ["The other one uses 3 W.", "The other two use 5 W between them."]);
eq("of which some, or all, went off a moment ago", [[plug(1, "Radio Plug", 3), relay(2, "Iron Plug", false, { powerWatts: 9 })], [relay(2, "Iron Plug", false, { powerWatts: 0 })]].map(l => V.restWords(read(l))), ["The other one uses 3 W.", "The rest are off now."]);

/* ── the locks (F-141) ───────────────────────────────────────────── */
const locks = (list, at) => V.locks(read(list), NOW, at);
eq("locked is one quiet line", locks([lock(1, "Front Door Lock", "locked")]), { wrong: [], right: ["The front door is locked."] });
eq("two", locks([lock(1, "Front Door Lock", "locked"), lock(2, "Back Door Lock", "locked")]).right, ["The front door and the back door are locked."]);
eq("not locked, jammed, or not answering is said first and by itself", locks([lock(1, "Front Door Lock", "unlocked"), lock(2, "Back Door Lock", "locked", { jammed: true }), lock(3, "Shed Lock", "locked", { lockAnswering: false }), lock(4, "Gate Lock", "locked")]),
    { wrong: ["The front door is unlocked.", "The back door lock is jammed.", "The shed lock is not answering."], right: ["The gate is locked."] });
eq("a lock that nobody has looked at yet", locks([{ ...lock(1, "Front Door Lock", null), onState: null, checking: true }]), { wrong: [], right: ["Checking the front door."] });
eq("old readings", [locks([lock(1, "Front Door Lock", "locked")], THEN), locks([lock(1, "Front Door Lock", "unlocked"), lock(3, "Shed Lock", "locked", { lockAnswering: false })], THEN)],
    [{ wrong: [], right: ["The front door was locked at 5:45pm."] }, { wrong: ["The front door was unlocked at 5:45pm.", "The shed lock was not answering at 5:45pm."], right: [] }]);

/* ── every sentence is one ───────────────────────────────────────── */
{
    const all = [], some = { rooms: { Garden: { lights: [11] } } };
    const kinds = [relay(1, "Hall Light", true), relay(11, "Garden Light", true), relay(2, "Porch Light", false), gone(relay(3, "Shed Light", true)), plug(4, "Kettle Plug", 40), plug(5, "Iron Plug", 0), relay(6, "Radio", true), gone(plug(7, "Dryer Plug", 1)), plug(70, "Freezer Plug", 60), lock(9, "Front Door Lock", "unlocked"), relay(10, "Heater", null)];
    for (let m = 0; m < 1 << kinds.length; m++) {
        const list = kinds.filter((_, i) => m >> i & 1);
        for (const at of ["", THEN]) {
            const its = read(list, some), g = V.place(its), a = V.answer(its, at), k = V.locks(g.locks, NOW, at);
            all.push(a.title, line(a), ...k.wrong, ...k.right, V.alwaysWords(g.always), V.idleWords(g.idle).words, V.offWords(g.off), V.alsoCounts(g));
        }
    }
    const sentences = [...new Set(all.filter(Boolean))];
    eq("each begins with a capital, ends with a full stop, and holds no hole", sentences.filter(s => !/^[A-Z]/.test(s) || !/\.$/.test(s) || /undefined|null|NaN|\s\s|\s[.,]|\.\.|\[object/.test(s)), []);
    eq("one thing is, two things are", sentences.filter(s => /\b([Oo]ne \w+|[Oo]ne) are\b|\b([Tt]wo|[Tt]hree) (lights|things|plugs) is\b/.test(s)), []);
    check("a thousand houses were tried", sentences.length > 40, String(sentences.length));
}

done();
