// Filename:    test_audit_foldins_2026_12_16.mjs
// Description: Regression tests for the audit fold-ins of 3.106.1 (the
//              "Left" list of the 16-12-2026 review): the not-a-contact and
//              not-an-opening words matched as whole words in a name; a room
//              sensor with no temperature never counted as not reading; an
//              on/off door sensor in a motion list read open or closed; a past
//              day on Recordings asked again every ten minutes; a liveness
//              limit that follows the page's own pace. Drives the shipped
//              files. The devices are made up.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_audit_foldins_2026_12_16.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { sensor as reading } from "./lib/controls.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

const ctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout, setInterval, clearInterval };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "nightcheck-view.js", "floorplan-view.js", "recordings-view.js"]) {
    vm.runInContext(read(f), ctx);
}
const DC = ctx.window.DashTile, N = ctx.window.NightCheckView, V = ctx.window.FloorPlanView, RV = ctx.window.RecordingsView;
check(!!(DC && N && V && RV), "the readers load");

// ── 1: whole words in a name ──────────────────────────────────────────────
const z2m = (name, o) => Object.assign({ id: 1, name, enabled: true, deviceTypeId: "z2mSensor", onState: false, states: { contact: true } }, o);
check(DC.isContact(z2m("Bleak House Door")), "1: Bleak is not leak, so a door named Bleak House is a contact");
check(DC.isContact(z2m("Waterloo Window")), "1: Waterloo is not water");
check(!DC.isContact(z2m("Back Door Leak")) && !DC.isContact(z2m("Back Door Leaks")), "1: leak as a word still rules a sensor out");
check(!DC.isContact(z2m("Back Door", { deviceTypeId: "z2mWaterLeak" })), "1: a camelCase leak type still rules it out");

const sensor = (id, name, o) => Object.assign({ id, name, enabled: true, errorState: "", class: "indigo.SensorDevice",
                                               deviceTypeId: "zwOnOffSensorType", onState: false, states: { onOffState: false } }, o);
const c = N.candidates([sensor(1, "Block Door"), sensor(2, "Bleak House Door"), sensor(3, "Waterloo Window"),
                        sensor(4, "Back Door Lock"), sensor(5, "Back Door Motion"), sensor(6, "Front Doorbell Door"),
                        sensor(7, "Side Door", { deviceTypeId: "zwLockType" })]);
check(c.openings.map(d => d.id).join() === "2,1,3", "1: Block, Bleak and Waterloo doors are counted, lock, motion and doorbell are not: " + c.openings.map(d => d.id).join());

// 1 (audit of 44b9af0): a stop word may carry a common ending or "un",
// but must start a word.
for (const name of ["Back Door Leaks", "Kitchen Door Leaking", "Back Door Waterleak", "Hall Door Motionsensor",
                    "Front Door Motionsensors", "Hall Door Presences", "Back Door Leaked", "Back Door Waterleaking"]) {
    check(!DC.isContact(z2m(name)), `1: ${name} is not a contact`);
}
for (const name of ["Front Door Locked", "Back Door Unlocked", "Back Door Unlock", "Back Door Tampered", "Kitchen Door Leaking",
                    "Back Door Waterleak", "Hall Door Motionsensor", "Front Door PIRsensor", "Back Door Locks", "Back Door Leaks", "Back Door Waterleaking"]) {
    check(N.candidates([sensor(9, name)]).openings.length === 0, `1: ${name} is left out of the windows and doors`);
}
for (const name of ["Bleak House Door", "Block Door", "Waterloo Window", "Blocked Door", "Pirate Door"]) {
    check(N.candidates([sensor(9, name)]).openings.length === 1, `1: ${name} is still counted`);
}

// ── 2: only a device with a temperature counts as not reading ─────────────
const now = Date.now(), fresh = Math.floor(now / 1000);
const dev = (id, o) => Object.assign({ id, name: "Dev " + id, enabled: true, errorState: "", states: {}, onState: false,
                                        lastChanged: new Date(now).toISOString() }, o);
const by = list => Object.fromEntries(list.map(d => [d.id, d]));
const valve = dev(61, { states: { temperatureInput1: 18.4, setpointHeat: 20, temperatureSeenEpoch: fresh }, setpointHeat: 20 });
let a = V.airSources({ sensors: [70], radiators: [61] }, by([dev(70, { name: "Den Door", states: { onOffState: false } }), valve]), {});
check(a.rt && a.rt.temp === 18.4 && a.skipped === 0, "2: a sensor with no temperature is not not reading: " + JSON.stringify(a));
check(V.summarise({ sensors: [70], radiators: [61] }, by([dev(70, { states: { onOffState: false } }), valve]), {}).unread === 0,
      "2: and the room does not say a device is not reading");
a = V.airSources({ sensors: [70], radiators: [61] }, by([dev(70, { errorState: "timeout", states: { temperature: 21 } }), valve]), {});
check(a.skipped === 1, "2: one with a temperature that cannot be read still counts: " + JSON.stringify(a));

