// Filename:    test_timeline_nights.mjs
// Description: What the Nights view says about a night: no time of getting up while the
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

import { check, checkEq, done } from "./lib/check.mjs";
import { at, openHistory } from "./lib/history.mjs";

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

async function draw(n, extra = {}, width = 1000) {
    const room = { title: "Bed", window: { start: "20:30", end: "08:00", startMinOfDay: 1230, spanMin: 690 },
                   sensorOrder: ["a"], sensorLabels: { a: "Wall" }, sensorStatus: {}, byDate: { "2026-12-10": n } };
    const p = await openHistory({ view: "nights", now: at("09:00", "2026-12-11"), width, nights: Object.assign({ ok: true, dates: ["2026-12-10"],
        labels: { "2026-12-10": "Last night" }, generatedLocal: "2026-12-11 09:00:00", rooms: { bed: room } }, extra) });
    const tiles = {}, under = {};
    p.all(".n-figs .d-kv").forEach(e => {
        const [name, value] = e.children, more = value.querySelector(".t-under");
        under[name.words] = more ? more.words : "";
        if (more) more.remove();
        tiles[name.words] = value.words;
    });
    return { p, tiles, under, html: p.one(".n-rooms").innerHTML, words: p.text(".n-rooms"), fold: (p.all(".n-rooms .d-fold p")[0] || { words: "" }).words };
}

console.log("\na finished night");
{
    const { tiles, fold } = await draw(night());
    checkEq("Night ended is the time the file gives, past the end of the watch", tiles["Night ended"], "9:39am");
    checkEq("How long has no qualifier once Night ended is known", tiles["How long"], "12h 29m");
    checkEq("Left the room has no time when the watch ended first", tiles["Left the room"], "after 8am");
    checkEq("a whole night's share is not 'so far'", tiles["Somebody there"], "11h, 96%");
    checkEq("the rule is said on the page, shortly", fold,
            "The night begins with the first stay of half an hour or more, and ends when the room is left for the day. " +
            "A break is three minutes or more with nobody seen, and does not end it.");
    const clear = await draw(night({}, {}, { openAtEnd: false, lastClearMin: 660 }));
    checkEq("a room left before the end keeps its time", clear.tiles["Left the room"], "7:30am");
}

console.log("\ntime out of the room, under How long");
{
    const under = async (outMin, sl = {}) => (await draw(night({}, Object.assign({ outMin }, sl)))).under["How long"];
    checkEq("said from ten minutes", await under(10), "10m of it with nobody seen");
    checkEq("forty", await under(40), "40m of it with nobody seen");
    checkEq("hours too", await under(75), "1h 15m of it with nobody seen");
    checkEq("nine is not worth saying", await under(9), "");
    checkEq("said while the night runs as well", await under(25, { upState: "there" }), "25m of it with nobody seen");
    const { tiles } = await draw(night({}, { outMin: 40 }));
    checkEq("How long itself is still Night ended less when it began", tiles["How long"], "12h 29m");
}

console.log("\nneither sensor dropped out");
{
    const two = { bothPresent: true, reportingCount: 2, sensorCount: 2, disagreeMin: 0 };
    const words = async n => (/(Neither sensor|None of the)[^.]*\./.exec((await draw(n)).words) || [""])[0];
    checkEq("a finished night", await words(night({}, {}, two)), "Neither sensor dropped out for two minutes or more.");
    checkEq("a running night", await words(night({ live: true, nowMin: 147 }, {}, two)),
            "Neither sensor dropped out for two minutes or more so far.");
}

console.log("\na running night");
{
    const running = (state, extra) => draw(night({ live: true, nowMin: 147 },
        { upState: state, upMin: 147, inBedMin: 108 }, { pctSoFar: true, occMin: 108, occPct: 73 }), extra);
    const { tiles, words } = await running("there");
    checkEq("no time of getting up while still there", tiles["Night ended"], "not yet");
    checkEq("How long is so far", tiles["How long"], "1h 48m so far");
    checkEq("Somebody there is a share so far", tiles["Somebody there"], "1h 48m, 73% so far");
    checkEq("Left the room says not yet", tiles["Left the room"], "not yet");
    check("each sensor's share is so far too", /Wall 10h, 87% so far/.test(words));
    const wait = await running("wait");
    checkEq("just left: no time that could be taken back", wait.tiles["Night ended"], "too soon to say");
    checkEq("and How long is still so far", wait.tiles["How long"], "1h 48m so far");
    const old = await running("there", { ageSeconds: 7200 });
    checkEq("a stopped watch cannot say anyone is still there", old.tiles["Night ended"], "not known");
    checkEq("nor for Left the room", old.tiles["Left the room"], "not known");
    checkEq("and How long is only a floor", old.tiles["How long"], "at least 1h 48m");
}

