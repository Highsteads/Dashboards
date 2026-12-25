// Filename:    test_timeline_on_time.mjs
// Description: What the Chart says of an on/off state and of the latest
//              reading: the times on and time on from the server's totals (the
//              same alone and with Compare), "open" for a door, the last
//              reading and its time as Latest, each slot's last value carried
//              on, a break where there is no record, a scale that says open
//              and shut for a door, and an older plugin's reply still drawn.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_timeline_on_time.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { at as clockAt, openHistory } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(DIR, "timeline-views.js"), "utf8");

const lib = { console, Date, Math, String, Number, Object, JSON, isFinite };
lib.window = lib; lib.globalThis = lib; vm.createContext(lib);
// The Chart takes "is this a door" from Night check, so load what the page does.
const SHARED = ["dashboards-controls.js", "nightcheck-view.js"];
for (const f of SHARED) vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), lib);
vm.runInContext(SRC, lib);
const T = lib.TimelineViews._t;
const plain = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const words = (...a) => { const w = T.onWords(...a); return w.did + (w.share && ` (${w.share})`) + (w.missing && ". " + w.missing.replace(/\.$/, "")); };

console.log("\nthe last reading is Latest, and holds after its slot");
{
    const res = { now: 10000, hours: 1, bucketSeconds: 60, type: "float",
                  before: null,
                  points: [{ t: 7000, avg: 795, min: 400, max: 1102, last: 1102, lastT: 7050 }] };
    const S = T.chartSeries(res, 10000);
    checkEq("latest is the last reading, not the slot's average", S.latest && S.latest.v, 1102);
    checkEq("with its own time", S.lastAt, 7050);
    checkEq("the line holds it from the slot's end to now", plain(S.pts.map(p => [p.t, p.avg])), [[7000, 795], [7060, 1102], [10000, 1102]]);
    const next = T.chartSeries(Object.assign({}, res, { points: [res.points[0], { t: 7060, avg: 5, min: 5, max: 5, last: 5, lastT: 7100 }] }), 10000);
    checkEq("a record in the very next slot needs no holding point", plain(next.pts.map(p => p.t)), [7000, 7060, 7120, 10000]);
    const old = T.chartSeries(Object.assign({}, res, { points: [{ t: 7000, avg: 795, min: 400, max: 1102 }] }), 10000);
    checkEq("an older plugin's reply is drawn from its averages", plain(old.pts.map(p => p.avg)), [795, 795]);
    const none = T.chartSeries({ now: 10000, hours: 1, points: [], before: { t: 100, v: 7 } }, 10000);
    checkEq("nothing in range: the value before it is the latest", plain(none.latest), { v: 7, t: 100 });
}

console.log("\nan on/off slot is drawn at its share of time on");
{
    const res = { now: 10000, hours: 1, bucketSeconds: 600, type: "bool", before: { t: 100, v: 0 },
                  points: [{ t: 7000, avg: 0.5, min: 0, max: 1, on: 0.1, last: 0, lastT: 7060 }] };
    const S = T.chartSeries(res, 10000);
    checkEq("share, then the last value", plain(S.pts.map(p => [p.t, p.avg])), [[6400, 0], [7000, 0.1], [7600, 0], [10000, 0]]);
}

console.log("\nno record: a break in the line");
{
    const res = { now: 10000, hours: 1, bucketSeconds: 60, type: "bool", before: { t: 100, v: 1 },
                  points: [{ t: 9000, avg: 0, min: 0, max: 0, on: 0.5, last: 0, lastT: 9030 }], gaps: [[7000, 8000]] };
    const S = T.chartSeries(res, 10000);
    checkEq("held to the gap, nothing, then held again", plain(S.pts.map(p => [p.t, p.avg])),
            [[6400, 1], [7000, 1], [7000, null], [8000, 1], [9000, 0.5], [9060, 0], [10000, 0]]);
    const grid = T.onGrid(S.pts, [6400, 7200, 7900, 8100], 0);
    checkEq("the shared time grid keeps the break", plain(grid.map(g => g.v)), [1, null, null, 1]);
    const toNow = T.chartSeries(Object.assign({}, res, { points: [], gaps: [[9000, 10000]] }), 10000);
    checkEq("a logger stopped up to now draws nothing past it", plain(toNow.pts.map(p => [p.t, p.avg])),
            [[6400, 1], [9000, 1], [9000, null]]);
}

