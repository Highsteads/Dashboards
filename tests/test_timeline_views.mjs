// Filename:    test_timeline_views.mjs
// Description: Timeline as the one history page (v3.33.0): the four tabs, the
//              Nights tab hiding without its script, the old page names
//              forwarding to the right view, and the Nights view drawing EVERY
//              room the script watches (the old Presence page named two rooms
//              of one house and drew nothing else).
// Author:      CliveS & Claude Opus 5.5
// Date:        23-09-2026
// Version:     1.0

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(DIR, f), "utf8");
const tl = read("timeline.html");
// The page's own rounding, taken from the shared script.
const deg = vm.runInNewContext("(" + /function deg\(v, places\) \{[\s\S]*?\n  \}/.exec(read("dashboards-ui.js"))[0] + ")", { isFinite, Math });

console.log("\ntabs");
for (const v of ["day", "nights", "chart", "diary"]) {
    check(`a ${v} tab and panel`, tl.includes(`data-view="${v}"`) && tl.includes(`id="view-${v}"`));
}
check("the views file is loaded", tl.includes('<script src="timeline-views.js"></script>'));

console.log("\nthe Nights tab needs Presence_Watch.py");
{
    const src = tl.slice(tl.indexOf("function viewAvailable("));
    const fnSrc = src.slice(0, src.indexOf("\n}\n") + 2);
    const avail = cfg => { const ctx = { window: { INDIGO_CONFIG: cfg } }; vm.createContext(ctx);
        vm.runInContext(fnSrc + "\nglobalThis.__a = viewAvailable;", ctx); return ctx.__a; };
    check("shown when the script is installed", avail({ scripts: { presence: true } })("nights") === true);
    check("hidden when it is not", avail({ scripts: { presence: false } })("nights") === false);
    check("shown when config.js does not say (an older plugin)", avail({})("nights") === true);
    check("the other tabs never hide", avail({ scripts: { presence: false } })("chart") === true);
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
    // Just enough DOM: each selector gets one stable stub element.
    const stubs = {};
    const stub = () => ({ innerHTML: "", textContent: "", hidden: false, disabled: false,
                          addEventListener() {}, dataset: {} });
    const el = { innerHTML: "", querySelector: sel => (stubs[sel] = stubs[sel] || stub()), querySelectorAll: () => [] };
    const room = (title) => ({
        title, window: { start: "20:00", end: "08:00", startMinOfDay: 1200, spanMin: 720 },
        sensorOrder: ["a"], sensorLabels: { a: "Wall" }, sensorStatus: {},
        byDate: { "2026-09-22": { live: false, stats: { a: { hasData: true, occMin: 60, occPct: 8, transitions: 3, longestHold: 40 } },
            tracks: { a: [[10, 70]] }, both: { green: [[10, 70]], amber: [] },
            summary: { firstSeenMin: 10, lastClearMin: 70, occMin: 60, occPct: 8, bothPresent: false, reportingCount: 1, sensorCount: 1 } } },
    });
    const DATA = { ok: true, dates: ["2026-09-22"], labels: { "2026-09-22": "Last night" }, generatedLocal: "2026-09-23 07:00:00",
                   rooms: { study: room("Study"), bedroom_2: room("Bedroom 2"), lounge: room("Lounge") } };
    const statuses = [];
    const ctx = {
        console, Date, Promise, Object, JSON, Math, String, Number,
        window: {}, document: { documentElement: {} },
        DashUI: { esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
                  message: async (name) => (name === "presenceData" ? DATA : {}),
                  poll: (fn) => { fn(); return { stop() {} }; } },
    };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(read("timeline-views.js"), ctx);
    ctx.DashUI.serverTime = s => Date.parse(String(s).replace(" ", "T") + "Z");
    const view = ctx.TimelineViews.nights(el, (words, read) => statuses.push([words, read && read.builtAt]));
    view.show();
    await new Promise(r => setTimeout(r, 20));
    const rooms = stubs[".n-rooms"].innerHTML;
    check("all three rooms are drawn", ["Study", "Bedroom 2", "Lounge"].every(t => rooms.includes(t)), rooms.slice(0, 120));
    check("the frame is told when the file was written, and the page adds no words",
          JSON.stringify(statuses.at(-1)) === JSON.stringify(["", Date.parse("2026-09-23T07:00:00Z") / 1000]), JSON.stringify(statuses));
    check("no hard-coded room names are left", !/living_room|bedroom_1/.test(read("timeline-views.js")));
}

