// Filename:    test_timeline_compare.mjs
// Description: The Timeline chart's compare, extra readings and Download
//              (3.104.0), run for real from the shipped timeline-views.js:
//              the words for the period before; every series on one time
//              grid, each value holding until it changes, the period before
//              moved onto this one's axis; a time-weighed average (the share
//              of the time on for a switch); one axis per kind of reading;
//              a spreadsheet that quotes anything a spreadsheet could take
//              for a formula. Checks the page asks for the period before
//              with offsetHours and that one failed reading never costs the
//              main chart.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_timeline_compare.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(DIR, f), "utf8");
const SRC = read("timeline-views.js");
const DASH = read("dashboard.js");

const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
    document: { documentElement: {} }, getComputedStyle: () => ({ getPropertyValue: () => "" }),
    DashUI: { esc: s => String(s) } };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const T = ctx.TimelineViews._t;
const plain = v => JSON.parse(JSON.stringify(v));

console.log("\nthe words for the period before");
check("a day", T.compareLabel(24) === "the day before");
check("a week", T.compareLabel(168) === "the week before");
check("30 days", T.compareLabel(720) === "the 30 days before");
check("6 hours", T.compareLabel(6) === "the 6 hours before");
check("nothing given is a day", T.compareLabel(undefined) === "the day before");

console.log("\nthe period before lands on this one's grid");
check("moved by exactly the offset asked", T.compareShift({ offsetHours: 24 }, 24) === 86400);
check("an older reply without offsetHours uses the window", T.compareShift({}, 168) === 168 * 3600);
{   // The two replies' clocks differ by a second (one from the cache): the
    // compare must still land on the same grid lines, not a bucket late.
    const end = 1_800_000_000, step = 360, H = 24;
    const times = T.gridTimes(end - H * 3600, end, step);
    const b = Math.floor((end - H * 3600) / step) * step + 3 * step;          // a bucket boundary today
    const before = [{ t: b - H * 3600, avg: 5 }];                             // the same boundary yesterday
    const g = T.onGrid(before, times, T.compareShift({ offsetHours: H }, H));
    const at = times.indexOf(b);
    check("a value from yesterday's bucket shows at today's same boundary", at > 0 && g[at].v === 5 && g[at - 1].v === null);
}
check("each row also carries UTC, so the clock change cannot repeat a time", T.utcStamp(1_800_000_000) === "2027-01-15T08:00:00Z");

console.log("\none time grid");
checkEq("start, each bucket boundary, end", plain(T.gridTimes(100, 400, 100)), [100, 200, 300, 400]);
checkEq("a start between boundaries", plain(T.gridTimes(150, 400, 100)), [150, 200, 300, 400]);
checkEq("no step, no grid", plain(T.gridTimes(0, 100, 0)), []);
checkEq("no span, no grid", plain(T.gridTimes(100, 100, 10)), []);

console.log("\na value holds until it changes");
const times = [0, 100, 200, 300];
checkEq("nothing known before the first value", plain(T.onGrid([{ t: 150, avg: 5 }], times, 0)).map(g => g.v), [null, null, 5, 5]);
checkEq("each value carried to the next", plain(T.onGrid([{ t: 0, avg: 1 }, { t: 200, avg: 3 }], times, 0)).map(g => g.v), [1, 1, 3, 3]);
checkEq("the period before is moved onto this one's axis",
        plain(T.onGrid([{ t: -1000, avg: 7 }, { t: -800, avg: 9 }], times, 1000)).map(g => g.v), [7, 7, 9, 9]);
checkEq("a value not a number is no value", plain(T.onGrid([{ t: 0, avg: null }, { t: 100, avg: NaN }], times, 0)).map(g => g.v), [null, null, null, null]);
checkEq("unsorted points are read in time order", plain(T.onGrid([{ t: 200, avg: 3 }, { t: 0, avg: 1 }], times, 0)).map(g => g.v), [1, 1, 3, 3]);

console.log("\nthe average is weighed by time");
check("a value held three times as long counts three times", T.timeMean([{ t: 0, v: 10 }, { t: 300, v: 20 }, { t: 400, v: 20 }]) === 12.5);
check("a switch on for a quarter of the time", T.timeMean([{ t: 0, v: 1 }, { t: 100, v: 0 }, { t: 400, v: 0 }]) === 0.25);
check("unknown time is left out, not counted as zero", T.timeMean([{ t: 0, v: null }, { t: 100, v: 4 }, { t: 200, v: 4 }]) === 4);
check("nothing known is no average", T.timeMean([{ t: 0, v: null }, { t: 100, v: null }]) === null && T.timeMean([]) === null);

