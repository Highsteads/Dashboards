// Filename:    test_nightcheck_view.mjs
// Description: Node contract test for NightCheckView (nightcheck-view.js),
//              the Night check page (3.99.0). It loads the real DashTile and
//              DashAction, so a sensor is read as every room page reads it.
//              The devices are made up.
// Author:      CliveS & Claude Opus 5.5
// Date:        15-12-2026
// Version:     1.1 (15-12-2026, after review: switched off and gone are cannot tell; lock words; lockAnswering; clock)
//
// Run: node tests/test_nightcheck_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London", contactSilent: { hours: 24 } } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "nightcheck-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
}
const V = ctx.window.NightCheckView;
check(!!(V && ctx.window.DashTile && ctx.window.DashAction), "the page's readers load together");

const seen = () => { const d = new Date(Date.now() - 60000), p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); };
const contact = (id, name, open, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "z2mContactSensor",
                                                       onState: open, states: { contact: !open, lastSeen: seen() } }, o);
function house(over) {
    const list = [
        contact(1, "Kitchen Window", false), contact(2, "Front Door", false), contact(3, "Bathroom Door", false),
        contact(4, "Freezer Door", false), contact(5, "Spare Contact NOT USED", true),
        { id: 10, name: "Front Door Lock", enabled: true, errorState: "", deviceTypeId: "zwLockType", onState: true, states: { onOffState: true } },
        { id: 11, name: "Back Door Lock", enabled: true, errorState: "", deviceTypeId: "zwaveLock", onState: null, states: { lockState: "locked", jammed: false } },
        { id: 20, name: "Garage Door", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "closed" } },
        { id: 30, name: "Hall Lamp", enabled: true, errorState: "", deviceTypeId: "z2mLight", onState: true, states: {} },
        contact(40, "Old Window", true, { enabled: false })
    ];
    for (const [id, o] of Object.entries(over || {})) {
        const d = list.find(x => x.id === Number(id));
        if (o.states) o.states = Object.assign({}, d.states, o.states);
        Object.assign(d, o);
    }
    return list;
}
const CHOSEN = { openings: [1, 2], locks: [10, 11], garages: [20] };

// What could count
const c = V.candidates(house());
check(c.openings.map(d => d.id).join() === "3,4,2,1", "every contact sensor is a candidate, by name, spare and switched-off ones left out");
check(c.locks.map(d => d.id).join() === "11,10", "both kinds of lock are found");
check(c.garages.map(d => d.id).join() === "20", "a GarageDoor device is a garage, not a lock or a window");
check(!c.openings.concat(c.locks, c.garages).some(d => d.id === 30), "a lamp is never counted");

// The answer
let r = V.check(house(), CHOSEN);
check(r.chosen && r.verdict.level === "good" && r.verdict.title === "All shut", "all shut reads All shut");
check(r.verdict.sub === "Both windows and doors are shut, both locks are locked and Garage Door is down.", "the good line says what was counted: " + r.verdict.sub);
check(r.rows.openings.length === 2 && !r.rows.openings.some(x => x.id === 3), "an inside door left out of the choice is not counted");

r = V.check(house({ 1: { onState: true } }), CHOSEN);
check(r.verdict.level === "bad" && r.verdict.title === "Kitchen Window is open", "one open window is named in the title");

r = V.check(house({ 1: { onState: true }, 10: { onState: false } }), CHOSEN);
check(r.verdict.level === "bad" && r.verdict.title === "Two things need seeing to"
      && r.verdict.sub === "Kitchen Window is open and Front Door Lock is unlocked.", "two problems are counted in words and named: " + r.verdict.sub);

r = V.check(house({ 11: { states: { jammed: true } } }), CHOSEN);
check(r.verdict.title === "Back Door Lock is jammed", "a jammed lock is a problem");
r = V.check(house({ 11: { states: { lockState: "unlocked" } } }), CHOSEN);
check(r.verdict.title === "Back Door Lock is unlocked", "a lockState of unlocked is read");

for (const [ds, words] of [["open", "is open"], ["opening", "is opening"], ["stuck", "is stuck part way"]]) {
    r = V.check(house({ 20: { states: { doorState: ds } } }), CHOSEN);
    check(r.verdict.level === "bad" && r.verdict.title === "Garage Door " + words, "a garage door " + ds + " reads " + words + ": " + r.verdict.title);
}

