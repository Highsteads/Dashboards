// Filename:    test_look_history.mjs
// Description: The History page in the new look (22-12-2026), all four views.
//              One check for each fault mended in that round that a machine
//              can see: the shared view switcher, the time said once and by
//              the frame, 24-hour clocks and codes shown to a person, a past
//              day that opened on nothing (F-160), counts that did not say of
//              what (F-166), sensors said to agree when they had not (F-167),
//              the logger's text copies offered as readings (F-145), a chart
//              no screen reader could read (F-206), the day slider without a
//              keyboard, and marks too faint to see. Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_look_history.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const page = read("timeline.html"), views = read("timeline-views.js");
const css = page.slice(page.indexOf("<style>"), page.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const head = page.slice(page.indexOf('<header class="topbar"'), page.indexOf("</header>"));
const rule = sel => css.split("}").filter(r => r.split("{")[0].split(",").map(s => s.trim()).includes(sel)).map(r => r.split("{")[1]).join(";");
const plain = html => String(html).replace(/<[^>]*>/g, " ").replace(/&middot;/g, "·").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const settle = () => new Promise(r => setTimeout(r, 5));
const today = "2026-12-22", DAY0 = Date.UTC(2026, 11, 22) / 1000;

// ── one stub world, for the page's own script and for each view ─────────────
function stubs() {
    const all = {};
    const make = name => all[name] || (all[name] = {
        name, innerHTML: "", textContent: "", value: "", hidden: false, disabled: false, style: {}, dataset: {}, attr: {}, on: {},
        setAttribute(k, v) { this.attr[k] = String(v); }, addEventListener(t, f) { this.on[t] = f; }, setPointerCapture() {},
        getBoundingClientRect: () => ({ left: 0, width: 1440 }), classList: { toggle() {} }, focus() {}, contains: () => false,
        querySelector: s => (s === ".lane" ? {} : s === ".lane-track" || s === ".lane .lane-track" ? { getBoundingClientRect: () => ({ left: 0, width: 1440 }) } : null),
    });
    return { all, make };
}
const ui = (over = {}) => Object.assign({
    esc: s => String(s == null ? "" : s).replace(/</g, "&lt;"), deg: v => Number(v).toFixed(1), reducedMotion: () => true,
    // `last` runs one round and keeps what it answered; `polls` counts the ones still going.
    poll: (fn, ms, o) => { ui.last = async () => (ui.got = await fn()); ui.polls = (ui.polls || 0) + 1; if (!ui.quiet && !(o && o.immediate === false)) ui.last(); return { stop() { ui.polls--; } }; }, message: async () => ({}),
    ago: () => "2m ago", serverTime: s => Date.parse(String(s).replace(" ", "T") + "Z"),
}, over);

const names = n => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: "Lamp " + (i + 1) + " Light", spans: [[960, 1440]] }));
const made = (date, builtMin, over = {}) => Object.assign({ ok: true, date, builtMin, builtAt: DAY0 + builtMin * 60,
    lanes: [{ key: "heating", label: "Heating", devices: [] }, { key: "lights", label: "Lights", devices: names(6) }],
    energy: { points: [{ m: 10, soc: 40, pv: 0 }] } }, over);

