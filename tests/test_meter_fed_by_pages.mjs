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
    for (const fn of ["money", "kwh", "listWords", "splitPlugs", "cellWords", "missingWords", "disagreeWords", "disagreeNote", "sumCell", "render"]) vm.runInContext(extractFn(src, fn), ctx);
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
    for (const fn of ["has", "num", "signed", "todayWords", "meterTile"]) vm.runInContext(extractFn(src, fn), ctx);
    const row = extra => Object.assign({ id: 2, name: "Disk Station Plug", state: "live", watts: 35, volts: null,
        amps: null, pf: null, lastKnownWatts: null, todayKwh: null, countedIn: "" }, extra);
    const tile = r => { ctx.r = r; return vm.runInContext("meterTile(r, null)", ctx); };
    check("a fed meter names its feeder", tile(row({ countedIn: "Power & Plug" })).includes("<span>counted in Power &amp; Plug</span>"));
    check("an ordinary one says nothing", !tile(row({})).includes("counted in"));
    check("one that is not answering says nothing", !tile(row({ state: "dead", countedIn: "Power Plug" })).includes("counted in"));
}

// Just enough of a page for the Settings card: el() builds real nodes from the
// card's own markup, so rows are drawn, pressed and read as the browser would.
function node(tag, attrs) {
    const n = { tag, attrs, kids: [], parent: null, on: {} };
    const walk = x => x.kids.flatMap(k => [k, ...walk(k)]);
    const hit = sel => x => sel[0] === "#" ? x.attrs.id === sel.slice(1) : (x.attrs.class || "").split(" ").includes(sel.slice(1));
    n.querySelector = sel => walk(n).find(hit(sel)) || null;
    n.querySelectorAll = sel => walk(n).filter(hit(sel));
    n.appendChild = k => { k.parent = n; n.kids.push(k); return k; };
    n.remove = () => { n.parent.kids.splice(n.parent.kids.indexOf(n), 1); };
    n.addEventListener = (ev, fn) => { n.on[ev] = fn; };
    let chosen = null;
    Object.defineProperty(n, "value", {
        set: v => { chosen = String(v); },
        get: () => {
            if (chosen !== null) return chosen;
            const options = n.kids.filter(k => k.tag === "option");
            const o = options.find(k => "selected" in k.attrs) || options[0];
            return o ? o.attrs.value : "";
        },
    });
    return n;
}
function el(html) {
    const root = node("root", {});
    let at = root;
    for (const [, close, tag, rest] of html.matchAll(/<(\/?)([a-z0-9]+)([^<>]*)>/gi)) {
        if (close) { at = at.parent; continue; }
        const attrs = {};
        for (const [, k, v] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[k] = v === undefined ? "" : v;
        const n = at.appendChild(node(tag, attrs));
        if (tag !== "input" && tag !== "br") at = n;
    }
    return root.kids[0];
}

console.log("Settings keeps the pairs through a save");
{
    const src = read("settings.html");
    const meters = [{ id: 1, name: "Power Station Plug" }, { id: 2, name: "Disk Station Plug" }, { id: 3, name: "Router Plug" }];
    const ctx = vm.createContext({ console, esc, el, cfg: {}, window: { _meterDevices: meters }, DEVNAMES: { 9: "Old Plug" } });
    for (const fn of ["fedByName", "fedByOptions", "fedByRow", "renderFedBy", "collectFedBy"]) vm.runInContext(extractFn(src, fn), ctx);
    const plain = v => JSON.parse(JSON.stringify(v ?? null));
    const draw = stored => { ctx.cfg = { meterFedBy: stored }; return vm.runInContext("renderFedBy()", ctx); };
    const collect = root => { ctx.root = root; return plain(vm.runInContext("collectFedBy(root)", ctx)); };
    const rows = card => card.querySelectorAll(".fedby-row");
    const press = n => n.on.click();
    const set = (row, child, parent) => { row.querySelector(".fedby-child").value = child; row.querySelector(".fedby-parent").value = parent; };

    checkEq("no card, so the stored pairs ride through", collect({ querySelector: () => null }), null);
    checkEq("nothing stored collects as nothing", collect(draw(undefined)), {});
    const stored = { 2: 1, 3: 2, 9: 1 };
    const card = draw(stored);
    checkEq("the stored marks are drawn and collected back unchanged", collect(card), stored);
    press(card.querySelector("#fedby-add"));
    check("Add puts a blank row on the card", rows(card).length === 4);
    checkEq("and a blank row is left out", collect(card), stored);
    set(rows(card)[3], "1", "3");
    let said = "";
    try { collect(card); } catch (e) { said = e.message; }
    check("a circle is named in plain words", /(Power Station|Disk Station|Router) Plug is fed round in a circle/.test(said), said);
    check("with no key name or id", !/meterFedBy|device \d|\b\d+\b/.test(said), said);
    press(rows(card)[3].querySelector(".fedby-del"));
    checkEq("Remove takes the row off", collect(card), stored);
    press(rows(card)[0].querySelector(".fedby-del"));
    checkEq("and its mark", collect(card), { 3: 2, 9: 1 });

    const bad = (label, child, parent, words) => {
        const c = draw({});
        press(c.querySelector("#fedby-add"));
        set(rows(c)[0], child, parent);
        let got = "";
        try { collect(c); } catch (e) { got = e.message; }
        check(label, got.includes(words), got);
    };
    bad("half a row is refused, not dropped", "2", "", "choose both");
    bad("so is the other half", "", "1", "choose both");
    bad("a meter fed by itself is named", "2", "2", "Disk Station Plug cannot be fed by itself");
    const two = draw({ 2: 1 });
    press(two.querySelector("#fedby-add"));
    set(rows(two)[1], "2", "3");
    said = "";
    try { collect(two); } catch (e) { said = e.message; }
    check("one meter, two feeders, is refused", said.includes("two others"), said);
    ctx.c = "9";
    check("a stored device that has gone is still offered, and chosen",
          vm.runInContext("fedByOptions(c)", ctx).includes('<option value="9" selected>Old Plug (not a meter now)</option>'));

    check("the card is on the page", /main\.appendChild\(renderFedBy\(\)\)/.test(src));
    check("and the save sends it", /const fedBy = collectFedBy\(main\);/.test(src) && /\{ meterFedBy: fedBy \}/.test(src));
    check("with the list from the server", /window\._meterDevices = Array\.isArray\(res\.meterDevices\)/.test(src));
}

console.log("the foot of the Plugs page says what is listed");
check("switches and dimmers too", read("plugs.html").includes("Every plug, switch and dimmer that measures its own energy"));

console.log("a figure that belongs to another day is not called today's");
{
    const mainsSrc = read("mains.html");
    const ctx = vm.createContext({ console, esc, I: () => "" });
    for (const fn of ["has", "num", "signed", "todayWords", "meterTile"]) vm.runInContext(extractFn(mainsSrc, fn), ctx);
    const iso = back => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - back);
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const long = (back, opts) => new Date(iso(back) + "T12:00:00").toLocaleDateString("en-GB", opts);
    const tile = todayOf => { ctx.r = { id: 2, name: "Washer", state: "live", watts: 1, volts: null, amps: null, pf: null,
        lastKnownWatts: null, todayKwh: 1.85, todayOf, countedIn: "" }; return vm.runInContext("meterTile(r, null)", ctx); };
    const yesterday = tile(iso(1));
    check("the card names the weekday", yesterday.includes("1.85 kWh on " + long(1, { weekday: "long" }))
          && !yesterday.includes("kWh today"), yesterday);
    check("a week or more back, the date", tile(iso(8)).includes("1.85 kWh on " + long(8, { day: "numeric", month: "long" })));
    check("today's is still today's", tile(null).includes("1.85 kWh today"));
    check("and so is the installed server's, which says nothing", tile(undefined).includes("1.85 kWh today"));

    const meterSrc = read("meter.html");
    const mctx = vm.createContext({ console, esc, plural: (n, w) => w });
    for (const fn of ["usedLabel", "totalLabel", "renderEnergy"]) vm.runInContext(extractFn(meterSrc, fn), mctx);
    const card = meter => { mctx.d = { meter: Object.assign({ sources: { today: "energyKwhToday", total: "energyKwhMonth" } }, meter),
        states: [{ name: "energyKwhToday", value: 1.85, display: "1.850 kWh" },
                 { name: "energyKwhMonth", value: 9, display: "9.000 kWh" }] };
        return vm.runInContext("renderEnergy(d)", mctx); };
    const old = card({ todayOf: "2026-12-21", totalMonthOf: "2026-11-30" });
    check("the meter page names the day", old.includes("Used on Monday 21 December<b>1.850 kWh"), old);
    check("with no 'today' on the card", !old.includes("today"), old);
    check("and the month", old.includes("Used in November<b>9.000 kWh"), old);
    const now = card({ todayOf: null, totalMonthOf: null });
    check("unchanged for today and this month", now.includes("Used today<b>") && now.includes("Used this month<b>"), now);
}

