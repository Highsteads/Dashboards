// Filename:    test_doors_view.mjs
// Description: The words and sums of Night check and Every room (3.110.0,
//              doors-view.js): when a door last shut and a room last had
//              movement, the sentence over the rooms, the rows at bedtime and
//              what the house does until 7am. The page's own scripts run (Home's
//              answer, the shared readings). Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_doors_view.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { houseContext, pageSource } from "./lib/home.mjs";

const NOW = Date.UTC(2026, 11, 22, 21, 0, 0);          // 9pm on a Tuesday
const MIN = 60000, HOUR = 60 * MIN;
const { ctx } = houseContext(NOW, { contactSilent: { hours: 24 } });
vm.runInContext(pageSource("doors-view.js"), ctx, { filename: "doors-view.js" });
const V = ctx.DoorsView, H = ctx.HomeView, NC = ctx.NightCheckView;

const p2 = n => String(n).padStart(2, "0");
const wall = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; };
const contact = (id, name, open, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "z2mContactSensor", class: "indigo.SensorDevice",
    onState: open, lastChanged: wall(NOW - 2 * MIN), states: { contact: !open, lastSeen: wall(NOW - 21 * MIN) } }, o);
const mover = (id, name, on, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "z2mMotionSensor", class: "indigo.SensorDevice",
    onState: on, lastChanged: wall(NOW - MIN), states: { occupancy: on, lastSeen: wall(NOW - 5 * MIN) } }, o);
const lamp = (id, name, on, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "z2mLight", class: "indigo.DimmerDevice", onState: on, states: { onOffState: on } }, o);
const byIdOf = list => Object.fromEntries(list.map(d => [d.id, d]));
const minute = ms => (ms - Date.UTC(2026, 11, 22)) / MIN;
const day = (date, spans, o) => Object.assign({ ok: true, date, historyAgeSeconds: 0, builtAt: NOW / 1000,
    lanes: [{ key: "doors", devices: Object.entries(spans).map(([id, s]) => ({ id: Number(id), name: "x", spans: s })) }] }, o);
const TODAY = "2026-12-22", YESTERDAY = "2026-12-21";

/* ── when a thing last shut ─────────────────────────────────────────── */
{
    const t = V.times();
    checkEq("nothing is known before anything is read, whatever lastChanged says", [t.look([contact(1, "Window", false)], NOW), t.at(1)], [true, null]);
    t.look([contact(1, "Window", true)], NOW + 3000);
    checkEq("nor while it is open", t.at(1), null);
    t.look([contact(1, "Window", false)], NOW + 6000);
    checkEq("a door the page has seen shut: the time of that list", t.at(1), NOW + 6000);
    t.look([contact(1, "Window", false, { errorState: "offline" })], NOW + 9000);
    t.look([contact(1, "Window", false)], NOW + 12000);
    checkEq("one that stopped answering in between: nobody knows since when", t.at(1), null);
}
{
    const t = V.times();
    t.look([contact(1, "A", false), contact(2, "B", false), contact(3, "C", false)], NOW);
    t.days([day(TODAY, { 1: [[600, 610], [911.5, 912.25]], 2: [[1200, 1440]] }), day(YESTERDAY, { 1: [[100, 200]], 3: [[1000, 1271]] })], NOW);
    checkEq("the record: the end of the last time it was open", minute(t.at(1)), 912.25);
    checkEq("still open when the record was drawn up and shut in the list since: just before that list", t.at(2), NOW);
    checkEq("not opened today: yesterday's record", t.at(3), Date.UTC(2026, 11, 21, 21, 11));
    t.look([contact(1, "A", true), contact(2, "B", false), contact(3, "C", false)], NOW + 3000);
    t.look([contact(1, "A", false), contact(2, "B", false), contact(3, "C", false)], NOW + 6000);
    checkEq("what the page has seen since goes before the record", t.at(1), NOW + 6000);
    checkEq("after more than a minute without a list a door may have been used: said to the page, and nothing is known",
        [t.look([contact(1, "A", false)], NOW + 6000 + 61000), t.at(1), t.at(3)], [false, null, null]);
}
{
    const only = (...replies) => { const t = V.times(); t.look([contact(3, "C", false)], NOW); t.days(replies, NOW); return t.at(3); };
    const was = day(YESTERDAY, { 3: [[1000, 1271]] });
    checkEq("yesterday alone says nothing: today it may have been opened", [only(null, was), only({ ok: false }, was)], [null, null]);
    checkEq("nor a record the house stopped writing half an hour ago", only(day(TODAY, {}, { historyAgeSeconds: 1900 }), was), null);
    checkEq("a record that is a few minutes behind is good", only(day(TODAY, {}, { historyAgeSeconds: 240 }), was), Date.UTC(2026, 11, 21, 21, 11));
    checkEq("open at midnight yesterday and nothing today: no time is known", only(day(TODAY, {}), day(YESTERDAY, { 3: [[1300, 1440]] })), null);
    checkEq("a time that has not come yet is not said", only(day(TODAY, { 3: [[1300, 1400]] }), was), null);
}
{
    // The clocks went back on 25 October 2026: minute 200 of that day is 3:20am, GMT.
    const at = Date.UTC(2026, 9, 25, 9, 0, 0), t = V.times();
    t.look([contact(1, "A", false)], at);
    t.days([day("2026-10-25", { 1: [[190, 200]] })], at);
    checkEq("a day of 25 hours", t.at(1), Date.UTC(2026, 9, 25, 3, 20));
    checkEq("the day before, by the house's calendar", [V.dayBefore(at, 1), V.dayBefore(Date.UTC(2026, 6, 1, 23, 30), 0), V.dayBefore(Date.UTC(2026, 6, 1, 23, 30), 1)], ["2026-10-24", "2026-07-02", "2026-07-01"]);
}
checkEq("in words, with as much as is known", [V.since("Shut", NOW - 6 * HOUR, NOW), V.since("Shut", NOW - 24 * HOUR, NOW), V.since("Shut", null, NOW), V.heard(NOW - 21 * MIN, NOW), V.heard(null, NOW)],
    ["Shut since 3pm", "Shut since 9pm yesterday", "Shut", "Heard 21 minutes ago", ""]);

