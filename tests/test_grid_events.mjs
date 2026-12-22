// Grid events were listed as the plugin logs them: two lines a cut, in UTC.
// One line a cut, newest first, in the house's time.
// Run: node tests/test_grid_events.mjs   (exit 0 = pass)
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                        "Resources", "static", "pages");
createRequire(import.meta.url)(path.join(PAGES, "energy-calc.js"));
const C = globalThis.DashCalc;

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

const Z = "Europe/London";
const NOW = Date.UTC(2026, 11, 22, 14, 0);
const lost = t => `${t} UTC - grid LOST (Off-grid (auto))`;
const back = (t, d) => `${t} UTC - grid RESTORED` + (d ? ` (duration ${d})` : "");
const lines = (ev, ongoing, zone, now) =>
    [...C.gridEventLines(ev, ongoing, zone === undefined ? Z : zone, now || NOW)];

test("one line a cut, in the house's summer time", () => {
    assert.deepEqual(lines([lost("2026-07-02 09:50"), back("2026-07-02 09:51", "67s")], false),
        ["Thu 2 Jul, 10:50am: power cut, back after about a minute"]);
});

test("newest first, with the older separator, hours and minutes", () => {
    assert.deepEqual(lines([
        "2026-10-10 17:00 UTC \u2014 grid LOST (Off-grid (auto))",
        "2026-10-10 19:18 UTC \u2014 grid RESTORED (duration 2.3 h)",
        lost("2026-12-22 00:05"), back("2026-12-22 00:30", "24.6 min")], false),
        ["Tue 22 Dec, 12:05am: power cut, back after about 25 minutes",
         "Sat 10 Oct, 6:00pm: power cut, back after about 2 hours 20 minutes"]);
});

test("a whole number of hours, and a year that is not this one", () => {
    assert.deepEqual(lines([lost("2025-09-01 12:00"), back("2025-09-01 13:00", "1.0 h")], false),
        ["Mon 1 Sep 2025, 1:00pm: power cut, back after about 1 hour"]);
});

test("still off only for the last cut and only while the plugin says so", () => {
    assert.deepEqual(lines([lost("2026-12-22 09:00")], true),
        ["Tue 22 Dec, 9:00am: power cut, still off"]);
    assert.deepEqual(lines([lost("2026-12-22 09:00")], false),
        ["Tue 22 Dec, 9:00am: power cut, length not recorded"]);
    assert.deepEqual(lines([lost("2026-12-21 09:00"), lost("2026-12-22 09:00")], true),
        ["Tue 22 Dec, 9:00am: power cut, still off",
         "Mon 21 Dec, 9:00am: power cut, length not recorded"]);
});

test("a return whose cut fell off the list", () => {
    assert.deepEqual(lines([back("2026-12-22 10:00", "60s")], false),
        ["Tue 22 Dec, 10:00am: power back after about a minute"]);
    assert.deepEqual(lines([back("2026-12-22 10:00")], false),
        ["Tue 22 Dec, 10:00am: power back, length not recorded"]);
});

test("a line that does not match is shown as it is, and nothing is nothing", () => {
    assert.deepEqual(lines(["something new"], false), ["something new"]);
    assert.deepEqual(lines([], false), []);
    assert.deepEqual(lines(null, false), []);
});

test("another zone is honoured, and a bad or missing one falls back to the device", () => {
    const ev = [lost("2026-07-02 09:50")];
    assert.match(lines(ev, false, "Australia/Perth")[0], /5:50pm/);
    const d = new Date(Date.UTC(2026, 6, 2, 9, 50));
    const hm = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`;
    for (const z of [null, "Not/AZone"]) assert.ok(lines(ev, false, z)[0].includes(hm), String(z));
});

test("the page draws from it, four at most, escaped", () => {
    const html = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");
    const m = /const evEl = document\.getElementById\('sys-events'\);[\s\S]*?\n  \}\n/.exec(html);
    const el = { innerHTML: "" };
    const draw = events => new Function("document", "DashCalc", "window", "esc", "d", m[0])(
        { getElementById: () => el }, C, { INDIGO_CONFIG: { serverTz: Z } },
        s => s.replace(/</g, "&lt;"), { power_cut: { events, ongoing: true } });
    const many = [1, 2, 3, 4, 5].map(n => lost(`2026-07-0${n} 09:50`));
    draw(many);
    assert.equal(el.innerHTML.split("<br>").length, 4);
    assert.ok(el.innerHTML.startsWith("Sun 5 Jul"), el.innerHTML);
    assert.match(el.innerHTML, /still off/);
    draw(["<b>"]);
    assert.equal(el.innerHTML, "&lt;b>");
    draw([]);
    assert.equal(el.innerHTML, "None recorded");
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
