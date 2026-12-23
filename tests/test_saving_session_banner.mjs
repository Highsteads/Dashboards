// Filename:    test_saving_session_banner.mjs
// Description: Contract test for the Octopus Saving Session banner on the
//              Energy page.
//
//              WHY THIS EXISTS
//              The obvious source for this banner is octopus_sessions.windows,
//              and it is the wrong one: that list is what the battery is DRIVEN
//              from, so the plugin filters it to JOINED turn-downs and happy
//              hours. A session you are not opted into is absent from it
//              altogether, so a banner built on it is silent in exactly the
//              case worth shouting about — an announced session earning
//              nothing. These tests pin the source, the joined/not-joined
//              split, the direction handling, and the fact that the warn
//              colour is carried as a flag rather than sniffed out of the
//              rendered text.
// Author:      CliveS & Claude Opus 5
// Date:        15-09-2026
// Version:     1.0
//
// Run: node tests/test_saving_session_banner.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                      "Resources", "static", "pages", "energy.html");
const raw = fs.readFileSync(SRC, "utf8");

// Strip comments so a rule can never be satisfied by prose that describes it.
const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

function fn(name) {
    const start = code.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`could not find function ${name} in energy.html`);
    let depth = 0;
    for (let j = code.indexOf("{", start); j < code.length; j++) {
        if (code[j] === "{") depth++;
        else if (code[j] === "}") { depth--; if (depth === 0) return code.slice(start, j + 1); }
    }
    throw new Error(`unbalanced braces in ${name}`);
}

// The DECISION lives in DashCalc (energy-calc.js), shared with the hub. Load the
// REAL module rather than stubbing it: a stub would let the page and the shared
// rule drift apart, which is the whole thing this split exists to prevent.
const require_ = createRequire(import.meta.url);
require_(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                   "Resources", "static", "pages", "energy-calc.js"));
require_(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                   "Resources", "static", "pages", "energy-words.js"));
const DashCalc = globalThis.DashCalc, EnergyWords = globalThis.EnergyWords;
if (!DashCalc || typeof DashCalc.savingSessions !== "function") {
    throw new Error("energy-calc.js did not export DashCalc.savingSessions");
}

const ctx = { Date, Math, isFinite, Object, DashCalc, EnergyWords,
              I: (n) => `<svg data-icon="${n}">` };
vm.createContext(ctx);
vm.runInContext([fn("savingSessionAlerts"),
                 "globalThis.savingSessionAlerts = savingSessionAlerts;"].join("\n"), ctx);
const alerts = ctx.savingSessionAlerts;

const NOW = Date.parse("2026-09-15T12:00:00Z");
const at = (hoursFromNow, lenH = 1) => ({
    start: new Date(NOW + hoursFromNow * 3600e3).toISOString(),
    end:   new Date(NOW + (hoursFromNow + lenH) * 3600e3).toISOString(),
});
const row = (o = {}) => Object.assign({ id: 1, points: 72, direction: "TURN_DOWN",
                                        joined: true, capacity: null }, at(6), o);
const one = (r) => alerts({ upcoming: [r] }, NOW);

console.log("Saving Session banner");

// ── the reason this exists ─────────────────────────────────────
let m = one(row({ joined: false }));
check(m.length === 1 && /not opted in/.test(m[0].text),
      "an un-joined session says not opted in", JSON.stringify(m[0] && m[0].text));
check(m.length === 1 && m[0].warn === true,
      "and it carries the warn flag");

m = one(row({ joined: true }));
check(m.length === 1 && /, opted in/.test(m[0].text) && !/not opted in/.test(m[0].text),
      "a joined session says opted in", JSON.stringify(m[0] && m[0].text));
check(m.length === 1 && m[0].warn === false,
      "and does not warn");

// ── live vs announced ──────────────────────────────────────────
m = one(row(at(-0.5)));
check(m.length === 1 && /on now, selling until /.test(m[0].text), "a live session says it is on now",
      JSON.stringify(m[0] && m[0].text));
check(alerts({ upcoming: [row(at(-3))] }, NOW).length === 0,
      "a finished session is dropped");