console.log("\nChart opens a device from a deep link");
{
    // dashboard.js declares IndigoAPI as a top-level CLASS: shared between
    // classic scripts, but never a property of window. The first build read
    // window.IndigoAPI and the view died silently. Declared the same way here.
    const stubs = {};
    const stub = () => ({ innerHTML: "", textContent: "", value: "", hidden: false, disabled: false,
                          addEventListener() {}, classList: { toggle() {} }, dataset: {} });
    const el = { innerHTML: "", querySelector: sel => (stubs[sel] = stubs[sel] || stub()), querySelectorAll: () => [] };
    const statuses = [], calls = [];
    const ctx = {
        console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
        document: { documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
        DashUI: { esc: s => String(s == null ? "" : s), reducedMotion: () => true, message: async () => ({}), poll: () => ({ stop() {} }), deg,
                  chartRender: (cv, cfg) => new ctx.Chart(cv, cfg) },
        Chart: function () { this.destroy = () => {}; },
        calls,
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`class IndigoAPI {
        async getDevices() { calls.push("devices"); return [{ id: 7, name: "Hall Temp", states: { temperature: 1 } }]; }
        async getHistoryStates(id) { calls.push("states:" + id); return { states: ["temperature"], types: {} }; }
        async getHistory(id, st, h) { calls.push("history:" + id + ":" + st + ":" + h);
            const now = Math.floor(Date.now() / 1000);       // in the range asked for (3.73.13)
            return { hours: h, points: [{ t: now - 7200, avg: 19.5, min: 19, max: 20 }, { t: now - 3600, avg: 20.25, min: 20, max: 21 }] }; }
    }`, ctx);
    vm.runInContext(read("timeline-views.js"), ctx);
    const view = ctx.TimelineViews.chart(el, t => statuses.push(t));
    await view.open(7, "temperature");
    await new Promise(r => setTimeout(r, 20));
    check("it asks for the device's states and its history", calls.includes("states:7") && calls.includes("history:7:temperature:24"), JSON.stringify(calls));
    check("the stats line shows the latest value", /Latest <b>20\.3<\/b>/.test(stubs[".stats"].innerHTML), stubs[".stats"].innerHTML);
    check("the box names the device, not the line under the title", stubs["#c-dev"].value === "Hall Temp" && !statuses.length, JSON.stringify(statuses));
}

console.log("\nChart: a temperature is rounded as on every other page");
{
    const T = (() => { const c = { console }; c.window = c; vm.createContext(c); vm.runInContext(read("timeline-views.js"), c); return c.TimelineViews._t; })();
    const temp = (dev, st) => !!(T.isTemperature && T.isTemperature(dev, st));
    for (const st of ["temperature", "temperatureinput1", "setpointheat", "devicetemperature", "device_temp_c", "addontempc", "probetemperature2", "dewpoint"])
        check(st + " is a temperature", temp({}, st));
    for (const st of ["colortemp", "whitetemperature", "colortemperature", "tempreportinginterval", "temperaturefeed", "packtempspreadc", "humidity", "sensorvalue"])
        check(st + " is not", !temp({ states: {} }, st));
    check("a sensor value shown in degrees is one", temp({ states: { "sensorValue.ui": "17.4 °C" } }, "sensorvalue"));
    check("by the device's own line too", temp({ displayStateId: "sensorValue", displayStateValUi: "63 °F", states: {} }, "sensorvalue"));
    check("a sensor value in lux is not", !temp({ states: { "sensorValue.ui": "17 lux" } }, "sensorvalue"));

    async function drawn(state, compare) {
        const stubs = {}, listeners = {}; let cfg = null;
        const stub = sel => ({ innerHTML: "", textContent: "", value: "", hidden: false, disabled: false, dataset: {},
                               addEventListener(t, f) { listeners[sel + " " + t] = f; }, setAttribute() {}, classList: { toggle() {} } });
        const el = { innerHTML: "", querySelector: sel => (stubs[sel] = stubs[sel] || stub(sel)), querySelectorAll: () => [] };
        const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat, document: { documentElement: {} },
            getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
            DashUI: { esc: s => String(s == null ? "" : s), reducedMotion: () => true, message: async () => ({}), poll: () => ({ stop() {} }), deg,
                      chartRender: (cv, c) => { cfg = c; return { destroy() {} }; } } };
        ctx.window = ctx; vm.createContext(ctx);
        vm.runInContext(`class IndigoAPI {
            async getDevices() { return [{ id: 7, name: "Hall", states: {} }]; }
            async getHistoryStates() { return { states: ["${state}"], types: {} }; }
            async getHistory(id, st, h) { const now = Math.floor(Date.now() / 1000);
                return { now, hours: h, points: [{ t: now - 7200, avg: 17.45, min: 17.45, max: 17.45 }] }; }
        }`, ctx);
        vm.runInContext(read("timeline-views.js"), ctx);
        await ctx.TimelineViews.chart(el, () => {}).open(7, state);
        await new Promise(r => setTimeout(r, 20));
        if (compare) { listeners[".c-cmp click"](); await new Promise(r => setTimeout(r, 20)); }
        const label = cfg.options.plugins.tooltip.callbacks.label;
        return { stats: stubs[".stats"].innerHTML,
                 tip: label ? label({ datasetIndex: 0, dataset: { label: "t" }, parsed: { y: 17.45 } }) : "" };
    }
    const one = await drawn("temperatureinput1");
    check("latest, lowest and highest", (one.stats.match(/<b>17\.5<\/b>/g) || []).length === 3, one.stats);
    check("the figure under the finger", /: 17\.5$/.test(one.tip), one.tip);
    const two = await drawn("temperatureinput1", true);
    check("with Compare: average and latest", /averaged <b>17\.5<\/b>, latest <b>17\.5<\/b>/.test(two.stats), two.stats);
    check("and the figure under the finger", /: 17\.5$/.test(two.tip), two.tip);
    const other = await drawn("humidity", true);
    check("another reading keeps its own format", /averaged <b>17\.4<\/b>/.test(other.stats) && /: 17\.4$/.test(other.tip), other.stats);
    check("on its own too", /Latest <b>17\.4<\/b>/.test((await drawn("humidity")).stats));
}