/* ── movement in a room ─────────────────────────────────────────────── */
const known = ids => { const t = V.times(); t.look([], NOW); t.days([day(TODAY, ids)], NOW); return t; };
{
    const list = [mover(1, "Study Motion", false), mover(2, "Study Desk Presence", false), mover(3, "Study Leak", false, { name: "Study Leak Sensor", states: { water_leak: false } }), contact(4, "Study Window", true)];
    const m = (def, l = list, t = known({ 1: [[600, 700]], 2: [[800, 900]], 3: [[1000, 1200]], 4: [[1000, 1250]] })) => V.movement(def, byIdOf(l), t, NOW);
    checkEq("the last of its sensors to go quiet", minute(m({ motion: [1, 2] }).atMs), 900);
    checkEq("a leak sensor or a window in the list moves nobody", [m({ motion: [3, 4] }), minute(m({ motion: [1, 3, 4] }).atMs)], [null, 700]);
    checkEq("one of them sees somebody now", m({ motion: [1, 2] }, [mover(1, "a", false), mover(2, "b", true)]), { now: true });
    checkEq("one that cannot be read, and nobody seen by the other: nothing is said", m({ motion: [1, 2] }, [mover(1, "a", false), mover(2, "b", false, { errorState: "offline" })]), null);
    checkEq("but movement is movement", m({ motion: [1, 2] }, [mover(1, "a", true), mover(2, "b", false, { errorState: "offline" })]), { now: true });
    checkEq("a presence sensor says that somebody is there, beside one that sees movement or by itself", [[true, true], [false, true], [true, false]].map(on => m({ motion: [1, 2] }, [mover(1, "Study Motion", on[0]), mover(2, "Study Desk Presence", on[1])])),
        [{ now: true, there: true }, { now: true, there: true }, { now: true }]);
    checkEq("one switched off in Indigo does not count", minute(m({ motion: [1, 2] }, [mover(1, "a", false), mover(2, "b", false, { enabled: false })]).atMs), 700);
    checkEq("quiet, and no time is known", m({ motion: [1] }, list, V.times()), { quiet: true, atMs: null });
    checkEq("no sensor", m({ lights: [9] }), null);
}

/* ── the tiles ──────────────────────────────────────────────────────── */
const HOUSE = { rooms: {
    Study: { lights: [10], motion: [1], radiators: [], windows: [4], sensors: [], extras: [] },
    "Living Room": { lights: [11, 12], motion: [2], radiators: [], windows: [], sensors: [], extras: [] },
    Pantry: { lights: [], motion: [], radiators: [], windows: [5], sensors: [], extras: [] },
    Cellar: { lights: [], motion: [], radiators: [], windows: [], sensors: [], plugs: [20], extras: [] },
    Attic: { lights: [], motion: [], radiators: [], windows: [], sensors: [], extras: [30, 31] },
    Loft: { lights: [], motion: [], radiators: [], windows: [], sensors: [], extras: [] },
    Shed: { lights: [], motion: [], radiators: [], windows: [], sensors: [], extras: [32], doors: [{ deviceId: 40, openAction: 1, closeAction: 2 }] } } };
