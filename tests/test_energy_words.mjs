// Filename:    test_energy_words.mjs
// Description: energy-words.js says times, dates and a reading that did not
//              come as a person says them, for the eight energy pages. No
//              figure may change on the way: a time stays the same time, a
//              signed figure keeps its rounding, and anything that is not a
//              time comes back as it was sent.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_energy_words.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
createRequire(import.meta.url)(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages", "energy-words.js"));
const W = globalThis.EnergyWords;
const NOW = new Date(2030, 0, 15, 12).getTime();

console.log("a time of day");
checkEq("the hours", [0, 60, 120, 719, 720, 780, 1115, 1439, 1440].map(W.at),
        ["midnight", "1am", "2am", "11:59am", "noon", "1pm", "6:35pm", "11:59pm", "midnight"]);
checkEq("no time is a dash, never midnight", [null, "", undefined, NaN, "x"].map(W.at), ["\u2014", "\u2014", "\u2014", "\u2014", "\u2014"]);
checkEq("a clock reading, with or without seconds", ["18:35", "18:35:12", "00:00", "12:00", "07:05", "24:00"].map(W.clock),
        ["6:35pm", "6:35pm", "midnight", "noon", "7:05am", "midnight"]);
checkEq("anything else comes back as it was", ["", "soon", "25:00", "10:75", "1:2", null, undefined].map(W.clock),
        ["", "soon", "25:00", "10:75", "1:2", "", ""]);
for (let m = 0; m < 1440; m++) {
    const hhmm = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const said = W.clock(hhmm), p = /^(\d{1,2})(?::(\d\d))?(am|pm)$/.exec(said);
    const back = said === "midnight" ? 0 : said === "noon" ? 720 : p ? (Number(p[1]) % 12) * 60 + Number(p[2] || 0) + (p[3] === "pm" ? 720 : 0) : -1;
    if (back !== m) { check(`${hhmm} is said as the same minute`, false, said); break; }
    if (m === 1439) check("every minute of the day is said as itself", true);
}

console.log("\ntimes inside a sentence");
checkIs("a range", W.times("Fri 08:00-09:00"), "Fri 8am to 9am");
checkIs("two days keep their dash", W.times("Fri 23:30 \u2013 Sat 00:30"), "Fri 11:30pm \u2013 Sat 12:30am");
checkIs("in the middle of words", W.times("The charge from 02:00 to 05:00, then 07:30:00."), "The charge from 2am to 5am, then 7:30am.");
checkIs("figures that are not times are left", W.times("3.5 kWh, 10:1 and 192.168.1.10:8176"), "3.5 kWh, 10:1 and 192.168.1.10:8176");
checkIs("a time that has its half of the day keeps it", W.times("Mon 28 Sep 05:00 PM-06:30 PM, 12:15 AM and 12:00\u202fPM"), "Mon 28 Sep 5pm to 6:30pm, 12:15am and noon");
checkIs("a gap in a chart's records, once", W.gapWords([{ after: "2030-01-15T10:30:00", minutes: 92 }], "2030-01-15"), "Nothing was recorded for 1 hour 32 minutes after 10:30am. The chart is empty there, and what was used then is in none of its bars.");
checkIs("and more than once", W.gapWords([{ after: "2030-01-14T10:30:00", minutes: 40 }, { after: "2030-01-15T10:30:00", minutes: 20 }], "2030-01-15"), "Nothing was recorded for 1 hour in all, in 2 places. The chart is empty there, and what was used then is in none of its bars.");
checkIs("no gap, no words", W.gapWords([]), "");
checkIs("nothing is nothing", W.times(null), "");

console.log("\na date");
checkIs("this year", W.day("2030-01-02", NOW), "2 Jan");
checkIs("another year says so", W.day("2029-12-22", NOW), "22 Dec 2029");
checkEq("not a date comes back", [W.day("next week", NOW), W.day("2030-13-01", NOW), W.day(null, NOW)], ["next week", "2030-13-01", ""]);
checkIs("a stamp today", W.stamp("2030-01-15 18:38:54", "2030-01-15", NOW), "6:38pm");
checkIs("a stamp on another day", W.stamp("2030-01-14T06:00:00", "2030-01-15", NOW), "6am on 14 Jan");
checkIs("not a stamp comes back", W.stamp("never", "2030-01-15", NOW), "never");

console.log("\na signed figure");
checkEq("plus, a true minus, and nought with neither", [W.signed(1.314, 2, "V"), W.signed(-1.42, 2, "V"), W.signed(-0.001, 2, "V"), W.signed(0, 1)],
        ["+1.31 V", "\u22121.42 V", "0.00 V", "0.0"]);
checkEq("a missing one is a dash, never nought", [W.signed(null, 2, "V"), W.signed("", 1), W.signed(undefined, 1)], ["\u2014", "\u2014", "\u2014"]);
checkIs("hyphens before figures become minuses, words keep theirs", W.minus("-3.2 to -1 degrees, self-use (-4)"), "\u22123.2 to \u22121 degrees, self-use (\u22124)");

console.log("\nwhy a reading did not come");
const err = (message, status, body) => Object.assign(new Error(message), { status, body });
check("a program's own error is never shown", W.why(err("'NoneType' object has no attribute 'id'", 500, { error: "'NoneType' object has no attribute 'id'" }))
      === "the Dashboards plugin met a fault, and its log says what");
for (const e of [err("HTTP 503", 503), err("HTTP 500. Trying", 500), err("Failed to fetch"), err("Load failed"), err("network error: Failed to fetch"),
                 err("The operation was aborted"), err("Unexpected token < in JSON"), err(""), null, "HTTP 404"]) {
    checkIs(`${e && (e.message ?? e)} -> the house is not answering`, W.why(e), "the house is not answering");
}
// The gate asks the web server itself: when that answers and the plugin does not, it is the plugin.
const gated = (reason, e) => { globalThis.DashGate = { reason: () => reason }; const said = W.why(e); delete globalThis.DashGate; return said; };
checkEq("once the gate has found what is silent", ["stopped", "unreachable", ""].map(r => gated(r, err("HTTP 503", 503))).concat(gated("stopped", err("Sigenergy data API unavailable", 502))),
        ["the Dashboards plugin is not answering", "the house is not answering", "the house is not answering", "SigenEnergyManager is not answering"]);
checkIs("the manager still fetching", W.why(err("HTTP 503", 503, { reason: "sigen_pending" })), "the figures are still being fetched");
checkIs("a key the house does not know", W.why(err("Unauthorized Access", 401)), "the house refused this device's key");
checkIs("nor one it will not let in", W.why(err("HTTP 403", 403)), "the house refused this device's key");
checkIs("the manager not answering", W.why(err("Sigenergy data API unavailable", 502)), "SigenEnergyManager is not answering");
checkIs("a sentence the house wrote is kept, without its full stop", W.why(err("SigenEnergyManager is not installed.", 503)), "SigenEnergyManager is not installed");
checkIs("as a sentence", W.whySentence(err("HTTP 503", 503)), "The house is not answering.");

console.log("\nthe way on, and a table");
checkIs("a link is words and a chevron", W.more("plan.html", "The plan"), '<a class="d-more" href="plan.html">The plan<span class="go"></span></a>');
const t = W.table(["Day", 'Paid <span title="x">(£)</span>'], [["Mon", { html: "2", attrs: ' class="good"' }]], true);
check("a stacked cell says which column it is in", t.includes('<td role="cell" data-l="Paid (£)" class="good">2</td>'), t);
check("the first cell is the row's title and says none", t.includes('<td role="cell">Mon</td>'), t);
check("it stays a table to a screen reader", (t.match(/role="(rowgroup|row|columnheader|cell)"/g) || []).length === 8, t);
const plain = W.table(["Day", "Paid"], [["Mon", "2"]]);
check("a plain table has no roles and no names", !/role=|data-l=/.test(plain) && plain.includes('<th scope="col">Paid</th>'), plain);

console.log("\na card drawn again keeps the keyboard's place");
{
    let active = null;
    const button = (name, value) => ({ attributes: [{ name: "class", value: "x" }, { name, value }], getAttribute: n => (n === name ? value : null), focus() { active = this; } });
    let inside = [button("data-sort", "today"), button("data-sort", "week")];
    const box = { contains: el => inside.includes(el), querySelectorAll: sel => inside.filter(b => sel === "[" + b.attributes[1].name + "]") };
    globalThis.document = { get activeElement() { return active; } };
    active = inside[1];
    W.keepFocus(box, () => { inside = [button("data-sort", "week"), button("data-sort", "today")]; active = null; });
    check("the focus goes to the new control that means the same", active === inside[0]);
    const other = button("data-sort", "week");
    active = other;
    W.keepFocus(box, () => { inside = [button("data-sort", "week")]; });
    check("focus somewhere else on the page is left there", active === other);
    active = inside[0];
    W.keepFocus(box, () => { inside = []; active = null; });
    check("a control that has gone takes nothing with it", active === null);
    delete globalThis.document;
}

console.log("\na table wider than its card");
{
    const attrs = {}, on = new Set(), seen = [];
    const el = { scrollWidth: 300, clientWidth: 300, scrollLeft: 0, firstElementChild: null, addEventListener(name, fn) { this[name] = fn; },
                 classList: { toggle: (n, yes) => (yes ? on.add(n) : on.delete(n)) },
                 setAttribute(n, v) { attrs[n] = v; }, removeAttribute(n) { delete attrs[n]; if (n === "tabindex") delete el.tabIndex; } };
    let watch = null, frame = null;
    globalThis.ResizeObserver = class { constructor(fn) { watch = fn; } observe(x) { seen.push(x); } };
    globalThis.requestAnimationFrame = fn => { frame = fn; };
    const state = () => [[...on].sort().join(" "), attrs["aria-label"] || "", el.tabIndex === 0];
    W.scroller(el, "Month by month");
    checkEq("one that fits is left alone, and watched", [state(), seen.length], [["", "", false], 1]);
    el.clientWidth = 200;
    watch();
    checkEq("a change of size is answered in the next frame, not inside the notice (Safari's engine calls that an error)", [state(), typeof frame], [["", "", false], "function"]);
    frame();
    checkEq("then it fades at its edge, the keyboard can move it and it has a name", state(), ["more scrolls", "Month by month, scrolls sideways", true]);
    el.scrollLeft = 50; el.scroll();
    checkEq("moved: its first column stands clear", state()[0], "more moved scrolls");
    el.scrollLeft = 100; el.scroll();
    checkEq("at the end nothing is hidden, so nothing fades", state()[0], "moved scrolls");
    el.clientWidth = 300; el.scrollLeft = 0; watch(); frame();
    checkEq("wide enough again: as it was", state(), ["", "", false]);
    delete globalThis.ResizeObserver; delete globalThis.requestAnimationFrame;
}

console.log("\nthe manager's own reason, as a sentence");
{
    const flux = "supply house: peak window, but the 0.5 kWh still spare is under the 1.0 kWh it takes to start selling again, so the battery runs the house";
    checkIs("its name for what it is doing goes: the words above say it", W.reason(flux),
       "Peak window, but the 0.5 kWh still spare is under the 1.0 kWh it takes to start selling again, so the battery runs the house.");
    checkIs("a label and its dash read as a label", W.reason("cheap window - buying about 28.3 kWh at 15.5p to 100%, of which 16.1 kWh is needed"),
       "Cheap window: buying about 28.3 kWh at 15.5p to 100%, of which 16.1 kWh is needed.");
    checkIs("a clock time as a person says it", W.reason("the 2.0 kWh spare is kept for the Saving Session at 18:30, so it sells then"),
       "The 2.0 kWh spare is kept for the Saving Session at 6:30pm, so it sells then.");
    checkIs("a range of figures keeps its dash", W.reason("about 15 - 20 kWh is spare"), "About 15 - 20 kWh is spare.");
    checkIs("a whole sentence is left as it is", W.reason("Tomorrow is short by about 21 kWh. The battery fills from 2am."), "Tomorrow is short by about 21 kWh. The battery fills from 2am.");
    checkEq("no reason, no words", [W.reason(""), W.reason(null), W.reason(undefined)], ["", "", ""]);
    // Two that tell how the program shares its work, as the manager really sent them.
    const plan = JSON.stringify(JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "forward_plan_live.json"), "utf8"))), sent = [...plan.matchAll(/"reason":"([^"]*)"/g)].map(m => m[1]);
    const rest = sent.filter(t => /^outside the Flux windows/.test(t)), sale = sent.find(t => /holding 51% back$/.test(t)), RUNS = "Outside the cheap hours and the peak, the battery and any sun run the house.";
    checkEq("between the cheap hours and the peak", [rest.length, ...rest.map(W.reason)], [2, RUNS, RUNS]);
    checkEq("with the manager's name for it before it, or worded anew after it", [W.reason("supply house: " + rest[0]), W.reason("Outside the Flux windows, the battery runs the house")], [RUNS, RUNS]);
    checkIs("what a sale keeps back stays in the battery, a Saving Session's part of it too", W.reason(sale), "Peak window: about 7.5 kWh is spare above what the house needs before 2am, selling at 29.0p for a 10.6p margin after losses and wear, keeping 51% in the battery.");
    checkIs("no other holding is touched", W.reason("holding for the sale at 16:00"), "Holding for the sale at 4pm.");
}

