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

for (const page of ["floorplan.html", "room.html", "cost.html", "plugs.html"]) {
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
    check("energy.html: the battery figure gets its plain colour before the mix",
          /socPct\.style\.color = socCol;\s*socPct\.style\.color = 'color-mix\(/.test(src));
}
done();
