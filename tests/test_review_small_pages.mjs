// Filename:    test_review_small_pages.mjs
// Description: Small page faults from the 25/26-Nov-2026 review (3.73.5):
//                - on then off inside four seconds raised a false
//                  "No confirmation - check it" on a switch that had done both;
//                - the Rooms menu said "1 lights" and "1 windows", and a
//                  failed read of the room list read "No rooms found";
//                - the hub showed a days-old forecast file as today's.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1 (the switch that is pressed is the one the pages draw now)
//
// Run: node tests/test_review_small_pages.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openControls, relay } from "./lib/controls.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
function extractFn(s, name) {
    const start = s.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}

console.log("on, then off a moment later: each is judged on the lamp, and neither raises a false alarm");
{
    const p = (await openControls({ devices: [relay(5, "Porch", false)], draw: (T, by) => `<ul class="d-card d-list">${T.row(by[5])}</ul>` })).draw();
    const stands = () => `${p.says(5)}, ${p.in(5, ".d-sw").getAttribute("aria-checked")}`;
    // What the row says went wrong, looked for twice a second, with the page drawing itself again each time.
    const said = async seconds => { const all = []; for (let i = 0; i < seconds * 2; i++) { all.push(p.wrong(5)); await p.pass(500); p.draw(); } return [...new Set(all.filter(Boolean))]; };
    await p.press(p.in(5, ".d-sw"));                    // on
    const first = await said(1);
    await p.press(p.in(5, ".d-sw"));                    // off, a moment later
    checkEq("no false alarm", [p.sent(), first, await said(12)], [["turnOn 5", "turnOff 5"], [], []]);
    checkEq("the switch is left as the lamp really is", [stands(), p.by[5].onState], ["Off, false", false]);
    // A press that really is swallowed is still caught.
    p.house.turnOn = () => ({ success: true });
    await p.press(p.in(5, ".d-sw"));
    checkEq("a swallowed press is still reported, and the switch put back", [await said(8), stands()], [["No confirmation, check it"], "Off, false"]);
}

console.log("\nEvery room");
{
    // 3.110.0: the tiles say what is on and open in Home's words, so a count of a thing is left only for a folder Home does not show.
    const ctx = vm.createContext({ HomeView: { roomOrder: (a, b) => a.localeCompare(b) } });
    vm.runInContext(read("doors-view.js"), ctx);
    checkEq("one of a thing, and several", vm.runInContext("DoorsView.tiles([], { rooms: { Attic: { extras: [1] }, Loft: { extras: [1, 2, 3] } } }, {}, null, 0).map(t => t.room.states[0].text)", ctx), ["1 device", "3 devices"]);
    // Driven in test_every_room.mjs: the words, and that it asks again by itself.
    check("a failed read of the room list says so", /Could not read the room list\./.test(read("every-room.js")));
}

console.log("\nthe hub's forecast");
{
    const hub = read("index.html") + "\n" + read("weather-view.js");
    const ctx = vm.createContext({});
    vm.runInContext("const WEATHER_MAX_AGE_S = 3 * 3600;\n" + extractFn(hub, "freshWeather") + "\nglobalThis.f = freshWeather;", ctx);
    const now = 1795650000000;
    checkEq("an hour-old file is shown", ctx.f({ _writeTs: now / 1000 - 3600, today_max: 7 }, now).today_max, 7);
    checkEq("a day-old file is not", ctx.f({ _writeTs: now / 1000 - 86400, today_max: 7 }, now), null);
    checkEq("a file with no stamp (an older plugin) is shown as before", ctx.f({ today_max: 7 }, now).today_max, 7);
    checkEq("rubbish is nothing", ctx.f("x", now), null);
    check("the hub reads the file through it", /window\.__OWM_DATA = freshWeather\(await r\.json\(\), Date\.now\(\)\);/.test(hub));
}

done();
