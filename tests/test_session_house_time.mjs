// Filename:    test_session_house_time.mjs
// Description: Review 16-12-2026, findings 62 and 103. DashCalc.sessionRange
//              and sessionEndTime give a booked Octopus session in the house's
//              time when the plugin has said its zone, as Flow does, so a
//              phone abroad reads the same hour on every page; and a booking
//              six or more days away carries its date, so it cannot read as
//              today's. Drives the shipped energy-calc.js with the shipped
//              DashUI.serverNow.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: TZ=Australia/Sydney node tests/test_session_house_time.mjs (any TZ; exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function world(cfg) {
    const doc = { readyState: "complete", hidden: false, addEventListener() {}, removeEventListener() {},
                  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
                  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
                  documentElement: { style: {}, setAttribute() {}, getAttribute: () => null },
                  body: { classList: { add() {}, remove() {} }, appendChild() {} }, head: { appendChild() {} } };
    const win = { document: doc, INDIGO_CONFIG: cfg, location: { hostname: "192.168.1.5", pathname: "/x", search: "" },
                  setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, Date, Math, Intl, JSON,
                  addEventListener() {}, removeEventListener() {}, navigator: { userAgent: "t" },
                  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
                  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
                  matchMedia: () => ({ matches: false, addEventListener() {} }) };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    vm.runInContext(read("energy-calc.js"), win);
    return win.DashCalc;
}

// Wednesday 16-Dec-2026 12:00 UTC (12:00 in the house, GMT).
const NOW = Date.UTC(2026, 11, 16, 12, 0);
const H = 3600e3;
const C = world({ serverTz: "Europe/London" });
check("today: the house's hours, whatever the device's zone",
      C.sessionRange(NOW + 6 * H, NOW + 7 * H, NOW) === "18:00-19:00");
check("the end time in house time too", C.sessionEndTime(NOW + 7 * H) === "19:00");
check("tomorrow carries the house's weekday", C.sessionRange(NOW + 25 * H, NOW + 26 * H, NOW) === "Thu 13:00-14:00");
check("five days away: the weekday alone", C.sessionRange(NOW + 5 * 24 * H, NOW + 5 * 24 * H + H, NOW) === "Mon 12:00-13:00");
check("six days away: the date as well", C.sessionRange(NOW + 6 * 24 * H, NOW + 6 * 24 * H + H, NOW) === "Tue 22 Dec 12:00-13:00");
check("seven days away is never read as today", C.sessionRange(NOW + 7 * 24 * H + H, NOW + 7 * 24 * H + 2 * H, NOW) === "Wed 23 Dec 13:00-14:00");
check("just after midnight in the house is the next day there",
      C.sessionRange(Date.UTC(2026, 11, 17, 0, 30), Date.UTC(2026, 11, 17, 1, 30), NOW) === "Thu 00:30-01:30");
{
    const S = world({ serverTz: "Europe/London" });
    const summer = Date.UTC(2026, 6, 1, 11, 0);           // 12:00 BST
    check("British Summer Time is the house's clock", S.sessionRange(summer + 5 * H, summer + 6 * H, summer) === "17:00-18:00");
}
{
    const Old = world({});
    const s = Old.sessionRange(NOW + 6 * 24 * H, NOW + 6 * 24 * H + H, NOW);
    check("with no zone from the plugin the device's clock stands, still with the date a week ahead", /\b22\b/.test(s) || /\b23\b/.test(s) || /\b21\b/.test(s));
}
done();
