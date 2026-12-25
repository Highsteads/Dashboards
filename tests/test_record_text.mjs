// Filename:    test_record_text.mjs
// Description: A page's full record names a password, a key or a pairing code
//              and does not show it (DashUI.recordText), on each of the three
//              pages that have a full record: a room, Weather and an access
//              point. The rule for the names is held to the same list as the
//              plugin's own (test_mains_meters.py, test_guest_scrub.py). Every
//              name and value is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_record_text.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read, PAGES } from "./lib/page.mjs";

const NAMES = JSON.parse(fs.readFileSync(new URL("./lib/secret_names.json", import.meta.url), "utf8"));
const ctx = vm.createContext({ console });
vm.runInContext(read("dashboards-ui.js"), ctx);
const { isSecretName, noLogins, recordText } = ctx.DashUI;

console.log("the rule");
checkEq("each of these is held back", NAMES.hide.filter(n => !isSecretName(n)), []);
checkEq("and none of these is", NAMES.show.filter(n => isSecretName(n)), []);
checkEq("a login is taken out of an address, and nothing else is touched", NAMES.texts.filter(([a, b]) => noLogins(a) !== b).map(x => x[0]), []);

console.log("\na record as text");
const text = recordText({ id: 7, name: "Mail", states: { passkey: "MADE-UP-1", "passkey.ui": "MADE-UP-2", status: "ok" },
    ownerProps: { serverPassword: "MADE-UP-3", port: 25, encryptionKey: "", apiToken: null, token: false, pincode: 12345678 },
    list: [{ secret: "MADE-UP-4" }], tokens: { first: "MADE-UP-5" } });
const said = JSON.parse(text);
check("no value of a field so named is in it, however deep, a number and a list of them too", !/MADE-UP|12345678/.test(text), text);
checkEq("the field is still named, and says why it is bare", [said.states.passkey, said.ownerProps.serverPassword, said.ownerProps.pincode, said.list[0].secret, said.tokens],
    Array(5).fill("not shown here"));
checkEq("an empty one is seen to be empty, and a plain no stays", [said.ownerProps.encryptionKey, said.ownerProps.apiToken, said.ownerProps.token], ["", null, false]);
const pin = JSON.parse(recordText({ displayStateId: "pincode", displayStateValRaw: "MADE-UP-7", displayStateValUi: "MADE-UP-7", states: { pincode: "MADE-UP-7", on: true } }));
check("nor is it sent as the device's main reading", !JSON.stringify(pin).includes("MADE-UP-7"));
checkEq("and an ordinary main reading is", JSON.parse(recordText({ displayStateId: "power", displayStateValRaw: 5, displayStateValUi: "5 W" })).displayStateValUi, "5 W");
checkEq("everything else is as it was", [said.id, said.name, said.states.status, said.ownerProps.port], [7, "Mail", "ok", 25]);
check("an address keeps its place and loses its login", JSON.parse(recordText({ states: { feed: "rtsp://a:MADE-UP-6@192.0.2.5/x" } })).states.feed === "rtsp://192.0.2.5/x");
check("and it is laid out to be read, two spaces a level", text.startsWith('{\n  "id": 7,\n'));

console.log("\nthe pages that show one");
// The list leaves the settings out (3.110.0), so the page reads the device itself.
const listed = { states: { passkey: "MADE-UP-1", temperature: 9 } }, whole = { ...listed, ownerProps: { serverPassword: "MADE-UP-2", port: 25 } };
const at = new Date(Date.UTC(2026, 11, 22, 11, 59)).toISOString();
const dev = (id, name, o) => Object.assign({ id, name, class: "indigo.SensorDevice", enabled: true, errorState: "", onState: false, lastChanged: at, deviceTypeId: "" }, o);
const RECORD = "{ const f = document.getElementById('details-record'); if (f.open) f.removeAttribute('open'); else f.setAttribute('open', ''); DeviceSheet.record(); }";
const PAGE = {
    "room.html": { search: "?room=Hall", box: "#details-raw", open: "openDeviceDetails(1)",
        more: RECORD,
        answer: what => what === "rooms.json" ? { rooms: { Hall: { motion: [1] } } } : 503,
        dev: more => dev(1, "Hall Presence Sensor", more) },
    "ecowitt.html": { box: "#details-raw", open: "openDeviceDetails(1)", more: RECORD, answer: () => 503,
        dev: more => dev(1, "Garden Station", { ...more, states: { ...more.states, stationType: "Made_V1", model: "Made_V1" } }) },
    "wifi-ap.html": { search: "?id=1", box: "#raw-json", open: "", more: "toggleRaw()", answer: () => 503,
        dev: more => dev(1, "UniFi AP Shed", { ...more, deviceTypeId: "unifiAP", onState: true }) },
};
for (const [name, p] of Object.entries(PAGE)) {
    try {
        let there = true;
        const page = await openPage(name, { search: p.search || "", answer: p.answer,
            house: { getDevice: () => { if (!there) throw new Error("no answer"); return p.dev(whole); } } });
        const show = async () => { page.run(p.open); page.run(p.more); await page.pass(20); return page.one(p.box).textContent; };
        await page.readings([p.dev(listed)]);
        const raw = await show(), got = JSON.parse(raw);
        checkEq(`${name}: the device is read for its full record`, page.reads.filter(r => r[0] === "getDevice"), [["getDevice", 1]]);
        check(`${name}: the password and the key are named and not shown`, !/MADE-UP/.test(raw)
            && got.states.passkey === "not shown here" && got.ownerProps.serverPassword === "not shown here", raw);
        checkEq(`${name}: the rest of the record is there, its settings too`, [got.id, got.name, got.states.temperature, got.ownerProps.port], [1, p.dev(listed).name, 9, 25]);
        there = false;
        page.run(p.more);
        const less = await show();
        check(`${name}: with no answer, what the list has, and it says so`, /"temperature": 9/.test(less) && /without its settings/.test(less) && !/ownerProps|MADE-UP/.test(less), less);
    } catch (e) { check(`${name}: the part ran`, false, (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}
// The settings box is the one other place a page lays a whole reply out: it is
// there to be edited and saved again, and the plugin sends it without the PIN.
const LAID_OUT = /JSON\.stringify\([^;\n]*,\s*null,\s*2\)/;
checkEq("no other page lays a whole record out by itself", fs.readdirSync(PAGES).filter(f => /\.(html|js)$/.test(f) && LAID_OUT.test(read(f))), ["settings-form.js"]);

done();
