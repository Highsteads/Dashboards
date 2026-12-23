// Home takes "today" from the house's clock, never from a payload it is
// judging. (The hourly solar card this first guarded left Home with 3.109.0.)
// Run: node tests/test_hub_server_day.mjs   (exit 0 = pass)
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { houseContext } from "./lib/home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin",
    "Contents", "Resources", "static", "pages", "index.html"), "utf8");

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

/* Home's hourly solar bars went with the new page (3.109.0): the Energy page
   draws them and holds them to the house's day. What Home must still do is say
   the day by the house's clock and ask for no hourly figures of its own. */
test("today over the answer is the house's date, not the viewer's", () => {
    // 11:30pm in the house on the 4th is already the 5th in the zone asked for.
    const h = houseContext(Date.parse("2031-03-04T23:30:00Z"), { serverTz: "Europe/London" });
    assert.match(h.run("HomeView.over(Date.now(), []).date"), /4 March/);
    const east = houseContext(Date.parse("2031-03-04T23:30:00Z"), { serverTz: "Asia/Tokyo" });
    assert.match(east.run("HomeView.over(Date.now(), []).date"), /5 March/);
});

test("Home asks for no hourly solar figures and calls no function that is not there", () => {
    assert.doesNotMatch(HTML, /_refreshStringHours|renderWeatherSolar|_serverClock/);
});

test("coming back to the page asks again", () => {
    const at = HTML.indexOf('addEventListener("visibilitychange"');
    const body = HTML.slice(at, HTML.indexOf('addEventListener("pagehide"', at));
    assert.match(body, /loadSummary\(\);/);
    assert.match(body, /if \(_heavyStarted\) \{[^}]*_refreshInsights\(\);[^}]*\}/);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
