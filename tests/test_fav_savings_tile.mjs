// Filename:    test_fav_savings_tile.mjs
// Description: The hub's Savings tile shows the amount saved (3.71.1).
//
//              THE RULES
//              1. The line is the "since records began" saving, in whole
//                 pounds with commas: "£1,848 better off". A loss says "worse off".
//                 With a system cost set, the share paid back follows,
//                 rounded as the Savings page rounds it, never 100% early (3.71.2).
//              2. No usable figure leaves the tile's ordinary line.
//              3. The hub asks only while a Savings tile is pinned, paints any
//                 tile already on screen, and a figure it has survives the
//                 next redraw of the favourites.
//              4. It is asked for only when SigenEnergyManager is present.
//              5. The tile turns green exactly when it says "paid for itself",
//                 on screen at once and after a redraw, and back if it stops (3.71.3).
// Author:      CliveS & Claude Opus 5.5
// Date:        23-11-2026
// Version:     1.0
//
// Run: node tests/test_fav_savings_tile.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";
import { loadHome } from "./lib/home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");

function extract(s, name, kind) {
    const start = kind === "const" ? s.indexOf("const " + name + " = {")
                                   : s.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") {
            depth--;
            if (!depth) return kind === "const" ? "var " + s.slice(start + 6, j + 1) + ";" : s.slice(start, j + 1);
        }
    }
    throw new Error("unbalanced: " + name);
}

console.log("hub — the Savings tile");