console.log("\nChart: a compared setting keeps its own moments, moved on a day");
{
    const listeners = {}, stubs = {}; let cfg = null;
    const stub = sel => ({ innerHTML: "", textContent: "", value: "", hidden: false, disabled: false, dataset: {},
                           addEventListener(t, f) { listeners[sel + " " + t] = f; }, setAttribute() {}, classList: { toggle() {} } });
    const el = { innerHTML: "", querySelector: sel => (stubs[sel] = stubs[sel] || stub(sel)), querySelectorAll: () => [] };
    const now = Math.floor(Date.now() / 1000), changed = now - 86400 - 7213;
    const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat, document: { documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#123456" }), now, changed,
        DashUI: { esc: s => String(s == null ? "" : s), reducedMotion: () => true, message: async () => ({}), poll: () => ({ stop() {} }), deg,
                  chartRender: (cv, c) => { cfg = c; return { destroy() {} }; } } };
    ctx.window = ctx; vm.createContext(ctx);
    vm.runInContext(`class IndigoAPI {
        async getDevices() { return [{ id: 7, name: "Hall", states: {} }]; }
        async getHistoryStates() { return { states: ["setpointheat"], types: {} }; }
        async getHistory(id, st, h, x, offset) { const t = offset ? changed : now - 3000;
            return { now: offset ? now - offset * 3600 : now, hours: h, held: true, offsetHours: offset, points: [{ t, avg: 18, min: 18, max: 18, last: 18, lastT: t }] }; }
    }`, ctx);
    vm.runInContext(read("timeline-views.js"), ctx);
    await ctx.TimelineViews.chart(el, () => {}).open(7, "setpointheat");
    await new Promise(r => setTimeout(r, 20));
    listeners[".c-cmp click"]();
    await new Promise(r => setTimeout(r, 20));
    check("the change from the day before stands at its own time today",
          cfg.data.datasets[0].data.some(q => q.x === (changed + 86400) * 1000));
}

