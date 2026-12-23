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

const TILE = ["has", "num", "todayWords", "offsetWords", "meterTile"];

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
    const ctx = vm.createContext({ console, esc });
    for (const fn of TILE) vm.runInContext(extractFn(src, fn), ctx);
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
    const ctx = vm.createContext({ console, esc });
    for (const fn of TILE) vm.runInContext(extractFn(mainsSrc, fn), ctx);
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
    vm.runInContext(read("energy-words.js"), mctx);
    for (const fn of ["usedLabel", "totalLabel", "renderEnergy"]) vm.runInContext(extractFn(meterSrc, fn), mctx);
    const card = meter => { mctx.d = { meter: Object.assign({ sources: { today: "energyKwhToday", total: "energyKwhMonth" } }, meter),
        states: [{ name: "energyKwhToday", value: 1.85, display: "1.850 kWh" },
                 { name: "energyKwhMonth", value: 9, display: "9.000 kWh" }] };
        return vm.runInContext("renderEnergy(d)", mctx); };
    const old = card({ todayOf: "2026-12-21", totalMonthOf: "2026-11-30" });
    check("the meter page names the day", old.includes("Used on Monday 21 December <b>1.850 kWh"), old);
    check("with no 'today' on the card", !old.includes("today"), old);
    check("and the month", old.includes("Used in November <b>9.000 kWh"), old);
    const now = card({ todayOf: null, totalMonthOf: null });
    check("unchanged for today and this month", now.includes("Used today <b>") && now.includes("Used this month <b>"), now);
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

    const tile = (name, meter) => { ctx.d = { meter: Object.assign({ state: "live", watts: 5.7, volts: 241.2, amps: 0.05, pf: 0.47, pfSource: "derived",
        lastKnownWatts: null, sources: { watts: "w", volts: "v", amps: "a" } }, meter) };
        const got = new RegExp(">" + name + '</div>\\s*<div class="gauge-big">([^<]*)</div>\\s*<div class="(gauge-sub[^"]*)">([^<]*)<').exec(vm.runInContext("renderStrip(d)", ctx));
        return got && got.slice(1).join(" | "); };
    checkEq("a reading of now, and where it came from", tile("Voltage"), "241.2 V | gauge-sub | as the meter sent it");
    checkEq("a figure worked out says so", tile("Power factor"), "0.47 | gauge-sub | worked out from the other three");
    checkEq("one the meter sent says that", tile("Power factor", { pfSource: "reported" }), "0.47 | gauge-sub | as the meter sent it");
    checkEq("no power factor on a tiny load says why", tile("Power factor", { pf: null, pfSource: "load too small to judge" }), "&#8212; | gauge-sub | too little power to judge");
    checkEq("a meter that does not measure it", tile("Current", { amps: null, sources: { watts: "w" } }), "&#8212; | gauge-sub | not sent by this meter");
    checkEq("one that does and has nothing yet", tile("Current", { amps: null }), "&#8212; | gauge-sub | no reading");
    checkEq("a lamp switched off", tile("Power", { watts: 0, lastKnownWatts: 73.5 }), "0.0 W | gauge-sub | switched off, last sent 73.5 W");
    checkEq("a figure that cannot be right stays in the text colour, with the words in red", tile("Voltage", { volts: 12, voltsImplausible: true }),
            "12.0 V | gauge-sub bad | which cannot be right");
    checkEq("a meter that has stopped: a dash, and its last figure as history", tile("Power", { state: "dead", watts: 793.8 }), "&#8212; | gauge-sub | last sent 793.8 W");
    checkEq("and a last figure that cannot be right is not passed off as good", tile("Voltage", { state: "dead", volts: 12, voltsImplausible: true }),
            "&#8212; | gauge-sub bad | last sent 12.0 V, which cannot be right");
    checkEq("volts withheld as too old stay withheld when it stops", tile("Voltage", { state: "dead", volts: null, voltsNote: "none for over a week" }),
            "&#8212; | gauge-sub | none for over a week");
}