const inHouse = o => [mover(1, "Study Motion", !!(o && o.study)), mover(2, "Living Room Motion", false), contact(4, "Study Window", !!(o && o.open)), contact(5, "Pantry Window", false),
    lamp(10, "Study Light", !!(o && o.lit)), lamp(11, "Living Room Light", !!(o && o.lit)), lamp(12, "Living Room Lamp", !!(o && o.lit)), lamp(20, "Freezer Plug", true, { deviceTypeId: "z2mPlug", class: "indigo.RelayDevice" }),
    { id: 40, name: "Shed Door", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "closed" } }];
const roomsOf = (list, json = HOUSE) => H.rooms(list, json, { nowMs: NOW, setup: null });
{
    const list = inHouse(), t = V.tiles(roomsOf(list), HOUSE, byIdOf(list), known({ 1: [[400, 432]], 2: [] }), NOW);
    checkEq("Home's own rooms in Home's order, those with nothing to look at after them, then the folders Home leaves out",
        t.map(x => x.room.name), ["Living Room", "Pantry", "Shed", "Study", "Cellar", "Attic", "Loft"]);
    const by = Object.fromEntries(t.map(x => [x.room.name, x]));
    checkEq("the one word Quiet becomes the same with its time", [by.Study.room.states.map(s => s.text), by.Study.also, by.Study.untimed], [[], "Quiet since 7:12am", false]);
    checkEq("without a time it is Quiet, and the page may ask for the day before", [by["Living Room"].also, by["Living Room"].untimed], ["Quiet", true]);
    checkEq("a room with no movement sensor keeps Home's words", [by.Pantry.room.states.map(s => s.text), by.Pantry.also], [["Quiet"], ""]);
    checkEq("a folder of odd devices, and an empty one", [by.Attic, by.Loft].map(x => x.room.states[0].text), ["2 devices", "Nothing in it yet"]);
    check("each is a way to its room", t.every(x => x.room.href === "room.html?room=" + encodeURIComponent(x.room.name)));
}
{
    const list = inHouse({ study: true, lit: true }), t = V.tiles(roomsOf(list), HOUSE, byIdOf(list), V.times(), NOW).find(x => x.room.name === "Study");
    checkEq("movement that Home's words already have is not said twice", [t.room.states.map(s => s.text), t.also], [["1 light on", "movement"], ""]);
    // A presence sensor in the same place: the room is occupied, asleep or not (3.110.1).
    const called = (name, o) => { const l = inHouse(o).map(d => (d.id === 1 ? { ...d, name } : d)), x = V.tiles(roomsOf(l), HOUSE, byIdOf(l), V.times(), NOW).find(y => y.room.name === "Study"); return [x.room.states.map(s => s.text), x.also]; };
    checkEq("with a presence sensor it is occupied, and said once", called("Study Presence", { study: true, lit: true }), [["1 light on", "occupied"], ""]);
    checkEq("on the line under it too", called("Study Presence", { study: true, lit: true, open: true }), [["Window open", "1 light on"], "Occupied"]);
    checkEq("and nobody seen there is quiet, as before", called("Study Presence", { lit: true }), [["1 light on"], "Quiet"]);
    const red = inHouse({ study: true, lit: true, open: true }), u = V.tiles(roomsOf(red), HOUSE, byIdOf(red), V.times(), NOW).find(x => x.room.name === "Study");
    checkEq("what Home has no room for is said on the line under it", [u.room.states.map(s => s.text), u.also, u.room.fault], [["Window open", "1 light on"], "Movement", true]);
}
{
    const kept = inHouse({ lit: true }).map(d => ([4, 5, 40].includes(d.id) ? Object.assign({}, d, { checking: true, onState: null, states: {} }) : d));
    const k = H.unopened(kept, HOUSE), t = V.tiles(roomsOf(k.devices, k.roomsJson), HOUSE, byIdOf(kept), V.times(), NOW);
    check("before the house has answered no door is said to be out of reach", !/not answering/.test(JSON.stringify(t)) && !t.some(x => x.room.fault), JSON.stringify(t));
    checkEq("and a room with nothing but one is being checked", t.find(x => x.room.name === "Pantry").room.states[0].text + "/" + t.find(x => x.room.name === "Shed").room.states[0].text, "Quiet/Checking");
}