// ── Day: a page left open, and the battery figure (21-12 review) ────────────
// The page's own script, whole, over a made-up day and a clock we set.
async function dayPage(payload, house) {
    const els = {}, seen = { polls: [], live: [], asked: [], on: {} };
    const track = { getBoundingClientRect: () => ({ left: 0, width: 1440 }) };
    const el = id => els[id] || (els[id] = {
        id, innerHTML: "", textContent: "", style: {}, dataset: {}, hidden: false, disabled: false,
        setAttribute() {}, addEventListener(t, f) { seen.on[id + " " + t] = f; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, width: 1440 }),
        querySelector: s => (id === "tllanes" ? (s === ".lane" ? {} : track) : null),
    });
    const ctx = {
        console, Date, Promise, Math, JSON, String, Number, Object, parseInt, URL, URLSearchParams,
        document: { getElementById: el, querySelector: s => s === ".tl-tab-ink" || /aria-selected/.test(s) ? null : el(s), querySelectorAll: () => [], documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "" }),
        location: { search: "", href: "https://example.invalid/timeline.html" }, history: { replaceState() {} },
        requestAnimationFrame: fn => fn(), addEventListener() {},
        INDIGO_CONFIG: { apiKey: "made-up" },
        DashNav: { live: (id, read) => { seen.live.push(read); } },
        DashUI: {
            esc: s => String(s == null ? "" : s), serverNow: () => house,
            poll: (fn, ms, o) => { seen.polls.push({ fn, ms, o }); },
            message: async (name, body) => { seen.asked.push(body.date); return await payload(body.date); },
        },
    };
    ctx.window = ctx; vm.createContext(ctx);
    const script = tl.slice(tl.indexOf("<script>\nconst I = ") + 9);
    vm.runInContext(script.slice(0, script.indexOf("</script>")), ctx);
    await new Promise(r => setTimeout(r, 10));
    const run = code => vm.runInContext(code, ctx);
    return { els, seen, run, el,
             chips: () => el("now-chips").innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
             async refresh() { for (const p of seen.polls) await p.fn(); await new Promise(r => setTimeout(r, 10)); } };
}
const today = "2026-12-21";
const lamp = spans => ({ key: "lights", label: "Lights", colour: "#000", devices: [{ id: 1, name: "Hall Lamp", spans }] });
const made = (date, builtMin, spans, points) => ({ ok: true, date, builtMin, builtAt: Math.floor(Date.now() / 1000),
    lanes: [lamp(spans)], energy: points ? { points } : null });