console.log("\none axis per kind of reading");
checkEq("the same state shares the left axis", plain(T.axisIds([{ state: "temperature" }, { state: "temperature" }])), ["y", "y"]);
checkEq("another state gets its own", plain(T.axisIds([{ state: "temperature" }, { state: "lux" }, { state: "temperature" }])), ["y", "y1", "y"]);
checkEq("every switch shares one on/off axis", plain(T.axisIds([{ state: "temperature" }, { state: "onoffstate", bool: true }, { state: "x", bool: true }])), ["y", "y1", "y1"]);
checkEq("a switch first keeps the left axis", plain(T.axisIds([{ state: "onoffstate", bool: true }, { state: "temperature" }])), ["y", "y1"]);
check("never more axes than readings", new Set(T.axisIds([{ state: "a" }, { state: "b" }, { state: "c" }])).size === 3);

console.log("\nthe spreadsheet");
check("numbers as numbers, rounded", T.csvCell(19.12345) === "19.123" && T.csvCell(-3) === "-3" && T.csvCell(0) === "0");
check("no value is an empty cell", T.csvCell(null) === "" && T.csvCell(undefined) === "" && T.csvCell(NaN) === "");
check("a comma or quote is quoted", T.csvCell('a, "b"') === '"a, ""b"""');
for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx"]) {
    check(`a name starting ${JSON.stringify(bad[0])} cannot be a formula`, T.csvCell(bad).replace(/^"/, "").startsWith("'"));
}
check("rows end with CRLF, header first", T.csvText(["Time", "A"], [["t", 1]]) === "Time,A\r\nt,1\r\n");
check("a file name is plain", /^timeline-hall-lamp-on-off-\d{4}-\d{2}-\d{2}\.csv$/.test(T.fileName("Hall Lamp: on/off!", 1_800_000_000)));
check("an empty label still names the file", /^timeline-chart-/.test(T.fileName("", 1_800_000_000)));
check("local time, to the minute", /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(T.localStamp(1_800_000_000)));

console.log("\nthe wiring");
const code = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
check("the period before is asked with offsetHours equal to the window",
      /api\.getHistory\(current\.id, current\.state, hours, undefined, hours\)/.test(code));
check("dashboard.js sends offsetHours only when there is one",
      /if \(off\) q\.offsetHours = off;/.test(DASH) && /\(off \? "&offsetHours=" \+ off : ""\)/.test(DASH));
check("a failed extra reading is caught, so the main chart still draws",
      /\.catch\(e => \(\{ __err: /.test(code));
check("only the newest request paints", /if \(seq !== drawSeq\) return;\s*\/\/[^\n]*\n\s*const S = chartSeries|if \(seq !== drawSeq\) return;/.test(code));
check("one chart is rebuilt when it changes between one and several readings",
      /chartMode !== "single"\) \{ chart\.destroy\(\)/.test(code) && /chartMode !== "multi"\) \{ chart\.destroy\(\)/.test(code));
check("at most two more readings", /const MAX_EXTRAS = 2;/.test(code) && /extras\.length >= MAX_EXTRAS/.test(code));
check("a pick has its own ticket, so a draw cannot strand the state menu",
      /const seq = \+\+pickSeq;/.test(code) && /if \(seq !== pickSeq\) return;/.test(code));
check("Download is built from what is drawn, carried-in values included",
      /pts\.map\(p => \[localStamp\(p\.t\), utcStamp\(p\.t\)/.test(code) && !/res\.points \|\| \[\]\)\.map\(p => \[localStamp/.test(code));
check("typing in another reading survives a redraw", /\.typed = e\.target\.value/.test(code) && /x\.typed != null \? x\.typed/.test(code));
check("focus goes to Add a reading after Remove", /\$\("\.c-add"\)\.focus\(\)/.test(code));
check("names on the page go through esc", /esc\(s\.label\)/.test(code) && /esc\(joinLabels\(failed\)\)/.test(code));
check("Download is off until there is something drawn", /class="range-chip c-dl" disabled/.test(SRC) && /\$\("\.c-dl"\)\.disabled = !x;/.test(code));

done();
