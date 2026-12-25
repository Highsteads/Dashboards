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
import { openHistory, series } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(DIR, f), "utf8");
const SRC = read("timeline-views.js");
const DASH = read("dashboard.js");

const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
    document: { documentElement: {} }, getComputedStyle: () => ({ getPropertyValue: () => "" }),
    DashUI: { esc: s => String(s), serverNow: ms => { const t = new Date(ms).toISOString(); return { ymd: t.slice(0, 10), min: +t.slice(11, 13) * 60 + +t.slice(14, 16) }; } } };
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
check("the house's time, to the minute", T.houseStamp(1_800_000_000) === "2027-01-15 08:00", T.houseStamp(1_800_000_000));

console.log("\nwhat the page asks for, and what it does with the answers");
const SERIES = p => p.reads.filter(r => r[0] === "getHistory").map(r => r.slice(1));
const file = async p => { let kept = null; p.win.Blob = class { constructor(parts) { kept = parts.join(""); } }; p.win.URL.createObjectURL = () => "blob:x"; p.win.URL.revokeObjectURL = () => {}; await p.press(".c-dl"); return kept; };
{
    const p = await openHistory({ view: "chart", search: "device=7&state=setpointheat" });
    checkEq("the readings of the device, then the one that was chosen", p.reads, [["getDevices"], ["getHistoryStates", 7], ["getHistory", 7, "setpointheat", 24]]);
    await p.press(".c-cmp");
    checkEq("the period before is asked with an offset equal to the window", SERIES(p).slice(1), [[7, "setpointheat", 24], [7, "setpointheat", 24, undefined, 24]]);
    await p.press('[data-h="168"]');
    checkEq("a longer time moves both", [SERIES(p).slice(3), p.text(".c-cmp")], [[[7, "setpointheat", 168], [7, "setpointheat", 168, undefined, 168]], "Compare with the week before"]);
    check("dashboard.js sends offsetHours only when there is one", /if \(off\) q\.offsetHours = off;/.test(DASH) && /\(off \? "&offsetHours=" \+ off : ""\)/.test(DASH));
    checkEq("the address has the device and the reading", p.address(), "/public/dashboards/timeline.html?view=chart&device=7&state=setpointheat");
}
{
    // Another reading that fails costs only itself.
    const p = await openHistory({ view: "chart", search: "device=7", history: (now, id, ...a) => { if (id === 10) throw new Error("HTTP 500"); return series(now, id, ...a); } });
    await p.press(".c-add");
    check("Add a reading puts the reader in its box", p.doc.activeElement.id === "c-xdev0");
    p.one("#c-xdev0").value = "Lo"; p.doc.fire(p.one("#c-xdev0"), "input"); await p.press(".c-add");
    checkEq("what was half typed survives a second one, and there is no third", [p.one("#c-xdev0").value, p.one(".c-add").disabled], ["Lo", true]);
    await p.press(p.all(".c-rm")[1]);
    check("after Remove the place is Add a reading", p.doc.activeElement === p.one(".c-add"));
    await p.set("#c-xdev0", "Loft");
    check("one that fails is said, and the first is still drawn", /Loft\u2019s temperature could not be read\. The Dashboards plugin could not answer\.$/.test(p.says()[1]) && p.charts().length === 1, p.says()[1]);
    checkEq("only what could not be read is amber, not the age beside it", [p.one("#ans-line").classList.contains("t-old"), p.of("#ans-line .t-old")], [false, ["Loft\u2019s temperature could not be read. The Dashboards plugin could not answer."]]);
}
{
    // Thirty days take longer than the six hours that were asked for after them.
    const p = await openHistory({ view: "chart", search: "device=7", history: async (now, id, st, h, ...a) => { if (h === 720) await new Promise(r => p.clock.setTimeout(r, 6000)); return series(now, id, st, h, ...a); } });
    await p.press('[data-h="720"]');
    checkEq("while it is asked for, the choice says so and the old chart stays", [p.all(".ranges .d-waiting").map(b => b.words), p.charts().length], [["30 days"], 1]);
    await p.pass(2100);
    check("after two seconds so does the page", /^Reading the history\./.test(p.says()[1]), p.says()[1]);
    await p.press('[data-h="6"]'); await p.pass(10000);
    checkEq("only the newest answer is drawn", [p.charts()[0].name, p.of('.ranges [aria-pressed="true"]')], ["Hall Radiator, temperature, the last 6 hours", ["6 hours"]]);
}
{
    const one = await openHistory({ view: "chart", search: "device=7" });
    checkEq("the file: the house's time, the exact time, and what is drawn, the value before it included", (await file(one)).split("\r\n").slice(0, 3),
        ["\ufeffTime (the house),Time (UTC),Hall Radiator temperatureInput1 average,Lowest,Highest", "2026-12-21 18:47,2026-12-21T18:47:00Z,16,16,16", "2026-12-22 16:47,2026-12-22T16:47:00Z,17,16,18"]);
    const lamp = await openHistory({ view: "chart", search: "device=8" });
    checkEq("a switch: the share of the time on", (await file(lamp)).split("\r\n")[0], "\ufeffTime (the house),Time (UTC),\"Hall Lamp onOffState (share of the time on, 0 to 1)\"");
    await one.press(".c-cmp");
    checkEq("two: a column each", (await file(one)).split("\r\n")[0], '\ufeffTime (the house),Time (UTC),Hall Radiator temperatureInput1,"Hall Radiator temperatureInput1, the day before"');
    const none = await openHistory({ view: "chart" });
    check("Download is off until there is something drawn", none.one(".c-dl").disabled && !one.one(".c-dl").disabled);
    // The house in London, the reader in New York and in Tokyo: the file goes by the house, winter and summer.
    const home = process.env.TZ;
    for (const zone of ["America/New_York", "Asia/Tokyo"]) {
        process.env.TZ = zone;
        const row = async now => (await file(await openHistory({ view: "chart", search: "device=7", now }))).split("\r\n")[2].slice(0, 37);
        checkEq(`a reader in ${zone}, in winter`, await row(Date.UTC(2026, 11, 22, 18, 47)), "2026-12-22 16:47,2026-12-22T16:47:00Z");
        checkEq("and in summer, when the house is an hour on from the exact time", await row(Date.UTC(2026, 6, 1, 11)), "2026-07-01 10:00,2026-07-01T09:00:00Z");
    }
    if (home === undefined) delete process.env.TZ; else process.env.TZ = home;
}

done();
