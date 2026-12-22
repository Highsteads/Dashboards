// The hub's power diagram reads the device's states. In weak light the plant
// figure reads low, and the energy plugin's status then gives solar and house
// figures taken from the arrays (solar.from_arrays). The card takes that pair,
// both or neither.
// Run: node tests/test_hub_shown_solar.mjs   (exit 0 = pass)
import fs from "node:fs";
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
function card(status) {
    let drawn = null;
    const nodes = {};
    const doc = { getElementById: id => (nodes[id] = nodes[id] || { style: {}, innerHTML: "" }) };
    const sigen = { id: 7, states: { pvPowerWatts: "0", homePowerWatts: "744",
                                     gridPowerWatts: "100", batteryPowerWatts: "-500",
                                     batterySoc: "50" } };
    const run = new Function("window", "document", "_sigen", "out", `
        let _lastDevices = null, _energyShell = true,
            _energyFlow = { update: v => out(v) };
        const _sigenMoney = () => null, energyFreshness = () => "",
              energyWords = () => ({ subs: {} }), vppStatusRow = () => "",
              vppEarningsRow = () => "", savingSessionRow = () => "",
              benefitRow = () => "", escapeAttr = s => s;
        const DashCalc = null, DashUI = null;
        ${/function shownPair\(/.test(HTML) ? fn("shownPair") : ""}
        ${fn("renderEnergyCard")}
        return renderEnergyCard;`)(
        { INDIGO_CONFIG: { sigenDeviceId: 7 }, innerWidth: 400 }, doc,
        () => status, v => { drawn = v; });
    run([sigen]);
    return drawn;
}

test("from the arrays: the card shows the status pair", () => {
    const d = card({ solar: { from_arrays: true, power_w: 170 }, home: { load_w: 914 } });
    assert.deepEqual([d.pv, d.home], [170, 914]);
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

test("half a pair is no pair", () => {
    for (const st of [{ solar: { from_arrays: true, power_w: 170 }, home: { load_w: null } },
                      { solar: { from_arrays: true, power_w: null }, home: { load_w: 914 } },
                      { solar: { from_arrays: true, power_w: 170 } }]) {
        const d = card(st);
        assert.deepEqual([d.pv, d.home], [0, 744]);
    }
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
