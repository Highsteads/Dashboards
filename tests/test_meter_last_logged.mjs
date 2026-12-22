// Filename:    test_meter_last_logged.mjs
// Description: The Meter page's 24-hour chart. "Last logged" is the last
//              reading, not the average of the minutes it fell in (a plug read
//              68.9 W there when its last reading was 0.9 W), and the line
//              stays flat where nothing was written, as the page's own words
//              say. Runs the shipped helpers.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_meter_last_logged.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages", "meter.html"), "utf8");
function extractFn(name) {
    const start = src.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = src.indexOf("{", src.indexOf(")", start)); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && --depth === 0) return src.slice(start, j + 1);
    }
    throw new Error("unbalanced: " + name);
}
const ctx = vm.createContext({ console, Math, num: (v, dp) => Number(v).toFixed(dp), hhmm: t => "t" + t,
                               DashUI: { houseDate: ms => new Date(ms) } });
vm.runInContext(extractFn("heldLine") + "\n" + extractFn("sparkline"), ctx);
const held = (pts, step) => JSON.parse(vm.runInContext(`JSON.stringify(heldLine(${JSON.stringify(pts)}, ${step}))`, ctx));
const chart = (pts, step) => vm.runInContext(`sparkline(${JSON.stringify(pts)}, "--c", 1, ${step})`, ctx);

const at = (t, avg, last) => ({ t, avg, min: Math.min(avg, last), max: Math.max(avg, last), last });
{
    const html = chart([at(0, 1800, 1800), at(360, 68.9, 0.9)], 360);
    check(/last logged <b>0\.9<\/b>/.test(html), "last logged is the last reading, not the average of its minutes");
    check(/low <b>0\.9<\/b> &middot; high <b>1800\.0<\/b>/.test(html), "lowest and highest as before");
}
check(/last logged <b>68\.9<\/b>/.test(chart([{ t: 0, avg: 5 }, { t: 360, avg: 68.9 }], 360)), "an older plugin that sends no last reading: its average, as before");

checkEq(held([at(0, 20, 10), at(360, 30, 40), at(3600, 95, 95)], 360),
        [{ t: 0, v: 20 }, { t: 360, v: 30 }, { t: 720, v: 40 }, { t: 3600, v: 40 }, { t: 3600, v: 95 }],
        "nothing written for the best part of an hour: the line stays at the last reading, then steps");
{
    const d = /class="line" d="([^"]+)"/.exec(chart([at(0, 20, 10), at(360, 30, 40), at(3600, 95, 95)], 360))[1];
    const ys = d.split("L").map(s => s.trim().split(" ").pop());
    check(ys.length === 5 && ys[2] === ys[3], "and that is the line the page draws", d);
}
checkEq(held([at(0, 20, 10), at(360, 30, 40), at(720, 25, 25)], 360).length, 3, "readings all the way: joined as before");
checkEq(held([{ t: 0, avg: 20 }, { t: 3600, avg: 95 }], 360).length, 2, "no last reading to hold: joined as before");
checkEq(held([at(0, 20, 10), at(3600, 95, 95)], undefined).length, 2, "nor without the length of a point");
check(/sparkline\(r\.points, colour, dp, r\.bucketSeconds\)/.test(src), "the page passes the length of a point");
check(/Not enough history yet/.test(chart([at(0, 5, 5)], 360)), "one point is still not a line");
done("meter: last logged");
