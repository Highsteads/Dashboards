// Filename:    test_daily_figures_date.mjs
// Description: The inverter's six daily kWh states belong to the London date in
//              dailyFiguresDate (SigenEnergyManager 5.150.26). After a night the
//              inverter could not be read, they still hold yesterday's totals,
//              so the pages must show them as unknown, not as today's.
// Author:      CliveS & Claude Sonnet 5.5
// Date:        06-12-2026
// Version:     1.0
//
// Run: node tests/test_daily_figures_date.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");

const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "energy-calc.js"), "utf8"), ctx);
const C = ctx.window.DashCalc;
assert.ok(C, "energy-calc.js must publish window.DashCalc");

let passed = 0, failed = 0;
function check(name, ok) {
    if (ok) { passed++; console.log("  ok   " + name); }
    else { failed++; console.log("  FAIL " + name); }
}

const summer = new Date("2026-07-10T23:30:00Z");   // 00:30 on 11 July in London
const winter = new Date("2026-01-15T00:30:00Z");   // 00:30 on 15 Jan in London
const noon = new Date("2026-12-06T12:00:00Z");

console.log("dailyFiguresAreToday");
check("absent is today's (older plugin)", C.dailyFiguresAreToday({}, noon) === true);
check("null is today's", C.dailyFiguresAreToday({ dailyFiguresDate: null }, noon) === true);
check("empty string is today's", C.dailyFiguresAreToday({ dailyFiguresDate: "" }, noon) === true);
check("no states at all is today's", C.dailyFiguresAreToday(null, noon) === true);
check("today's London date is today's", C.dailyFiguresAreToday({ dailyFiguresDate: "2026-12-06" }, noon) === true);
check("yesterday's date is not", C.dailyFiguresAreToday({ dailyFiguresDate: "2026-12-05" }, noon) === false);
check("a nonsense string is not", C.dailyFiguresAreToday({ dailyFiguresDate: "banana" }, noon) === false);
check("23:30 UTC in summer is already tomorrow in London: tomorrow's date matches",
      C.dailyFiguresAreToday({ dailyFiguresDate: "2026-07-11" }, summer) === true);
check("23:30 UTC in summer: the UTC date does not match",
      C.dailyFiguresAreToday({ dailyFiguresDate: "2026-07-10" }, summer) === false);
check("00:30 UTC in winter is the same London day", C.dailyFiguresAreToday({ dailyFiguresDate: "2026-01-15" }, winter) === true);
check("00:30 UTC in winter: the day before does not match", C.dailyFiguresAreToday({ dailyFiguresDate: "2026-01-14" }, winter) === false);
check("defaults to the current time", C.dailyFiguresAreToday({ dailyFiguresDate: "1999-01-01" }) === false);

console.log("dailyStates");
const six = { pvDailyKwh: "3.2", homeDailyKwh: "11", gridDailyImportKwh: "7", gridDailyExportKwh: "0",
              batteryDailyChargeKwh: "5", batteryDailyDischargeKwh: "4", batterySoc: "62" };
const same = C.dailyStates(Object.assign({ dailyFiguresDate: "2026-12-06" }, six), noon);
check("current figures pass through unchanged", same.pvDailyKwh === "3.2" && same.batteryDailyChargeKwh === "5");
const stale = C.dailyStates(Object.assign({ dailyFiguresDate: "2026-12-05" }, six), noon);
check("stale: all six are null", ["pvDailyKwh", "homeDailyKwh", "gridDailyImportKwh", "gridDailyExportKwh",
      "batteryDailyChargeKwh", "batteryDailyDischargeKwh"].every(k => stale[k] === null));
check("stale: other states are kept", stale.batterySoc === "62");
check("stale: the input is not changed", six.pvDailyKwh === "3.2");

console.log("the pages consume it");
const hub = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");
const energy = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");
function extractFn(s, name) {
    const start = s.indexOf("function " + name + "(");
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("not found: " + name);
}
{
    const c = { console, parseFloat, isFinite };
    vm.createContext(c);
    vm.runInContext(extractFn(hub, "energyWords") + "\nglobalThis.W = energyWords;", c);
    const W = c.W(stale, 35.04, false);
    check("hub card: stale totals read as no reading, not a number",
          W.subs.pv === "no reading" && W.pv === "—" && W.imp === "—" && W.exp === "—" && W.home === "—");
}
check("hub reads the six through DashCalc.dailyStates", /DashCalc\.dailyStates\(/.test(hub));
check("hub takes s from dailyStates before any daily read",
      hub.indexOf("DashCalc.dailyStates(sigen.states)") > 0 && hub.indexOf("DashCalc.dailyStates(sigen.states)") < hub.indexOf("parseFloat(s.pvDailyKwh"));
check("energy page reads battery daily figures through dailyStates",
      (energy.match(/DashCalc\.dailyStates\(/g) || []).length >= 2
      && extractFn(energy, "redrawSankey").includes("DashCalc.dailyStates(inv.states)")
      && !/inv\.states\.batteryDaily/.test(energy));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
