// Filename:    test_timeline_nights.mjs
// Description: What the Nights view says about a night: no Up time while the
//              room is occupied or could still be, "so far" on a running
//              night, no "Last clear" time when the watch ended first, clock
//              times on a clock-change night, the time spent out of the room,
//              "so far" on the sensors' agreement while the night runs, and a
//              file written by an older Presence_Watch.py still drawn as before.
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
    checkEq("Up is the time the file gives, past the end of the watch", tiles.Up, "9:39am");
    checkEq("In bed has no qualifier once Up is known", tiles["In bed"], "12h 29m");
    checkEq("Last clear has no time when the watch ended first", tiles["Last clear"], "after 8am");
    checkEq("a whole night's share is not 'so far'", tiles.Occupied, "11h · 96%");
    checkEq("the rule is said on the page, shortly",
            (html.match(/<div class="hint">([^<]*)<\/div>/) || [])[1],
            "Settled is the start of the first stay of half an hour or more. Up is when the room was left for the day. " +
            "A short trip out and back does not end the night.");
    const clear = await draw(night({}, {}, { openAtEnd: false, lastClearMin: 660 }));
    checkEq("a room left before the end keeps its time", clear.tiles["Last clear"], "7:30am");
}

console.log("\ntime out of the room, under In bed");
{
    const under = async (outMin, sl = {}) => {
        const { html } = await draw(night({}, Object.assign({ outMin }, sl)));
        const m = html.match(/<div class="l">In bed<\/div><div class="v">[^<]*<\/div>(?:<div class="s">([^<]*)<\/div>)?<\/div>/);
        return m ? m[1] || "" : "(no In bed tile)";
    };
    checkEq("said from ten minutes", await under(10), "10m of it out of the room");
    checkEq("forty", await under(40), "40m of it out of the room");
    checkEq("hours too", await under(75), "1h 15m of it out of the room");
    checkEq("nine is not worth saying", await under(9), "");
    checkEq("said while the night runs as well", await under(25, { upState: "there" }), "25m of it out of the room");
    const { tiles } = await draw(night({}, { outMin: 40 }));
    checkEq("In bed itself is still Up less Settled", tiles["In bed"], "12h 29m");
}

console.log("\nneither sensor dropped out");
{
    const two = { bothPresent: true, reportingCount: 2, sensorCount: 2, disagreeMin: 0 };
    const words = async n => ((await draw(n)).html.match(/Neither sensor[^<]*/) || [""])[0];
    checkEq("a finished night", await words(night({}, {}, two)), "Neither sensor dropped out for two minutes or more.");
    checkEq("a running night", await words(night({ live: true, nowMin: 147 }, {}, two)),
            "Neither sensor dropped out for two minutes or more so far.");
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

console.log("\neach hour mark stands at its own time");
{
    const marks = html => [...html.match(/<div class="axis">(.*?)<\/div>/)[1].matchAll(/<span(?: class="x")? style="left:([\d.]+)%;transform:translateX\((-?\d+%?)\)">([^<]*)<\/span>/g)]
        .map(m => `${m[3]} ${m[1]} ${m[2]}`);
    const long = await draw(night());
    checkEq("690 minutes: 06:30 is too near the end to show", marks(long.html),
        ["8:30pm 0.00 0", "10:30pm 17.39 -50%", "12:30am 34.78 -50%", "2:30am 52.17 -50%", "4:30am 69.57 -50%", "8am 100.00 -100%"]);
    const short = await draw(night({ spanMin: 300 }, { upMin: 300, inBedMin: 200 }, { lastClearMin: 300 }));
    checkEq("300 minutes: hourly, 20% apart", marks(short.html).map(m => m.split(" ")[1]),
        ["0.00", "20.00", "40.00", "60.00", "80.00", "100.00"]);
    const page = fs.readFileSync(new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/timeline.html", import.meta.url), "utf8");
    check("and the style sheet lets them stand there", /#view-nights \.axis span\{position:absolute/.test(page)
        && !/#view-nights \.axis\{[^}]*space-between/.test(page));
}

console.log("\nthe clock-change nights (real minutes in, clock times out)");
{
    // 24 October 2026: an hour is repeated at minute 330.
    const back = await draw(night({ spanMin: 750, clock: { changeMin: 330, shiftMin: -60 } },
        { settledMin: 30, upMin: 750, inBedMin: 720 }, { firstSeenMin: 30, openAtEnd: false, lastClearMin: 750 }));
    checkEq("before the change the clock is unshifted", back.tiles.Settled, "9pm");
    checkEq("after it, an hour earlier", back.tiles.Up, "8am");
    checkEq("Last clear too", back.tiles["Last clear"], "8am");
    check("the track is drawn over the night's own length", back.html.includes('left:4.00%;width:88.00%'), back.html.slice(0, 600));
    check("the axis ends at 8am", /<span style="left:100\.00%;transform:translateX\(-100%\)">8am<\/span><\/div>/.test(back.html));
    // 27 March 2027: an hour is skipped at minute 270.
    const fwd = await draw(night({ spanMin: 630, clock: { changeMin: 270, shiftMin: 60 } },
        { settledMin: 30, upMin: 630, inBedMin: 600 }, { openAtEnd: false, lastClearMin: 630 }));
    checkEq("forward: Up is still 8am", fwd.tiles.Up, "8am");
    checkEq("forward: Settled is unshifted", fwd.tiles.Settled, "9pm");
    // The minute the clocks change is already on the new time.
    const at = await draw(night({ spanMin: 750, clock: { changeMin: 330, shiftMin: -60 } },
        { settledMin: 330, upMin: 750, inBedMin: 420 }, { openAtEnd: false, lastClearMin: 750 }));
    checkEq("the minute of the change is shifted", at.tiles.Settled, "1am");
}

console.log("\na file from an older Presence_Watch.py");
{
    const n = night();
    delete n.spanMin; delete n.summary.pctSoFar; delete n.summary.openAtEnd; delete n.sleep.upState;
    delete n.sleep.outMin;
    n.sleep.upMin = 690; n.sleep.inBedMin = 650;
    const { tiles, html } = await draw(n);
    checkEq("Up as before", tiles.Up, "8am");
    checkEq("In bed as before", tiles["In bed"], "10h 50m");
    checkEq("Last clear as before", tiles["Last clear"], "8am");
    checkEq("Occupied as before", tiles.Occupied, "11h · 96%");
    check("no rule it does not follow", !html.includes("Settled is the start") && !html.includes("out of the room"));
    check("the track still draws", html.includes('left:4.35%'), html.slice(0, 600));
}

done();