console.log("\nthe words");
{
    const t = (times, onSeconds, knownSeconds = 86400, spanSeconds = 86400) => ({ times, onSeconds, knownSeconds, spanSeconds });
    checkEq("a door", words(t(5, 301), true), "open five times, 5 minutes in all");
    checkEq("something on, with its share", words(t(12, 19500), false), "on twelve times, 5 hours 25 minutes in all (23% of the time)");
    checkEq("once", words(t(1, 40), true), "open once, under a minute in all");
    checkEq("one minute, one hour", words(t(2, 3660), false), "on twice, 1 hour 1 minute in all (4% of the time)");
    checkEq("never", words(t(0, 0), false), "not on at all");
    checkEq("all of it", words(t(1, 86400), false), "on the whole time");
    checkEq("nearly all of it is not 100%", words(t(2, 86300), false), "on twice, 23 hours 58 minutes in all (over 99% of the time)");
    checkEq("days", words(t(9, 262800, 604800, 604800), false), "on nine times, 3 days 1 hour in all (43% of the time)");
    checkEq("between one and two days is said in hours", words(t(3, 129600, 604800, 604800), false),
            "on three times, 36 hours in all (21% of the time)");
    checkEq("from two days it is said in days", words(t(3, 172800, 604800, 604800), false),
            "on three times, 2 days in all (29% of the time)");
    checkEq("a little time with no record goes unsaid", words(t(0, 0, 85600), false), "not on at all");
    checkEq("more than a little is said", words(t(1, 600, 81400), false),
            "on once, 10 minutes in all. No record for 1 hour 23 minutes of this time");
    checkEq("nothing known, and nothing claimed", words(t(0, 0, 0), false), "");
}

console.log("\nwhich states are a door or window opening");
{
    const is = (dev, state = "onoffstate") => !!(T.isOpening && T.isOpening(dev, state));
    const s = (name, deviceTypeId = "z2mSensor", cls = "indigo.SensorDevice", onState = false) =>
        ({ name, deviceTypeId, class: cls, onState, states: {} });
    check("a door contact", is(s("Front Door Contact Sensor")));
    check("a window", is(s("Kitchen Window")));
    check("a contact by its type", is(s("Cupboard", "z2mContactSensor")));
    check("not a presence sensor", !is(s("Hall Door Presence")));
    check("not a doorbell", !is(s("Door Bell")));
    check("not a lamp", !is(s("Window Lamp", "z2mLight", "indigo.DimmerDevice")));
    check("not a plug by a window", !is(s("Window Plug", "x", "indigo.RelayDevice")));
    check("not another state of the door sensor", !is(s("Front Door Contact Sensor"), "contact"));
    check("not an ordinary sensor", !is(s("Loft Sensor")));
    for (const n of ["Front Door Person", "Front Door Vehicle", "Back Door Person", "Back Door Vehicle"]) {
        check("not a camera's detector: " + n, !is(s(n, "dahuaDetection")));
    }
    check("not a door's lock", !is(s("Front Door Lock", "zwaveLock", "indigo.Device")));
    check("not a timer named after a door", !is(s("Back Door 2 Minute Timer", "timer", "indigo.Device", null)));
    check("not a reading beside a door", !is(s("Front Door Temperature", "zwValueSensorType", "indigo.SensorDevice", null)));
    const page = fs.readFileSync(path.join(DIR, "timeline.html"), "utf8");
    const where = f => page.indexOf(`<script src="${f}"></script>`);
    checkEq("the page loads the rule's files before the Chart",
            SHARED.map(f => where(f) > 0 && where(f) < where("timeline-views.js")), [true, true]);
}

// The Chart page itself, for one device, then compared, then with another beside it.
const now = clockAt("18:47") / 1000;
async function chart(reply, dev, state, { compare = false, other = null } = {}) {
    const p = await openHistory({ view: "chart", search: `device=${dev.id}&state=${state}`, devices: other ? [dev, other] : [dev],
        kept: () => ({ states: [state], types: {} }), history: (t, id, st, h, m, off) => reply(off || 0, id) });
    if (compare) await p.press(".c-cmp");
    if (other) { await p.press(".c-add"); await p.set("#c-xdev0", other.name); }
    return Object.assign(p, { spec: n => p.charts()[n || 0], line: (n, k) => p.charts()[n || 0].marks.filter(m => m.kind !== "range")[k || 0], ends: n => { const y = p.charts()[n || 0].y; return [y.say(0), y.say(1)]; } });
}
const doorReply = offset => ({
    ok: true, type: "bool", hours: 24, offsetHours: offset, now: now - offset * 3600, bucketSeconds: 360,
    before: { t: now - 90000 - offset * 3600, v: 0 },
    points: [{ t: now - 40000 - offset * 3600, avg: 0.5, min: 0, max: 1, on: 0.01, last: 0, lastT: now - 39900 - offset * 3600 }],
    onoff: { times: offset ? 2 : 5, onSeconds: offset ? 120 : 301, knownSeconds: 86400, spanSeconds: 86400 },
});
const door = { id: 7, name: "Front Door Contact Sensor", class: "indigo.SensorDevice", deviceTypeId: "z2mSensor", onState: false, states: { onOffState: false } };
const lamp = { id: 8, name: "Hall Lamp", class: "indigo.DimmerDevice", states: { onOffState: false } };

