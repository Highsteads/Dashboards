// Filename:    test_timeline_nights.mjs
// Description: What the Nights view says about a night: no Up time while the
//              room is occupied or could still be, "so far" on a running
//              night, no "Last clear" time when the watch ended first, clock
//              times on a clock-change night, and a file written by an older
//              Presence_Watch.py still drawn as before.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_timeline_nights.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(DIR, "timeline-views.js"), "utf8");

// One bedroom night, 20:30 to 08:00, as Presence_Watch.py 1.7 writes it.
function night(over = {}, sleep = {}, summary = {}) {
    return Object.assign({
        live: false, spanMin: 690,
        stats: { a: { hasData: true, occMin: 600, occPct: 87, transitions: 3, longestHold: 400 } },
        tracks: { a: [[30, 690]] }, both: { green: [[30, 690]], amber: [] },
        summary: Object.assign({ firstSeenMin: 30, lastClearMin: 690, occMin: 660, occPct: 96, bothPresent: false,
                                 reportingCount: 1, sensorCount: 1, pctSoFar: false, openAtEnd: true }, summary),
        sleep: sleep === null ? null : Object.assign(
            { settledMin: 40, upMin: 789, upState: "up", inBedMin: 749, wakeups: 2 }, sleep),
    }, over);
}

async function draw(n, extra = {}) {
    const stubs = {};
    const stub = () => ({ innerHTML: "", textContent: "", hidden: false, disabled: false, addEventListener() {}, dataset: {} });
    const el = { innerHTML: "", querySelector: s => (stubs[s] = stubs[s] || stub()), querySelectorAll: () => [] };
    const room = { title: "Bed", window: { start: "20:30", end: "08:00", startMinOfDay: 1230, spanMin: 690 },
                   sensorOrder: ["a"], sensorLabels: { a: "Wall" }, sensorStatus: {}, byDate: { "2026-12-10": n } };
    const DATA = Object.assign({ ok: true, dates: ["2026-12-10"], labels: { "2026-12-10": "Last night" },
                                 generatedLocal: "2026-12-11 09:00:00", rooms: { bed: room } }, extra);
    const ctx = {
        console, Date, Promise, Object, JSON, Math, String, Number, document: { documentElement: {} },
        DashUI: { esc: s => String(s == null ? "" : s), message: async () => DATA, poll: fn => { fn(); return { stop() {} }; } },
    };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(SRC, ctx);
    ctx.TimelineViews.nights(el, () => {}).show();
    await new Promise(r => setTimeout(r, 10));
    const html = stubs[".n-rooms"].innerHTML;
    const tiles = {};
    for (const m of html.matchAll(/<div class="l">([^<]*)<\/div><div class="v">([^<]*(?:&[a-z]+;[^<]*)*)<\/div>/g)) {
        tiles[m[1]] = m[2].replace(/&middot;/g, "·").replace(/&mdash;/g, "-");
    }
    return { html, tiles };
}

console.log("\na finished night");
{
    const { tiles, html } = await draw(night());
    checkEq("Up is the time the file gives, past the end of the watch", tiles.Up, "09:39");
    checkEq("In bed has no qualifier once Up is known", tiles["In bed"], "12h 29m");
    checkEq("Last clear has no time when the watch ended first", tiles["Last clear"], "after 08:00");
    checkEq("a whole night's share is not 'so far'", tiles.Occupied, "11h · 96%");
    check("the rule is said on the page", html.includes("Settled is when someone first stays half an hour or more.") &&
          html.includes("before 08:00"), html.slice(-900));
    const clear = await draw(night({}, {}, { openAtEnd: false, lastClearMin: 660 }));
    checkEq("a room left before the end keeps its time", clear.tiles["Last clear"], "07:30");
}

console.log("\na running night");
{
    const running = (state, extra) => draw(night({ live: true, nowMin: 147 },
        { upState: state, upMin: 147, inBedMin: 108 }, { pctSoFar: true, occMin: 108, occPct: 73 }), extra);
    const { tiles, html } = await running("there");
    checkEq("no Up time while still there", tiles.Up, "still there");
    checkEq("In bed is so far", tiles["In bed"], "1h 48m so far");
    checkEq("Occupied is a share so far", tiles.Occupied, "1h 48m · 73% so far");
    checkEq("Last clear says still there", tiles["Last clear"], "still there");
    check("each sensor's share is so far too", html.includes("(87% so far)"));
    const wait = await running("wait");
    checkEq("just left: no time that could be taken back", wait.tiles.Up, "too soon to say");
    checkEq("and In bed is still so far", wait.tiles["In bed"], "1h 48m so far");
    const old = await running("there", { ageSeconds: 7200 });
    checkEq("a stopped watch cannot say anyone is still there", old.tiles.Up, "-");
    checkEq("nor for Last clear", old.tiles["Last clear"], "-");
    checkEq("and In bed is only a floor", old.tiles["In bed"], "at least 1h 48m");
}

console.log("\nstill there at noon");
{
    const { tiles } = await draw(night({}, { upState: "noon", upMin: 930, inBedMin: 890 }));
    checkEq("Up says after noon", tiles.Up, "after noon");
    checkEq("In bed is a floor", tiles["In bed"], "at least 14h 50m");
}

console.log("\nthe clock-change nights (real minutes in, clock times out)");
{
    // 24 October 2026: an hour is repeated at minute 330.
    const back = await draw(night({ spanMin: 750, clock: { changeMin: 330, shiftMin: -60 } },
        { settledMin: 30, upMin: 750, inBedMin: 720 }, { firstSeenMin: 30, openAtEnd: false, lastClearMin: 750 }));
    checkEq("before the change the clock is unshifted", back.tiles.Settled, "21:00");
    checkEq("after it, an hour earlier", back.tiles.Up, "08:00");
    checkEq("Last clear too", back.tiles["Last clear"], "08:00");
    check("the track is drawn over the night's own length", back.html.includes('left:4.00%;width:88.00%'), back.html.slice(0, 600));
    check("the axis ends at 08:00", /<span>08:00<\/span><\/div>/.test(back.html));
    // 27 March 2027: an hour is skipped at minute 270.
    const fwd = await draw(night({ spanMin: 630, clock: { changeMin: 270, shiftMin: 60 } },
        { settledMin: 30, upMin: 630, inBedMin: 600 }, { openAtEnd: false, lastClearMin: 630 }));
    checkEq("forward: Up is still 08:00", fwd.tiles.Up, "08:00");
    checkEq("forward: Settled is unshifted", fwd.tiles.Settled, "21:00");
}

console.log("\na file from an older Presence_Watch.py");
{
    const n = night();
    delete n.spanMin; delete n.summary.pctSoFar; delete n.summary.openAtEnd; delete n.sleep.upState;
    n.sleep.upMin = 690; n.sleep.inBedMin = 650;
    const { tiles, html } = await draw(n);
    checkEq("Up as before", tiles.Up, "08:00");
    checkEq("In bed as before", tiles["In bed"], "10h 50m");
    checkEq("Last clear as before", tiles["Last clear"], "08:00");
    checkEq("Occupied as before", tiles.Occupied, "11h · 96%");
    check("no rule it does not follow", !html.includes("Settled is when"));
    check("the track still draws", html.includes('left:4.35%'), html.slice(0, 600));
}

done();