/* ── the sentence over the rooms ────────────────────────────────────── */
function sentence(list, { json = HOUSE, setup = { openings: [4, 5], locks: [], garages: [] }, night = {}, when = V.times() } = {}) {
    const rooms = H.rooms(list, json, { nowMs: NOW, setup });
    const a = H.answer(Object.assign({ devices: list, setup, lastGoodMs: NOW, openedMs: NOW - HOUR, nowMs: NOW }, night), { siteName: "Home", rooms, weather: null, devices: list, roomsJson: json });
    const out = V.roomsAnswer(a, V.house(rooms, json, byIdOf(list), when, NOW), rooms);
    return [out.title, out.line.map(s => s.t).join("")];
}
checkEq("lights, and all shut", sentence(inHouse({ lit: true }))[0], "Two rooms have lights on, and everything is shut.");
checkEq("all shut, and no lights", sentence(inHouse())[0], "Everything is shut, and no lights are on.");
checkEq("nor does a fan that cannot be read keep that back", sentence(inHouse().map(d => (d.id === 12 ? { ...d, name: "Living Room Fan", errorState: "offline" } : d)))[0], "Everything is shut, and no lights are on.");
checkEq("one light: its room", sentence(inHouse().map(d => (d.id === 10 ? lamp(10, "Study Light", true) : d)))[0], "The Study light is on, and everything is shut.");
checkEq("two in one room", sentence(inHouse().map(d => (d.id === 11 || d.id === 12 ? lamp(d.id, d.name, true) : d)))[0], "Two lights are on in the Living Room, and everything is shut.");
{
    // The drive and the garden are lit all night on purpose: every night "two rooms have lights on" sent somebody looking for them (3.110.1).
    const json = { rooms: { ...HOUSE.rooms, Drive: { lights: [70] }, Garden: { lights: [71] } } };
    const list = (o, drive, garden, more) => inHouse(o).concat(lamp(70, "Porch Light", drive), lamp(71, "Garden Light", garden, more));
    checkEq("only the lights outside are on, and that is what it says", sentence(list({}, true, true), { json })[0], "Only the outside lights are on, and everything is shut.");
    checkEq("one of them", sentence(list({}, true, false), { json })[0], "Only an outside light is on, and everything is shut.");
    checkEq("with lights on indoors the rooms are counted without the drive and the garden", sentence(list({ lit: true }, true, true), { json })[0], "Two rooms have lights on, and everything is shut.");
    const under = (o, drive, garden) => sentence(list(o, drive, garden), { json })[1];
    checkEq("and what is on outside is said under them, once", [under({ lit: true }, true, true), under({ lit: true }, true, false), under({ lit: true, open: true }, true, true), under({ lit: true }, false, false), under({}, true, true)].map(w => (w.match(/[^.]*\blights? (?:are|is) on outside\.$/) || [""])[0].trim()),
        ["Two lights are on outside.", "A light is on outside.", "Two lights are on outside.", "", ""]);
    checkEq("but water has the page to itself", sentence(list({ lit: true }, true, true).concat(mover(3, "Study Leak Sensor", true, { states: { water_leak: true } })), { json: { rooms: { ...json.rooms, Study: { motion: [1, 3], windows: [4], lights: [10] } } } }).map(w => /outside/.test(w) || w)[1], "");
    checkEq("and what is open goes first as ever", sentence(list({ open: true }, true, true), { json })[0], "The study window is open, and only the outside lights are on.");
    checkEq("\u201conly\u201d is not said while a light cannot be read", [sentence(list({}, true, true).map(d => (d.id === 10 ? { ...d, errorState: "offline" } : d)), { json })[0],
        sentence(list({}, true, null, { errorState: "offline" }), { json })[0]], ["The outside lights are on, and everything is shut.", "An outside light is on, and everything is shut."]);
    checkEq("none on at all is said as before", sentence(list({}, false, false), { json })[0], "Everything is shut, and no lights are on.");
}
checkEq("a window open is said first, in Home's words", sentence(inHouse({ lit: true, open: true }))[0], "The study window is open, and two rooms have lights on.");
checkEq("nothing to count: the lights alone", sentence(inHouse({ lit: true }), { night: { guest: true } })[0], "Two rooms have lights on.");
checkEq("and for a guest, all dark and quiet", sentence(inHouse(), { night: { guest: true } })[0], "No lights are on.");
checkEq("a light that cannot be read: not said to be off", sentence(inHouse().map(d => (d.id === 10 ? lamp(10, "Study Light", null, { errorState: "offline" }) : d)))[0], "Everything is shut.");
checkEq("no lights in the house at all: who moves", sentence(inHouse({ study: true }).filter(d => ![10, 11, 12].includes(d.id)), { json: { rooms: { Study: { motion: [1], lights: [] } } }, night: { guest: true } })[0], "There is movement in the Study.");
{
    // Presence says that somebody is in the room, movement only that something moved.
    const json = { rooms: { Study: { motion: [1], lights: [] }, "Living Room": { motion: [2] }, Attic: { motion: [3] }, Loft: { motion: [6] } } };
    const said = (...on) => sentence([mover(1, "Study Presence", on[0]), mover(2, "Living Room Presence", on[1]), mover(3, "Attic Occupancy", on[2]), mover(6, "Loft Motion", on[3])], { json, night: { guest: true } })[0];
    checkEq("a presence sensor says that somebody is there", [said(true), said(true, true, true), said(false, true, false, true), said(false, false, false, true), said(false, false, false, false)],
        ["Somebody is in the Study.", "Somebody is in three rooms.", "Somebody is in the Living Room.", "There is movement in the Loft.", "Every room is quiet."]);
}
checkEq("nothing at all to say: how many rooms", sentence([], { json: { rooms: { Cellar: { plugs: [20] }, Study: { cameras: ["x"] } } }, setup: null, night: { guest: true } })[0], "Two rooms.");
checkEq("water comes before everything", sentence(inHouse({ open: true }).concat(mover(3, "Study Leak Sensor", true, { states: { water_leak: true } })), { json: { rooms: { Study: { motion: [1, 3], windows: [4], lights: [10] } } } }),
    ["Water was found in the Study.", "The study window is open. Everything else is shut."]);
