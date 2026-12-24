// Filename:    test_energy_first_reading.mjs
// Description: What Energy and Cost show while something has not come. Before a
//              first reading each is one card, not a sheet of dashes and empty
//              charts. A chart whose records were refused says so in its own
//              place, and one already drawn stays. With no half-hour record of
//              today, "Today so far" has a total and no shape, so it draws a
//              dot: it used to draw a straight line up from midnight. Drives
//              the shipped functions out of energy.html.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_energy_first_reading.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const require = createRequire(import.meta.url);
require(path.join(PAGES, "energy-words.js"));
const EnergyWords = globalThis.EnergyWords;
require(path.join(PAGES, "energy-calc.js"));
const DashCalc = globalThis.DashCalc;
const cost = read("cost.html"), sheet = read("energy-pages.css");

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

console.log("before a first reading");
for (const [page, src, words] of [["cost", cost, "Adding up the bills&#8230;"]]) {
    check(`${page}: the page opens as one card that says what it is doing`,
          src.includes(`<main class="main no-reading">\n  <section class="card" id="no-reading"><p class="muted">${words}</p></section>`));
    check(`${page}: nothing in it still says it is loading, and no box stands in for a figure`, !/Loading&#8230;|Loading the|Waiting for today|\bskel\b/.test(src));
    check(`${page}: a price's p comes with the price, not with a dash`, !/<span id="(?:tar|exp)-rate">&#8212;<\/span>p/.test(src));
}
check("the rest of the page is out of sight until then, and the card after it",
      /\.no-reading > :not\(#no-reading\), \.main:not\(\.no-reading\) > #no-reading \{ display: none; \}/.test(sheet));

{
    const on = new Set(["main", "no-reading"]), card = { innerHTML: "" };
    globalThis.DashUI = { esc: s => String(s).replace(/</g, "&lt;") };
    globalThis.document = {
        getElementById: id => (id === "no-reading" ? card : null),
        querySelector: q => (q === ".main.no-reading" && on.has("no-reading") ? { classList: { remove: c => on.delete(c) } } : null),
    };
    EnergyWords.noReading({ status: 503, body: {}, message: "HTTP 503" });
    checkIs("a reading that does not come: the same card says why, in words", card.innerHTML,
            '<h2>Nothing to show yet</h2><p class="muted">The house is not answering.</p>');
    check("and the page stays shut", on.has("no-reading"));
    EnergyWords.firstReading(); EnergyWords.firstReading();
    check("the first reading opens it", !on.has("no-reading"));
    delete globalThis.document; delete globalThis.DashUI;
}

console.log("\nhow long a reading is waited for");
for (const [name, page, shown] of [["Cost", cost, "_costShown"]]) {
    const asked = [];
    const ctx = vm.createContext({ [shown]: null, DashUI: { message: async (n, b, o) => { asked.push([n, b.path, o.pendingMs]); return {}; } } });
    vm.runInContext(fn(page, "async function sigenFetch("), ctx);
    await ctx.sigenFetch("status"); await ctx.sigenFetch("vpp");
    ctx[shown] = { soc: 1 };
    await ctx.sigenFetch("status");
    // 3.109.3: a slow first answer left the page empty until its next poll.
    checkEq(name + ": the first reading is waited for, a card or a later one is not", asked,
            [["sigenApi", "status", 20000], ["sigenApi", "vpp", 3000], ["sigenApi", "status", 3000]]);
}
// Battery plan asks through energy-feed.js, which asks through DashUI.message: how long it waits is battery-page.js's.
check("the plan is waited for too, by the one shared asker", /patient = \{ pendingMs: PENDING_MS \}/.test(read("battery-page.js")) && /feed\.get\('plan', null, patient\)/.test(read("battery-page.js")) && !/sigen_pending/.test(read("plan.html") + read("battery-page.js")));

done();