async function dayPage(answer, over = {}) {
    const { all, make } = stubs(), live = [];
    ui.quiet = true;
    const ctx = {
        console, Date, Promise, Math, JSON, String, Number, Object, parseInt, URL, URLSearchParams,
        document: { getElementById: make, querySelector: make, querySelectorAll: () => [], documentElement: {}, activeElement: null },
        location: { search: "", href: "https://example.invalid/timeline.html" }, history: { replaceState() {} },
        addEventListener() {}, INDIGO_CONFIG: { apiKey: "made-up" }, DashNav: { live: (id, r) => live.push(r) },
        DashIcons: { svg: n => `<svg ${n}>` },
        DashUI: ui({ serverNow: () => over.house || { ymd: today, min: 1127 }, message: async (n, b) => answer(b.date) }),
    };
    ctx.window = ctx; Object.assign(ctx, over.ctx || {});
    vm.createContext(ctx);
    vm.runInContext(views, ctx);
    const script = page.slice(page.indexOf("<script>\nconst I = ") + 9);
    vm.runInContext(script.slice(0, script.indexOf("</script>")), ctx);
    await settle();
    return { all, live, run: c => vm.runInContext(c, ctx), refresh: async () => { await ui.last(); await settle(); },
             said: id => plain(all[id].innerHTML || all[id].textContent) };
}
function view(kind, message, over = {}) {
    const { all, make } = stubs(), told = [];
    ui.quiet = false;
    const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, Array, isFinite, parseFloat,
                  document: { documentElement: {}, activeElement: null, getElementById: make },
                  getComputedStyle: () => ({ getPropertyValue: k => ({ "--accent": "#111111", "--c-3": "#333333", "--c-4": "#444444" }[k] || "") }),
                  DashIcons: { svg: n => `<svg ${n}>` }, DashUI: ui(Object.assign({ message }, over)) };
    ctx.window = ctx; Object.assign(ctx, over.ctx || {}); vm.createContext(ctx);
    vm.runInContext(over.api || "class IndigoAPI {}", ctx);
    vm.runInContext(views, ctx);
    const el = { innerHTML: "", querySelector: s => make(s), querySelectorAll: () => [] };
    const v = ctx.TimelineViews[kind](el, (words, r, failed) => told.push([words, r && r.builtAt, !!failed]));
    return { v, el, all, told, run: c => vm.runInContext(c, ctx), T: ctx.TimelineViews, said: s => plain(all[s].innerHTML || all[s].textContent) };
}

console.log("\nthe top of the page");
check("the views are the shared switcher", /class="tl-tabs d-choice" role="group" aria-label="[^"]+"/.test(head));
checkEq("four of them, each a button that says whether it is the one shown",
        [...head.matchAll(/<button type="button" class="tl-tab" data-view="(\w+)" aria-pressed="(\w+)">(\w+)</g)].map(m => m[3]), ["Day", "Nights", "Chart", "Diary"]);
