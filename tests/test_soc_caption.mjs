// "Last 24h low 29%" stood beside a battery at 28%: the line under the Battery
// card was worked from finished half hours only. The level now counts too.
// Run: node tests/test_soc_caption.mjs   (exit 0 = pass)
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
const HTML = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

test("the range takes in the level now", () => {
    const s = { min: 28.8, max: 96 };
    assert.deepEqual({ ...C.socRange(s, 28.2) }, { min: 28.2, max: 96 });
    assert.deepEqual({ ...C.socRange(s, 99.6) }, { min: 28.8, max: 99.6 });
});

test("a missing level is never a nought", () => {
    for (const live of [null, undefined, NaN, "28"]) {
        assert.deepEqual({ ...C.socRange({ min: 28.8, max: 96 }, live) },
                         { min: 28.8, max: 96 }, String(live));
    }
    assert.deepEqual({ ...C.socRange({ min: null, max: null }, 50) }, { min: null, max: null });
});

/* The page: the caption is written when the history arrives and again with
   each status reading. */
function page() {
    const src = name => {
        const m = new RegExp(`^function ${name}\\(`, "m").exec(HTML);
        assert.ok(m, name + " is in energy.html");
        return HTML.slice(m.index, HTML.indexOf("\n}\n", m.index) + 2);
    };
    const texts = {};
    const svg = { innerHTML: "" };
    const api = new Function("document", "setText", "DashCalc",
        `let _lastStatus = null, _socSeries = null;
         ${src("renderSocSparkline")}
         ${src("setSocCaption")}
         return { draw: renderSocSparkline,
                  status: d => { _lastStatus = d; setSocCaption(); } };`)(
        { getElementById: () => svg }, (id, v) => { texts[id] = v; }, C);
    return { api, cap: () => texts["spark-soc-cap"] };
}
const slots = [{ soc_end: 99 }, { soc_end: 40 }, { soc_end: null }, { soc_end: 29 }];

test("caption from the half hours, then with the live level", () => {
    const p = page();
    p.api.draw(slots);
    assert.equal(p.cap(), "Last 24 hours: lowest 29%, highest 99% (1 half hour missing)");
    p.api.status({ battery: { soc_pct: 28.1 } });
    assert.equal(p.cap(), "Last 24 hours: lowest 28%, highest 99% (1 half hour missing)");
});

test("a level read before the history counts when the history lands", () => {
    const p = page();
    p.api.status({ battery: { soc_pct: 28.1 } });
    assert.equal(p.cap(), undefined);
    p.api.draw(slots);
    assert.match(p.cap(), /lowest 28%/);
});

test("no readings stays no readings, whatever the level", () => {
    const p = page();
    p.api.draw([{ soc_end: null }]);
    p.api.status({ battery: { soc_pct: 50 } });
    assert.equal(p.cap(), "no readings");
    p.api.draw([]);
    p.api.status({ battery: { soc_pct: 50 } });
    assert.equal(p.cap(), "", "no records at all: no line, and no lone dash");
});

test("each status reading rewrites the caption", () => {
    const at = HTML.indexOf("function drawStatus(d) {");
    assert.ok(at > 0);
    assert.match(HTML.slice(at, HTML.indexOf("\n}\n", at)), /\bsetSocCaption\(\);/);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