console.log("\nthe Chart page");
{
    const alone = await chart(doorReply, door, "onoffstate");
    checkEq("says what the door did, and what it is now", alone.says(), ["Front Door was open five times, 5 minutes in all, in the last 24 hours.", "Now shut, recorded 11 hours ago."]);
    const line = alone.line(), low = line.data.map(p => p.v).filter(v => v > 0);
    checkEq("a short opening is still drawn high enough to see", Math.min(...low), 0.08);
    checkEq("it is a square step, and nothing cuts it", [line.step, line.gap], [true, Infinity]);
    checkEq("the read-out says it was open for part of the time", alone.spec().y.say(0.08), "open for part of this time");
    const both = await chart(doorReply, door, "onoffstate", { compare: true });
    checkEq("with Compare the figures are the same, and the day before has its own", both.of(".c-figs .d-kv"), ["Open or shut open five times, 5 minutes in all, now shut", "The day before open twice, 2 minutes in all"]);
    checkEq("one chart, the day before a thin dashed line", [both.charts().length, both.line(0, 1).dash, both.line(0, 1).quiet, both.line(0, 1).colour === both.line(0, 0).colour], [1, true, true, true]);
    checkEq("the door's scale says shut and open", [alone.ends(), both.ends()], [["shut", "open"], ["shut", "open"]]);
    checkEq("a lamp's says off and on", (await chart(doorReply, lamp, "onoffstate")).ends(), ["off", "on"]);
    const mixed = await chart(doorReply, door, "onoffstate", { other: lamp });
    checkEq("a door and a lamp have a chart each, with its own words", [mixed.charts().length, mixed.ends(0), mixed.ends(1)], [2, ["shut", "open"], ["off", "on"]]);
    checkEq("and the same hours", mixed.spec(0).x, mixed.spec(1).x);
    check("the words stand up its side", /<text[^>]*>open<\/text>/.test(alone.one(".d-ch-svg").innerHTML) && /<text[^>]*>shut<\/text>/.test(alone.one(".d-ch-svg").innerHTML));
    const old = await chart(offset => Object.assign(doorReply(offset), { onoff: undefined }), door, "onoffstate");
    check("without the totals it says for how much of the time", /was open for \d+% of the last 24 hours\.$/.test(old.says()[0]), old.says()[0]);
    const meter = { id: 9, name: "House Meter", class: "indigo.SensorDevice", states: { watts: 1, "watts.ui": "1102 W" } };
    const power = () => ({ ok: true, type: "int", hours: 24, offsetHours: 0, now, bucketSeconds: 360, before: null,
                           points: [{ t: now - 7200, avg: 795, min: 400, max: 1500, last: 1102, lastT: now - 7000 }] });
    const one = await chart(power, meter, "watts");
    checkEq("the last reading, not the average of its time", one.says()[0], "House Meter\u2019s watts is 1,102 W.");
    const two = await chart(power, meter, "watts", { compare: true });
    check("and the same with Compare", /latest 1,102 W/.test(two.of(".c-figs .d-kv")[0]), two.of(".c-figs .d-kv").join());
}

console.log("\na setting is a step at each change (21-12 review)");
{
    const then = s => now - 20000 + s;
    const pt = (t, v) => ({ t, avg: v, min: v, max: v, n: 1, last: v, lastT: t });
    const reply = () => ({ ok: true, held: true, type: "float", hours: 24, offsetHours: 0, now, bucketSeconds: 360,
                           before: { t: now - 100000, v: 12 }, points: [pt(then(100), 18), pt(then(130), 12), pt(then(9000), 18)] });
    const rad = { id: 9, name: "Hall Radiator", states: { setpointHeat: 18, "setpointHeat.ui": "18.0 °C" } }, temp = { id: 10, name: "Loft", states: { temperature: 1, "temperature.ui": "1.0 °C" } };
    const one = await chart(reply, rad, "setpointheat");
    checkEq("one line, square, no lowest and highest", [one.spec().marks.length, one.line().step], [1, true]);
    const held = (m, t) => m.data.filter(p => p.at <= t * 1000).at(-1).v;
    checkEq("half way between two changes it is still the old setting", held(one.line(), then(5000)), 12);
    // the second reading is an ordinary one, so only the first's changes are kept
    const p = await openHistory({ view: "chart", search: "device=9&state=setpointheat", devices: [rad, temp], kept: id => ({ states: [id === 9 ? "setpointheat" : "temperature"], types: {} }),
        history: (t, id) => (id === 10 ? Object.assign(reply(), { held: false, points: [pt(then(9000), 17)] }) : reply()) });
    await p.press(".c-add"); await p.set("#c-xdev0", "Loft");
    const two = p.charts();
    checkEq("both are degrees: one chart, two colours", [two.length, new Set(two[0].marks.map(m => m.colour)).size], [1, 2]);
    checkEq("the setting is still a step, and the ordinary one is not", two[0].marks.map(m => m.step), [true, false]);
    check("and a change 30 seconds long is not sampled away", two[0].marks[0].data.some(d => d.at === then(100) * 1000 && d.v === 18), JSON.stringify(two[0].marks[0].data));
}

done();