checkEq("and so it does where all is shut and warm", sentence(inHouse().concat(mover(3, "Study Leak Sensor", true, { states: { water_leak: true } })), { json: { rooms: { Study: { motion: [1, 3], windows: [4], lights: [10] } } } }),
    ["Water was found in the Study.", ""]);
checkEq("the readings have stopped: Home's words alone", sentence(inHouse({ lit: true }), { night: { lastGoodMs: NOW - 5 * MIN, nowMs: NOW } })[0], "Cannot tell: the readings have stopped.");
{
    const warm = (id, name, t) => ({ id, name, enabled: true, errorState: "", deviceTypeId: "z2mTemperature", class: "indigo.SensorDevice", sensorValue: t, states: { temperature: t, sensorValue: t, lastSeen: wall(NOW - MIN) } });
    const json = { rooms: { Study: { sensors: [50], lights: [10] }, "Living Room": { sensors: [51] }, "Bedroom 2": { sensors: [52] } } };
    const list = [warm(50, "Study Temperature", 17), warm(51, "Living Room Temperature", 21), warm(52, "Bedroom 2 Temperature", 19), lamp(10, "Study Light", false)];
    checkEq("the warmth indoors is Home's average, and from where to where", sentence(list, { json, setup: null })[1], "19.0\u00b0 indoors on average, from 17.0\u00b0 in the Study to 21.0\u00b0 in the Living Room.");
    const cold = { rooms: Object.assign({ Garden: { sensors: [53], lights: [10] }, Shed: { sensors: [54], lights: [10] } }, json.rooms) };
    checkEq("a garden or an unheated shed is in neither", sentence(list.concat(warm(53, "Garden Temperature", 3), warm(54, "Shed Temperature", 6)), { json: cold, setup: null })[1], "19.0\u00b0 indoors on average, from 17.0\u00b0 in the Study to 21.0\u00b0 in the Living Room.");
    checkEq("not a range where all are the same", sentence(list.map(d => (d.states.temperature ? warm(d.id, d.name, 19) : d)), { json, setup: null })[1], "19.0\u00b0 indoors on average.");
}
checkEq("a room in a sentence", ["Kitchen", "Bedroom 2", "Drive", "Front Patio", "Upstairs", "Outside", "Sam's Room", "The Den", "En Suite"].map(V.inRoom),
    ["in the Kitchen", "in Bedroom 2", "on the Drive", "on the Front Patio", "upstairs", "outside", "in Sam's Room", "in The Den", "in the En Suite"]);

/* ── Night check ────────────────────────────────────────────────────── */
const lock = o => Object.assign({ id: 60, name: "Front Door Lock", enabled: true, errorState: "", deviceTypeId: "zwaveLock", onState: null,
    states: Object.assign({ lockState: "locked", jammed: false, lockAnswering: true, lastAction: "locked by hand at 4:39pm", lastActionAt: wall(NOW - 260 * MIN), lastHeardAt: wall(NOW - 3 * MIN) }, o) });
const garage = o => ({ id: 61, name: "Garage Door", enabled: true, errorState: "", deviceTypeId: "garageDoor",
    states: Object.assign({ doorState: "closed", sensorsHealthy: true, lastClosed: wall(NOW - 24 * HOUR), lastOpened: wall(NOW - 25 * HOUR) }, o) });
