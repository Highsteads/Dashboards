// Filename:    test_room_windows_row.mjs
// Description: Contract test for where a room's page puts its window and door
//              contacts and its other sensors. From 3.73.2 the temperature
//              sensors stood on the contacts' row. 3.110.0 gives each a group
//              of its own: the contacts under "Windows and doors" (or the one
//              of the two that the room has), in the order the settings give
//              them, the rest under "Sensors". Nothing is in both, a door that
//              opens from here stands with the contacts, and a room without one
//              kind has no heading for it.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_room_windows_row.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { sensor } from "./lib/controls.mjs";

const win = (id, name, open = false) => sensor(id, name, open, { contact: !open }, { deviceTypeId: "z2mSensor" });
const env = (id, name) => sensor(id, name, null, { temperature: 19.5, humidity: 60 }, { supportsOnState: false });
const garage = { id: 31, name: "Hall Garage Door", class: "indigo.Device", enabled: true, errorState: "", states: { doorState: "closed" } };
const LIST = [win(1, "Hall Left Window"), win(2, "Hall Right Window", true), win(3, "Hall Side Door"), env(8, "Hall Shelf Sensor"), env(9, "Hall Loft Sensor"), garage];

/** The page's groups: { heading: [the names in it, in their order] }. */
async function groups(def) {
    const p = await openRoom(def, LIST), out = {};
    for (const s of p.all("#groups section")) out[s.querySelector("h2").words] = s.querySelectorAll(".d-row .d-b").map(b => b.words);
    return out;
}

console.log("where the contacts and the other sensors stand");

const both = await groups({ windows: [1, 3, 2], sensors: [8, 9] });
checkEq("each kind under its own heading, in the settings' order", both,
        { "Windows and doors": ["Left Window", "Side Door", "Right Window"], Sensors: ["Shelf", "Loft"] });

checkEq("a room with windows and no doors says Windows, and has no heading for sensors", Object.keys(await groups({ windows: [1, 2] })), ["Windows"]);
checkEq("one with a door only says Doors", Object.keys(await groups({ windows: [3] })), ["Doors"]);
checkEq("nor one with no contacts for those", Object.keys(await groups({ sensors: [9] })), ["Sensors"]);
checkEq("a thing that the settings name twice is drawn once", Object.values(await groups({ windows: [1], sensors: [1, 9] })).flat().sort(), ["Left Window", "Loft"]);
const door = await groups({ windows: [1], doors: [{ label: "Garage Door", deviceId: 31, openAction: 71, closeAction: 72 }] });
check("a door that opens from here stands with the contacts, and first", door["Windows and doors"][0] === "Garage Door" && door["Windows and doors"].length === 2, JSON.stringify(door));

done();