check(alerts({ upcoming: [row(at(48))] }, NOW).length === 0,
      "a session two days out is not news");
check(alerts({ upcoming: [row(at(-0.5, 96))] }, NOW).length === 1,
      "but a LIVE session always shows, however long it runs");

// ── direction ──────────────────────────────────────────────────
m = one(row({ direction: "WEEKEND_HAPPY_HOUR", joined: false }));
check(m.length === 0, "an unbooked free hour gets no line (CliveS, 26-Sep-2026)",
      JSON.stringify(m));
// Tomorrow's real list: 11-12 and 12-13 unbooked, 13-14 and 14-15 booked.
m = alerts({ upcoming: [2, 3, 4, 5].map((h, i) => row(Object.assign(
        { id: 10 + i, direction: "WEEKEND_HAPPY_HOUR", joined: h >= 4 }, at(h)))) }, NOW);
check(m.length === 1 && /Free hours booked/.test(m[0].text) && m[0].warn === false
      && !/not booked/.test(m[0].text),
      "the two booked hours are one line, and the unbooked ones are left out",
      JSON.stringify(m.map((x) => x.text)));
const both = DashCalc.savingSessions({ upcoming: [4, 5].map((h, i) => row(Object.assign(
        { id: 20 + i, direction: "WEEKEND_HAPPY_HOUR", joined: true }, at(h)))) }, NOW);
check(both.length === 1 && both[0].hours === 2
      && both[0].endMs - both[0].startMs === 2 * 3600e3,
      "back-to-back booked hours become one two-hour row", JSON.stringify(both));
const apart = DashCalc.savingSessions({ upcoming: [2, 5].map((h, i) => row(Object.assign(
        { id: 30 + i, direction: "WEEKEND_HAPPY_HOUR", joined: true }, at(h)))) }, NOW);
check(apart.length === 2 && apart.every((r) => r.hours === 1),
      "hours with a gap between them stay separate", JSON.stringify(apart));
m = one(row({ direction: "TURN_UP" }));
check(m.length === 1 && /Power Up/.test(m[0].text) && /the battery is left alone/.test(m[0].text),
      "a Power Up says the battery is left alone", JSON.stringify(m[0] && m[0].text));
m = one(row({ direction: "SOMETHING_NEW" }));
check(m.length === 1 && /SOMETHING_NEW/.test(m[0].text),
      "an unknown direction is quoted, not dropped", JSON.stringify(m[0] && m[0].text));

// ── the money ──────────────────────────────────────────────────
m = one(row({ joined: false, points: 72 }));
check(/9p a kWh extra/.test(m[0].text), "72 points renders as 9p a kWh extra", JSON.stringify(m[0].text));
m = one(row({ joined: false, points: 0 }));
check(!/a kWh/.test(m[0].text), "zero points quotes no rate at all");

// ── the degraded path ──────────────────────────────────────────
m = alerts({ windows: [row()] }, NOW);           // no `upcoming` key at all
check(m.length === 1 && !/not opted in/.test(m[0].text),
      "an older plugin's windows-only payload never claims not opted in");
check(!/\d\d:\d\d/.test(m[0].text) && /\d(am|pm)/.test(m[0].text), "times are said as a person says them", m[0].text);
check(alerts(null, NOW).length === 0, "a missing payload is silent, not a crash");
check(alerts({ upcoming: [Object.assign(row(), { start: "nonsense" })] }, NOW).length === 0,
      "an unparseable time is skipped rather than rendered as Invalid Date");

// ── structural: the bar colour is a flag, not a substring ──────
const ua = fn("updateAlerts");
check(/tones\.includes\('warn'\)/.test(ua) && /m\.tone \|\| \(m\.warn \?/.test(ua),
      "the bar's warn class reads each notice's tone (its warn flag when it has none)");
check(!/m\.text\.includes\('Storm'\)/.test(ua),
      "and no longer sniffs the rendered text for 'Storm'");
check(/savingSessionAlerts\(d\.octopus_sessions/.test(ua),
      "updateAlerts feeds it octopus_sessions");
check(!/savingSessionAlerts\(d\.octopus_sessions\.windows/.test(ua),
      "and passes the whole block, not just windows");

done();