console.log("a meter switched off in Indigo is not drawn as a fault");
{
    const src = read("mains.html");
    const ctx = vm.createContext({ console, esc, sigenOn: () => true });
    for (const fn of TILE) vm.runInContext(extractFn(src, fn), ctx);
    const tile = extra => { ctx.r = Object.assign({ id: 2, name: "Loft Plug", watts: 5, volts: 240, amps: null, pf: null,
        lastKnownWatts: null, todayKwh: null, countedIn: "" }, extra); return vm.runInContext("meterTile(r, null)", ctx); };
    const drawn = h => [h.match(/class="mcard ?(\w*)"/)[1], (h.match(/class="mc-state">([^<]*)</) || [])[1]];
    checkEq("disabled: plain", drawn(tile({ state: "dead", enabled: false, why: "the device is disabled in Indigo" })), ["idle", "The device is disabled in Indigo"]);
    checkEq("not answering: red", drawn(tile({ state: "dead", enabled: true, why: "not answering" })), ["dead", "Not answering"]);
    checkEq("old reading: amber", drawn(tile({ state: "stale", enabled: true, why: "old" })), ["stale", "Old"]);
    checkEq("one that answers has no colour and says nothing of its state", drawn(tile({ state: "live", enabled: true })), ["", undefined]);
    checkEq("an older server that does not say: as before", drawn(tile({ state: "dead", why: "not answering" })), ["dead", "Not answering"]);
    // Red is for a fault, and it is the pale red every other page uses.
    check("a meter that is not answering is a pale red card", /\.mcard\.dead \{ background: var\(--bad-tint\); border-color: var\(--bad-line\); \}/.test(src));
    checkEq("no other card has a colour of its own", src.match(/\.mcard\.(?!dead)\w+[^{]*\{/g), null);
    // The shared sheet leaves a meter card's left edge to the page, so the page draws the hairline and nothing thicker.
    checkEq("and the left edge is the hairline the other three have", src.match(/border-left[^;]*;/g), ["border-left: 1px solid var(--card-line);"]);

    const own = read("meter.html");
    const mctx = vm.createContext({ console, esc, sigenOn: () => true });
    for (const fn of ["has", "num", "renderHero"]) vm.runInContext(extractFn(own, fn), mctx);
    const hero = (enabled, extra) => { mctx.d = { identity: { name: "Loft Plug", enabled }, meter: Object.assign({ state: "dead", watts: 5,
        onState: true, why: enabled ? "the device is not answering" : "the device is disabled in Indigo" }, extra) };
        return vm.runInContext("renderHero(d)", mctx).replace(/\s+/g, " "); };
    check("its own page says it was switched off", hero(false).includes("sent before it was switched off in Indigo, not a reading of now"), hero(false));
    check("with no red chip", !hero(false).includes("chip bad") && hero(false).includes('<div class="chip">Switched off in Indigo</div>'));
    check("nor whether it was on when it was switched off", !hero(false).includes("Switched on") && hero(true).includes("Switched on"));
    check("one that stopped answering still says so, in red", hero(true).includes("sent before it stopped answering, not a reading of now")
          && hero(true).includes('chip bad">The device is not answering<'));
    check("its last figure is not the headline", /class="lead">&#8212;<\/div>\s*<div class="lead-of">last sent 5\.0 W</.test(hero(true)), hero(true));
    check("an old reading is a caution, not a fault", hero(true, { state: "stale", why: "last heard 3 hours ago" }).includes('chip warn">Last heard 3 hours ago<'));
    check("switched on is not good news, and has no colour", !/chip good/.test(own) && hero(true, { state: "live" }).includes('<div class="chip">Switched on</div>'));
}

console.log("how far a meter's voltage usually sits is said beside it");
{
    const src = read("mains.html");
    const ctx = vm.createContext({ console, esc });
    for (const fn of TILE) vm.runInContext(extractFn(src, fn), ctx);
    const tile = (mean, extra) => { ctx.off = mean === null ? null : { meters: { 7: { mean } } };
        ctx.r = Object.assign({ id: 7, name: "Desk Plug", state: "live", watts: 5, volts: 240, amps: 0.02, pf: 0.5, pfSource: "derived",
            lastKnownWatts: null, todayKwh: null, countedIn: "" }, extra); return vm.runInContext("meterTile(r, off)", ctx); };
    check("above the reference", tile(1.306).includes("<span>240.0 V, 1.31 V high</span>"), tile(1.306));
    check("below it, with no sign to work out", tile(-1.42).includes("<span>240.0 V, 1.42 V low</span>"));
    check("the same as it", tile(0.004).includes("<span>240.0 V, level with the inverter</span>"));
    check("none measured, nothing said", tile(null).includes("<span>240.0 V</span>"));
    check("a meter that has stopped keeps it, as history", tile(1.31, { state: "dead", why: "x" }).includes("<span>usually 1.31 V high</span>"));
    check("no engineer's short words", !/\bpf\b|\bcalc\b|RAW/.test(tile(1)) && tile(1).includes("<span>power factor 0.50</span>"));
    const wrong = tile(1, { volts: 12, voltsImplausible: true });
    check("volts that cannot be right say so, and claim no offset", wrong.includes('class="bad">12.0 V, which cannot be right<') && !wrong.includes("high"), wrong);
    check("the last volts a dead meter sent are marked the same way", tile(null, { state: "dead", volts: 12, voltsImplausible: true, why: "x" })
          .includes("last sent 5.0&nbsp;W, 12.0&nbsp;V, which cannot be right"));
    check("a meter with nothing else to say says that", tile(null, { volts: null, amps: null, pf: null }).includes("<span>no other readings</span>"));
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
    const list = meters => { ctx.d = meters; return vm.runInContext("renderMeters(d, null)", ctx).replace(/\s+/g, " "); };
    const named = rows.map((r, i) => ({ ...r, watts: 1, name: "ABCD"[i] }));
    const under = (html, heading) => ((html.split(`<h2 class="sec-label">${heading} `)[1] || "").match(/<div class="mcards">(.*?)<\/div>/) || [])[1];
    checkEq("the ones that answer come first, under a heading that says so", under(list(named), "Answering"), "[A]");
    check("and no heading with nothing under it", !list([named[1]]).includes(">Answering "));
    checkEq("two are listed as not answering", under(list(named), "Not answering"), "[B][C]");
    checkEq("the disabled one is listed as switched off", under(list(named), "Switched off in Indigo"), "[D]");
    checkEq("no heading with nothing under it", [list([named[0], named[3]]).includes("Not answering"),
             list([named[0], named[1]]).includes("Switched off in Indigo")], [false, false]);
}

done();
