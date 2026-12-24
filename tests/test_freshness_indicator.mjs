// Filename:    test_freshness_indicator.mjs
// Description: Contract test for "these readings have stopped" on the pages
//              that read on their own timer.
//
//              WHY THIS EXISTS
//              Both pages could render once and then stop for ever without
//              saying so. The error handler only speaks when #content is
//              EMPTY, so a dead poll left plausible readings on screen with
//              nothing but a quietly frozen clock to show for it — on
//              08-Sep-2026 neither CliveS nor I could tell from the page
//              whether it was still updating, and the answer took five polls
//              of instrumented measurement to settle. The indicator turns
//              that into something you can see.
//
//              These tests pin the threshold, what the frame is told, the
//              singulars, and the two rules that make it trustworthy: it must be driven by
//              its OWN timer (a poll that has died cannot report that it has
//              died), and only a poll that actually returned data may clear it.
// Author:      CliveS & Claude Opus 5
// Date:        09-09-2026
// Version:     1.0
//
// Run: node tests/test_freshness_indicator.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";
import { NEVER, open as openBattery } from "./lib/battery-house.mjs";
import { openPage } from "./lib/page.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                        "Resources", "static", "pages");

function fnSource(code, name) {
    const start = code.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`could not find function ${name}`);
    let depth = 0;
    for (let j = code.indexOf("{", start); j < code.length; j++) {
        if (code[j] === "{") depth++;
        else if (code[j] === "}") { depth--; if (depth === 0) return code.slice(start, j + 1); }
    }
    throw new Error(`unbalanced braces in ${name}`);
}

const UI = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const strip = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// ── the singulars, in the shared wording (v3.28.0) ──
{
    const ctx = { Math, Date }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(UI, ctx);
    const words = ms => vm.runInContext(`DashUI.ago(${ms}, { words: true })`, ctx);
    check(words(1000) === "1 second", "1 second", words(1000));
    check(words(45000) === "45 seconds", "45 seconds", words(45000));
    check(words(60000) === "60 seconds", "under 90 s stays in seconds", words(60000));
    check(words(120000) === "2 minutes", "2 minutes", words(120000));
    check(words(3540000) === "59 minutes", "59 minutes", words(3540000));
    check(words(3600000) === "1 hour", "1 hour, not 1 hours", words(3600000));
    check(words(7200000) === "2 hours", "2 hours", words(7200000));
}

// ── the two pages that read on a timer of their own (3.109.0) ──
// Each says when its last good reading was to the frame, which shows "Live,
// 10:57pm" or the strip. Driven with a fake clock.
const LIMITS = { "automation.html": 95000, "floorplan.html": 30000 };
for (const [page, limit] of Object.entries(LIMITS)) {
    console.log(`\n${page}`);
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    // Strip comments so a rule can never be satisfied by prose describing it.
    const code = strip(src);
    const named = /const STALE_AFTER_MS = (\d+)/.exec(code);
    check(!!named && Number(named[1]) === limit, `the page names its stale limit (${limit / 1000} s)`);
    let clock = 1_000_000, why = null;
    const told = [];
    const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } };
    const ctx = { Math, Date: FakeDate, document: { getElementById: () => null, querySelector: () => null },
                  DashNav: { live: (key, state) => told.push(state) }, DashGate: { reason: () => why },
                  render() {} };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`const STALE_AFTER_MS = ${limit}; let _lastGood = 0, STALE = false;\n`
        + (code.includes("function freshness(") ? fnSource(code, "freshness") + "\n" : "")
        + fnSource(code, "setTs") + "\n" + fnSource(code, "markFreshness"), ctx);
    vm.runInContext("markFreshness()", ctx);
    check(told.length === 0, "before the first reading nothing is said");
    vm.runInContext("setTs()", ctx);
    const at = clock;
    check(told.at(-1).stale === false && told.at(-1).at === at, "a good reading is said, with its time");
    clock += limit; vm.runInContext("markFreshness()", ctx);
    check(told.at(-1).stale === false, "at the limit it is not yet stale");
    clock += 1; vm.runInContext("markFreshness()", ctx);
    check(told.at(-1).stale === true && told.at(-1).at === at, "past it the page is out of date, naming that reading");
    why = "unreachable"; vm.runInContext("markFreshness()", ctx);
    check(told.at(-1).why === "unreachable", "a house that does not answer is said so");
    vm.runInContext("setTs()", ctx);
    check(told.at(-1).stale === false && told.at(-1).why === "", "a good poll clears it");
    // Its own timer: a poll that has died cannot report that it has died.
    check(/setInterval\(markFreshness,\s*\d+\)/.test(code), "it is driven by its own timer, not by the poll");
    check(code.split("_lastGood = Date.now()").length - 1 === 1, "only setTs resets the clock");
    check(/class="topbar-status" id="freshness"><\/span>/.test(src), "the head has its quiet line for it");
    check(!/every 30s|every minute|every few seconds|not updating for/.test(code), "no wording of its own is left");
}

