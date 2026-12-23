// A forecast under 10 kWh shows one decimal: "forecast 2" for 1.59 kWh was
// a quarter out on a winter day.
// Run: node tests/test_small_forecast.mjs   (exit 0 = pass)
import fs from "node:fs";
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
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function fn(html, name) {
    const m = new RegExp(`^( *)function ${name}\\(`, "m").exec(html);
    assert.ok(m, name + " is in the page");
    const end = html.indexOf(`\n${m[1]}}\n`, m.index);
    return html.slice(m.index, end + m[1].length + 2);
}

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

function screen() {
    const nodes = {};
    const byId = id => (nodes[id] = nodes[id] || { textContent: "", innerHTML: "", style: {} });
    return { nodes, byId };
}

test("one decimal under 10, a whole number from there, null when unknown", () => {
    assert.equal(C.fcKwh(1.59), "1.6");
    assert.equal(C.fcKwh(9.94), "9.9");
    assert.equal(C.fcKwh(9.96), "10");
    assert.equal(C.fcKwh(17.4), "17");
    assert.equal(C.fcKwh(0), "0.0");
    for (const v of [null, undefined, NaN, "x", ""]) assert.equal(C.fcKwh(v), null, String(v));
});

function solarCard(solar) {
    const s = screen();
    new Function("document", "setText", "fmtKw", "DashCalc", "d",
        fn(read("energy.html"), "renderSolarCard") + "\nrenderSolarCard(d);")(
        { getElementById: s.byId }, (id, v) => { s.byId(id).textContent = String(v); },
        () => "", C, { solar });
    return s.nodes;
}

test("the Energy card: forecast and tomorrow", () => {
    const n = solarCard({ today_kwh: 1.59, tomorrow_kwh: 6.1 });
    assert.equal(n["sol-forecast"].textContent, "1.6");
    assert.equal(n["fc-tmrw"].textContent, "6.1");
});

test("the Energy card: unknown is a dash, nought is shown", () => {
    let n = solarCard({});
    assert.equal(n["sol-forecast"].textContent, "\u2014");
    assert.equal(n["fc-tmrw"].textContent, "\u2014");
    n = solarCard({ today_kwh: 0, tomorrow_kwh: 0 });
    assert.equal(n["sol-forecast"].textContent, "0.0");
    assert.equal(n["fc-tmrw"].textContent, "0.0");
});

test("the Energy headline tile and the chart's label use it too", () => {
    const html = read("energy.html");
    assert.match(html, /const fc = d\.solar \? d\.solar\.today_kwh : null;\s*setText\('hs-pv-sub',[^\n]*\(fc != null \? ' · forecast ' \+ DashCalc\.fcKwh\(fc\) : ''\)\);/);
    assert.match(html, />\$\{DashCalc\.fcKwh\(end\.kwh\)\} kWh expected<\/text>/);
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