console.log("\nDay: nothing is claimed past what was read");
{
    const house = { ymd: today, min: 1000 };
    let reply = made(today, 1000, [[960, 1440]]), fail = false, down = null;
    const p = await dayPage(date => { if (fail) throw new Error("down"); if (down) down(); return date === today ? reply : made(date, 30, []); }, house);
    check("at the end of a fresh day it says now", /· now$/.test(p.el("now-sub").textContent), p.el("now-sub").textContent);
    house.min = 1377;                                  // left open until 22:57
    p.run("setPlayhead(1377)");
    check("the slider stops where the day was read to", p.el("now-time").textContent === "4:40pm", p.el("now-time").textContent);
    check("and says when that was, not now", /· as at 4:40pm$/.test(p.el("now-sub").textContent), p.el("now-sub").textContent);
    p.run("render()");
    const bar = /left:([\d.]+)%;width:([\d.]+)%/.exec(p.el("tl-body").innerHTML);
    check("a bar ends where the day was read to", bar && Math.abs(+bar[1] + +bar[2] - 1000 / 1440 * 100) < 0.001, String(bar && bar[0]));
    check("it is read again every five minutes, not at once", p.seen.polls.length === 1 && p.seen.polls[0].ms === 300000
        && p.seen.polls[0].o && p.seen.polls[0].o.immediate === false);

    fail = true; await p.refresh();
    check("a failed refresh keeps the day and says so",
          p.seen.live.at(-1).stale === true && p.seen.live.at(-1).at === reply.builtAt * 1000 && /seg/.test(p.el("tl-body").innerHTML), JSON.stringify(p.seen.live.at(-1)));
    fail = false; reply = made(today, 1377, [[960, 1100]]); await p.refresh();
    check("a playhead at the end follows the new reading", p.el("now-time").textContent === "10:57pm" && p.seen.live.at(-1).stale === false && /· now$/.test(p.el("now-sub").textContent),
          p.el("now-time").textContent);
    check("and the lamp that went off is no longer counted", !/Hall Lamp/.test(p.chips()), p.chips());

    p.run("setPlayhead(1000)"); reply = made(today, 1382, [[960, 1100]]); house.min = 1382; await p.refresh();
    check("a playhead put somewhere is left there", p.el("now-time").textContent === "4:40pm", p.el("now-time").textContent);
    p.run("scrubbing = true"); reply = made(today, 1387, []); const before = p.el("tl-body").innerHTML; await p.refresh();
    check("nothing is redrawn under a finger", p.el("tl-body").innerHTML === before);
    p.run("scrubbing = false");
    down = () => p.run("scrubbing = true"); await p.refresh();
    check("nor under one put down while the day was being read", p.el("tl-body").innerHTML === before);
    down = null; p.run("scrubbing = false");

    // past midnight, not following: the same date, read to its end, then left
    house.ymd = "2026-12-22"; house.min = 5; reply = made(today, 1440, [[960, 1100]]); await p.refresh();
    check("after midnight a scrubbed page keeps its date", p.seen.asked.at(-1) === today, p.seen.asked.at(-1));
    const n = p.seen.asked.length; await p.refresh();
    check("and a finished day is not asked for again", p.seen.asked.length === n);
}

console.log("\nDay: after a refresh that fails the card stops saying now");
{
    const house = { ymd: today, min: 1000 };
    let fail = false;
    const p = await dayPage(date => { if (fail) throw new Error("down"); return made(date, 1000, [[960, 1440]]); }, house);
    fail = true; house.min = 1240;                      // 20:40, read at 16:40
    await p.refresh();
    check("the card says when the day was read", p.el("now-time").textContent === "4:40pm" && /· as at 4:40pm$/.test(p.el("now-sub").textContent),
          p.el("now-sub").textContent);
    house.ymd = "2026-12-22"; house.min = 5;
    await p.refresh();
    check("after midnight too", /21 Dec · as at 4:40pm$/.test(p.el("now-sub").textContent), p.el("now-sub").textContent);
    check("and the day is no longer called Today", p.el("dlab").textContent === "Yesterday" && p.el("dsub").textContent === "Monday 21 December",
          p.el("dlab").textContent);
}
{
    const house = { ymd: today, min: 1000 };
    let next = null;
    const p = await dayPage(date => { const f = next; next = null; return f ? f() : made(date, date === today ? 1000 : 1440, [[960, 1440]]); }, house);
    const before = p.el("tl-body").innerHTML;
    house.min = 1240; p.el("tl-body").innerHTML = "under a finger";
    next = () => { p.run("scrubbing = true"); throw new Error("down"); };
    await p.refresh();
    check("a failed refresh redraws nothing under a finger", p.el("tl-body").innerHTML === "under a finger" && before !== "");
    p.run("scrubbing = false");
    let drop = null;
    next = () => new Promise((res, rej) => { drop = () => rej(new Error("down")); });
    const slow = p.refresh();
    await new Promise(r => setTimeout(r, 0));
    await p.run("selDate.setDate(selDate.getDate() - 1); load()");
    drop(); await slow;
    check("a failure that arrives after another day was picked says nothing", p.seen.live.at(-1) === null, JSON.stringify(p.seen.live.at(-1)));
}
{
    const house = { ymd: today, min: 1435 };
    const p = await dayPage(date => date === today ? made(today, 1435, [[960, 1440]]) : made(date, 4, []), house);
    house.ymd = "2026-12-22"; house.min = 4; await p.refresh();
    check("after midnight a following page moves to the new day",
          p.seen.asked.at(-1) === "2026-12-22" && p.el("now-time").textContent === "12:04am", p.seen.asked.at(-1) + " " + p.el("now-time").textContent);
    check("and it is headed with the new date, as today", p.el("dlab").textContent === "Today" && p.el("dsub").textContent === "Tuesday 22 December"
          && /22 Dec · now$/.test(p.el("now-sub").textContent), p.el("dlab").textContent + " | " + p.el("now-sub").textContent);
}