console.log("\nthe eight pages, as one");
{
    const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
    const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
    // Its words are in a script of its own on two of them.
    const FAMILY = { energy: ["energy-view.js"], plan: ["plan-view.js"], battery: ["energy-view.js", "battery-page.js"], flow: ["flow-look.js"], cost: [], savings: ["savings-view.js"], plugs: [], mains: [], meter: [] };
    // Rebuilt on dashboards-blocks.css: its h1 is the answer, the family's sheet is gone, and quiet empty lines wait for the first reading.
    const REBUILT = ["energy", "flow", "plan", "battery"];
    const bare = s => s.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
    check("cost: the three bills stand side by side only where each has room for its figures", /@media\(min-width:800px\)\{\.wh-grid\{grid-template-columns:repeat\(3,/.test(read("cost.html")));
    check("savings: a date in a table is never split over two lines", /\.period-table td:first-child:has\(\+ \.what\)[^{]*\{ white-space: nowrap; \}/.test(read("savings.html")));
    // F-034: "Tomorrow surplus 0 kWh" stood there on a night when the plan sold 12.
    check("the spare is tomorrow's sun, not all that will be sold", /Spare sun tomorrow, by the forecast:/.test(read("cost.html")));
    // On a browser set to American English "17:00" came as "05:00 PM" and was then read as five in the morning.
    for (const name of ["energy.html", "plan.html", "battery.html", "battery-page.js", "flow.html", "cost.html", "savings.html", "plugs.html", "mains.html", "meter.html", "energy-calc.js", "energy-words.js",
                        "plan-view.js", "energy-view.js", "savings-view.js", "flow-popups.js", "flow-look.js", "sigen-flow-bridge.js"]) {
        const own = read(name).match(/toLocale(Date|Time)?String\((\)|\[\]|undefined)/g);
        check(name + ": dates, times and thousands are written in UK English, whatever the browser is set to", !own, own);
    }
    for (const [page, own] of Object.entries(FAMILY)) {
        const html = read(page + ".html"), text = bare(html + own.map(read).join("\n"));
        check(`${page}: no spinner, and nothing slides or fades in`, !/spinner|@keyframes|animation\s*:\s*[a-z-]+ [\d.]/.test(text), (/.{30}(?:spinner|@keyframes).{30}/.exec(text) || [""])[0]);
        check(`${page}: one title, from the frame, and it is the page's only h1`, (bare(html).match(/<h1\b/g) || []).length === 1 && (REBUILT.includes(page) ? /<h1 id="ans-title"><span class="d-skel/ : /<div class="hdr-center">\s*<h1(?: id="hdr-name")?>/).test(html));
        check(`${page}: nothing in capitals but initials`, !/>[^<>{}$]*\b(?:RAW|LIVE|TODAY|SOLAR|GRID|HOME|BATTERY|LOAD)\b/.test(text), (/>[^<>{}$]*\b(?:RAW|LIVE|TODAY|SOLAR|GRID|HOME|BATTERY|LOAD)\b/.exec(text) || [""])[0].slice(0, 80));
        const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
        check(`${page}: a keyboard can skip the menu, and in the phone's own app a link stays in it`, /<script src="a11y\.js"><\/script>/.test(html) && /<script src="standalone-nav\.js"><\/script>/.test(html));
        if (REBUILT.includes(page)) checkEq(`${page}: the shared sheets, and none of the old look's`, links.join(), "dashboards-theme.css,dashboards-blocks.css,dashboards-chrome.css");
        else check(`${page}: the family's sheet is there, before the frame's`, links.indexOf("energy-pages.css") > 0 && links.indexOf("energy-pages.css") < links.indexOf("dashboards-chrome.css"), links.join());
        const uses = own.length ? html.indexOf(`src="${own[0]}"`) : html.indexOf("EnergyWords.");
        check(`${page}: its words come before the script that uses them`, html.indexOf('src="energy-words.js"') > 0 && html.indexOf('src="energy-words.js"') < uses);
        const tips = [...html.matchAll(/data-help(?:-title|-free)?="([^"]*)"/g)].map(m => m[1]).join(" ");
        const odd = /\b(?:NOT|AND|ONLY|SoC|SoH|state of charge|bias-corrected|run-rate|addend|ledger|roll-ups?|financials|offset|flagged)\b/.exec(tips);
        check(`${page}: its help words are plain, and none shouts`, !odd, odd && tips.slice(odd.index - 30, odd.index + 40));
        if (page === "cost" || REBUILT.includes(page)) continue;          // drawn whole, with dashes, and filled in
        check(`${page}: before its first reading one quiet line says what it is waiting for`, /class="(?:card muted">|card"><p class="muted">)(?:Reading|Adding|Working)[^<]*(?:&#8230;|\u2026)</.test(html));
    }
}

done();