const host = { id: "favourites", innerHTML: "", style: { display: "" } };
const tileClasses = new Set();
const tileEl = { classList: { toggle: (c, on) => { if (on) tileClasses.add(c); else tileClasses.delete(c); } } };
const painted = [{ textContent: "Open page", closest: () => tileEl }];
let asked = 0;
let reply = { money: { periods: { all: { better: 184840 } } }, periods: { all: { saved: 1 } } };
const timers = [];
const ctx = vm.createContext({
    console,
    window: { INDIGO_CONFIG: { favourites: [{ type: "page", page: "savings.html", label: "Savings" }] } },
    document: {
        hidden: false,
        getElementById: id => (id === "favourites" ? host : null),
        querySelectorAll: sel => (sel.includes('href="savings.html"') && sel.includes('href="money.html"') ? painted : []),
    },
    escapeAttr: s => String(s == null ? "" : s).replace(/&/g, "&amp;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    DashAction: { repaint: () => {}, truthy: v => v === true },
    hidePinnedNavCards: () => {}, favNotLive: () => "",
    _msg: async (name) => { asked++; return name === "savingsReport" ? reply : null; },
    setTimeout: (fn, ms) => { timers.push(ms); },
});
loadHome(ctx);

// 1, 2: the words
const note = r => vm.runInContext("savingsTileNote", ctx)(r);
check("since records began, whole pounds with a comma", note({ periods: { all: { saved: 1848.4 } } }) === "£1,848 better off");
check("a loss says worse off", note({ periods: { all: { saved: -12.6 } } }) === "£13 worse off");
check("with a cost set, the share paid back follows",
      note({ periods: { all: { saved: 1848.4 } }, payback: { pct: 6.98 } }) === "\u00a31,848 better off, 7% paid back");
check("rounded as the Savings page rounds it, but never 100% before it is",
      note({ periods: { all: { saved: 1 } }, payback: { pct: 99.9 } }) === "\u00a31 better off, 99% paid back");
check("under one per cent says so", note({ periods: { all: { saved: 50 } }, payback: { pct: 0.4 } }) === "\u00a350 better off, under 1% paid back");
check("all of it back says so", note({ periods: { all: { saved: 30000 } }, payback: { pct: 113.3 } }) === "\u00a330,000 better off, paid for itself");
check("no cost set, no percentage", note({ periods: { all: { saved: 10 } }, payback: null }) === "\u00a310 better off");
check("the Money page's own figure, in pence, before the older one", note({ money: { periods: { all: { better: 204460 } }, payback: { pct: 7.4 } }, periods: { all: { saved: 3 } } }) === "£2,045 better off, 7% paid back");
check("nothing to compare with: no figure, whatever else came", note({ money: { compared: false, periods: { all: { better: null, cost: 4000 } }, payback: null }, periods: {} }) === null);
check("no figure, no line", note(null) === null && note({ periods: {} }) === null
      && note({ periods: { all: { saved: "x" } } }) === null);

// 5: green exactly when it says paid for itself
const green = r => vm.runInContext("savingsPaidOff", ctx)(r);
check("paid for itself is green", green({ periods: { all: { saved: 30000 } }, payback: { pct: 100 } }) === true);
check("99.9% is not green", green({ periods: { all: { saved: 1 } }, payback: { pct: 99.9 } }) === false);
check("no cost set is not green", green({ periods: { all: { saved: 10 } }, payback: null }) === false);
check("no figure is not green", green(null) === false && green({ periods: {}, payback: { pct: 150 } }) === false);
for (const p of [0, 0.4, 6.98, 99.4, 99.9, 100, 113.3]) {
    const r = { periods: { all: { saved: 100 } }, payback: { pct: p } };
    check(`green and the words agree at ${p}%`, green(r) === note(r).endsWith("paid for itself"));
}

// 3: before any figure the tile reads as usual
vm.runInContext("renderFavouritesCard([])", ctx);
check("before a figure the tile has its name and no second line",
      host.innerHTML.includes(">Savings<") && !host.innerHTML.includes("fav-state") && !host.innerHTML.includes("title="));

await vm.runInContext("_refreshSavingsTile()", ctx);
check("asked once", asked === 1);
check("the tile on screen is painted at once", painted[0].textContent === "£1,848 better off");
vm.runInContext("renderFavouritesCard([])", ctx);
check("and the figure survives the next redraw", host.innerHTML.includes("£1,848 better off"));

check("not paid off, not green", !tileClasses.has("fav-paidoff") && !host.innerHTML.includes("fav-paidoff"));

// paid off: green on screen at once and after a redraw
reply = { periods: { all: { saved: 30000 } }, payback: { pct: 113.3 } };
await vm.runInContext("_refreshSavingsTile()", ctx);
check("paid off turns the tile on screen green", tileClasses.has("fav-paidoff"));
vm.runInContext("renderFavouritesCard([])", ctx);
check("and it stays green after a redraw", host.innerHTML.includes("fav-pagelink fav-paidoff"));
reply = { periods: { all: { saved: 1848.4 } }, payback: { pct: 6.98 } };
await vm.runInContext("_refreshSavingsTile()", ctx);
vm.runInContext("renderFavouritesCard([])", ctx);
check("and back to plain if it stops being true", !tileClasses.has("fav-paidoff") && !host.innerHTML.includes("fav-paidoff"));
// Solid fills are only blue (on) and red (a press on its way), so "paid off"
// is green words, on the tile's own ground.
const blocks = fs.readFileSync(path.join(PAGES, "dashboards-blocks.css"), "utf8");
check("paid off is said in green words, not a filled tile",
      /\.d-tile\.fav-paidoff \.d-state\{color:var\(--good\)/.test(blocks) && !/fav-paidoff[^{]*\{[^}]*background/.test(blocks));

// no figure yet: try again in a minute
reply = null;
ctx.window.__FAV_PAGE_LIVE = undefined;
await vm.runInContext("_refreshSavingsTile()", ctx);
check("with no figure yet it asks again after a minute", timers.includes(60000));

// not pinned: not asked
ctx.window.INDIGO_CONFIG.favourites = [{ type: "page", page: "flow.html" }];
asked = 0;
await vm.runInContext("_refreshSavingsTile()", ctx);
check("not pinned, not asked", asked === 0);

// 4: started only with SigenEnergyManager present
const boot = extract(src, "bootCommandCentre");
const call = boot.indexOf('keepAsking("savings", _refreshSavingsTile, 15);');      // now, every 15 minutes, and when shown again
const opens = boot.lastIndexOf("if (", call);
const sigenBlock = call > 0 && boot.slice(opens, opens + 17) === "if (!_sigenOff) {"
    ? boot.slice(opens, boot.indexOf("}", call)) : "";
check("the poll starts inside the SigenEnergyManager-present block", sigenBlock.includes("_refreshSavingsTile"));

done();