const rowsOf = (list, when = V.times(), live) => V.nightRows(NC.check(list, null, NOW), list, when, NOW, live);
const brief = rows => rows.map(x => [x.name, x.words, x.heard]);
{
    const list = [contact(1, "Kitchen Window", false), contact(2, "Study Window", false), garage(), lock()], t = known({ 1: [[1260 - 370, 1260 - 360]] });
    const r = rowsOf(list, t);
    checkEq("shut and locked, since when and when heard, the lock and the garage first", brief(r.rest), [
        ["Front Door Lock", "Locked since 4:40pm", "Heard 3 minutes ago"], ["Garage Door", "Shut since 9pm yesterday", ""],
        ["Kitchen Window", "Shut since 3pm", "Heard 21 minutes ago"], ["Study Window", "Shut", "Heard 21 minutes ago"]]);
    checkEq("nothing is first", r.first, []);
    checkEq("once the readings have stopped nobody says how long ago it was heard from", rowsOf(list, t, false).rest.map(x => x.heard), ["", "", "", ""]);
}
checkEq("a lock whose last act was another one: no time", rowsOf([lock({ lastAction: "unlocked with a code" })]).rest[0].words, "Locked");
checkEq("a garage door that opened after it last shut, and reads shut: no time", rowsOf([garage({ lastOpened: wall(NOW - HOUR) })]).rest[0].words, "Shut");
{
    ctx.DashUI.noteOpenSince({ 1: (NOW - 3.2 * HOUR) / 1000 }, NOW / 1000, NOW);
    const list = [contact(1, "Kitchen Window", true), contact(2, "Study Window", true), contact(3, "Spare Window", false, { states: { contact: true, lastSeen: wall(NOW - 74 * HOUR) } }), contact(4, "Hall Window", false, { errorState: "offline" }),
                  contact(5, "Den Window", false), garage({ doorState: "open", lastOpened: wall(NOW - 80 * MIN) }), lock({ lockState: "unlocked", lastAction: "unlocked by hand", lastActionAt: wall(NOW - 10 * MIN) })];
    const r = rowsOf(list);
    checkEq("open and unlocked first, then what cannot be read, each with what is known of it", brief(r.first), [
        ["Front Door Lock", "Unlocked since 8:50pm", "Heard 3 minutes ago"], ["Garage Door", "Open since 7:40pm", ""],
        ["Kitchen Window", "Open since 5:48pm", "Heard 21 minutes ago"], ["Study Window", "Open", "Heard 21 minutes ago"],
        ["Hall Window", "The device reports an error", ""], ["Spare Window", "Not heard from since Saturday at 7pm", ""]]);
    checkEq("and one window is left that is as it should be", [r.rest.length, V.restWords(r)], [1, "The other one is shut"]);
    checkEq("a chosen one that is gone is counted", V.nightRows(NC.check(list, { openings: [1, 99], locks: [], garages: [] }, NOW), list, V.times(), NOW).gone, 1);
}
checkEq("a door on its way has no since", rowsOf([garage({ doorState: "closing" }), lock({ jammed: true, lastAction: "locked" })]).first.map(x => x.words), ["Jammed", "Closing"]);
const called = (first, rest = []) => V.listTitle({ first: first.map(kind => ({ kind })), rest: rest.map(kind => ({ kind })) });
checkEq("the list is called by what is in the house, not by what is shut", [called(["openings"], ["locks"]), called([], ["locks", "garages"]), called(["locks"]), called([], ["garages"]), called(["garages"], ["openings"])],
    ["Windows and doors", "Locks and garage", "Locks", "Garage", "Windows and doors"]);
