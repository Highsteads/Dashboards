// Filename:    test_timeline_views.mjs
// Description: History's page (v3.33.0; four addresses of one page since
//              3.114.0): which of them is drawn, Nights only with its script,
//              the old page names forwarding to the right one, every room the
//              script watches drawn, a chart opened from a link, and the Day
//              left open, scrubbed, read late and past midnight.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { MIN, TODAY, at, night, nights, openHistory, room } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(DIR, f), "utf8");

console.log("\nwhich page the address opens");
{
    // What each asks the house for tells which was drawn, and that only one was.
    const first = async (view, config, search) => { const p = await openHistory({ view, search, config }); return [p.doc.title.split(" ")[0], p.asked.map(a => a[0]).join(), p.reads.map(r => r[0]).join()]; };
    checkEq("the day", await first(""), ["History", "timelineDay", ""]);
    checkEq("the nights", await first("nights"), ["Nights", "presenceData", ""]);
    checkEq("the chart", await first("chart"), ["Chart", "", "getDevices"]);
    checkEq("the diary", await first("diary"), ["House", "activityFeed", ""]);
    checkEq("without Presence_Watch.py an old link to Nights is the day", await first("nights", { scripts: { presence: false } }), ["History", "timelineDay", ""]);
    checkEq("config.js does not say (an older plugin): Nights is there", (await first("nights", { scripts: undefined }))[0], "Nights");
    checkEq("the others never go", (await first("chart", { scripts: { presence: false } }))[0], "Chart");
    checkEq("an address that is no page is the day", (await first("constructor"))[0], "History");
}

console.log("\nthe old page names forward to the right view");
{
    const target = f => (/location\.replace\("([^"]+)"/.exec(read(f)) || [])[1];
    check("presence.html -> Nights", target("presence.html") === "timeline.html?view=nights");
    check("activity.html -> Diary", target("activity.html") === "timeline.html?view=diary");
    check("history.html -> Chart", target("history.html") === "timeline.html?view=chart");
    check("history.html carries a ?device= across", /location\.search\.slice\(1\)/.test(read("history.html")));
    check("each also works without scripts", ["presence.html", "activity.html", "history.html"]
        .every(f => /http-equiv="refresh"/.test(read(f))));
}

console.log("\nNights draws every room the script watches");
{
    const one = title => room(title, "20:00", "08:00", 1200, 720, { "2026-09-22": night() });
    const p = await openHistory({ view: "nights", now: at("09:00", "2026-09-23"), nights: nights({}, { ageSeconds: undefined, dates: ["2026-09-22"], labels: { "2026-09-22": "Last night" }, generatedLocal: "2026-09-23 07:00:00",
        rooms: { study: one("Study"), bedroom_2: one("Bedroom 2"), lounge: one("Lounge") } }) });
    checkEq("all three rooms are drawn, by the names the script gives", p.of(".n-rooms h2"), ["Study", "Bedroom 2", "Lounge"]);
    checkEq("the frame is told when the file was written, by the house's clock", p.live.at(-1)[1].at, Date.parse("2026-09-23T06:00:00Z"));
    check("no hard-coded room names are left", !/living_room|bedroom_1/.test(read("timeline-views.js")));
}

console.log("\nChart opens a device from a link");
{
    const p = await openHistory({ view: "chart", search: "device=10&state=temperature" });
    checkEq("it asks for the device's readings and the history of the one asked for", p.reads, [["getDevices"], ["getHistoryStates", 10], ["getHistory", 10, "temperature", 24]]);
    checkEq("the box names the device", p.one("#c-dev").value, "Loft");
    checkEq("and the page says its latest value", p.says()[0], "Loft is 17.5\u00b0.");
}