// Cannot tell is never shut
r = V.check(house({ 2: { errorState: "timeout" } }), CHOSEN);
check(r.verdict.level === "warn" && r.verdict.title === "Cannot tell if it is all shut", "a sensor in error turns the answer amber");
check(r.verdict.sub === "Nothing is open, but Front Door is not reading, so the page cannot say whether everything is shut.", "and names it: " + r.verdict.sub);
check(r.rows.openings.find(x => x.id === 2).r.key === "unknown", "the row reads cannot tell, not shut");

const old = "2020-01-01 00:00:00";
r = V.check(house({ 1: { onState: false, states: { lastSeen: old } } }), CHOSEN);
check(r.verdict.level === "warn", "a sensor not heard from for longer than its limit is not trusted as shut");

r = V.check(house({ 20: { states: { doorState: "unknown" } } }), CHOSEN);
check(r.verdict.level === "warn", "a garage door that does not know is cannot tell");
r = V.check(house({ 11: { states: { lockState: "" } } }), CHOSEN);
check(r.verdict.level === "warn", "a lock with no reading is cannot tell");

r = V.check(house({ 1: { onState: true }, 2: { errorState: "x" } }), CHOSEN);
check(r.verdict.level === "bad" && /Also not reading: Front Door\./.test(r.verdict.sub), "an open window wins, and what cannot be read is still named: " + r.verdict.sub);

// No choice yet
r = V.check(house(), null);
check(!r.chosen && r.rows.openings.length === 4 && r.rows.locks.length === 2 && r.rows.garages.length === 1, "with no choice every candidate counts");

// A chosen device that has gone
r = V.check(house(), { openings: [1, 999], locks: [], garages: [] });
check(r.missing.join() === "999" && r.rows.openings.length === 1, "a chosen device no longer in the house is reported, not counted");
check(r.verdict.level === "warn" && /a chosen device is no longer in the house/.test(r.verdict.sub), "and the answer is amber, not All shut: " + r.verdict.sub);
r = V.check(house({ 1: { onState: true } }), { openings: [1, 999], locks: [], garages: [] });
check(r.verdict.level === "bad" && /A chosen device is no longer in the house\./.test(r.verdict.sub), "an open window still wins, and the gone device is still said: " + r.verdict.sub);

// A chosen sensor switched off in Indigo (a battery change) is cannot tell, never left out
r = V.check(house({ 40: { onState: false } }), { openings: [1, 40], locks: [], garages: [] });
check(r.rows.openings.length === 2 && r.verdict.level === "warn", "a chosen sensor switched off in Indigo turns the answer amber");
check(r.rows.openings.find(x => x.id === 40).r.words === "switched off in Indigo", "and says why");
r = V.check(house(), { openings: [], locks: [], garages: [] });
check(r.verdict.level === "none" && r.verdict.title === "Nothing to check", "with nothing chosen the page says so");

