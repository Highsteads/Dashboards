// Filename:    test_status_draw_fault.mjs
// Description: Review 16-12-2026, findings 57 and 58. Energy and Cost draw a
//              reading before they stamp its time and mark the bar live, so a
//              fault while drawing is said in the top bar instead of sitting
//              silent under a fresh time; and before the first reading the bar
//              says only what went wrong, with no "Updated" and no "live".
//              Drives the shipped functions out of each page.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_status_draw_fault.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function fn(src, head) {
    const at = src.indexOf(head);
    if (at < 0) throw new Error("not found: " + head);
    let depth = 0, i = src.indexOf("{", at);
    for (; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && --depth === 0) break;
    }
    return src.slice(at, i + 1);
}

function bar() {
    const text = { nodeType: 3, nodeValue: "Updated " };
    const ts = { textContent: "—" };
    const span = { firstChild: text };
    const cad = { hidden: false };
    const doc = { querySelector: s => (s === ".topbar-status .ts" ? span : s === ".topbar-status .live-cadence" ? cad : null) };
    return { text, ts, cad, doc, shown: () => (cad.hidden ? "" : "") + text.nodeValue + ts.textContent };
}

console.log("Energy");
{
    const src = read("energy.html");
    const b = bar();
    let marks = 0, drawThrows = null;
    const ctx = vm.createContext({
        document: b.doc, console: { error() {}, warn() {} },
        setText: (id, v) => { if (id === "ts") b.ts.textContent = v; },
        _liveness: { mark: () => { marks++; } },
        drawStatus: () => { if (drawThrows) throw drawThrows; },
        sigenFetch: async () => { throw new Error("Failed to fetch"); },
        _lastStatus: null, _statusBusy: false,
    });
    vm.runInContext("var _lastStatus = null, _statusBusy = false;\n" + fn(src, "function statusWords(") + "\n" + fn(src, "function update(d)")
                    + "\n" + fn(src, "async function fetchStatus()"), ctx);
    await vm.runInContext("fetchStatus()", ctx);
    check("no first reading: the bar says only what went wrong", b.text.nodeValue === "" && b.ts.textContent === "No reading yet: Failed to fetch" && b.cad.hidden === true);
    drawThrows = new TypeError("x.toFixed is not a function");
    vm.runInContext("update({ timestamp: '10:00:05' })", ctx);
    check("a fault while drawing is said in the bar", /^This page could not draw the reading: x\.toFixed/.test(b.ts.textContent) && b.text.nodeValue === "Updated " && !b.cad.hidden);
    check("and the bar is not marked live", marks === 0);
    drawThrows = null;
    vm.runInContext("update({ timestamp: '10:00:10' })", ctx);
    check("a good reading puts the time and the mark back", b.ts.textContent === "10:00:10" && marks === 1 && b.text.nodeValue === "Updated ");
    vm.runInContext("update({ timestamp: '10:00:15', flags: { modbus_connected: false } })", ctx);
    check("readings held over with the inverter link down are not marked live", marks === 1 && /Inverter link down/.test(b.ts.textContent));
}

console.log("\nCost");
{
    const src = read("cost.html");
    const b = bar();
    let marks = 0, drawThrows = null, reply = null;
    const ctx = vm.createContext({
        document: b.doc, console: { error() {}, warn() {} }, Date,
        setText: (id, v) => { if (id === "ts") b.ts.textContent = v; },
        _liveness: { mark: () => { marks++; } },
        render: () => { if (drawThrows) throw drawThrows; },
        sigenFetch: async () => { if (!reply) throw new Error("Failed to fetch"); return { ok: true, json: async () => reply }; },
    });
    vm.runInContext("var _costShown = false;\n" + fn(src, "function statusWords(") + "\n" + fn(src, "async function load()"), ctx);
    await vm.runInContext("load()", ctx);
    check("no first reading: the bar says only what went wrong", b.text.nodeValue === "" && b.ts.textContent === "No reading yet: Failed to fetch" && b.cad.hidden === true);
    reply = { timestamp: "10:00" }; drawThrows = new TypeError("y is undefined");
    await vm.runInContext("load()", ctx);
    check("a fault while drawing is said in the bar, not marked", /^This page could not draw the reading: y is undefined/.test(b.ts.textContent) && marks === 0);
    drawThrows = null;
    await vm.runInContext("load()", ctx);
    check("a good reading puts the time and the mark back", b.ts.textContent === "10:00" && marks === 1 && !b.cad.hidden);
}
done();