check("no second kind of switcher is left", !/tl-tab-ink|role="tab|aria-selected/.test(page));
check("the title is not said again, nor a time of the page's own", !/Scrub to replay|Building|Updated/.test(page + views.replace(/\/\*[\s\S]*?\*\//g, "")));
check("on a phone the views have a row of their own, its height held for the time", /#tl-head\{grid-template-areas:"back back" "title title" "own own"\}/.test(css)
      && /#tl-head \.topbar-status\{min-height:18px\}/.test(css));
for (const c of ["\u2039", "\u203a", "\u25be", "\u2190", "\u2192", "&larr;", "&rarr;", "&lsaquo;", "&rsaquo;", "&times;", "\u00d7"])
    check("no " + c + " drawn as an icon", !(page + views).includes(">" + c));

console.log("\nDay");
{
    const p = await dayPage(date => made(date, date === today ? 1127 : 1440));
    checkEq("a time as a person says it", [0, 720, 1007, 960, 1440].map(m => p.run(`hm(${m})`)), ["midnight", "noon", "4:47pm", "4pm", "midnight"]);
    checkEq("the frame is told when the day was read", p.live.at(-1), { at: (DAY0 + 1127 * 60) * 1000, stale: false, why: "" });
    check("and the page says nothing beside it", p.all.status.textContent === "");
    check("today is named, its date under it", p.said("dlab") === "Today" && p.said("dsub") === "Tuesday 22 December" && p.all.today.hidden === true);
    check("the rest of a long list is counted in words", / and 2 more/.test(p.said("now-chips")), p.said("now-chips"));
    check("a lane says of what its number is (F-166)", /6 used today/.test(p.said("tl-body")) && !/active/.test(p.said("tl-body")), p.said("tl-body"));
    check("and an empty one says so", /None today/.test(p.said("tl-body")));
    check("no text is wrapped in a lane's colour", !/color-mix|\$\{laneColour\(lane\)\}[^"]*color/.test(page));

    // the slider, from the keyboard
    const scrub = p.all.scrub, key = k => scrub.on.keydown({ key: k, preventDefault() {} });
    checkEq("the slider says the time", [scrub.attr["aria-valuetext"], scrub.attr["aria-valuemax"]], ["6:47pm", "1127"]);
    key("ArrowLeft"); checkEq("an arrow is five minutes", scrub.attr["aria-valuetext"], "6:42pm");
    key("PageDown"); checkEq("a page is an hour", scrub.attr["aria-valuetext"], "5:42pm");
    key("End"); checkEq("and it stops at what was read", scrub.attr["aria-valuetext"], "6:47pm");
    check("it is a slider with a name, and in the tab order", /id="scrub" role="slider" tabindex="0" aria-label="[^"]+"/.test(page));

    p.run("document.getElementById('prev').on.click()"); await settle();
    check("yesterday is named, with a way back to today", p.said("dlab") === "Yesterday" && p.all.today.hidden === false);
    checkEq("a past day opens on its last minute, not on nothing (F-160)", [p.said("now-time"), /Lights 6/.test(p.said("now-chips"))], ["11:59pm", true]);
    check("its counts do not say today", /6 used /.test(p.said("tl-body")) && !/today/.test(p.said("tl-body")));
    checkEq("a finished day is not live, and not out of date", p.live.at(-1), null);
    p.run("document.getElementById('prev').on.click()"); await settle();
    check("any other day by its date, once", p.said("dlab") === "Sunday 20 December" && p.said("dsub") === "");
}
{
    let down = "", gate = { reason: () => "" };
    const p = await dayPage(date => { if (down) throw new Error(down); return made(date, 1127); }, { ctx: { DashGate: gate } });
    down = "HTTP 503"; await p.refresh();
    checkEq("a refresh that fails tells the frame, and keeps the day", [p.live.at(-1).stale, p.live.at(-1).why, /Lights/.test(p.said("tl-body"))], [true, "", true]);
    gate.reason = () => "unreachable"; await p.refresh();
    checkEq("and why, when the house cannot be reached", p.live.at(-1).why, "unreachable");
    down = ""; await p.refresh();
    check("the next good one is live again", p.live.at(-1).stale === false);
}
for (const [err, says] of [["HTTP 503", "the Dashboards plugin could not answer"], ["no answer from the plugin (timed out)", "the Dashboards plugin did not answer in time"],
                           ["network error: Failed to fetch", "there is no answer from the house"], ["the SQL Logger is off.", "the SQL Logger is off"]]) {
    const p = await dayPage(() => { throw new Error(err); });
    check(`"${err}" is said in words`, p.said("tl-body") === `Couldn't load the day: ${says}.`, p.said("tl-body"));
    check("with no empty card above it, and it is asked for again next time", p.all["now-card"].hidden === true && p.run("dayLoaded") === false);
}

console.log("\nNights");
const night = (over = {}) => Object.assign({ live: false, stats: { a: { hasData: true, occMin: 60, occPct: 8, transitions: 1, longestHold: 40 }, b: { hasData: true, occMin: 60, occPct: 8, transitions: 3, longestHold: 40 } },
    tracks: { a: [[10, 70]], b: [[10, 70]] }, both: { green: [[10, 70]], amber: [] }, activity: { bucketMin: 5, max: 2, points: [{ t: 10, c: 1 }] },
    summary: { firstSeenMin: 10, lastClearMin: 70, occMin: 60, occPct: 8, bothPresent: true, disagreeMin: 0, reportingCount: 2, sensorCount: 2 } }, over);
const nights = (dates, labels, over = {}) => ({ ok: true, dates, labels, ageSeconds: 5, generatedLocal: "2026-12-22 18:00:00",
    rooms: { snug: { title: "Snug", window: { start: "18:00", end: "23:00", startMinOfDay: 1080, spanMin: 300 }, sensorOrder: ["a", "b"],
                     sensorLabels: { a: "Shelf", b: "Door" }, sensorStatus: {}, byDate: Object.fromEntries(dates.map(d => [d, night(over)])) } } });
{
    const data = nights(["2026-12-21", "2026-12-20"], { "2026-12-21": "Last night", "2026-12-20": "Sun 20 Dec" });
    let fail = false;
    const n = view("nights", async () => { if (fail) throw new Error("HTTP 500"); return data; });
    n.v.show(); await settle();
    const rooms = n.said(".n-rooms");
    check("the hours watched, in words", /Snug 6pm to 11pm/.test(rooms), rooms);
    check("the marks are in words, every other one kept off a phone only when they are long", />6pm<.*>7pm<.*>11pm</.test(n.all[".n-rooms"].innerHTML)
          && (n.all[".n-rooms"].innerHTML.match(/class="x"/g) || []).length === 1);
    check("one change, not 1 changes", /Shelf · 1h \(8%\) · 1 change ·/.test(rooms) && /Door · 1h \(8%\) · 3 changes/.test(rooms), rooms);
    check("it does not claim the sensors agreed, only what the script looks for (F-167)", /Neither sensor dropped out for two minutes or more\./.test(rooms) && !/sensors agreed/.test(rooms));
    check("a night is a button that says whether it is shown", /<button type="button" class="srow" aria-pressed="true" data-date="2026-12-21">/.test(n.all[".n-rooms"].innerHTML));
    check("the name of the night, its date under it", n.said(".n-dlabel") === "Last night" && n.said(".n-dsub") === "Monday 21 December" && n.all[".n-dlabel"].hidden === false);
    n.all[".n-prev"].on.click();
    check("a night with only a date is not named twice (F-172)", n.all[".n-dlabel"].hidden === true && n.said(".n-dsub") === "Sunday 20 December");
    check("the frame is told when the file was written", Math.abs(n.told.at(-1)[1] - (Date.now() / 1000 - 5)) < 2 && n.told.at(-1)[0] === "");
    fail = true; await ui.last(); await settle();
    check("a refresh that fails keeps the nights and says they are old", n.told.at(-1)[2] === true && /Snug/.test(n.said(".n-rooms")));
    check("and is asked again in half a minute", ui.got === false);
}
{
    const drop = { startMin: 12, endMin: 30, mins: 18, dropped: "Shelf", held: "Door" };
    const one = view("nights", async () => nights(["2026-12-21"], {}, { dropouts: [drop] }));
    one.v.show(); await settle();
    check("a dropout names both sensors and the times", /Shelf dropped out from 6:12pm to 6:30pm \(18m\) while Door still saw somebody\./.test(one.said(".n-rooms")), one.said(".n-rooms"));
    check("and nothing then says that neither did", !/Neither sensor/.test(one.said(".n-rooms")) && !/Only the three/.test(one.said(".n-rooms")));
    const three = view("nights", async () => nights(["2026-12-21"], {}, { dropouts: [drop, drop, drop] }));
    three.v.show(); await settle();
    check("three listed may not be all there were", /Only the three longest dropouts of a night are listed\./.test(three.said(".n-rooms")));
}
{
    const none = view("nights", async () => ({ ok: false, error: "presence data not built yet" })); none.v.show(); await settle();
    check("before the first run it says what to do", /no nights to show yet: the Presence_Watch\.py script has not run/.test(none.said(".n-empty")));
    check("which is an answer, so there is no hurry to ask again", ui.got === true);
    const bad = view("nights", async () => { throw new Error("HTTP 500"); }); bad.v.show(); await settle();
    check("a failure is said in words", bad.said(".n-empty") === "The nights could not be read: the Dashboards plugin could not answer." && bad.all[".n-wait"].hidden, bad.said(".n-empty"));
    check("and that one is", ui.got === false);
}
check("movement is drawn at full strength, and not in the colour of somebody seen", /background:var\(--c-rest\)/.test(rule("#view-nights .abar")) && !/opacity/.test(rule("#view-nights .abar")));
check("a figure too long for its place breaks at the dot, not before its last word", /text-wrap:balance/.test(rule("#view-nights .v")));
check("the day's lanes stand on the lighter track", /background:var\(--inset\)/.test(rule(".lane-track")));

console.log("\nChart");
const api = body => `var FAIL = null, GONE = 0; class IndigoAPI {
    async getDevices() { return [{ id: 7, name: "Hall", states: { hallPower: 1, room_temp: 2 } }, { id: 8, name: "Loft", states: {} }]; }
    async getHistoryStates(id) { if (id === 8 && GONE) { const e = new Error("Network error: down"); e.status = 0; throw e; } ${body || 'return { states: ["power", "power_ui", "room_temp", "odd_ui"], types: {} };'} }
    async getHistory(id, st, h) { if (FAIL) throw new Error(FAIL); const now = Math.floor(Date.now() / 1000);
        return { now, hours: h, points: [{ t: now - 7200, avg: 17, min: 16, max: 18 }] }; } }`;
{
    let cfg = null;
    const c = view("chart", async () => ({}), { api: api(), chartRender: (cv, x) => { cfg = x; return { destroy() {} }; } });
    await c.v.open(7, ""); await settle();
    const options = c.all["#c-state"].innerHTML;
    check("the logger's text copy of a reading is not offered (F-145)", !/value="power_ui"/.test(options) && /value="odd_ui"/.test(options), options);
    check("nor are underscores", />room temp</.test(options) && />odd ui</.test(options));
    checkEq("one a link asks for still is", c.T._t.offered(["power", "power_ui"], "power_ui"), ["power", "power_ui"]);
    checkEq("the chart has a name for a screen reader (F-206)", c.all.canvas.ariaLabel.startsWith("Hall, the last 24 hours."), true);
    check("nothing is said in the line under the title", c.told.length === 0);
    const t = cfg.options.scales.x.ticks.callback(new Date(2026, 11, 22, 18, 0).getTime());
    checkEq("the hours along the foot are in words", t, "6pm");
    check("and stand apart", cfg.options.scales.x.ticks.autoSkipPadding >= 8);

    c.all[".c-cmp"].on.click(); await settle();
    check("a pressed button says so to a screen reader too", c.all[".c-cmp"].attr["aria-pressed"] === "true");
    check("the day before keeps its colour, and enough of it to see", cfg.data.datasets[1].borderColor === "#111111dd" && cfg.data.datasets[1].borderDash.length === 2, cfg.data.datasets[1].borderColor);
}
{
    const c = view("chart", async () => ({}), { api: api() + "\nFAIL = 'HTTP 500';" });
    await c.v.open(7, "power"); await settle();
    check("a history that fails is said in words", c.said(".c-empty") === "The history could not be read: the Dashboards plugin could not answer.", c.said(".c-empty"));
    check("where the chart would be, not under an empty one", c.all[".chart-wrap"].hidden === true && c.all[".c-empty"].hidden === false);
    const gone = view("chart", async () => ({}), { api: api() + "\nGONE = 1;" });
    await gone.v.open(8, ""); await settle();
    check("no answer is not taken for nothing recorded", /there is no answer from the house/.test(gone.said(".c-empty")) && !/Nothing recorded/.test(gone.said(".c-empty")), gone.said(".c-empty"));
    const down = view("chart", async () => ({}), { api: api().replace("async getDevices() {", "async getDevices() { if (DOWN) throw new Error('HTTP 500');") + "\nvar DOWN = 1;", chartRender: () => ({ destroy() {} }) });
    const first = down.all[".c-empty"].textContent = "Choose a device above.", before = ui.polls || 0;
    down.v.hide(); down.v.show(); await settle();
    check("no list of devices: it says so, and that it is trying again", down.said(".c-empty") === "The device list could not be read: the Dashboards plugin could not answer. Trying again.", down.said(".c-empty"));
    await down.v.open(7, "power"); await settle();
    checkEq("one thing asks again, however often the page is opened", ui.polls - before, 1);
    down.run("DOWN = 0"); await ui.last(); await settle();
    check("the list comes: the device that was asked for is drawn, and nothing asks any more", ui.polls === before && down.all[".chart-wrap"].hidden === false && down.all["#c-dev"].value === "Hall", down.said(".c-empty"));
    const left = view("chart", async () => ({}), { api: api().replace("async getDevices() {", "async getDevices() { if (DOWN) throw new Error('HTTP 500');") + "\nvar DOWN = 1;" });
    left.v.show(); await settle(); left.v.hide();
    check("nor once the reader has gone to another view", ui.polls === before);
    const said = left.said(".c-empty");
    left.run("DOWN = 0"); left.v.show(); await settle();
    check("back again, and the list comes: nothing says that it could not be read", /could not be read/.test(said) && !/could not be read/.test(left.said(".c-empty")), left.said(".c-empty"));
    const lost = view("chart", async () => ({}), { api: api() });
    await lost.v.open(99, ""); await settle();
    check("a link to a device that has gone says so", /not in the list/.test(lost.said(".c-empty")));
}
{
    // Under the shipped client, and in the plugin's own words: a stand-in can throw what the real one never does.
    const server = f => fs.readFileSync(path.join(PAGES, "..", "..", "..", "Server Plugin", f), "utf8");
    const NO_DB = /"(SQL Logger database not found[^"]*)"/.exec(server("history_db.py"))[1];
    const NEVER = /f"(no history recorded for device )\{dev_id\}"/.exec(server("history_mixin.py"))[1] + 7;
    const list = "IndigoAPI.prototype.getDevices = async () => [{ id: 7, name: 'Hall', states: {} }, { id: 8, name: 'Loft', states: {} }];";
    const refuses = (status, error, only) => view("chart", async () => ({}), { api: read("dashboard.js") + "\n" + list, chartRender: () => ({ destroy() {} }), ctx: {
        INDIGO_CONFIG: { apiKey: "made-up" }, location: { protocol: "http:", hostname: "house.invalid" }, AbortController, setTimeout, clearTimeout,
        fetch: async (url, o) => { const q = JSON.parse(o.body), bad = !only || q.deviceId === only, now = Math.floor(Date.now() / 1000);
            const said = bad ? { ok: false, error } : q.action === "states" ? { ok: true, states: ["power"], types: {} } : { ok: true, now, hours: 24, points: [{ t: now - 7200, avg: 17, min: 16, max: 18 }] };
            return { ok: !bad, status: bad ? status : 200, headers: { get: () => "application/json" }, clone() { return this; }, json: async () => said }; } } });
    for (const [what, status, error, words] of [
        ["a house with no SQL Logger is told what a chart needs", 400, NO_DB, "Charts need Indigo's SQL Logger plugin (it ships with Indigo; enable it from the Plugins menu). Everything else works without it."],
        ["a device with nothing recorded says that", 400, NEVER, "Nothing recorded for that device: the SQL Logger may exclude it."],
        ["a fault is not taken for nothing recorded", 500, "database is locked", "The history could not be read: the Dashboards plugin could not answer."],
        ["nor is a database that is somewhere else and does not answer", 400, "psql was not found", "The history could not be read: the Dashboards plugin could not answer."]]) {
        const c = refuses(status, error);
        await c.v.open(7, ""); await settle();
        checkEq(what, c.said(".c-empty"), words);
    }
    for (const [status, error, words] of [[400, NEVER.replace(7, 8), "Nothing recorded"], [500, "database is locked", "No answer"]]) {
        const c = refuses(status, error, 8);
        await c.v.open(7, ""); await settle();
        c.all[".c-add"].on.click();
        c.all[".c-extras"].on.change({ target: { value: "Loft", classList: { contains: k => k === "c-xdev" }, closest: () => ({ dataset: { i: "0" } }) } });
        await settle();
        check(`a second reading that gets "${error}" says "${words}"`, c.all[".c-extras"].innerHTML.includes(`<option>${words}</option>`), c.all[".c-extras"].innerHTML);
    }
}
checkEq("how far back is the shared switcher too", (views.match(/<button type="button" data-h="\d+" aria-pressed="(true|false)">(\d+ (hours|days))</g) || []).length, 4);
check("a box is 16 px or more on a phone, on its side too, or an iPhone zooms the page (F-184)", /@media \(max-width:699px\),\(pointer:coarse\)\{[^@]*#view-chart :is\(input,select\)\{font-size:var\(--t-title\)\}/.test(css));
check("on the narrowest phone each length of time is as wide as its words", /@media \(max-width:360px\)\{[\s\S]*#view-chart \.ranges button\{flex:auto\}/.test(css));
check("a list is given its height: Safari takes no notice of a least one", /height:36px/.test(rule("#view-chart select")) && /#view-chart select\{height:44px\}/.test(css));

console.log("\nDiary");
{
    const lines = [{ time: "18:51", src: "Application", msg: "Started plugin", cat: "system", count: 1 }, { time: "Mon 14:01", src: "Locks", msg: "Front Lock [Node: 44]: unlocked", cat: "lock", count: 2 },
                   { time: "9:00", src: "Leaks", msg: "Leak under the sink", cat: "safety", count: 3 }];
    let fail = false, said = { diary: lines };
    const d = view("diary", async () => { if (fail) throw new Error("HTTP 500"); return said; });
    const body = d.all[".d-body"];
    d.v.show(); await settle();
    check("times in words, with their day", /^6:51pm .* Mon 2:01pm .* 9am /.test(plain(body.innerHTML)), plain(body.innerHTML));
    check("how often, in words", /Locks, twice/.test(body.innerHTML) && /Leaks, 3 times/.test(body.innerHTML) && !/\u00d7/.test(body.innerHTML));
    check("no node number (F-145), and Indigo by its name", !/Node/.test(body.innerHTML) && />Indigo</.test(body.innerHTML) && !/Application/.test(body.innerHTML));
    checkEq("a drawn picture for each kind", [...body.innerHTML.matchAll(/<svg (\w+)>/g)].map(m => m[1]), ["gear", "lock", "drop"]);
    check("the whole day: no word of how far back", !/Goes back/.test(body.innerHTML));
    said = { diary: lines, diaryFrom: "Tue 21:20" }; await ui.last(); await settle();
    check("else how far back it goes (F-165)", /Leaks, 3 times Goes back to Tue 9:20pm\.$/.test(plain(body.innerHTML)), plain(body.innerHTML));
    said = { diary: [], diaryFrom: "18:51" }; await ui.last(); await settle();
    const since = plain(body.innerHTML);
    said = { diary: [], diaryFrom: "" }; await ui.last(); await settle();
    check("nothing to list says over what time", /^Nothing since 6:51pm\. A lock,/.test(since) && /^Nothing today\. A lock,/.test(plain(body.innerHTML)), since);
    said = { diary: lines }; await ui.last(); await settle();
    fail = true; await ui.last(); await settle();
    check("a refresh that fails keeps the lines and says they are old", /Front Lock/.test(body.innerHTML) && d.told.at(-1)[2] === true);
    const bad = view("diary", async () => { throw new Error("network error: down"); }); bad.v.show(); await settle();
    check("a first one that fails says why", plain(bad.all[".d-body"].innerHTML) === "The diary could not be read: there is no answer from the house.");
}

check("a picture in the list of what is on stands on its name's line, however many lines the names take", /\.now-row \.dsh-icon\{[^}]*position:relative;top:4px/.test(read("timeline.html")) && /\.now-row\{[^}]*align-items:baseline/.test(read("timeline.html")) && !/\.now-row \.dsh-icon\{[^}]*align-self:center/.test(read("timeline.html")));

console.log("\nthe old addresses");
for (const [name, to, words] of [["activity", "timeline.html?view=diary", "History"], ["presence", "timeline.html?view=nights", "History"], ["history", "timeline.html?view=chart", "History"],
                                 ["carbon", "energy.html", "Energy"], ["laundry", "energy.html", "Energy"]]) {
    const old = fs.readFileSync(path.join(PAGES, name + ".html"), "utf8");
    check(`${name}.html goes to ${to}, and says so in the menu's words`, old.includes(`location.replace("${to}"`) && old.includes(`url=${to}">`) && old.includes(`<a href="${to}">${words}</a>.</p>`));
    check(`${name}.html is not a white page in the dark, nor a tiny one on a phone`, /<meta name="color-scheme" content="light dark">/.test(old) && /<meta name="viewport" content="width=device-width/.test(old));
}

done();
