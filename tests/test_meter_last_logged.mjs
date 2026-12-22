// Filename:    test_meter_last_logged.mjs
// Description: The Meter page's 24-hour chart. "Last logged" is the last
//              reading, not the average of the minutes it fell in (a plug read
//              68.9 W there when its last reading was 0.9 W). Each reading is
//              held until the next, and the last one to now, but only for a
//              meter whose last reading is one of now: a lamp switched off
//              that never sends a nought, a plug that has stopped answering
//              and a voltage last sent weeks ago are not held. Runs the shipped
//              helpers with the Timeline's rule they share.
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
vm.runInContext("Date.now = () => " + NOW * 1000 + ";\nconst agoWords = ms => Math.round(ms / 3600e3) + ' hours';\n"
    + extractFn("has") + "\n" + extractFn("sparkline"), ctx);
const PLUG = { now: true, regular: true };
const chart = (points, extra, how) => vm.runInContext("sparkline(" + JSON.stringify(
    Object.assign({ now: NOW, hours: 24, bucketSeconds: STEP, points }, extra)) + ', "--c", 1, ' + JSON.stringify(how || PLUG) + ")", ctx);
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
          "one that has stood at nought all day has a flat line and its own figure, not 'not enough history'");
    check(corners(quiet).every(([, y]) => y > TOP && y < FOOT), "drawn in the middle of the picture", corners(quiet));
}
check(/low <b>5\.0<\/b> &middot; high <b>5\.0<\/b>/.test(chart([at(7200, 5, 5), at(960, 5, 5)])), "a flat line's lowest and highest are its own reading");
check(/last logged <b>68\.9<\/b>/.test(chart([{ t: NOW - 7200, avg: 5 }, { t: NOW - 960, avg: 68.9 }], { bucketSeconds: undefined })),
      "an older plugin that sends no last reading: its average, as before");
{
    // A slot that peaks for a moment: its highest and lowest, not its average.
    const html = chart([at(7200, 5, 5), { t: NOW - 1440, avg: 60, min: 2, max: 900, last: 5, lastT: NOW - 1000 }, at(480, 5, 5)]);
    check(/low <b>2\.0<\/b> &middot; high <b>900\.0<\/b>/.test(html), "a moment's peak and dip are the highest and lowest");
}
{
    // The first few minutes began before the 24 hours, and their first reading after.
    const html = chart([at(86400 + 280, 1800, 1800)], { before: { t: START - 5000, v: 0 } });
    check(/low <b>0\.0<\/b>/.test(html), "what the meter read when the 24 hours began counts towards the lowest");
}

const NEVER = /class="spark"/;
{
    // A lamp switched off 31 hours ago that never sent its nought.
    const off = chart([], { before: { t: NOW - 31 * 3600, v: 73.5 } }, { now: false, regular: false });
    check(!NEVER.test(off) && /Nothing was logged in the last 24 hours\. The last reading was 73\.5, 31 hours ago\./.test(off),
          "switched off, and it never sends a nought: no line at 73.5 W, and when that was read", off);
    // The same lamp on now: it may have been off all night without a word.
    check(!NEVER.test(chart([], { before: { t: NOW - 31 * 3600, v: 73.5 } }, { now: true, regular: false })),
          "nor when it is on, since it says nothing of the hours between");
    const c = corners(chart([at(7200, 73.5, 73.5)], { before: { t: NOW - 31 * 3600, v: 73.5 } }, { now: true, regular: false }));
    check(c[0][0] > 500 && c[c.length - 1][0] < 550, "with a reading, the line is that reading's and no longer", c);
    // Volts never stand still: a day without one is a plug that sends none. The
    // tile does not know that until its second look.
    const volts = chart([], { before: { t: NOW - 28 * 86400, v: 246.5 } });
    check(!NEVER.test(volts) && /The last reading was 246\.5, 28 days ago/.test(volts), "a voltage last sent four weeks ago is not drawn as today's", volts);
    const one = chart([{ t: NOW - 7200, avg: 5, min: 5, max: 5, last: 5, lastT: NOW - 7200 }], { before: { t: START - 60, v: 4 } }, { now: false, regular: false });
    check(/Not enough history yet/.test(one), "a single reading is not a line, and it was logged", one);
    // One that is at nought is at nought.
    check(NEVER.test(chart([], { before: { t: NOW - 31 * 3600, v: 0 } }, { now: true, regular: false })), "a nought is held: nothing to have missed");
}
{
    // A plug that stopped answering 26 hours ago, and one that did three hours ago.
    const gone = chart([], { before: { t: NOW - 26 * 3600, v: 250 } }, { now: false, regular: true });
    check(!NEVER.test(gone) && /250\.0, 26 hours ago/.test(gone), "a plug silent since yesterday has no line up to now");
    const html = chart([at(20000, 250, 251), at(10800, 249, 248)], { before: { t: START - 60, v: 250 } }, { now: false, regular: true });
    const c = corners(html), end = c[c.length - 1];
    checkEq(c[0][0], LEFT, "one that stopped three hours ago: the line opens at the left");
    check(Math.abs(end[0] - (LEFT + (86400 - 10740) / 86400 * (RIGHT - LEFT))) < .2, "and stops at its last reading", end);
    checkEq(c.filter(([x]) => x > end[0]).length, 0, "with nothing drawn after it");
    check(/last logged <b>248\.0<\/b>, t989260<\/span>/.test(html), "which is given its time", html.slice(0, 260));
    checkEq(html.match(/<span>t\d+<\/span>/g).join(""), `<span>t${START}</span><span>t${NOW}</span>`, "on the same 24 hours");
}
check(/last logged <b>5\.0<\/b><\/span>/.test(chart([at(7200, 5, 5)])), "a reading of now needs no time");
check(/Not enough history yet/.test(chart([])), "nothing recorded and nothing before: it says so");

// What the page tells the chart about the meter.
const asked = [];
const page = vm.createContext({ console, JSON, Promise, String, Number, isNaN, DEV_ID: 5, esc: String, _hist: {}, document: { getElementById: () => null },
    sparkline: (r, colour, dp, how) => { asked.push(how); return ""; }, post: async () => ({ points: [] }) });
vm.runInContext(extractFn("has") + "\nasync " + extractFn("drawHistory") + "\nglobalThis.draw = drawHistory;", page);
const says = async meter => { asked.length = 0; await page.draw({ meter }); return asked.map(h => (h.now ? "now" : "then") + (h.regular ? "" : "?")).join(); };
const both = { watts: "w", volts: "v" };
checkEq(await says({ state: "live", watts: 5, volts: 250, sources: both }), "now,now", "a plug that is answering");
checkEq(await says({ state: "dead", watts: 5, volts: 250, sources: both }), "then,then", "one that is not");
checkEq(await says({ state: "live", watts: 5, volts: null, sources: both }), "now,then", "one whose voltage has not come for over a week");
checkEq(await says({ state: "live", watts: 0, lastKnownWatts: 73.5, sources: { watts: "w" } }), "then?", "a lamp switched off that never sends a nought");
checkEq(await says({ state: "live", watts: 0, sources: { watts: "w" } }), "now?", "a lamp that does");
check(src.indexOf('src="timeline-views.js"') > 0 && src.indexOf('src="timeline-views.js"') < src.indexOf("function sparkline"),
      "the page loads the Timeline's rule first");
done("meter: last logged");
