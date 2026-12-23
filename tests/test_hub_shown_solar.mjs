// The hub's power diagram reads the device's states. In weak light the plant
// figure reads low, and the energy plugin's status then gives a solar figure
// taken from the arrays (solar.from_arrays). The card shows that, and works the
// house out from it with the grid and battery it is showing, so the four add up.
// Grid is positive when buying, battery positive when charging.
// Run: node tests/test_hub_shown_solar.mjs   (exit 0 = pass)
import fs from "node:fs";
import { houseContext } from "./lib/home.mjs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin",
    "Contents", "Resources", "static", "pages", "index.html"), "utf8");

function fn(name) {
    const m = new RegExp(`^( *)function ${name}\\(`, "m").exec(HTML);
    assert.ok(m, name + " is in index.html");
    const end = HTML.indexOf(`\n${m[1]}}\n`, m.index);
    return HTML.slice(m.index, end + m[1].length + 2);
}

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

/* Draw the card once and return what the diagram was given. */
// "Power now" on the new Home page (3.109.0) takes its pair from
// HomeView.power, which uses the same shownPair the hub card did.
function card(status, states = {}) {
    const sigen = { id: 900, lastChanged: "", states: { pvPowerWatts: "0", homePowerWatts: "744",
                    gridPowerWatts: "100", batteryPowerWatts: "-500", batterySoc: "50", ...states } };
    const h = houseContext(Date.now());
    h.ctx.__ST = status; h.ctx.__D = sigen;
    const p = h.run("HomeView.power(__ST, __D, Date.now(), { statusAtMs: Date.now() })");
    return { pv: p.solar.w, home: p.house.w };
}

const ARRAYS = { solar: { from_arrays: true, power_w: 170 }, home: { load_w: 914 } };

test("from the arrays: the status solar figure, and the house from it", () => {
    const d = card(ARRAYS);
    assert.deepEqual([d.pv, d.home], [170, 770]);       // 170 + 100 - (-500)
});

test("a kettle that starts between two status replies: the four still add up", () => {
    const d = card(ARRAYS, { gridPowerWatts: "3000", batteryPowerWatts: "0", homePowerWatts: "3050" });
    assert.deepEqual([d.pv, d.home], [170, 3170]);
});

test("charging and selling come off the house, which never reads below nought", () => {
    const d = card(ARRAYS, { gridPowerWatts: "-50", batteryPowerWatts: "60" });
    assert.deepEqual([d.pv, d.home], [170, 60]);
    assert.equal(card(ARRAYS, { gridPowerWatts: "-400" , batteryPowerWatts: "60" }).home, 0);
});

test("not from the arrays: the device's pair", () => {
    const d = card({ solar: { from_arrays: false, power_w: 170 }, home: { load_w: 914 } });
    assert.deepEqual([d.pv, d.home], [0, 744]);
});

test("an older plugin, or no status, or a stale one: the device's pair", () => {
    for (const st of [null, {}, { solar: { power_w: 170 }, home: { load_w: 914 } }]) {
        const d = card(st);
        assert.deepEqual([d.pv, d.home], [0, 744]);
    }
});

test("no solar figure, or no grid or battery reading: the device's pair", () => {
    const d = card({ solar: { from_arrays: true, power_w: null }, home: { load_w: 914 } });
    assert.deepEqual([d.pv, d.home], [0, 744]);
    for (const gone of [{ gridPowerWatts: undefined }, { batteryPowerWatts: "" }]) {
        const e = card(ARRAYS, gone);
        assert.deepEqual([e.pv, e.home], [0, 744]);
    }
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
