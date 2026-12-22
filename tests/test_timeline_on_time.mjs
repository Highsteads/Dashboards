// Filename:    test_timeline_on_time.mjs
// Description: What the Chart says of an on/off state and of the latest
//              reading: the times on and time on from the server's totals (the
//              same alone and with Compare), "open" for a door, the last
//              reading and its time as Latest, each slot's last value carried
//              on, a break where there is no record, a scale that says open
//              and closed for a door, and an older plugin's reply still drawn.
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

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(DIR, "timeline-views.js"), "utf8");
// The page's own rounding, taken from the shared script.
const deg = vm.runInNewContext("(" + /function deg\(v, places\) \{[\s\S]*?\n  \}/.exec(
    fs.readFileSync(path.join(DIR, "dashboards-ui.js"), "utf8"))[0] + ")", { isFinite, Math });

const lib = { console, Date, Math, String, Number, Object, JSON, isFinite };
lib.window = lib; lib.globalThis = lib; vm.createContext(lib);
// The Chart takes "is this a door" from Night check, so load what the page does.
const SHARED = ["dashboards-controls.js", "nightcheck-view.js"];
for (const f of SHARED) vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), lib);
vm.runInContext(SRC, lib);
const T = lib.TimelineViews._t;
const plain = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const words = (...a) => (T.onWords ? T.onWords(...a).replace(/<[^>]+>/g, "") : "(no onWords)");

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
    checkEq("a door", words(t(5, 301), true), "open 5 times, 5 minutes in all");
    checkEq("something on, with its share", words(t(12, 19500), false), "on 12 times, 5 hours 25 minutes in all (23% of the time)");
    checkEq("once", words(t(1, 40), true), "open once, under a minute in all");
    checkEq("one minute, one hour", words(t(2, 3660), false), "on 2 times, 1 hour 1 minute in all (4% of the time)");
    checkEq("never", words(t(0, 0), false), "not on at all");
    checkEq("all of it", words(t(1, 86400), false), "on the whole time");
    checkEq("nearly all of it is not 100%", words(t(2, 86300), false), "on 2 times, 23 hours 58 minutes in all (over 99% of the time)");
    checkEq("days", words(t(9, 262800, 604800, 604800), false), "on 9 times, 3 days 1 hour in all (43% of the time)");
    checkEq("between one and two days is said in hours", words(t(3, 129600, 604800, 604800), false),
            "on 3 times, 36 hours in all (21% of the time)");
    checkEq("from two days it is said in days", words(t(3, 172800, 604800, 604800), false),
            "on 3 times, 2 days in all (29% of the time)");
    checkEq("a little time with no record goes unsaid", words(t(0, 0, 85600), false), "not on at all");
    checkEq("more than a little is said", words(t(1, 600, 81400), false),
            "on once, 10 minutes in all. No record for 1 hour 23 minutes of this time");
    checkEq("nothing known", words(t(0, 0, 0), false), "no record for this time");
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

console.log("\nwhat a scale calls its two levels");
{
    const w = (...o) => plain(T.scaleWords && T.scaleWords(o));
    checkEq("a door", w(true), { off: "closed", on: "open", title: "open/closed" });
    checkEq("anything else", w(false), { off: "off", on: "on", title: "on/off" });
    checkEq("two doors", w(true, true), { off: "closed", on: "open", title: "open/closed" });
    checkEq("a door and a lamp on one scale", w(true, false),
            { off: "off or closed", on: "on or open", title: "on/off, open/closed" });
}

// The Chart view itself, with a stub page, for one device and then compared.
// with: another device to put on the same chart.
async function chartView(reply, dev, state, compare, other) {
    const stubs = {}, handlers = {};
    const stub = sel => ({ innerHTML: "", textContent: "", value: "", hidden: false, disabled: false, dataset: {},
                           classList: { toggle() {} }, setAttribute() {}, focus() {},
                           addEventListener(ev, fn) { handlers[sel + ":" + ev] = fn; } });
    const el = { innerHTML: "", querySelector: s => (stubs[s] = stubs[s] || stub(s)), querySelectorAll: () => [] };
    const drawn = [];
    const ctx = {
        console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
        document: { documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
        DashUI: { esc: s => String(s == null ? "" : s), ago: () => "5 min ago", deg, message: async () => ({}), poll: () => ({ stop() {} }),
                  chartRender: (cv, cfg) => { drawn.push(cfg); return { destroy() {} }; } },
        reply, devs: other ? [dev, other] : [dev],
    };
    ctx.window = ctx; vm.createContext(ctx);
    vm.runInContext(`class IndigoAPI {
        async getDevices() { return devs.slice(); }
        async getHistoryStates() { return { states: ["${state}"], types: {} }; }
        async getHistory(id, st, h, m, offset) { return reply(offset || 0, id); }
    }`, ctx);
    for (const f of SHARED) vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), ctx);
    vm.runInContext(SRC, ctx);
    const view = ctx.TimelineViews.chart(el, () => {});
    await view.open(dev.id, state);
    await new Promise(r => setTimeout(r, 20));
    if (compare) { handlers[".c-cmp:click"](); await new Promise(r => setTimeout(r, 20)); }
    if (other) {
        handlers[".c-add:click"]();
        handlers[".c-extras:change"]({ target: { value: other.name, classList: { contains: c => c === "c-xdev" },
                                                 closest: () => ({ dataset: { i: "0" } }) } });
        await new Promise(r => setTimeout(r, 30));
    }
    return { text: stubs[".stats"].innerHTML.replace(/<[^>]+>/g, ""), cfg: drawn[drawn.length - 1] };
}