console.log("\nChart: a temperature is rounded as on every other page");
{
    const T = (await openHistory({ view: "chart" })).win.TimelineViews._t;
    const temp = (dev, st) => !!T.isTemperature(dev, st);
    for (const st of ["temperature", "temperatureinput1", "setpointheat", "devicetemperature", "device_temp_c", "addontempc", "probetemperature2", "dewpoint"])
        check(st + " is a temperature", temp({}, st));
    for (const st of ["colortemp", "whitetemperature", "colortemperature", "tempreportinginterval", "temperaturefeed", "packtempspreadc", "humidity", "sensorvalue"])
        check(st + " is not", !temp({ states: {} }, st));
    check("a sensor value shown in degrees is one", temp({ states: { "sensorValue.ui": "17.4 °C" } }, "sensorvalue"));
    check("by the device's own line too", temp({ displayStateId: "sensorValue", displayStateValUi: "63 °F", states: {} }, "sensorvalue"));
    check("a sensor value in lux is not", !temp({ states: { "sensorValue.ui": "17 lux" } }, "sensorvalue"));

    async function drawn(state, compare) {
        const p = await openHistory({ view: "chart", search: "device=7&state=" + state, devices: [{ id: 7, name: "Hall", states: {} }], kept: () => ({ states: [state], types: {} }),
            history: (now, id, st, h, m, off) => ({ now: now / 1000 - (off || 0) * 3600, hours: h, points: [{ t: now / 1000 - (off || 0) * 3600 - 7200, avg: 17.45, min: 17.45, max: 17.45 }] }) });
        if (compare) await p.press(".c-cmp");
        return { says: p.of(".c-figs .d-kv").join(" ") + " " + p.says().join(" "), tip: p.charts()[0].y.say(17.45) };
    }
    const one = await drawn("temperatureinput1");
    check("in the page's words, and nowhere otherwise", /17\.5\u00b0/.test(one.says) && !/17\.4/.test(one.says), one.says);
    checkEq("the figure under the finger", one.tip, "17.5\u00b0");
    const two = await drawn("temperatureinput1", true);
    check("with Compare: average and latest", /averaged 17\.5\u00b0, latest 17\.5\u00b0/.test(two.says) && !/17\.4/.test(two.says), two.says);
    const other = await drawn("humidity", true);
    check("another reading keeps its own format", /averaged 17\.5%/.test(other.says) && other.tip === "17.5%", other.says + " / " + other.tip);
}

console.log("\nChart: a compared setting keeps its own moments, moved on a day");
{
    const now = at("18:47") / 1000, changed = now - 86400 - 7213;
    const p = await openHistory({ view: "chart", search: "device=7&state=setpointheat", history: (ms, id, st, h, m, off) => { const t = off ? changed : now - 3000;
        return { now: off ? now - off * 3600 : now, hours: h, held: true, offsetHours: off, points: [{ t, avg: 18, min: 18, max: 18, last: 18, lastT: t }] }; } });
    await p.press(".c-cmp");
    check("the change from the day before stands at its own time today", p.charts()[0].marks.at(-1).data.some(d => d.at === (changed + 86400) * 1000), JSON.stringify(p.charts()[0].marks.at(-1).data));
}

// ── Day: a page left open, and the battery figure (21-12 review) ────────────
const Y = "2026-12-21", NEXT = "2026-12-23";
const lamp = spans => ({ key: "lights", label: "Lights", colour: "#000", has: 1, devices: [{ id: 1, name: "Hall Lamp", spans }] });
const made = (p, date, builtMin, spans, points) => ({ ok: true, date, builtMin, builtAt: Math.floor(p.clock.now() / 1000), lanes: [lamp(spans)], energy: points ? { points } : null });
/* The day, opened at a minute of today. reply(date, page) may throw, or wait. */
async function dayPage(min, reply) {
    const p = await openHistory({ now: at("00:00") + min * MIN, day: reply });
    return Object.assign(p, { time: () => p.text("#now-time"), sub: () => p.text("#now-sub"), row: () => p.text("#now-chips"), lanes: () => p.one("#tl-body").innerHTML, dates: () => p.asks("timelineDay").map(b => b.date),
        refresh: async () => { await p.pass(5 * MIN); } });
}

