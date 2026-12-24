// Filename:    test_shared_ui_present.mjs
// Description: Every user-facing page must load dashboards-ui.js (v2.97.0).
//              It is not optional decoration any more: it carries the press
//              feedback CliveS asked for on every page, and the bandwidth
//              probe that decides whether a camera tile streams. room.html
//              called DashUI.streamBudget() while never loading the file, and
//              the call is guarded — so the room pages silently measured
//              nothing and never showed a live camera. A guard that hides a
//              missing dependency is exactly why this is asserted rather than
//              left to be noticed.
// Author:      CliveS & Claude Opus 5
// Date:        02-09-2026
// Version:     1.0
//
// Run: node tests/test_shared_ui_present.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                      "Resources", "static", "pages");
// setup is a standalone utility; guest.html is the pared-down
// guest view and deliberately loads as little as it can.
const EXEMPT = new Set(["setup.html", "guest.html"]);

// A page kept only to forward an old address (v3.33.0) loads nothing at all.
const isRedirect = f => fs.readFileSync(path.join(DIR, f), "utf8").includes('http-equiv="refresh"');
const pages = fs.readdirSync(DIR).filter(f => f.endsWith(".html") && !isRedirect(f)).sort();
console.log("\nevery page carries the shared UI library");
let missing = [];
for (const f of pages) {
    if (EXEMPT.has(f)) continue;
    if (!fs.readFileSync(path.join(DIR, f), "utf8").includes("dashboards-ui.js")) missing.push(f);
}
check("no page is missing dashboards-ui.js", missing.length === 0, missing.join(", "));
check("and the check actually looked at some pages", pages.length > 10,
      "a glob that matches nothing passes every assertion after it");

console.log("\nanything that USES DashUI must also load it");
for (const f of pages) {
    const s = fs.readFileSync(path.join(DIR, f), "utf8");
    if (!/\bDashUI\./.test(s)) continue;
    check(f + " loads what it calls", s.includes("dashboards-ui.js"),
          "the calls are guarded, so a missing file fails silently");
}

// Safari before 16.4 cannot read a regular expression that looks behind itself,
// and throws away the whole script it stands in: Battery plan never loaded on
// an old iPad (3.112.0, before release). The guide promises iOS 16.
console.log("\nevery page can be read by an old Safari");
{
    const files = fs.readdirSync(DIR, { recursive: true }).map(String).filter(f => /\.(html|js)$/.test(f));
    const bad = files.filter(f => /\(\?<[=!]/.test(fs.readFileSync(path.join(DIR, f), "utf8")));
    check("no page and no script looks behind in a pattern", files.length > 40 && !bad.length, bad.join(", "));
}

done();
