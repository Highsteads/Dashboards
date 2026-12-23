// Filename:    test_page_batch_fixes.mjs
// Description: The page half of the 24-09-2026 bug batch. Where a fix is a
//              function it is run for real, lifted out of the shipped page;
//              where it is wiring (which helper a page calls) the source is
//              read with its comments stripped, so prose describing a rule can
//              never satisfy it.
//                - the Timeline chart paints the NEWEST request, not the last
//                  to arrive;
//                - room tiles show a disabled or errored device as out of
//                  service, not as its frozen state;
//                - the hub's energy diagram goes still when Sigen is not live;
//                - the meter's 24-hour chart survives the next poll;
//                - a crashed plugin reaches the System Health headline;
//                - What's on leaves unreachable plugs out of "using now";
//                - no page forgets the key on the first refusal, and no page
//                  builds a still's address from the old public name.
// Author:      CliveS & Claude Opus 5.5
// Date:        24-09-2026
// Version:     1.0
//
// Run: node tests/test_page_batch_fixes.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { relay, sensor } from "./lib/controls.mjs";
import { houseContext } from "./lib/home.mjs";
import { openPage } from "./lib/page.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const code = f => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// The page's own rounding, taken from the shared script.
const deg = vm.runInNewContext("(" + /function deg\(v, places\) \{[\s\S]*?\n  \}/.exec(fs.readFileSync(
    new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/dashboards-ui.js", import.meta.url), "utf8"))[0] + ")", { isFinite, Math });

function extractFn(s, name) {
    const start = s.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}

console.log("\nTimeline chart: the newest request paints, whatever order replies land in");
{
    const stubs = {}, handlers = {};
    const stub = sel => ({ innerHTML: "", textContent: "", value: "", hidden: false, disabled: false,
        addEventListener: (t, fn) => { handlers[sel + ":" + t] = fn; }, classList: { toggle() {} }, dataset: {} });
    const el = { innerHTML: "", querySelector: sel => (stubs[sel] = stubs[sel] || stub(sel)), querySelectorAll: () => [] };
    const pending = [];
    const ctx = {
        console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
        document: { documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
        DashUI: { esc: s => String(s == null ? "" : s), reducedMotion: () => true, message: async () => ({}), deg,
                  poll: () => ({ stop() {} }), chartRender: () => ({ destroy() {} }) },
        pending,
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`class IndigoAPI {
        async getDevices() { return [{ id: 7, name: "Hall Temp", states: { temperature: 1 } }]; }
        async getHistoryStates(id) { return { states: ["temperature"], types: {} }; }
        getHistory(id, st, h) { return new Promise(res => pending.push({ h, res })); }
    }`, ctx);
    vm.runInContext(read("timeline-views.js"), ctx);
    const view = ctx.TimelineViews.chart(el, () => {});
    const opening = view.open(7, "temperature");
    await new Promise(r => setTimeout(r, 10));
    const tNow = Math.floor(Date.now() / 1000) - 600;                       // inside any range asked for (3.73.13)
    pending.shift().res({ hours: 24, points: [{ t: tNow, avg: 1, min: 1, max: 1 }] });   // the first 24 h draw
    await opening;
    const chip = h => ({ closest: () => ({ dataset: { h: String(h) } }) });
    handlers[".ranges:click"]({ target: chip(720) });                      // slow 30-day ask
    handlers[".ranges:click"]({ target: chip(24) });                       // then back to 24 h
    const slow = pending.find(p => p.h === 720), quick = pending.find(p => p.h === 24);
    quick.res({ hours: 24, points: [{ t: tNow, avg: 24, min: 24, max: 24 }] });
    await new Promise(r => setTimeout(r, 5));
    slow.res({ hours: 720, points: [{ t: tNow, avg: 720, min: 720, max: 720 }] });
    await new Promise(r => setTimeout(r, 5));
    check("the 24 h reply stays on screen after the older 30-day one lands",
          /Latest <b>24\.0<\/b>/.test(stubs[".stats"].innerHTML), stubs[".stats"].innerHTML);
}

console.log("\na room's page: a disabled or errored device is not shown as live");
{
    // The page is run whole (3.110.0): what it says is read off what it draws.
    const off = { enabled: false }, broken = { errorState: "timeout" };
    const p = await openRoom({ lights: [3, 4, 5], sensors: [6, 7], appliances: [{ label: "Washer", monitorId: 8 }] }, [
        relay(3, "Hall Lamp", true, {}, off), relay(4, "Hall Desk Lamp", true), relay(5, "Hall Shelf Lamp", true, {}, broken),
        sensor(6, "Hall Sensor", null, { temperature: "19.5", humidity: "50" }, { supportsOnState: false, ...off }),
        sensor(7, "Hall Loft Sensor", null, { temperature: "18.5" }, { supportsOnState: false, ...broken }),
        relay(8, "Hall Washer Plug", true, { powerWatts: "450" }, off)]);
    const row = id => p.one(`[data-dsh-act-key="device:${id}"]`), washer = p.one("#g-appliances .d-row").words;
    check("a light that is switched off in Indigo is not on the page", !p.has('[data-dsh-act-key="device:3"]') && !p.has('[data-dsh-act-key="device:6"]'));
    check("one in error does not read On", !row(5).classList.contains("d-on") && row(5).querySelector(".d-state").words === "The device reports an error", row(5).words);
    check("and has no switch to press", !row(5).querySelector(".d-sw"));
    check("a live light still reads On with a working switch", row(4).classList.contains("d-on") && row(4).querySelector(".d-sw").getAttribute("aria-checked") === "true" && !row(4).querySelector(".d-sw").disabled);
    check("a sensor in error shows no old temperature", !/18\.5/.test(p.text("#content")) && /error/.test(row(7).words), row(7).words);
    check("nor does a disabled one, anywhere on the page", !/19\.5/.test(p.text("#content")));
    check("a disabled plug does not read On or its watts", !/\bOn\b|Running/.test(washer) && !/450/.test(washer) && /Disabled in Indigo/.test(washer), washer);
}

console.log("\nhub energy diagram: still when Sigen is not live");
{
    const now = Date.UTC(2026, 8, 24, 11, 0, 0);         // noon at the house, wherever this runs
    const at = houseContext(now), ctx = { F: (dev, asked, nowMs) => { at.ctx.__d = dev; return at.run(`HomeView.energyFreshness(__d, ${asked}, ${nowMs})`); } };
    const recent = "2026-09-24 11:59:50";
    checkEq("live", ctx.F({ enabled: true, errorState: "", lastChanged: recent }, now - 5000, now), "");
    check("disabled", /disabled/.test(ctx.F({ enabled: false, lastChanged: recent }, now, now)));
    check("in error", /error/.test(ctx.F({ enabled: true, errorState: "comm", lastChanged: recent }, now, now)));
    checkEq("SEM not answering for over two minutes", ctx.F({ enabled: true, lastChanged: recent }, now - 180000, now), "SigenEnergyManager is not answering");
    // Its figures come through this plugin: when that has stopped, it is named.
    at.ctx.window.DashGate = { reason: () => "stopped" };
    checkEq("the Dashboards plugin stopped, and the other is not blamed", ctx.F({ enabled: true, lastChanged: recent }, now - 180000, now), "the Dashboards plugin is not answering");
    at.ctx.window.DashGate = { reason: () => "" };
    check("readings unchanged for twenty minutes", /stopped/.test(ctx.F({ enabled: true, lastChanged: "2026-09-24 11:40:00" }, 0, now)));
    // Home's energy diagram went with the card (3.109.0); what is left says in
    // words that its readings are not live.
    const h = houseContext(now);
    h.ctx.__dev = { enabled: false, lastChanged: recent, states: {} };
    const stale = h.run("HomeView.battery(null, null, Date.now(), { device: __dev })");
    check("Home's battery card says it is not live", stale.stale && /^Not live: .*disabled/.test(stale.line), stale.line);
}

console.log("\nmeter: the 24-hour chart survives the next poll");
{
    const src = read("meter.html");
    const els = {};
    const box = {
        console, JSON, Promise, String,
        DEV_ID: 5,
        document: { getElementById: id => els[id] || null },
        esc: s => String(s),
        sparkline: res => `<svg data-n="${res.points.length}"></svg>`,
        heardFrom: () => ({ heard: true, silent: [[1, 2]], opens: true }),
        post: async () => ({ points: [1, 2, 3] }),
    };
    vm.createContext(box);
    const histDecl = src.match(/const _hist = \{[^}]*\};/);
    check("the drawn chart is kept in one place", !!histDecl);
    vm.runInContext((histDecl ? histDecl[0] : "") + "\n" + extractFn(src, "renderHistory") + "\n" + extractFn(src, "drawHistory")
        + "\nglobalThis.__M = { renderHistory, drawHistory };", box);
    els["hist-watts"] = { innerHTML: "" }; els["hist-volts"] = { innerHTML: "" }; els["hist-note"] = { textContent: "" };
    await box.__M.drawHistory({ meter: { sources: { watts: "power", volts: "voltage" } } });
    const again = box.__M.renderHistory(5, {});
    check("a later paint still carries the chart", /<svg data-n="3"><\/svg>/.test(again));
    check("and the pill no longer says loading", !/loading/.test(again) && /from the house's records/.test(again));
    check("and the note still says what a gap in it means", /recorded\.<span id="hist-more"> A gap means/.test(again));
}

console.log("\nSystem Health: a crashed plugin reaches the headline");
{
    const c = code("system-health.html");
    check("crashed plugins are pushed to the issues as bad", /if \(crashed\)\s*issues\.push\(\["bad"/.test(c));
}

console.log("\nWhat's on: an unreachable plug is not in 'using now'");
{
    // The page draws what whatson-view.js works out (3.110.0), so it is asked, not read.
    const plug = (id, w, up) => ({ id, name: "Plug " + id, class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, states: { powerWatts: w, deviceOnline: up }, lastChanged: "2026-12-22 11:30:00" });
    const p = await openPage("active.html");
    await p.readings([plug(1, 40, true), plug(2, 500, false)]);
    checkEq("the total sums reachable devices only", p.text("#g-using header .d-dim"), "40 W on the one that measures it");
    const gone = p.text('#g-silent [data-dsh-act-key="device:2"]');
    check("and the watts it had are not shown as if they were now", /since 11:30am/.test(gone) && !/500 W/.test(p.text("main")), gone);
}

console.log("\nwiring: one auth counter, one stills location, one stale rule");
{
    for (const page of ["room.html", "heating.html", "ecowitt.html", "wifi.html", "wifi-ap.html", "active.html"]) {
        const c = code(page);
        check(`${page} no longer forgets the key on the first refusal`,
              !/onAuthFailure\(\(\)\s*=>/.test(c) && /DashUI\.authStrikes\(\)/.test(c) && /auth\.ok\(\)/.test(c));
    }
    const hub = code("index.html") + "\n" + code("home-view.js");
    check("the hub's counter is the shared one", /DashUI\.authStrikes\(/.test(hub) && !/_authFails/.test(hub));
    for (const page of ["index.html", "cameras.html", "room.html"]) {
        const c = code(page);
        check(`${page} asks cameraStills where the pictures are`, /DashUI\.cameraStills\(\)/.test(c));
        check(`${page} never builds the old public name`,
              !/cfg\.(image|thumb)Pattern/.test(c) && !/"cam-\{host\}/.test(c) && !/`cam-\$\{/.test(c));
    }
    const room = code("room.html");
    check("room stills follow the link, use thumbnails, and pause on the reflector",
          /DashUI\.stillPollMs\(link\)/.test(room) && /thumbPattern/.test(room) && /DashUI\.idleGuard\(/.test(room));
    check("the hub uses the same poll rule", /DashUI\.stillPollMs\(link\)/.test(hub));
    check("the hub reads camera health through the tracker", /_camTracker\.feed\(/.test(hub) && /camService/.test(hub));
    check("so does the Cameras page", /_camTracker\.feed\(/.test(code("cameras.html")) && /camera service down/.test(code("cameras.html")));
    check("the hub weather card uses the shared units", /DashUI\.wx/.test(hub) && !/windUnit === "m\/s"/.test(hub)
          && !/rainRateMm/.test(hub) && !/toFixed\(0\) \+ " hPa"|\} hPa\$\{/.test(hub));
    check("Ecowitt uses the same rules, not a copy", /DashUI\.wx\.windMph/.test(code("ecowitt.html")) && !/WIND_TO_MPH/.test(code("ecowitt.html")));
    check("both WiFi pages use the one stale rule",
          /DashUI\.unifiStale\(/.test(code("wifi.html")) && /DashUI\.unifiStale\(/.test(code("wifi-ap.html")));
}

done();
