// Filename:    test_meter_last_logged.mjs
// Description: The Meter page's 24-hour chart. "Last logged" is the last
//              reading, not the average of the minutes it fell in (a plug read
//              68.9 W there when its last reading was 0.9 W). The line runs
//              from 24 hours ago to now, stays at a reading until the next one
//              and ends on the last, as the page's own words say. Runs the
//              shipped helper with the Timeline's rule it shares.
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
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "meter.html"), "utf8");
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
const NOW = 1000000, START = NOW - 86400, STEP = 480;
const ctx = vm.createContext({ console, Math, JSON, num: (v, dp) => Number(v).toFixed(dp), hhmm: t => "t" + t,
                               DashUI: { houseDate: ms => new Date(ms), esc: String } });
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(PAGES, "timeline-views.js"), "utf8"), ctx);
vm.runInContext("Date.now = () => " + NOW * 1000 + ";\n" + extractFn("sparkline"), ctx);
const chart = (points, extra) => vm.runInContext("sparkline(" + JSON.stringify(
    Object.assign({ now: NOW, hours: 24, bucketSeconds: STEP, points }, extra)) + ', "--c", 1)', ctx);
// The corners of the line drawn, as [x, y] in the picture's own 600 by 110.
const corners = html => /class="line" d="([^"]*)"/.exec(html)[1].split(/[ML]/).filter(Boolean)
    .map(s => s.trim().split(" ").map(Number));
const LEFT = 4, RIGHT = 596, TOP = 4, FOOT = 106;

const at = (ago, avg, last) => ({ t: NOW - ago, avg, min: Math.min(avg, last), max: Math.max(avg, last), last, lastT: NOW - ago + 60 });
{
    const html = chart([at(7200, 1800, 1800), at(960, 68.9, 0.9)]);
    check(/last logged <b>0\.9<\/b>/.test(html), "last logged is the last reading, not the average of its minutes");
    check(/low <b>0\.9<\/b> &middot; high <b>1800\.0<\/b>/.test(html), "lowest and highest as before");
    const c = corners(html), end = c[c.length - 1];
    checkEq(end.join(), RIGHT + "," + FOOT, "the line ends now, at the last reading and not at its minutes' average");
    checkEq(c[c.length - 2][1], FOOT, "having stood at it since");
    checkEq(html.match(/<span>t\d+<\/span>/g).join(""), `<span>t${START}</span><span>t${NOW}</span>`, "the last 24 hours are the last 24 hours");
}
{
    // Nothing written for the best part of a day: flat, then a step.
    const c = corners(chart([at(80000, 20, 10), at(1000, 95, 95)]));
    checkEq(c[1][1], c[2][1], "between two readings a day apart the line is flat");
    checkEq(c[2][0], c[3][0], "and then it steps");
    checkEq(c[2][1], FOOT, "flat at the earlier one's last reading");
}
{
    // One point with nothing in it between two that have: 480 s a point.
    const c = corners(chart([at(1440, 20, 10), at(480, 95, 95)]));
    checkEq(c[1][1], c[2][1], "a single point with no reading is held across too");
}
{
    // The value before the window is what the meter read when it opened.
    const c = corners(chart([at(3600, 50, 50)], { before: { t: START - 500000, v: 5 } }));
    checkEq(c[0].join(), LEFT + "," + FOOT, "the line opens 24 hours ago, at the value held from before");
    checkEq(c[1][1], FOOT, "and stays there until the first reading");
    const quiet = chart([], { before: { t: START - 500000, v: 0 } });
    check(/last logged <b>0\.0<\/b>/.test(quiet) && /low <b>0\.0<\/b> &middot; high <b>0\.0<\/b>/.test(quiet),
          "a meter that has not changed all day has a flat line and its own figure, not 'not enough history'");
    check(corners(quiet).every(([, y]) => y > TOP && y < FOOT), "drawn in the middle of the picture", corners(quiet));
}
check(/low <b>5\.0<\/b> &middot; high <b>5\.0<\/b>/.test(chart([at(7200, 5, 5), at(960, 5, 5)])), "a flat line's lowest and highest are its own reading");
check(/last logged <b>68\.9<\/b>/.test(chart([{ t: NOW - 7200, avg: 5 }, { t: NOW - 960, avg: 68.9 }], { bucketSeconds: undefined })),
      "an older plugin that sends no last reading: its average, as before");
{
    const c = corners(chart([at(7200, 5, 5), at(3000, 9, 9)], { gaps: [[NOW - 6000, NOW - 4000]] }));
    const html = chart([at(7200, 5, 5), at(3000, 9, 9)], { gaps: [[NOW - 6000, NOW - 4000]] });
    checkEq(/class="line" d="([^"]*)"/.exec(html)[1].split("M").length - 1, 2, "no line across a stretch the logger was not running for", c);
}
check(/Not enough history yet/.test(chart([])), "nothing recorded and nothing before: it says so");
check(/sparkline\(r, colour, dp\)/.test(src) && src.indexOf('src="timeline-views.js"') > 0 && src.indexOf('src="timeline-views.js"') < src.indexOf("function sparkline"),
      "the page gives it the whole reply, and loads the Timeline's rule first");
done("meter: last logged");
