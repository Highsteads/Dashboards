// Filename:    test_pin_scenes.mjs
// Description: A scene that works a device on the PIN list asks for the PIN,
//              as the device itself does (3.116.0). Drives the shipped gate.
// Author:      CliveS & Claude Opus 5.6
// Date:        26-12-2026
// Version:     1.0
// Run: node tests/test_pin_scenes.mjs   (exit 0 = pass)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin/Contents/Resources/static/pages");
const src = fs.readFileSync(path.join(PAGES, "dashboard.js"), "utf8");
const i = src.indexOf("    async gateAny(ids) {"), body = src.slice(i, src.indexOf("\n    }\n", i) + 6);
let fails = 0;
const check = (what, ok) => { console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
async function press(id, config, right = true) {
    const box = {}, asked = [], sent = [];
    const Gate = new Function("window", "sessionStorage", "prompt", "alert", "IndigoAPIError", `return class { constructor(f) { this._fetch = f; } ${body} }`)(
        { INDIGO_CONFIG: config }, { getItem: k => box[k], setItem: (k, v) => { box[k] = v; } },
        () => { asked.push(1); return "1234"; }, () => {}, Error);
    const g = new Gate(async u => { sent.push(u); return { valid: right }; });
    let let_through = true;
    try { await g.gateAny([id]); await g.gateAny([id]); } catch (e) { let_through = false; }
    return { asked: asked.length, let_through };
}
const C = { pinRequired: [11], pinActions: [501] };
let r = await press(501, C);
check("a scene that opens a listed lock asks, once", r.asked === 1 && r.let_through);
r = await press(501, C, false);
check("and a wrong PIN stops it", r.asked === 1 && !r.let_through);
r = await press(777, C);
check("another scene does not ask", r.asked === 0 && r.let_through);
r = await press(11, { pinRequired: [11] });
check("a settings file with no such list still guards the device", r.asked === 1);
process.exit(fails ? 1 : 0);
