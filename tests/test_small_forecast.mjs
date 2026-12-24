// A forecast under 10 kWh shows one decimal: "forecast 2" for 1.59 kWh was
// a quarter out on a winter day.
// Run: node tests/test_small_forecast.mjs   (exit 0 = pass)
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { houseContext } from "./lib/home.mjs";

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

test("one decimal under 10, a whole number from there, null when unknown", () => {
    assert.equal(C.fcKwh(1.59), "1.6");
    assert.equal(C.fcKwh(9.94), "9.9");
    assert.equal(C.fcKwh(9.96), "10");
    assert.equal(C.fcKwh(17.4), "17");
    assert.equal(C.fcKwh(0), "0.0");
    for (const v of [null, undefined, NaN, "x", ""]) assert.equal(C.fcKwh(v), null, String(v));
});

// Home's forecast is on "Power now" (3.109.0); tomorrow's figure left Home
// with the weather card (the Energy page and Battery plan carry it).
test("Home's Power now: a small forecast is not rounded away", () => {
    const h = houseContext(Date.now());
    h.ctx.__ST = { solar: { today_kwh: 1.59, actual_today_kwh: 0.4 } };
    const p = h.run("HomeView.power(__ST, null, Date.now(), { statusAtMs: Date.now() })");
    assert.equal(p.today.forecastText, "1.6 kWh forecast");
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