console.log("\nDay: nothing is claimed past what was read");
{
    let built = 1000, spans = [[960, 1440]], fail = false, down = null;
    const p = await dayPage(1000, (date, page) => { if (fail) return new Error("down"); if (down) down(); return made(page, date, date === TODAY ? built : 1440, date === TODAY ? spans : []); });
    check("at the end of a fresh day it says now", / \u00b7 now$/.test(p.sub()), p.sub());
    p.run("setPlayhead(1377)");
    checkEq("the slider stops where the day was read to", p.time(), "4:40pm");
    const bar = /left:([\d.]+)%;width:([\d.]+)%/.exec(p.lanes());
    check("a bar ends where the day was read to", bar && Math.abs(+bar[1] + +bar[2] - 1000 / 1440 * 100) < 0.001, String(bar && bar[0]));
    checkEq("it is not read again at once", p.dates().length, 1);
    await p.pass(4 * MIN); checkEq("nor before five minutes", p.dates().length, 1);
    built = 1005; await p.pass(MIN);
    checkEq("but after five", [p.dates().length, p.time()], [2, "4:45pm"]);

    fail = true; const was = p.clock.now(); await p.refresh();
    checkEq("a failed refresh keeps the day and tells the frame it is old", [p.live.at(-1)[1].stale, p.live.at(-1)[1].at, /class="seg/.test(p.lanes())], [true, was, true]);
    await p.pass(10 * MIN);
    check("and the card says when that was, not now", / \u00b7 as at 4:45pm$/.test(p.sub()), p.sub());
    fail = false; built = 1377; spans = [[960, 1100]]; await p.refresh();
    checkEq("a playhead at the end follows the new reading", [p.time(), p.live.at(-1)[1].stale], ["10:57pm", false]);
    check("and the lamp that went off is no longer counted", !/Hall Lamp/.test(p.row()) && /None on/.test(p.row()), p.row());

    p.run("setPlayhead(1000)"); built = 1382; await p.refresh();
    checkEq("a playhead put somewhere is left there", p.time(), "4:40pm");
    p.run("scrubbing = true"); built = 1387; spans = []; const before = p.lanes(); await p.refresh();
    check("nothing is redrawn under a finger", p.lanes() === before);
    p.run("scrubbing = false"); down = () => p.run("scrubbing = true"); await p.refresh();
    check("nor under one put down while the day was being read", p.lanes() === before);
    down = null; p.run("scrubbing = false");

    // past midnight, not following: the same date, read to its end, then left
    built = 1440; await p.pass(at("00:06", NEXT) - p.clock.now());
    checkEq("after midnight a scrubbed page keeps its date", p.dates().at(-1), TODAY);
    const n = p.dates().length; await p.pass(20 * MIN);
    checkEq("and a finished day is not asked for again", p.dates().length, n);
}

console.log("\nDay: after a refresh that fails the card stops saying now");
{
    let fail = false;
    const p = await dayPage(1000, (date, page) => fail ? new Error("down") : made(page, date, 1000, [[960, 1440]]));
    fail = true; await p.pass(240 * MIN);                      // 8:40pm, read at 4:40pm
    check("the card says when the day was read", p.time() === "4:40pm" && /\u00b7 as at 4:40pm$/.test(p.sub()), p.sub());
    checkEq("and so does the line above the sentence", p.over(), "Tuesday 22 December, up to 4:40pm");
    await p.pass(at("00:06", NEXT) - p.clock.now());
    check("after midnight too", /22 Dec \u00b7 as at 4:40pm$/.test(p.sub()), p.sub());
}
{
    let next = null;
    const p = await dayPage(1000, (date, page) => { const f = next; next = null; return f ? f() : made(page, date, date === TODAY ? 1000 : 1440, [[960, 1440]]); });
    p.one("#tl-body").innerHTML = "under a finger";
    next = () => { p.run("scrubbing = true"); return new Error("down"); };
    await p.refresh();
    checkEq("a failed refresh redraws nothing under a finger", p.lanes(), "under a finger");
    p.run("scrubbing = false");
    let drop = null;
    next = () => new Promise(r => { drop = () => r(new Error("down")); });
    await p.refresh();
    await p.press("#prev");
    const live = p.live.length; drop(); await p.pass(10);
    checkEq("a failure that arrives after another day was picked says nothing", [p.live.length, p.live.at(-1)[1], p.over()], [live, null, "Monday 21 December"]);
}
{
    const p = await dayPage(1435, (date, page) => date === TODAY ? made(page, date, 1435, [[960, 1440]]) : made(page, date, 4, []));
    await p.pass(9 * MIN);
    checkEq("after midnight a following page moves to the new day", [p.dates().at(-1), p.time()], [NEXT, "12:04am"]);
    check("and it is headed with the new date", p.over() === "Wednesday 23 December, up to 12:04am" && /23 Dec \u00b7 now$/.test(p.sub()), p.over() + " | " + p.sub());
}

console.log("\nDay: a slow refresh, a playhead just short of the end, a lost finger");
{
    let hold = false, release = null, built = 1000;
    const p = await dayPage(1000, (date, page) => { const r = made(page, date, date === TODAY ? built : 1440, [[960, 1440]]); return hold && date === TODAY ? new Promise(ok => { hold = false; release = () => ok(r); }) : r; });
    p.run("setPlayhead(999)"); built = 1005; await p.refresh();
    checkEq("a minute short of the end still follows", p.time(), "4:45pm");
    hold = true; await p.refresh();
    await p.press("#prev");
    release(); await p.pass(10);
    checkEq("a slow refresh does not draw over a day picked meanwhile", [p.over(), p.run("DAY.date")], ["Monday 21 December", Y]);
    await p.press(p.button("Today"));
    p.run("scrubbing = true; DAY.lanes[0].devices[0].spans = [[1, 2]]; render()");   // the lane under the finger is replaced
    const n = p.dates().length; await p.refresh();
    checkEq("a redraw forgets a finger whose lift can never arrive", p.dates().length, n + 1);
}

console.log("\nDay: each energy reading holds until it changes");
{
    const p = await dayPage(1000, (date, page) => made(page, date, 1000, [], [{ m: 30, soc: 80, pv: 0 }, { m: 35, soc: null, pv: 10 }]));
    const kept = m => JSON.parse(p.run(`JSON.stringify(energyAt(${m}))`));
    checkEq("a point with solar and no battery keeps the battery", kept(37), { soc: 80, pv: 10 });
    p.run("setPlayhead(37)");
    check("and its row stays", /Battery 80%/.test(p.row()) && /Solar 10 W/.test(p.row()), p.row());
    p.run("setPlayhead(10)");
    check("before the first reading there is no figure, not a later one", /Battery not recorded Solar none yet/.test(p.row()), p.row());
    checkEq("nothing past what was read", kept(1002), null);
}

console.log("\nDay: after its five minutes the last reading stands, not the average");
{
    const p = await dayPage(1300, (date, page) => made(page, date, 1300, [], [{ m: 900, soc: 70.4, pv: 900 }, { m: 910, soc: 71.2, socEnd: 71.5, pv: 802, pvEnd: 0 }]));
    const kept = m => JSON.parse(p.run(`JSON.stringify(energyAt(${m}))`));
    checkEq("inside the five minutes it is their average", kept(912), { soc: 71.2, pv: 802 });
    checkEq("after them, what the meter last said", kept(915), { soc: 71.5, pv: 0 });
    checkEq("a point with nothing else to say holds as it was", kept(907), { soc: 70.4, pv: 900 });
    p.run("setPlayhead(1260)");
    check("no solar at nine in the evening", /Solar 0 W/.test(p.row()) && !/802/.test(p.row()), p.row());
}

done();