check("a phone folds what a Mac still shows", V.FOLD_FROM === 4 && V.FOLD_WIDE > V.FOLD_FROM);
const rest = (kinds, first = 0, gone = 0) => V.restWords({ rest: kinds.map(kind => ({ kind })), first: Array(first).fill({}), gone });
checkEq("the words over the rest", [rest(["locks", "garages", "openings"]), rest(["openings", "openings"]), rest(["locks", "locks", "locks"]), rest(["openings"]), rest([]),
        rest(["openings", "openings"], 1), rest(["locks"], 2), rest(["openings", "locks"], 0, 1)],
    ["All 3 shut and locked", "Both shut", "All 3 locked", "", "", "The other 2 are shut", "The other one is locked", "The other 2 are shut and locked"]);
{
    const json = { rooms: { Garage: { doors: [{ deviceId: 61, openAction: 5, closeAction: 6 }] } } };
    checkEq("the garage door's opener: its room's page has it", V.openerOf(61, json, []), { entry: { deviceId: 61, openAction: 5, closeAction: 6 }, room: "Garage" });
    checkEq("or a button on Home, but not a lock's", [V.openerOf(61, null, [{ type: "door", id: 61, lockId: 60, openAction: 7 }]), V.openerOf(61, null, [{ type: "door", id: 61, openAction: 7, closeAction: 8, label: "Garage" }])],
        [null, { entry: { deviceId: 61, openAction: 7, closeAction: 8, label: "Garage" }, room: "" }]);
}
{
    const json = { rooms: { Study: { lights: [10, 11, 12], openLoop: [12] }, Hall: { lights: [13, 10] } } };
    const list = [lamp(10, "Study Light", true), lamp(11, "Study Lamp", true, { errorState: "offline" }), lamp(12, "Fire", true), lamp(13, "Hall Light", true)];
    checkEq("the lights that are on, once each, and none that only seem to be", V.lightsOn(list, json, ["Hall", "Study"], NOW).map(x => x.d.name), ["Hall Light", "Study Light"]);
    list[3].onState = false;
    checkEq("one that went off a moment ago keeps its place, and is not counted as on", V.lightsOn(list, json, ["Hall", "Study"], NOW, id => id === 13).map(x => [x.d.name, x.on]), [["Hall Light", false], ["Study Light", true]]);
    checkEq("and goes when its moment is over", V.lightsOn(list, json, ["Hall", "Study"], NOW, () => false).map(x => x.d.name), ["Study Light"]);
    list[3].errorState = "offline";
    checkEq("one that went out of reach is not kept", V.lightsOn(list, json, ["Hall", "Study"], NOW, () => true).map(x => x.d.name), ["Study Light"]);
    checkEq("without the list of rooms there are none", V.lightsOn(list, null, ["Hall"], NOW), []);
    checkEq("a fan that a room lists among them is not one, so that no button for the lights stops it; a fan's light is",
        V.lightsOn([lamp(10, "Study Ceiling Fan", true), lamp(11, "Study Fan Light", true)], json, ["Study"], NOW).map(x => x.d.name), ["Study Fan Light"]);
}
{
    const json = { rooms: { Study: { lights: [10, 11, 12, 13], openLoop: [12] }, Garden: { lights: [14] }, Drive: { lights: [15] } } };
    const list = (o = {}) => [lamp(10, "Study Light", false), lamp(11, "Study Lamp Plug", false), lamp(12, "Fire Glow", true), lamp(13, "Study Fan", true), lamp(14, "Garden Light", false), lamp(15, "Porch Lights", false)].map(d => Object.assign(d, o[d.id]));
    const offline = { errorState: "offline" }, none = (o, out = false, stopped = false) => V.noLights(list(o), json, NOW, out, stopped);
    checkEq("each light on the list says whether it is outside", V.lightsOn(list({ 10: { onState: true }, 14: { onState: true }, 15: { onState: true } }), json, null, NOW).map(x => [x.name, x.outside]), [["Study Light", false], ["Garden Light", true], ["Porch Lights", true]]);
    checkEq("none is on, and while some burn outside it is said of the rooms indoors alone", [none(), none({}, true), none({}, false, true)], ["No lights are on.", "No lights are on indoors.", "No lights were on."]);
    checkEq("one that cannot be read is not said to be off", [none({ 11: offline }, true), none({ 11: offline, 10: { onState: null } }), none({ 15: offline }), none({ 15: offline }, true), none({ 11: offline }, true, true)],
        ["No lights are on indoors, but the study lamp is not answering.", "No lights are on, but two are not answering.", "No lights are on, but the porch lights are not answering.", "No lights are on indoors.", "No lights were on indoors, but the study lamp was not answering."]);
    checkEq("nor two, when they are all there are", [V.noLights(list({ 10: offline, 11: offline }), json, NOW, true, false), V.noLights([lamp(10, "Study Light", null)], json, NOW, true, false)], ["Neither of the two lights is answering.", "The study light is not answering."]);
    checkEq("a house with no lights, or whose rooms are not known, says nothing of them", [V.noLights([], json, NOW, false, false), V.noLights(list(), null, NOW, false, false), V.noLights(list(), { rooms: { Garden: { lights: [14] } } }, NOW, true, false)], ["", "", ""]);
}
{
    const a = { kind: "site", title: "Home", line: [{ t: "19.0\u00b0", b: true }], verdict: { sub: "No window sensors were found." } };
    checkEq("a house with nothing to check says so, not its name", [V.nightAnswer(a).title, V.nightAnswer(a).line.map(s => s.t).join("")], ["There is nothing to check yet.", "No window sensors were found. 19.0\u00b0"]);
    const b = { kind: "shut", title: "Everything is shut.", line: [] };
    check("every other answer is Home's, untouched", V.nightAnswer(b) === b);
}
{
    const at = (h, m = 0, d = 22) => Date.UTC(2026, 11, d, h, m), line = ms => ({ atMs: ms, say: "x" });
    const lines = [line(at(22)), line(at(2, 0, 23)), line(at(7, 0, 23)), line(at(7, 30, 23))];
    checkEq("in the evening: until 7am", [V.tonight(lines, at(21)).title, V.tonight(lines, at(21)).lines.length], ["Tonight", 3]);
    checkEq("after midnight: until this morning's 7am", [V.tonight(lines, at(1, 0, 23)).title, V.tonight(lines, at(1, 0, 23)).lines.length], ["Tonight", 3]);
    checkEq("by day: it says until when", V.tonight(lines, at(11)).title, "Until 7am tomorrow");
    checkEq("nothing to tell", V.tonight(null, at(21)).lines, []);
}
{
    const cam = (name, t, o) => Object.assign({ id: 1, name, enabled: true, deviceTypeId: "dahuaDetection", address: "192.0.2.7", states: { lastDetection: t } }, o);
    const seen = V.lastSeen([cam("Drive Person", "2026-12-22 09:05:09"), cam("Drive Vehicle", "2026-12-22 19:30:00"), cam("Old", "2026-12-21 23:00:00"), cam("Off", "2026-12-22 12:00:00", { enabled: false }), cam("Never", "")], NOW);
    checkEq("what the cameras last saw, the newest first, each with its recording", seen.map(x => [x.name, x.when, x.href]), [
        ["Drive: a vehicle", "7:30pm", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=19:30:00"], ["Drive: somebody", "9:05am", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=09:05:09"]]);
    const say = (name, names, address) => V.lastSeen([cam(name, "2026-12-22 18:05:09", address ? { address } : {})], NOW, names)[0].name;
    checkEq("in words, by the camera's own name where the house gives it one", [say("Drive Person", { "192.0.2.7": "Front gate camera" }), say("Porch Doorbell"), say("Porch human detection"), say("Vehicle"), say("Yard Tripwire"), say("Personal store Person")],
        ["Front gate: somebody", "Porch Doorbell: pressed", "Porch: somebody", "Camera: a vehicle", "Yard Tripwire", "Personal store: somebody"]);
    const nine = Array.from({ length: 9 }, (_, i) => cam("C" + i, `2026-12-22 1${i}:00:00`));
    checkEq("six at most", V.lastSeen(nine, NOW).length, 6);

    // By the calendar day the page forgot at midnight who was on the drive at 11:48pm (3.110.1).
    const NIGHT = Date.UTC(2026, 11, 23, 3, 0, 0), when = (list, at) => V.lastSeen(list, at).map(x => x.when + " " + x.name);
    checkEq("at 3am the evening before is there still, and its recording is of the right day", V.lastSeen([cam("Drive Person", "2026-12-22 23:48:56")], NIGHT).map(x => [x.when, x.name, /date=([^&]*)/.exec(x.href)[1]]), [["11:48pm", "Drive: somebody", "2026-12-22"]]);
    checkEq("twelve hours, and no longer", when([cam("Drive Person", "2026-12-22 15:00:00"), cam("Yard Person", "2026-12-22 14:59:59")], NIGHT), ["3pm Drive: somebody"]);
    checkEq("a wall screen whose clock is five minutes slow still shows who is there", when([cam("Drive Person", "2026-12-22 21:05:00")], NOW), ["9:05pm Drive: somebody"]);
    // One car on the drive took two of the six rows, or three.
    checkEq("the same kind of thing within a minute is one row, with the newest's recording", V.lastSeen([cam("Porch Vehicle", "2026-12-22 16:29:20", { address: "192.0.2.8" }), cam("Drive Vehicle", "2026-12-22 16:30:09"), cam("Yard Vehicle", "2026-12-22 16:29:09")], NOW)
        .map(x => [x.when, x.name, x.href]), [["4:30pm", "Drive, Porch and Yard: a vehicle", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=16:30:09"]]);
    checkEq("61 seconds apart they are two, and so are a person and a vehicle", when([cam("Porch Vehicle", "2026-12-22 16:29:08"), cam("Drive Vehicle", "2026-12-22 16:30:09"), cam("Drive Person", "2026-12-22 16:30:09")], NOW),
        ["4:30pm Drive: a vehicle", "4:30pm Drive: somebody", "4:29pm Porch: a vehicle"]);
    checkEq("two at the very same moment stand by name, and one camera is named once", when([cam("Porch Vehicle", "2026-12-22 16:30:09"), cam("Drive Vehicle", "2026-12-22 16:30:09"), cam("Drive vehicle rule 2", "2026-12-22 16:30:01")], NOW), ["4:30pm Drive and Porch: a vehicle"]);
    checkEq("the doorbell keeps its row, in the place of the oldest, and is not said to be pressed twice", when(nine.concat(cam("Doorbell Pressed", "2026-12-22 09:52:11")), NOW),
        ["6pm C8", "5pm C7", "4pm C6", "3pm C5", "2pm C4", "9:52am Doorbell: pressed"]);
    checkEq("and takes nobody's place where it is among the newest", when(nine.slice(6).concat(cam("Doorbell Pressed", "2026-12-22 17:30:00")), NOW), ["6pm C8", "5:30pm Doorbell: pressed", "5pm C7", "4pm C6"]);
}

done("doors view");