const now = Math.floor(Date.now() / 1000);
const doorReply = offset => ({
    ok: true, type: "bool", hours: 24, offsetHours: offset, now: now - offset * 3600, bucketSeconds: 360,
    before: { t: now - 90000 - offset * 3600, v: 0 },
    points: [{ t: now - 40000 - offset * 3600, avg: 0.5, min: 0, max: 1, on: 0.01, last: 0, lastT: now - 39900 - offset * 3600 }],
    onoff: { times: offset ? 2 : 5, onSeconds: offset ? 120 : 301, knownSeconds: 86400, spanSeconds: 86400 },
});
const door = { id: 7, name: "Front Door Contact Sensor", class: "indigo.SensorDevice", deviceTypeId: "z2mSensor", onState: false, states: { onOffState: false } };

console.log("\nthe Chart view");
{
    const alone = await chartView(doorReply, door, "onoffstate", false);
    check("says what the door did", alone.text.includes("Open 5 times, 5 minutes in all"), alone.text);
    check("and what it is now", alone.text.includes("Last closed, recorded 5 min ago"), alone.text);
    const set = alone.cfg.data.datasets[0];
    const low = set.data.map(p => p.y).filter(y => y > 0);
    checkEq("a short opening is still drawn high enough to see", low.length && Math.min(...low), 0.08);
    const tip = alone.cfg.options.plugins.tooltip.callbacks.label;
    checkEq("the tooltip says it was open for part of the slot",
            tip && tip({ parsed: { y: 0.08 }, dataset: { label: "onOffState" } }), "onOffState: open for part of this time");
    const both = await chartView(doorReply, door, "onoffstate", true);
    check("with Compare the figures are the same", both.text.includes("open 5 times, 5 minutes in all, now closed"), both.text);
    check("and the period before has its own", both.text.includes("the day before: open 2 times, 2 minutes in all"), both.text);
    const label = both.cfg.options.plugins.tooltip.callbacks.label;
    checkEq("the compared tooltip too", label({ datasetIndex: 0, parsed: { y: 0.3 } }),
            "Front Door Contact Sensor onOffState: open for part of this time");
    const ends = axis => [axis.ticks.callback(0), axis.ticks.callback(1)];
    checkEq("the door's scale says closed and open", ends(alone.cfg.options.scales.y), ["closed", "open"]);
    checkEq("and so when compared", ends(both.cfg.options.scales.y), ["closed", "open"]);
    checkEq("with the same words as its title", both.cfg.options.scales.y.title.text, "open/closed");
    const lamp = { id: 8, name: "Hall Lamp", class: "indigo.DimmerDevice", states: { onOffState: false } };
    const plainLamp = await chartView(doorReply, lamp, "onoffstate", false);
    checkEq("a lamp's scale says off and on", ends(plainLamp.cfg.options.scales.y), ["off", "on"]);
    const mixed = await chartView(doorReply, door, "onoffstate", false, lamp);
    checkEq("a door and a lamp sharing a scale: both pairs", ends(mixed.cfg.options.scales.y), ["off or closed", "on or open"]);
    checkEq("and a title saying both", mixed.cfg.options.scales.y.title.text, "on/off, open/closed");
    const old = await chartView(offset => Object.assign(doorReply(offset), { onoff: undefined }), door, "onoffstate", false);
    check("an older plugin's figure for a door says open", old.text.includes("Open for "), old.text);
    const meter = { id: 9, name: "House", class: "indigo.SensorDevice", states: { watts: 1 } };
    const power = () => ({ ok: true, type: "int", hours: 24, offsetHours: 0, now, bucketSeconds: 360, before: null,
                           points: [{ t: now - 7200, avg: 795, min: 400, max: 1500, last: 1102, lastT: now - 7000 }] });
    const one = await chartView(power, meter, "watts", false);
    check("Latest is the last reading", one.text.includes("Latest 1102.0"), one.text);
    const two = await chartView(power, meter, "watts", true);
    check("and the same with Compare", two.text.includes("latest 1102.0"), two.text);
}

console.log("\na setting is a step at each change (21-12 review)");
{
    const at = s => now - 20000 + s;
    const pt = (t, v) => ({ t, avg: v, min: v, max: v, n: 1, last: v, lastT: t });
    const reply = () => ({ ok: true, held: true, type: "float", hours: 24, offsetHours: 0, now, bucketSeconds: 360,
                           before: { t: now - 100000, v: 12 }, points: [pt(at(100), 18), pt(at(130), 12), pt(at(9000), 18)] });
    const rad = { id: 9, name: "Hall Radiator", states: { setpointHeat: 18 } };
    const one = (await chartView(reply, rad, "setpointheat", false)).cfg.data.datasets;
    checkEq("one line, no min and max band", one.length, 1);
    checkEq("square steps, no smoothing", [one[0].stepped, one[0].tension], ["before", 0]);
    const held = (set, t) => set.data.filter(p => p.x <= t * 1000).at(-1).y;
    checkEq("half way between two changes it is still the old setting", held(one[0], at(5000)), 12);
    const temp = { id: 10, name: "Hall Temp", states: { temperature: 1 } };
    // the second reading is an ordinary one, so only the first's changes are kept
    const mixed = (off, id) => (id === 10 ? Object.assign(reply(), { held: false, points: [pt(at(9000), 17)] }) : reply());
    const two = (await chartView(mixed, rad, "setpointheat", false, { id: 10, name: temp.name })).cfg.data.datasets;
    checkEq("with another reading it is still a step", [two[0].stepped, two[0].tension], ["before", 0]);
    checkEq("and the ordinary one beside it is as before", [two[1].stepped, two[1].tension], [false, 0.25]);
    check("and a change 30 seconds long is not sampled away", two[0].data.some(p => p.x === at(100) * 1000 && p.y === 18),
          JSON.stringify(two[0].data.filter(p => p.y === 18).length));
}

done();