console.log("\nDay: a slow refresh, a playhead just short of the end, coming back, a lost finger");
{
    const house = { ymd: today, min: 1000 };
    let hold = null, release = null, builtMin = 1000, builtAgo = 0;
    const p = await dayPage(date => {
        const reply = Object.assign(made(date, date === today ? builtMin : 1440, [[960, 1440]]), { builtAt: Math.floor(Date.now() / 1000) - builtAgo });
        return date === hold ? new Promise(r => { hold = null; release = () => r(reply); }) : reply;
    }, house);

    p.run("setPlayhead(999)"); builtMin = 1005; house.min = 1005; await p.refresh();
    check("a minute short of the end still follows", p.el("now-time").textContent === "4:45pm", p.el("now-time").textContent);

    hold = today;
    const slow = p.refresh();
    await new Promise(r => setTimeout(r, 0));
    await p.run("selDate.setDate(selDate.getDate() - 1); load()");
    release(); await slow;
    check("a slow refresh does not draw over a day picked meanwhile",
          p.el("dlab").textContent === "Yesterday" && p.run("DAY.date") === "2026-12-20", p.el("dlab").textContent + " " + p.run("DAY.date"));

    builtAgo = 400; await p.run("selDate = houseToday(); load()");
    let n = p.seen.asked.length;
    await p.run("mounted.day.show()"); await new Promise(r => setTimeout(r, 10));
    check("coming back to an old Day reads it again", p.seen.asked.length === n + 1, String(p.seen.asked.length - n));

    p.run("scrubbing = true; render()");                // the lane under the finger is replaced
    n = p.seen.asked.length; await p.refresh();
    check("a redraw forgets a finger whose lift can never arrive", p.seen.asked.length === n + 1);
}

console.log("\nDay: each energy reading holds until it changes");
{
    const house = { ymd: today, min: 1000 };
    const p = await dayPage(() => made(today, 1000, [], [{ m: 30, soc: 80, pv: 0 }, { m: 35, soc: null, pv: 10 }]), house);
    const at = m => JSON.parse(p.run(`JSON.stringify(energyAt(${m}))`));
    check("a point with solar and no battery keeps the battery", at(37) && at(37).soc === 80 && at(37).pv === 10, JSON.stringify(at(37)));
    p.run("setPlayhead(37)");
    check("and its pill stays", /80%/.test(p.chips()) && /10 W/.test(p.chips()), p.chips());
    p.run("setPlayhead(10)");
    check("before the first reading there is no pill, not a later one", !/%| W/.test(p.chips()), p.chips());
    check("nothing past what was read", at(1002) === null);
}

console.log("\nDay: after its five minutes the last reading stands, not the average");
{
    const house = { ymd: today, min: 1300 };
    const p = await dayPage(() => made(today, 1300, [], [{ m: 900, soc: 70.4, pv: 900 }, { m: 910, soc: 71.2, socEnd: 71.5, pv: 802, pvEnd: 0 }]), house);
    const at = m => JSON.parse(p.run(`JSON.stringify(energyAt(${m}))`));
    check("inside the five minutes it is their average", at(912).pv === 802 && at(912).soc === 71.2, JSON.stringify(at(912)));
    check("after them, what the meter last said", at(915).pv === 0 && at(915).soc === 71.5, JSON.stringify(at(915)));
    check("a point with nothing else to say holds as it was", at(907).pv === 900 && at(907).soc === 70.4, JSON.stringify(at(907)));
    p.run("setPlayhead(1260)");
    check("no solar at nine in the evening", / 0 W/.test(p.chips()) && !/802/.test(p.chips()), p.chips());
}

done();