// Every lock word a lock plugin writes
for (const [s, key, title] of [["not fully locked", "unlocked", "Back Door Lock did not lock fully"],
                               ["not_fully_locked", "unlocked", "Back Door Lock did not lock fully"],
                               ["open", "unlocked", "Back Door Lock is open"], ["opening", "unlocked", "Back Door Lock is opening"],
                               ["unlocking", "unlocked", "Back Door Lock is unlocking"], ["locking", "unlocked", "Back Door Lock is still locking"],
                               ["Locked", "locked", "All shut"]]) {
    r = V.check(house({ 11: { states: { lockState: s } } }), CHOSEN);
    check(V.readLock(house({ 11: { states: { lockState: s } } })[6]).key === key && r.verdict.title === title, "lockState " + s + " reads " + title + ": " + r.verdict.title);
}
r = V.check(house({ 11: { states: { lockState: "banana" } } }), CHOSEN);
check(r.verdict.level === "warn", "a lock word nobody knows is cannot tell, never locked");
// Z-Wave Lock's own "not answering"
for (const a of [false, "false", "False"]) {
    r = V.check(house({ 11: { states: { lockAnswering: a } } }), CHOSEN);
    check(r.verdict.level === "warn" && r.rows.locks.find(x => x.id === 11).r.words === "not answering", "lockAnswering " + JSON.stringify(a) + " is cannot tell, not locked");
}
r = V.check(house({ 11: { states: { lockAnswering: true } } }), CHOSEN);
check(r.verdict.level === "good", "a lock that is answering reads as before");
// A blank lockState falls back to the on/off state (Zigbee2MQTT Bridge)
const zl = { id: 12, name: "Side Lock", enabled: true, errorState: "", deviceTypeId: "z2mLock", onState: true, states: { lockState: "" } };
check(V.readLock(zl).key === "locked" && V.readLock(Object.assign({}, zl, { onState: false })).key === "unlocked", "a blank lockState is read from the on/off state");
// A clock is not a lock
const clk = { id: 13, name: "Wall Clock", enabled: true, errorState: "", deviceTypeId: "wallClock", onState: false, states: {} };
const blk = { id: 14, name: "Block", enabled: true, errorState: "", deviceTypeId: "blockRelay", onState: false, states: {} };
check(V.candidates([clk, blk]).locks.length === 0, "a device type with clock or block in it is not a lock");
check(V.candidates([zl, { id: 15, name: "L", deviceTypeId: "lock", onState: true, states: {} }, { id: 16, name: "D", deviceTypeId: "doorLock", states: { lockState: "Locked" } }]).locks.length === 3, "lock, z2mLock and doorLock are locks");
// A window sensor that is a plain z2mSensor with a contact state counts, and is checked for silence
const zs = { id: 18, name: "Kitchen Window", enabled: true, errorState: "", deviceTypeId: "z2mSensor", onState: false, states: { contact: true, lastSeen: seen() } };
check(V.candidates([zs]).openings.length === 1, "a z2mSensor with a contact state is a window or door sensor");
const notOpenings = [{ id: 21, name: "Bedroom 3 Motion Sensor", deviceTypeId: "z2mSensor", onState: false, states: { contact: false } },
                     { id: 22, name: "Bathroom Boiler Leak Sensor", deviceTypeId: "z2mSensor", onState: false, states: { contact: false } },
                     { id: 23, name: "Drive Door Presence", deviceTypeId: "z2mOccupancySensor", onState: false, states: { contact: false } }];
check(V.candidates(notOpenings).openings.length === 0, "motion, leak and presence sensors with a contact state are not windows or doors");
check(V.readOpening(Object.assign({}, zs, { states: { contact: true, lastSeen: "2020-01-01 00:00:00" } })).key === "unknown", "and one not heard from is cannot tell");
// Some makers say movement where others say motion (23-12-2026)
const moves = [{ id: 24, name: "Front Door Movement", deviceTypeId: "genericSensor", onState: true, states: {} },
               { id: 25, name: "Porch Door Movement Sensor", deviceTypeId: "z2mSensor", onState: true, states: { contact: false } },
               { id: 26, name: "Back Door", deviceTypeId: "movementSensor", onState: true, states: { contact: false } }];
check(V.candidates(moves).openings.length === 0, "a movement sensor beside a door is not a door: " + V.candidates(moves).openings.map(d => d.name).join());
check(moves.every(d => !ctx.window.DashTile.isContact(d)), "and the shared rows do not read one as a door either");
// Names lose a trailing "Contact Sensor"
check(V.shortName("Kitchen Window Contact Sensor") === "Kitchen Window" && V.shortName("Front Door Contact") === "Front Door"
      && V.shortName("Sensor") === "Sensor" && V.shortName("Garage Door") === "Garage Door", "a trailing Contact Sensor is dropped from a name");
r = V.check([contact(50, "Kitchen Window Contact Sensor", true)], { openings: [50], locks: [], garages: [] });
check(r.verdict.title === "Kitchen Window is open", "so the answer reads as a person says it: " + r.verdict.title);
// A washing machine's door is not a garage door
const wm = { id: 17, name: "Washing Machine Appliance Monitoring", enabled: true, errorState: "", deviceTypeId: "applianceMonitor", states: { doorState: "closed" } };
check(V.candidates([wm]).garages.length === 0 && V.candidates([wm]).locks.length === 0, "an appliance's doorState does not make it a garage door");
// A garage door that does not know its position
check(V.readGarage({ id: 20, name: "G", enabled: true, errorState: "", states: { doorState: "unknown" } }).words === "position not known", "a garage door that does not know says so once");

// Singular wording
r = V.check(house(), { openings: [1], locks: [10, 11], garages: [] });
check(r.verdict.sub === "The one window or door is shut and both locks are locked.", "one window reads in the singular: " + r.verdict.sub);

done();
