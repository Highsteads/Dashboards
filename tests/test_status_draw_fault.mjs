// Filename:    test_status_draw_fault.mjs
// Description: Review 16-12-2026, findings 57 and 58. Energy and Cost draw a
//              reading before they stamp its time and mark the bar live, so a
//              fault while drawing is said in the top bar instead of sitting
//              silent under a fresh time, and a good reading leaves the line
//              empty. Before the first reading the page is one card that says
//              what went wrong (22-12-2026: it was a sheet of dashes), and the
//              reading puts the page in its place before anything is drawn.
//              Drives the shipped functions out of each page.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_status_draw_fault.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
createRequire(import.meta.url)(path.join(PAGES, "energy-words.js"));
const EnergyWords = globalThis.EnergyWords;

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

// 3.109.0: the head's quiet line holds only what went wrong. When the reading
// is good it is empty, and the frame says "Live, 10:57pm".
function bar() {
    const card = { innerHTML: "waiting" }, main = { waiting: true, classList: { remove: c => { if (c === "no-reading") main.waiting = false; } } };
    const doc = { getElementById: id => id === "no-reading" ? card : null,
                  querySelector: s => s === ".main.no-reading" && main.waiting ? main : null };
    globalThis.document = doc;                       // energy-words.js looks here
    return { ts: { textContent: "" }, doc, card, main };
}
globalThis.DashUI = { esc: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;") };
const said = words => `<h2>Nothing to show yet</h2><p class="muted">${words}</p>`;

console.log("Energy");
{
    const src = read("energy.html");
    const b = bar();
    let marks = 0, drawThrows = null, tiles = 0;
    const drawnIn = [];
    const ctx = vm.createContext({
        document: b.doc, console: { error() {}, warn() {} }, EnergyWords,
        setText: (id, v) => { if (id === "ts") b.ts.textContent = v; },
        _liveness: { mark: () => { marks++; } },
        drawStatus: () => { drawnIn.push(b.main.waiting); if (drawThrows) throw drawThrows; },
        fitFlow() {}, renderBattHealth: () => { tiles++; }, window: {},
        sigenFetch: async () => { throw new Error("Failed to fetch"); },
        _lastStatus: null, _statusBusy: false,
    });
    vm.runInContext("var _lastStatus = null, _statusBusy = false;\n" + fn(src, "function statusWords(") + "\n" + fn(src, "function showPage()") + "\n" + fn(src, "function update(d)")
                    + "\n" + fn(src, "async function fetchStatus()"), ctx);
    await vm.runInContext("fetchStatus()", ctx);
    check("no first reading: the one card says what went wrong", b.card.innerHTML === said("The house is not answering."), b.card.innerHTML);
    check("and it is said once, with the page still out of sight", b.ts.textContent === "" && b.main.waiting);
    vm.runInContext("update({ error: 'the inverter <b> is off' })", ctx);
    check("an error in place of a first reading is said there too", b.card.innerHTML === said("The inverter &lt;b> is off.") && b.main.waiting && b.ts.textContent === "");
    ctx.window.__DEVICES = [];
    drawThrows = new TypeError("x.toFixed is not a function");
    vm.runInContext("update({ timestamp: '10:00:05' })", ctx);
    check("a fault while drawing is said in the bar", b.ts.textContent === "A reading came, but this page could not draw it");
    check("and the bar is not marked live", marks === 0);
    check("the page is shown before it is drawn: its drawings measure the room they have", drawnIn.length === 1 && drawnIn[0] === false);
    drawThrows = null;
    vm.runInContext("_lastStatus = null", ctx);
    vm.runInContext("update({ timestamp: '10:00:10' })", ctx);
    check("a good reading clears the words and marks the page live", b.ts.textContent === "" && marks === 1);
    // Half the battery's tiles need the status as well as the devices, and waited 20 seconds for the next read.
    check("a first reading that comes after the devices draws the battery's tiles again", tiles === 1);
    vm.runInContext("update({ timestamp: '10:00:12' })", ctx);
    check("and only the first does", tiles === 1 && marks === 2);
    vm.runInContext("update({ error: 'the manager is restarting' })", ctx);
    check("an error after a reading is said in the bar, and the page stays", b.ts.textContent === "No reading: the manager is restarting" && !b.main.waiting);
    marks = 1;
    vm.runInContext("update({ timestamp: '10:00:15', flags: { modbus_connected: false } })", ctx);
    check("readings held over with the inverter link down are not marked live", marks === 1 && /Inverter link down/.test(b.ts.textContent));
}

console.log("\nCost");
{
    const src = read("cost.html");
    const b = bar();
    let marks = 0, drawThrows = null, reply = null, drawnIn = null;
    const ctx = vm.createContext({
        document: b.doc, console: { error() {}, warn() {} }, Date, EnergyWords,
        setText: (id, v) => { if (id === "ts") b.ts.textContent = v; },
        _liveness: { mark: () => { marks++; } },
        render: () => { drawnIn = b.main.waiting; if (drawThrows) throw drawThrows; },
        sigenFetch: async () => { if (!reply) throw new Error("Failed to fetch"); return { ok: true, json: async () => reply }; },
    });
    vm.runInContext("var _costShown = false;\n" + fn(src, "function statusWords(") + "\n" + fn(src, "async function load()"), ctx);
    await vm.runInContext("load()", ctx);
    check("no first reading: the one card says what went wrong, once", b.card.innerHTML === said("The house is not answering.") && b.ts.textContent === "" && b.main.waiting);
    reply = { error: "the manager is restarting" };
    await vm.runInContext("load()", ctx);
    check("an error in place of a first reading is said there too", b.card.innerHTML === said("The manager is restarting.") && b.main.waiting);
    reply = { timestamp: "10:00" }; drawThrows = new TypeError("y is undefined");
    await vm.runInContext("load()", ctx);
    check("a fault while drawing is said in the bar, not marked", b.ts.textContent === "A reading came, but this page could not draw it" && marks === 0);
    check("the page is shown before it is drawn", drawnIn === false);
    drawThrows = null;
    await vm.runInContext("load()", ctx);
    check("a good reading clears the words and marks the page live", b.ts.textContent === "" && marks === 1);
    // The page opened with "No reading yet: HTTP 503": a refusal says why in words.
    for (const [e, says] of [[{ status: 503, message: "HTTP 503" }, "The house is not answering."],
                             [{ status: 503, message: "x", body: { reason: "sigen_pending" } }, "The figures are still being fetched."],
                             [{ status: 502, message: "HTTP 502" }, "SigenEnergyManager is not answering."]]) {
        vm.runInContext("_costShown = false", ctx);
        ctx.sigenFetch = async () => ({ ok: false, status: e.status, error: e, json: async () => e.body });
        await vm.runInContext("load()", ctx);
        check("a refusal is said in words: " + e.message, b.card.innerHTML === said(says), b.card.innerHTML);
    }
}
done();