// ── 3: an on/off door sensor in a motion list reads open or closed ────────
const backDoor = sensor(80, "Back Door");
check(V.sensorKind(backDoor) === "open", "3: a zwOnOffSensorType named Back Door is an opening");
check(V.sensorKind(sensor(81, "Front Door Motion")) === "move", "3: a motion sensor named door is still movement");
check(V.sensorKind(sensor(82, "Front Door Person", { deviceTypeId: "dahuaDetection" })) === "move", "3: a camera's person detection is movement");
check(V.sensorKind(sensor(83, "Hall Presence")) === "move", "3: a sensor not named window or door is movement");
for (const page of ["floorplan.html", "room.html"]) {
    const h = read(page);
    const i = h.indexOf('<script src="nightcheck-view.js">'), j = h.indexOf('<script src="floorplan-view.js">'), k = h.indexOf('<script src="dashboards-controls.js">');
    check(i > k && i < j, `3: ${page} loads the opening rule after the controls and before the floor plan reader`);
}
{
    // The room's page itself, run whole (3.110.0): the same two sensors, both in its list of movement.
    const p = await openRoom({ motion: [80, 82] }, [reading(80, "Hall Back Door", true, {}, { deviceTypeId: "zwOnOffSensorType" }), reading(82, "Hall Front Door Person", true, {}, { deviceTypeId: "dahuaDetection" })]);
    const says = id => p.one(`[data-dsh-act-key="device:${id}"] .d-state`).words;
    check(p.has('#g-openings [data-dsh-act-key="device:80"]') && says(80) === "Open", "3: a room's page has the door among its doors, and Open: " + says(80));
    check(p.has('#g-sensors [data-dsh-act-key="device:82"]') && says(82) === "Movement", "3: and the camera's among its sensors: " + says(82));
}

// ── 6: a past day is asked again every ten minutes ────────────────────────
const day = { clips: [{ recording: false }] }, live = { clips: [{ recording: false }, { recording: true }] };
check(RV.refreshEvery("2026-12-16", "2026-12-16", day) === 60000, "6: today every minute");
check(RV.refreshEvery("2026-12-15", "2026-12-16", day) === 600000, "6: a past day every ten minutes");
check(RV.refreshEvery("2026-12-15", "2026-12-16", live) === 60000, "6: a past day still recording every minute");
check(RV.refreshEvery("2026-12-15", "2026-12-16", null) === 60000 && RV.refreshEvery("", "2026-12-16", null) === 60000,
      "6: a past day with no answer (a failed read) is asked again in a minute");
check(RV.refreshEvery("2026-12-15", "2026-12-16", { detections: null, detectionsWhy: "unreadable" }) === 60000,
      "6: a past day whose sightings could not be read is asked again in a minute");
check(RV.refreshEvery("2026-12-15", "2026-12-16", { clips: [], detectionsPartial: true }) === 60000,
      "6: a past day with only part of its sightings is asked again in a minute");
check(RV.dueAgain(0, 1000, 600000), "6: never asked is due");
check(!RV.dueAgain(1000, 1000 + 60000, 600000) && !RV.dueAgain(1000, 1000 + 540000, 600000), "6: a minute or nine after is not due");
check(RV.dueAgain(1000, 1000 + 599000, 600000) && RV.dueAgain(1000, 1000 + 61000, 60000), "6: a tick a moment early is due");
const rp = read("recordings.html");
check(/if \(!RV\.dueAgain\(lastAsked, Date\.now\(\), cadenceMs\(\)\)\) return;\s*loadDay\(\{ quiet: !!day \}\);/.test(rp) &&
      /const mine = \+\+asking;\s*lastAsked = Date\.now\(\);/.test(rp), "6: the page asks only when due, and notes each ask");
check(/\} catch \(e\) \{\s*if \(mine !== asking\) return;[\s\S]{0,400}lastAsked = 0;\s*if \(opts\.quiet && day\) \{ drawList\(\); sayAnswer\(\); return; \}/.test(rp),
      "6: a failed read is asked again at the next minute, before the quiet early return");
check(/if \(every\(\) && !r\.detections\) \{[\s\S]{0,200}lastAsked = 0;\s*if \(opts\.quiet && day\) \{ sayAnswer\(\); return; \}/.test(rp),
      "6: so is a sightings read that failed");
check(/function staleMs\(\) \{ return 3\.5 \* cadenceMs\(\); \}/.test(rp) && /staleAfterMs: staleMs \}/.test(rp) &&
      /Date\.now\(\) - lastGood > staleMs\(\)/.test(rp), "6: the list is old after three of its own refreshes are missed");

// liveness with a limit that changes
{
    let t = 0, limit = 30000;
    const bar = { classList: { s: false, toggle(_, on) { this.s = on; } }, querySelector: () => null };
    const L = ctx.window.DashUI.liveness({ staleAfterMs: () => limit, bars: [bar], now: () => t });
    L.mark(); t = 40000; L.paint();
    check(bar.classList.s === true, "liveness: past a 30 s limit is stale");
    limit = 600000; L.paint();
    check(bar.classList.s === false, "liveness: the same age under a ten-minute limit is not");
    L.stop && L.stop();
}

done();
