// Filename:    test_review_batch6.mjs
// Description: Sixth group from the 25/26-Nov-2026 review (3.73.9):
//                - the Active page called a device with no on/off reading
//                  "Off", and a dimmer with no brightness reading "0%";
//                - Settings said "Saved, live on the pages now" when the
//                  rebuild of the pages' files after the save had failed.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1 (plus and minus are pressed on the radiator's card)
//
// Run: node tests/test_review_batch6.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openControls, radiator } from "./lib/controls.mjs";
import { openHeating } from "./lib/heating.mjs";
import { openPage } from "./lib/page.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

console.log("What's on: no reading is not Off, and no brightness is not 0%");
{
    // Its rows are the shared ones (3.110.0): what stands on the page is read, not the code that wrote it.
    const words = async d => { const p = await openPage("active.html"); await p.readings([{ id: 1, name: "Desk Lamp", enabled: true, errorState: "", states: {}, ...d }]); return p.text("#groups .d-state"); };
    checkEq("a lamp that is off", await words({ onState: false, class: "indigo.DimmerDevice", brightness: 0 }), "Off");
    checkEq("a device that gives no on/off reading", await words({ onState: null, class: "indigo.RelayDevice" }), "No reading");
    checkEq("and one with none at all", await words({ class: "indigo.RelayDevice" }), "No reading");
    checkEq("a dimmer at 40%", await words({ onState: true, class: "indigo.DimmerDevice", brightness: 40 }), "On at 40%");
    checkEq("a dimmer that is on with no brightness reading", await words({ onState: true, class: "indigo.DimmerDevice" }), "On");
    checkEq("a relay that is on", await words({ onState: true, class: "indigo.RelayDevice" }), "On");
}

console.log("\nSettings: a save whose page rebuild failed says so");
{
    const s = read("settings.html");
    check("the message reads the reply", /res\.refreshed === false/.test(s) && /could not be updated/.test(s));
}

console.log("\nHeating: the top bar is a live bar too");
{
    // The words stand in the page's own head since 3.110.0, and the frame keeps them.
    const h = read("heating.html"), p = await openHeating(), last = () => p.live.at(-1) && p.live.at(-1)[1];
    check("a live bar on both its pages", /data-live><span id="ts"><\/span><span data-dn-live>/.test(h) && /data-live><span id="ts"><\/span><span data-dn-live>/.test(read("heating-history.js")));
    await p.beat(); await p.pass(1000);
    const at = last().at;
    check("marked on each good poll", at === p.clock.now() - 1000 && last().stale === false, JSON.stringify(last()));
    await p.pass(20000);
    check("and no longer live when none has come for fifteen seconds", last().stale === true && last().at === at, JSON.stringify(last()));
}

console.log("\nHeating: plus then minus sends nothing");
{
    const p = (await openControls({ devices: [radiator(7, "Hall", 17, 18, { timetableData: undefined })], draw: (T, by) => T.radiator(by[7]) })).draw();
    const tap = i => p.press(p.row(7).querySelectorAll(".d-ctl button")[i]), note = () => p.in(7, ".d-then").words;
    await tap(1);
    await tap(0);
    checkEq("the figure follows each tap", [p.in(7, "output").words, note()], ["18\u00b0", "Waiting for 18 degrees to be confirmed."]);
    await p.pass(10000);
    checkEq("no command goes out for a setting the radiator already has", p.sent(), []);
    checkEq("and nothing is left waiting", [!!p.T.zone._pending[7], p.T.zone._notices[7], p.in(7, "output").classList.contains("d-waiting"), note()], [false, "", false, ""]);
    await tap(1);
    await p.pass(10000);
    checkEq("a real change is still sent", p.sent(), ["setHeatSetpoint 7 19"]);
}

done();
