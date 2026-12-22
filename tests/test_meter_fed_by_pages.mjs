// Filename:    test_meter_fed_by_pages.mjs
// Description: The page half of "one plug fed by another" (meterFedBy): the
//              Plugs row and the Mains tile say which meter a figure is counted
//              in, and Settings keeps the pairs through a save. Runs the
//              shipped functions out of the three pages.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_meter_fed_by_pages.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function extractFn(s, name) {
    const start = s.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) return `function ${name}() { throw new Error("${name} is not on the page"); }`;
    let depth = 0;
    for (let j = s.indexOf("{", s.indexOf(")", start)); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

console.log("the Plugs page says where a fed plug is counted");
{
    const src = read("plugs.html");
    const content = { innerHTML: "" };
    const ctx = vm.createContext({ console, esc, drawChart: () => {}, chosen: null, sortBy: "month",
        PERIODS: [["today", "Today", "Today"], ["month", "30 days", "30 days"]],
        document: { getElementById: () => content } });
    for (const fn of ["money", "kwh", "listWords", "splitPlugs", "cellWords", "sumCell", "render"]) vm.runInContext(extractFn(src, fn), ctx);
    const span = k => ({ kwh: k, pence: k * 15, unpriced: false });
    const plug = (id, name, extra) => Object.assign({ id, name, room: "Study", answering: true, removed: false,
        today: span(1), month: span(30), since: null, countedIn: "" }, extra);
    ctx.data = { plugs: [plug(1, "Power Station Plug"), plug(2, "Disk Station Plug", { countedIn: "Power <Station> Plug" })],
        totals: { today: span(1), month: span(30) }, days: [], daily: [], rate: null, unpricedDays: 0 };
    vm.runInContext("render()", ctx);
    check("under the fed plug's name", content.innerHTML.includes("Study · counted in Power &lt;Station> Plug</div>"),
          content.innerHTML.slice(0, 200));
    check("and under no other", content.innerHTML.split("counted in ").length === 2);
}

console.log("the Mains tile says it too");
{
    const src = read("mains.html");
    const ctx = vm.createContext({ console, esc, I: () => "" });
    for (const fn of ["has", "num", "signed", "meterTile"]) vm.runInContext(extractFn(src, fn), ctx);
    const row = extra => Object.assign({ id: 2, name: "Disk Station Plug", state: "live", watts: 35, volts: null,
        amps: null, pf: null, lastKnownWatts: null, todayKwh: null, countedIn: "" }, extra);
    const tile = r => { ctx.r = r; return vm.runInContext("meterTile(r, null)", ctx); };
    check("a fed meter names its feeder", tile(row({ countedIn: "Power & Plug" })).includes("<span>counted in Power &amp; Plug</span>"));
    check("an ordinary one says nothing", !tile(row({})).includes("counted in"));
    check("one that is not answering says nothing", !tile(row({ state: "dead", countedIn: "Power Plug" })).includes("counted in"));
}

console.log("Settings keeps the pairs through a save");
{
    const src = read("settings.html");
    const ctx = vm.createContext({ console, esc, window: { _meterDevices: [{ id: 1, name: "Power Station Plug" }, { id: 2, name: "Disk Station Plug" }] },
        DEVNAMES: { 9: "Old Plug" } });
    for (const fn of ["fedByOptions", "collectFedBy"]) vm.runInContext(extractFn(src, fn), ctx);
    const run = (expr, vars) => { Object.assign(ctx, vars); return JSON.parse(JSON.stringify(vm.runInContext(expr, ctx) ?? null)); };
    const form = rows => ({ querySelector: sel => sel !== "#fedby-list" ? null : { querySelectorAll: () => rows.map(([c, p]) => ({
        querySelector: s => ({ value: s === ".fedby-child" ? c : p }) })) } });
    checkEq("no card, so the stored pairs ride through", run("collectFedBy(root)", { root: { querySelector: () => null } }), null);
    checkEq("the rows as a map", run("collectFedBy(root)", { root: form([["2", "1"]]) }), { 2: 1 });
    checkEq("an untouched blank row is left out", run("collectFedBy(root)", { root: form([["", ""]]) }), {});
    for (const [rows, words, label] of [
        [[["2", ""]], "choose both", "half a row is refused, not dropped"],
        [[["", "1"]], "choose both", "so is the other half"],
        [[["2", "1"], ["2", "9"]], "two others", "one meter, two feeders, is refused"],
    ]) {
        let said = "";
        try { run("collectFedBy(root)", { root: form(rows) }); } catch (e) { said = e.message; }
        check(label, said.includes(words), said);
    }
    const opts = run("fedByOptions(c)", { c: "9" });
    check("a stored device that has gone is still offered, and chosen",
          opts.includes('<option value="9" selected>Old Plug (not a meter now)</option>'), opts);
    check("a listed one is chosen by id", run("fedByOptions(c)", { c: 2 }).includes('<option value="2" selected>Disk Station Plug</option>'));

    check("the card is on the page", /main\.appendChild\(renderFedBy\(\)\)/.test(src));
    check("and the save sends it", /const fedBy = collectFedBy\(main\);/.test(src) && /\{ meterFedBy: fedBy \}/.test(src));
    check("with the list from the server", /window\._meterDevices = Array\.isArray\(res\.meterDevices\)/.test(src));
}

done();