console.log("volts that have not been sent for a week are said to be missing");
{
    const src = read("meter.html");
    const ctx = vm.createContext({ console, esc });
    for (const fn of ["has", "num", "renderStrip"]) vm.runInContext(extractFn(src, fn), ctx);
    ctx.d = { meter: { state: "live", watts: 5.7, volts: null, amps: null, pf: null, lastKnownWatts: null,
                       voltsImplausible: false, voltsNote: "none for over a week" } };
    const html = vm.runInContext("renderStrip(d)", ctx);
    check("a dash and why", /Voltage<\/div>\s*<div class="gauge-big">&#8212;<\/div>\s*<div class="gauge-sub">none for over a week</.test(html), html);
}

console.log("a meter switched off in Indigo is not drawn as a fault");
{
    const src = read("mains.html");
    const ctx = vm.createContext({ console, esc, I: () => "", sigenOn: () => true });
    for (const fn of ["has", "num", "signed", "todayWords", "meterTile"]) vm.runInContext(extractFn(src, fn), ctx);
    const tile = extra => { ctx.r = Object.assign({ id: 2, name: "Loft Plug", watts: 5, volts: 240, amps: null, pf: null,
        lastKnownWatts: null, todayKwh: null, countedIn: "" }, extra); return vm.runInContext("meterTile(r, null)", ctx); };
    const drawn = h => [h.match(/class="mcard ?(\w*)"/)[1], h.match(/class="dot (\w+)"/)[1]];
    checkEq("disabled: grey", drawn(tile({ state: "dead", enabled: false, why: "the device is disabled in Indigo" })), ["idle", "idle"]);
    checkEq("not answering: red", drawn(tile({ state: "dead", enabled: true, why: "not answering" })), ["dead", "off"]);
    checkEq("old reading: amber", drawn(tile({ state: "stale", enabled: true, why: "old" })), ["stale", "stale"]);
    checkEq("live: green", drawn(tile({ state: "live", enabled: true })), ["", "on"]);
    checkEq("an older server that does not say: as before", drawn(tile({ state: "dead", why: "not answering" })), ["dead", "off"]);
    check("the grey tile has its own rule", /\.mcard\.idle\{border-left-color:var\(--off-color\)\}/.test(src));

    const own = read("meter.html");
    const mctx = vm.createContext({ console, esc, I: () => "", sigenOn: () => true });
    for (const fn of ["has", "num", "renderHero"]) vm.runInContext(extractFn(own, fn), mctx);
    const hero = enabled => { mctx.d = { identity: { name: "Loft Plug", enabled }, meter: { state: "dead", watts: 5,
        onState: null, why: enabled ? "the device is not answering" : "the device is disabled in Indigo" } };
        return vm.runInContext("renderHero(d)", mctx).replace(/\s+/g, " "); };
    check("its own page says it was switched off", hero(false).includes("sent before it was switched off in Indigo, not a reading of now"), hero(false));
    check("with no red chip", !hero(false).includes("chip bad") && hero(false).includes("Communication disabled"));
    check("one that stopped answering still says so, in red", hero(true).includes("sent before it stopped answering, not a reading of now")
          && hero(true).includes('chip bad">the device is not answering<'));
}

console.log("switched off is not the same as not answering");
{
    const src = read("mains.html");
    const ctx = vm.createContext({ console, esc, sigenOn: () => true, refMissingWhy: () => "" });
    for (const fn of ["has", "num", "plural", "answeringWords", "renderStrip", "renderStripMetersOnly"])
        vm.runInContext(extractFn(src, fn), ctx);
    const rows = [{ state: "live", enabled: true }, { state: "dead", enabled: true }, { state: "stale", enabled: true },
                  { state: "dead", enabled: false }];
    const sub = (fn, meters) => { ctx.d = { meters, meteredWatts: 5, reference: null }; return vm.runInContext(fn + "(d)", ctx); };
    for (const fn of ["renderStrip", "renderStripMetersOnly"]) {
        check(fn + ": both kinds are counted", sub(fn, rows).includes(">2 not answering, 1 switched off<"), sub(fn, rows));
        check(fn + ": one alone", sub(fn, [rows[0], rows[3]]).includes(">1 switched off<"));
        check(fn + ": or the other", sub(fn, [rows[0], rows[1]]).includes(">1 not answering<"));
        check(fn + ": and all answering", sub(fn, [rows[0]]).includes(">all answering<"));
    }

    /* ... and the list below says the same as the strip above it. */
    ctx.meterTile = r => `[${r.name}]`;
    vm.runInContext(extractFn(src, "renderMeters"), ctx);
    const list = meters => { ctx.d = meters; return vm.runInContext("renderMeters(d, null, 900)", ctx).replace(/\s+/g, " "); };
    const named = rows.map((r, i) => ({ ...r, watts: 1, name: "ABCD"[i] }));
    const under = (html, heading) => ((html.split(`>${heading}</div>`)[1] || "").match(/<div class="mcards">(.*?)<\/div>/) || [])[1];
    checkEq("two are listed as not answering", under(list(named), "Not answering"), "[B][C]");
    checkEq("the disabled one is listed as switched off", under(list(named), "Switched off in Indigo"), "[D]");
    checkEq("no heading with nothing under it", [list([named[0], named[3]]).includes("Not answering"),
             list([named[0], named[1]]).includes("Switched off in Indigo")], [false, false]);
}

done();
