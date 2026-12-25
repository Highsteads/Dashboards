// Filename:    test_review_batch5.mjs
// Description: Fifth group from the 25/26-Nov-2026 review (3.73.8):
//                - the Flow page's HOME list counted a meter that was
//                  disabled or not answering at its last known watts, and its
//                  outdoor temperature came from a sensor in the same state;
//                - the Flow page never said it had stopped updating.
//              What it held of Savings is held of Money, by test_money_view.mjs.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_review_batch5.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { openAir, plug, purifier } from "./lib/weather-air.mjs";
import { check, checkEq, done } from "./lib/check.mjs";
import { TODAY, day, openHistory } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

console.log("Flow: only meters that can be believed");
{
    const ctx = { console, window: {}, Math, Date, JSON, String, Number, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent };
    vm.createContext(ctx);
    vm.runInContext(read("sigen-flow-bridge.js"), ctx);
    const B = ctx.window.SigenFlowBridge._t;
    const plug = (id, name, extra, st) => Object.assign({ id, name, enabled: true, errorState: "", pluginId: "x",
        states: Object.assign({ powerWatts: 100 }, st) }, extra);
    const loads = B.homeLoads([plug(1, "Kettle"), plug(2, "Washer", {}, { deviceOnline: false }),
                               plug(3, "Lamp", { errorState: "offline" }), plug(4, "Fan", { enabled: false }),
                               plug(5, "Heater", {}, { availability: "offline" }), plug(6, "Pump", {}, { connected: "false" }),
                               plug(7, "Dryer", {}, { deviceOnline: "True", availability: "online" })]);
    checkEq("a meter off the network, in error or disabled is left out", Array.from(loads, l => l.name), ["Dryer", "Kettle"]);
    const wx = (extra, st) => Object.assign({ id: 9, name: "Outdoor", enabled: true, errorState: "",
        states: Object.assign({ temperature: 3.6, humidity: 86, dewPoint: 1.5 }, st) }, extra);
    checkEq("a live weather sensor gives the outdoor temperature", B.outdoorC([wx({})], null), 3.6);
    checkEq("a disabled one gives none", B.outdoorC([wx({ enabled: false })], null), null);
    checkEq("nor does one in error", B.outdoorC([wx({ errorState: "timeout" })], null), null);
}

console.log("\nFlow: the page says when it has stopped updating");
{
    const flow = read("flow.html");
    // The page in the new frame (24-12-2026): its line on a phone is the live one. What it says when the readings stop is
    // read off the running page in test_flow_page.mjs.
    check("the line above the answer is a live one", /<span class="d-phone h-live" data-live>/.test(flow));
    check("it is marked only when a live reading arrives", /OLD_MS = 30000;/.test(flow) && /_liveness = DashUI\.liveness\(\{ staleAfterMs: OLD_MS \}\);/.test(flow)
          && (flow.split("_liveness.mark()").length - 1) === 1 && /src\.statusErr = null;[^\n]*\s*(\/\/[^\n]*\s*)*if \(EnergyView\.readings\(src, Date\.now\(\)\)\.live\) _liveness\.mark\(\);\s*feed\(\);/.test(flow));
    check("a reading that stops coming is said, not only the first failure", /setInterval\(say, LIVE_MS\);/.test(flow));
}

console.log("\nTimeline: today's view stops at now");
{
    // An older plugin, which does not say how far it has read: 6:47pm is minute 1127.
    const p = await openHistory({ day: date => ({ ...day(date, 1440), builtMin: undefined, energy: { points: [{ m: 0, soc: 40 }, { m: 60, soc: 50 }] } }) });
    checkEq("a minute that has happened has its reading, one that has not has none", p.run("[energyAt(0).soc, energyAt(1132)]").join(), "40,");
    const ends = p.all("#tl-body .seg").map(s => { const [l, w] = s.getAttribute("style").match(/[\d.]+(?=%)/g).map(Number); return (l + w) * 14.4; });
    check("a span is drawn no further than now", Math.max(...ends) <= 1127.01, String(Math.max(...ends)));
    p.run("setPlayhead(1439)");
    checkEq("the playhead cannot be put past now", p.text("#now-time"), "6:47pm");
    await p.press("#prev");
    checkEq("a past day is read to its end", p.run("energyAt(1439).soc"), 50);
}

console.log("\nAir: a plug that is not answering has no 'now'");
{
    const now = async states => { const p = await openAir([purifier(), plug(states)]); await p.beat(); await p.pass(100); return /Using now ([^T]*) Today/.exec(p.text("#run-4300"))[1]; };
    checkEq("the purifier plug's watts are shown only while the plug is live", [await now({}), /W/.test(await now({ deviceOnline: false }))], ["4 W", false]);
}

done();