console.log("\nstill there at noon");
{
    const { tiles } = await draw(night({}, { upState: "noon", upMin: 930, inBedMin: 890 }));
    checkEq("Night ended says after noon", tiles["Night ended"], "after noon");
    checkEq("How long is a floor", tiles["How long"], "at least 14h 50m");
}

console.log("\neach hour mark stands at its own time, and none is left out of the row");
{
    const marks = d => d.p.all(".t-marks span").map(m => m.words + " " + parseFloat(m.getAttribute("style").slice(5)).toFixed(2));
    const even = d => { const x = d.p.all(".t-marks span").map(m => parseFloat(m.getAttribute("style").slice(5))), gaps = x.slice(1).map((v, i) => v - x[i]); return x.length > 2 && Math.max(...gaps) - Math.min(...gaps) < 0.05; };
    const { hourMarks } = (await openHistory({ view: "chart" })).win.TimelineViews._t;
    const hours = width => hourMarks({ window: { start: "20:30", end: "08:00", startMinOfDay: 1230, spanMin: 690 } }, night(), width).map(m => m.words + " " + m.at.toFixed(2));
    checkEq("690 minutes from half past eight, with room for each hour", hours(700).slice(0, 3).concat(hours(700).slice(-1)), ["9pm 4.35", "10pm 13.04", "11pm 21.74", "8am 100.00"]);
    checkEq("where 11pm would touch midnight, every second hour", hours(530).slice(0, 3), ["10pm 13.04", "midnight 30.43", "2am 47.83"]);
    checkEq("a phone has every third, by the clock", marks(await draw(night(), {}, 390)), ["9pm 4.35", "midnight 30.43", "3am 56.52", "6am 82.61"]);
    for (const w of [320, 390, 768, 1100, 1440, 1920]) check(`they stand evenly at ${w}`, even(await draw(night(), {}, w)), marks(await draw(night(), {}, w)).join());
    const short = await draw(night({ spanMin: 300 }, { upMin: 300, inBedMin: 200 }, { lastClearMin: 300 }));
    checkEq("300 minutes: hourly, 20% apart", marks(short).map(m => m.split(" ")[1]), ["10.00", "30.00", "50.00", "70.00", "90.00"]);
}

console.log("\nthe clock-change nights (real minutes in, clock times out)");
{
    // 24 October 2026: an hour is repeated at minute 330.
    const back = await draw(night({ spanMin: 750, clock: { changeMin: 330, shiftMin: -60 } },
        { settledMin: 30, upMin: 750, inBedMin: 720 }, { firstSeenMin: 30, openAtEnd: false, lastClearMin: 750 }));
    checkEq("before the change the clock is unshifted", back.tiles["Night began"], "9pm");
    checkEq("after it, an hour earlier", back.tiles["Night ended"], "8am");
    checkEq("Left the room too", back.tiles["Left the room"], "8am");
    check("the track is drawn over the night's own length", back.html.includes("left:4.00%;width:88.00%"), back.html.slice(0, 600));
    checkEq("the hour that comes twice is marked twice, and the axis ends at 8am", [back.p.of(".t-marks span").filter(w => w === "1am").length, back.p.of(".t-marks span").at(-1)], [2, "8am"]);
    // 27 March 2027: an hour is skipped at minute 270.
    const fwd = await draw(night({ spanMin: 630, clock: { changeMin: 270, shiftMin: 60 } },
        { settledMin: 30, upMin: 630, inBedMin: 600 }, { openAtEnd: false, lastClearMin: 630 }));
    checkEq("forward: Night ended is still 8am", fwd.tiles["Night ended"], "8am");
    checkEq("forward: when it began is unshifted", fwd.tiles["Night began"], "9pm");
    // The minute the clocks change is already on the new time.
    const at = await draw(night({ spanMin: 750, clock: { changeMin: 330, shiftMin: -60 } },
        { settledMin: 330, upMin: 750, inBedMin: 420 }, { openAtEnd: false, lastClearMin: 750 }));
    checkEq("the minute of the change is shifted", at.tiles["Night began"], "1am");
}

console.log("\na file from an older Presence_Watch.py");
{
    const n = night();
    delete n.spanMin; delete n.summary.pctSoFar; delete n.summary.openAtEnd; delete n.sleep.upState;
    delete n.sleep.outMin;
    n.sleep.upMin = 690; n.sleep.inBedMin = 650;
    const { p, tiles, html } = await draw(n);
    checkEq("Night ended as before", tiles["Night ended"], "8am");
    checkEq("How long as before", tiles["How long"], "10h 50m");
    checkEq("Left the room as before", tiles["Left the room"], "8am");
    checkEq("Somebody there as before", tiles["Somebody there"], "11h, 96%");
    check("no rule it does not follow", !/The night begins with|with nobody seen/.test(p.one(".n-rooms").textContent));
    check("the track still draws", html.includes('left:4.35%'), html.slice(0, 600));
}

done();
