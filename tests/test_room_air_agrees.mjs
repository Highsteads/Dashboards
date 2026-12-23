// Filename:    test_room_air_agrees.mjs
// Description: The pages' rule for what measures a room (floorplan-view.js),
//              what a radiator is meant to be at and whether it asks for heat
//              (dashboards-controls.js), over the cases that hold the plugin's
//              own copy of it (room_air.py, test_room_air.py). A change to one
//              language that the other does not have fails here or there.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_room_air_agrees.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "lib", "room_air_cases.json"), "utf8"));
const ctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London", heatingControls: true } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "floorplan-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
}
const { FloorPlanView, DashTile, DashUI } = ctx.window;
const at = text => DashUI.serverTime(text);
const now = at(CASES.now);
const device = e => ({ name: "Dev " + e.id, enabled: true, errorState: "", ...e, states: { ...e.states,
    ...("seen" in e ? { lastSeen: e.seen } : {}),
    ...("measured" in e ? { temperatureSeenEpoch: e.measured ? at(e.measured) / 1000 : 0 } : {}) } });

for (const c of CASES.rooms) {
    const byId = Object.fromEntries(c.devices.map(e => [e.id, device(e)]));
    const { rt } = FloorPlanView.airSources(c, byId, { now, notRoomTemp: c.notRoomTemp || [], room: "Room" });
    const got = !rt ? [] : rt.temp != null ? [["Room", rt.temp]]
        : rt.parts.filter(p => !p.notReading).map(p => [byId[p.id].name, p.temp]);
    checkEq("a room: " + c.why, got, c.expect);
}
for (const c of CASES.plans) {
    const radiator = { id: 1, name: "Radiator", states: { setpointHeat: 5, timetableData: JSON.stringify(CASES.timetable) } };
    const m = DashTile.zone.meant(radiator, at(c.at));
    checkEq("a timetable: " + c.why, [m.from, m.temp], ["plan", c.want]);
}
for (const c of CASES.heating) {
    checkEq("heating: " + c.why, DashTile.zone.heating({ id: 1, name: "Radiator", enabled: true, errorState: "", states: c.states }, now), c.want);
}
done("room air");
