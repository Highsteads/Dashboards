// Filename:    test_fav_page_links.mjs
// Description: Contract test for page-link favourites on the hub (3.68.0).
//
//              THE RULES
//              1. A page link sits among the live tiles in list order, so it
//                 can stand beside the tile it was pinned next to. It is not
//                 sent to the room-shortcut row.
//              2. It is an ANCHOR to the page, flagged readonly so the
//                 favourites click handler lets the browser navigate.
//              3. A typed label wins; without one a known page gets its name.
//              4. Menu and Rooms are in the bar and the list down the left,
//                 so a pinned link to either is not drawn on Home. It stays
//                 in the user's settings. (3.68.0 drew them and hid the two
//                 full-size cards, which Home no longer has.)
// Author:      CliveS & Claude Opus 5.5
// Date:        29-10-2026
// Version:     1.0
//
// Run: node tests/test_fav_page_links.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";
import { loadHome } from "./lib/home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");

function extractFn(s, name) {
    const start = s.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}
function extractConst(s, name) {
    const start = s.indexOf("const " + name + " = {");
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return "var " + s.slice(start + 6, j + 1) + ";"; }
    }
    throw new Error("unbalanced: " + name);
}

console.log("favourites — page links");

// The nav cards exactly as the shipped page writes them.
const host = { id: "favourites", innerHTML: "", style: { display: "" } };
const ctx = vm.createContext({
    console,
    document: { getElementById: id => (id === "favourites" ? host : null) },
    window: { INDIGO_CONFIG: { favourites: [
        { type: "device", id: 1, label: "Qashqai 12V", state: "voltage" },
        { type: "page", page: "flow.html", label: "Sigenergy" },
        { type: "page", page: "menu.html" },
        { type: "page", page: "menu.html?g=rooms" },
        { type: "room", room: "Living Room" },
    ] } },
    escapeAttr: s => String(s == null ? "" : s).replace(/&/g, "&amp;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    DashAction: { repaint: () => {}, truthy: v => v === true },
});
loadHome(ctx);
vm.runInContext("renderFavouritesCard([{ id: 1, name: 'Car', states: { voltage: 12.7 } }])", ctx);
const html = host.innerHTML;
const mainRow = html.slice(0, html.indexOf("fav-grid-rooms"));

check("page links sit in the main row", mainRow.includes("Sigenergy"));
check("in list order, after the reading they were pinned beside",
      mainRow.indexOf("Qashqai") >= 0 && mainRow.indexOf("Qashqai") < mainRow.indexOf("Sigenergy"));
check("they are anchors to the page", mainRow.includes('href="flow.html"'));
check("readonly, so a press navigates", (mainRow.match(/fav-pagelink" data-fav-type="page" data-fav-readonly="1"/g) || []).length === 1);
check("the typed label wins over the page's own name", mainRow.includes(">Sigenergy<") && !mainRow.includes(">Flow<"));
check("the Flow tile says what it opens", mainRow.includes("Power flow"));
check("the room shortcut keeps its own row", html.includes("fav-grid-rooms") && !mainRow.includes("Living Room"));
check("a pinned Menu or Rooms link is not drawn here",
      !html.includes('href="menu.html"') && !html.includes("menu.html?g=rooms"));
check("and stays in the user's settings", ctx.window.INDIGO_CONFIG.favourites.filter(f => /^menu/.test(f.page || "")).length === 2);

// Settings offers every page: each has its own name and an icon here, whatever is offered.
{
    const icons = [];
    ctx.DashIcons = { has: () => false, svg: n => { icons.push(n); return ""; } };
    const offered = ctx.DashNav.favouritePages({ levoitAvailable: true, recordings: true, trips: true }, undefined).filter(p => !/^menu/.test(p.href));
    ctx.window.INDIGO_CONFIG.favourites = offered.map(p => ({ type: "page", page: p.href }));
    vm.runInContext("renderFavouritesCard([])", ctx);
    const said = p => (host.innerHTML.split('href="' + p.href + '"')[1] || "").split("</a>")[0];
    const nameless = offered.filter(p => { const w = said(p), n = ctx.DashNav.page(p.href).name; return p.href !== "flow.html" && !w.includes(">" + n + "<"); });
    check("every page that Settings offers has its name (" + offered.length + ")", offered.length > 15 && !nameless.length, nameless.map(p => p.href).join());
    const file = p => p.href.replace(/\.html.*$/, "");
    check("never the name of its file", !offered.some(p => said(p).includes(">" + file(p) + "<")));
    check("and an icon of its own or its section's", icons.length >= offered.length && !icons.includes("file"), icons.join());
    ctx.DashIcons = { has: () => false, svg: () => "" };
}

ctx.window.INDIGO_CONFIG.favourites = [{ type: "page", page: 'x.html" onclick="evil' }];
vm.runInContext("renderFavouritesCard([])", ctx);
check("a hand-edited page cannot break out of the href", !host.innerHTML.includes('" onclick="'));

done();