check(/observeAll\([^\n]*setTs\(\)/.test(strip(fs.readFileSync(path.join(PAGES, "floorplan.html"), "utf8"))),
      "floorplan.html: setTs is called only from a poll that returned data");

// ── Battery plan and Battery health (3.112.0) ──
// Both ask through battery-page.js, which tells the frame through DashUI.liveness.
for (const name of ["plan.html", "battery.html"]) {
    console.log(`\n${name}`);
    const p = await openBattery(name, { now: "2026-12-10 09:48" });
    const told = () => (p.live.filter(l => l[1] && l[1].at).pop() || ["", { at: 0 }])[1];
    check(told().stale === false && p.clock.now() - told().at < 1000, "a good reading is said, with its time", JSON.stringify(told()));
    await p.pass(20000);
    const last = told().at;
    p.h.fails = { live: NEVER };
    await p.pass(110000);
    check(told().stale === false, "under the limit (2 minutes) it is not yet stale");
    p.win.DashGate.reason = () => "unreachable";
    await p.pass(20000);
    check(told().stale === true && told().at >= last && told().why === "unreachable", "past it the page is out of date, naming that reading and why, with no answer to drive it", JSON.stringify(told()));
    check(p.has("[data-dn-live]"), "the head has its quiet line for it");
}

// ── Plugs and a meter's own page (3.113.0) ──
// Both ask the plugin every half minute and say so through DashUI.liveness.
for (const [name, at, d] of [["plugs.html", {}, { ok: true, meters: [{ id: 1, name: "Lamp", watts: 5, on: true }], meteredWatts: 5, reference: null }],
                             ["meter.html", { search: "?id=1" }, { ok: true, identity: { id: 1, name: "Lamp", enabled: true }, meter: { state: "live", watts: 5, sources: { watts: "w" } }, states: [], props: {} }]]) {
    console.log(`\n${name}`);
    let up = true;
    const p = await openPage(name, { ...at, answer: what => (up && /^mainsMeter/.test(what) ? d : up ? 404 : new Error("Failed to fetch")) });
    const told = () => (p.live.filter(l => l[1] && l[1].at).pop() || ["", { at: 0 }])[1];
    await p.pass(100);
    check(told().stale === false && p.clock.now() - told().at < 1000, "a good reading is said, with its time", JSON.stringify(told()));
    await p.pass(60000);
    const last = told().at, title = p.text("#ans-title");
    up = false;
    await p.pass(60000);
    check(told().stale === false, "under the limit (90 s) it is not yet stale");
    p.win.DashGate.reason = () => "unreachable";
    await p.pass(60000);
    check(told().stale === true && told().at >= last && told().why === "unreachable", "past it the page is out of date, naming that reading and why", JSON.stringify(told()));
    check(p.text("#ans-title") === title, "with what was last read left in its place", p.text("#ans-title"));
    up = true;
    p.win.DashGate.reason = () => "";
    await p.pass(60000);
    check(told().stale === false, "a good poll clears it", JSON.stringify(told()));
}

// ── Night check and Every room (3.110.0) ──
// Both ask through doors-page.js, and tell the frame through the shared
// DashUI.liveness, as Home does. Run whole: a reading, then nothing.
for (const [name, at] of [["nightcheck.html", {}], ["menu.html", { search: "?g=rooms" }]]) {
    console.log(`\n${name}${at.search || ""}`);
    const p = await openPage(name, { ...at, answer: what => (what === "rooms.json" ? { sig: "one", rooms: { Hall: { lights: [1] } } } : 404) });
    const told = () => (p.live.filter(l => l[1] && l[1].at).pop() || ["", { at: 0 }])[1];
    const lamp = [{ id: 1, name: "Hall Light", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, states: {} }];
    check(told().at === 0, "before the first reading nothing is said");
    await p.readings(lamp);
    const read = p.clock.now(), title = p.text("#ans-title");
    check(told().at === read && told().stale === false, "a good reading is said, with its time", JSON.stringify(told()));
    await p.pass(29000);
    check(told().stale === false && p.text("#ans-title") === title, "under the limit (30 s) it is not yet stale");
    p.win.DashGate.reason = () => "unreachable";
    await p.pass(6500);
    check(told().stale === true && told().at === read && told().why === "unreachable", "past it the page is out of date, naming that reading and why, with no poll to drive it", JSON.stringify(told()));
    check(p.text("#ans-title") !== title && /^Cannot tell/.test(p.text("#ans-title")), "and what it said is taken back", p.text("#ans-title"));
    p.win.DashGate.reason = () => "";
    await p.readings(lamp);
    check(told().stale === false && told().why === "" && p.text("#ans-title") === title, "a good poll clears both");
    check(p.has("[data-dn-live]"), "the head has its quiet line for it");
}

done();
