// Filename:    test_color_mix_fallback.mjs
// Description: Review 16-12-2026, finding 102. Every color-mix() in the pages
//              this batch looked after has a plain colour just before it in the
//              same rule, so a browser without color-mix (Safari before 16.2,
//              an old iPad on a wall) still gets the right colour.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_color_mix_fallback.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");

// A room's page has its colours from the shared sheets since 3.110.0: neither
// it nor they mix any, but for one that a page's own scrim comes before.
for (const f of ["room.html", "dashboards-theme.css", "dashboards-blocks.css", "dashboards-chrome.css"]) {
    const mixes = fs.readFileSync(path.join(PAGES, f), "utf8").match(/[a-z-]+\s*:[^;{}]*color-mix\([^;]*/g) || [];
    check(`${f}: no colour that only a newer browser can make`, mixes.every(m => /^background: var\(--scrim, color-mix\(/.test(m)), mixes.join(" | "));
}
for (const page of ["floorplan.html"]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    const re = /([a-z-]+)\s*:\s*color-mix\(/g;
    let m, n = 0;
    while ((m = re.exec(src))) {
        n++;
        const before = src.slice(Math.max(0, src.lastIndexOf("{", m.index)), m.index);
        check(`${page}: ${m[1]} at ${m.index} has a plain colour first`, new RegExp(`(^|[{;\\s])${m[1]}\\s*:\\s*[^;]+;\\s*$`).test(before));
    }
    check(`${page}: has color-mix to check`, n > 0);
}
{
    const src = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");
    // Round two of the new look: the battery's figure is in the text colour, as
    // every large figure is, so there is no mix there to fall back from.
    check("energy.html: the battery figure keeps the text colour", !/socPct\.style\.color/.test(src) && !/color-mix\(/.test(src));
    // Cost's prices are in the text colour too, and no longer a mix of blue.
    check("cost.html: nor is there one on Cost", !/color-mix\(/.test(fs.readFileSync(path.join(PAGES, "cost.html"), "utf8")));
    // On Plugs the column the list goes by is in heavier type, not in blue.
    check("plugs.html: nor on Plugs", !/color-mix\(/.test(fs.readFileSync(path.join(PAGES, "plugs.html"), "utf8")));
}
done();
