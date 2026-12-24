// Filename:    test_flow_look.mjs
// Description: Power flow's picture is another author's card, in this plugin's
//              words and look. Its words are plain and none is in capitals; its
//              dates and times are written as a person says them, whatever the
//              time zone; no word on it is under 12 px; every colour of his
//              that is not part of the photograph is one of the theme's; the
//              page puts its look on each fresh card once, with the shared
//              chooser in place of his list. What the page does with it is in
//              test_flow_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.1 (24-12-2026, the page in the new frame: the three names of a colour are its own, and what it does is tried in its own test)
//
// Run: node tests/test_flow_look.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const CARD = read("sigenergy-flow-card.js"), PAGE = read("flow.html"), THEME = read("dashboards-theme.css");
const cut = (from, to) => {
    const a = CARD.indexOf(from), b = CARD.indexOf(to, a);
    if (a < 0 || b < 0) throw new Error("not found in the card: " + from);
    return CARD.slice(a, b);
};

console.log("\nIts words");
{
    // What the card writes, without his notes: they still use his names.
    const said = CARD.replace(/base64,[A-Za-z0-9+/=]*/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
    const old = ["SigenStor<", "SigenStor ·", ">AC CHARGER", ">DC CHARGER", ">SOLAR", ">HOME", ">GRID", "'SOLAR'", "'LOAD'", "'EVAC'", "'EVDC'", "Power metrics", "Energy statistics",
                 "Solar produced", "Grid imported", "Battery SOC", "PV Strings", "rated capacity", "home consumption", "unmeasured", "Estimated split"];
    checkEq("none of the old ones is left", old.filter(w => said.includes(w)).join(", "), "");
    for (const w of ["Bought from the grid", "Sold to the grid", "Into the battery", "Out of the battery", "Where the energy went", "What the battery holds", "What is using power", "Solar, set by set"]) {
        check(`it says "${w}"`, said.includes(w));
    }
    check("the credit and the licence stay on the page", /Jean-Yves Avenard/.test(PAGE) && /sigenergy-flow-card\.LICENSE\.txt/.test(PAGE));
}

console.log("\nIts dates and times");
{
    const ctx = vm.createContext({ Intl, Math, Map, Object, Number, Date, String });
    vm.runInContext(cut("const zoneFormats", "// First and last instant") + cut("const statWindow", "const statStep") + cut("// BEGIN PLAIN DATES", "// END PLAIN DATES")
                    + "\nthis.sayTime = sayTime; this.statLabel = statLabel;", ctx);
    const UK = "Europe/London";
    const at = (y, m, d, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min);                        // winter, so the UK's clock is UTC
    checkEq("times", [[0, 0], [0, 5], [2, 0], [8, 30], [12, 0], [12, 1], [15, 41], [23, 59]].map(([h, m]) => ctx.sayTime(at(2026, 12, 22, h, m), UK)).join(", "),
            "midnight, 12:05am, 2am, 8:30am, noon, 12:01pm, 3:41pm, 11:59pm");
    checkEq("a summer time is the house's, not Greenwich's", ctx.sayTime(at(2026, 7, 1, 15, 0), UK), "4pm");
    const now = at(2026, 12, 22, 18, 30), label = (range, ...d) => ctx.statLabel(range, new Date(at(...d)), UK, now);
    checkEq("a day", [[2026, 12, 22, 9], [2026, 12, 21, 23, 59], [2026, 12, 20], [2025, 12, 22]].map(d => label("Day", ...d)).join(" | "),
            "Today | Yesterday | Sun 20 Dec | Mon 22 Dec 2025");
    checkEq("a week", [[2026, 12, 22], [2026, 12, 1], [2025, 12, 31]].map(d => label("Week", ...d)).join(" | "),
            "21 to 27 Dec | 30 Nov to 6 Dec | 29 Dec to 4 Jan");
    checkEq("a month", [[2026, 12, 1], [2025, 10, 9]].map(d => label("Month", ...d)).join(" | "), "December | October 2025");
    checkEq("a year, and the lot", [label("Year", 2026, 3, 1), label("Lifetime", 2026, 3, 1)].join(" | "), "2026 | All time");
    checkEq("just after midnight in summer the day before is yesterday, not two days ago",
            ctx.statLabel("Day", new Date(at(2026, 6, 30, 12)), UK, at(2026, 6, 30, 23, 30)), "Yesterday");
    // One clock of his is left to the browser, in the heading the look takes away; the other is a key, never shown.
    const own = CARD.split("\n").filter(l => /toLocale(?:Time|Date)String/.test(l)).map(l => l.trim()).filter(l => !/^this\._text\('stamp', /.test(l) && !/toLocaleDateString\('en-CA'/.test(l));
    checkEq("no date on it is left to the browser's own way of writing one", own.join("; "), "");
}

console.log("\nDays the battery was not recorded");
{
    // F-050: the year's battery totals were short by 43 days, with no word of it.
    const DAY = 86400000, ids = { stat_battery_charge: "c", stat_battery_discharge: "d", stat_pv: "p" };
    const run = async (range, days, lost, answer = {}) => {
        const said = {};
        const ctx = vm.createContext({ Map, Set, Math, Number, Object, Array, Date, STAT_SOURCES: [{ key: "stat_pv" }, { key: "stat_battery_discharge" }], STAT_SINKS: [{ key: "stat_battery_charge" }, { key: null }],
            STAT_PERIODS: { Day: "5minute", Year: "day" }, statWindow: () => [new Date(0), new Date(DAY)], splitIntervals: () => ({ flows: [], totals: {} }) });
        vm.runInContext("this.load = async function " + cut("_loadStatistics() {", "\n    _drawStat() {"), ctx);
        const rows = battery => Array.from({ length: days }, (_, i) => ({ start: i * DAY, change: i, ...(battery && i < lost ? { change: 0, missed: true } : {}) }));
        await ctx.load.call({ _stat: { range, date: new Date(0) }, config: { show_energy_statistics: true }, _statControls() {}, _drawStat() {}, _ent: k => ids[k], _has: id => !!id, _factor: () => 1,
            _id: () => ({}), _text: (id, words) => { said[id] = words; },
            _hass: { callWS: async m => (range === "Day" && m.period !== "day" && !answer.half ? {} : { p: rows(), c: rows(true), d: rows(true), gaps: answer.gaps }),
                     unrecorded: (then, gaps) => "Nothing was recorded for " + gaps.length + " hours" + then } });
        return said.statStatus.replace(/^.*? is an estimate, from /, "");
    };
    checkEq("a year says how many", await run("Year", 271, 43), "daily records. The battery's energy was not recorded on 43 of these 271 days, so its totals are short.");
    checkEq("one day of many", await run("Year", 30, 1), "daily records. The battery's energy was not recorded on 1 of these 30 days, so its totals are short.");
    checkEq("a nought is a record", await run("Year", 30, 0), "daily records.");
    checkEq("a single day answered by its daily record", await run("Day", 1, 1), "daily records. The battery's energy was not recorded that day.");
    checkEq("half hours are not days", await run("Day", 48, 0, { half: true }), "half-hour records.");
    checkEq("a day with half hours missing says so (F-039)", await run("Day", 44, 0, { half: true, gaps: [1, 2] }), "half-hour records. Nothing was recorded for 2 hours, so the totals here are short.");
    checkEq("a day with none missing says nothing", await run("Day", 48, 0, { half: true, gaps: [] }), "half-hour records.");
    const under = async (words, forecast) => {
        const ctx = vm.createContext({}); let said = "";
        vm.runInContext("this.f = function " + cut("_chartStatus() {", "\n    }") + "\n}", ctx);
        ctx.f.call({ _chartForecast: forecast, _hass: words === undefined ? {} : { unrecorded: then => words && words + then }, _text: (_, t) => { said = t; } });
        return said;
    };
    checkEq("and so does the chart of today", await under("Nothing was recorded for 50 minutes after 6:30pm"),
            "Above the line is where power came from, below it where it went. Nothing was recorded for 50 minutes after 6:30pm, so the lines have a gap there.");
    checkEq("nothing missing, nothing said", await under(""), "Above the line is where power came from, below it where it went.");
    checkEq("nor by a house that is only Home Assistant's", await under(undefined), "Above the line is where power came from, below it where it went.");
}

// The look, run on a card that is not there: enough of a page for dress().
class El {
    constructor(tag, doc) { Object.assign(this, { tag, ownerDocument: doc, kids: [], attrs: {}, on: {}, hidden: false, className: "" }); this.classList = { add: c => { this.className = (this.className + " " + c).trim(); } }; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    appendChild(e) { this.kids.push(e); e.parentNode = this; return e; }
    insertBefore(e, next) { const i = next ? this.kids.indexOf(next) : -1; this.kids.splice(i < 0 ? this.kids.length : i, 0, e); e.parentNode = this; return e; }
    get nextSibling() { return this.parentNode.kids[this.parentNode.kids.indexOf(this) + 1] || null; }
    addEventListener(t, f) { (this.on[t] ||= []).push(f); }
    dispatchEvent(ev) { (this.on[ev.type] || []).forEach(f => f(ev)); }
    all() { return this.kids.flatMap(k => [k, ...k.all()]); }
    getElementById(id) { return this.all().find(e => e.id === id) || null; }
    querySelector(c) { return this.all().find(e => (c[0] === "." ? (" " + e.className + " ").includes(" " + c.slice(1) + " ") : e.tag === c)) || null; }
    insertAdjacentHTML() {}
}
class Ev { constructor(type) { this.type = type; } }
const win = { Event: Ev };
vm.runInContext(read("flow-look.js"), vm.createContext({ window: win, Array, String }));
const LOOK = win.FlowLook, CSS = LOOK.css.replace(/\/\*[\s\S]*?\*\//g, "");

function build() {
    const doc = { createElement: tag => new El(tag, doc) }, shadow = new El("#shadow", doc), nav = doc.createElement("div"), select = doc.createElement("select");
    nav.className = "statnav";
    Object.assign(select, { id: "statRange", value: "Day", options: [["Day", "Day"], ["Week", "Week"], ["Month", "Month"], ["Year", "Year"], ["Lifetime", "All time"]].map(([value, textContent]) => ({ value, textContent })) });
    select.setAttribute("aria-label", "How long");
    shadow.appendChild(nav); shadow.appendChild(select);
    return { shadow, nav, select };
}

console.log("\nThe page's look, put on his card");
{
    const { shadow, nav, select } = build();
    const asked = [];
    select.addEventListener("change", () => asked.push(select.value));
    LOOK.dress(shadow);
    LOOK.dress(shadow);
    LOOK.dress(null);
    checkEq("the shared blocks, then the look, once however often it is asked", shadow.kids.filter(k => k.tag === "link" || k.tag === "style").map(k => k.href || k.id).join(), "dashboards-blocks.css,flow-look");
    const box = shadow.kids[shadow.kids.indexOf(select) + 1], buttons = box.kids;
    checkEq("his list is out of sight and the shared chooser is in its place", [select.hidden, box.className, box.attrs.role, box.attrs["aria-label"], nav.className].join(" | "), "true | d-choice | group | How long | statnav d-choice");
    const chosen = () => buttons.filter(b => b.attrs["aria-pressed"] === "true").map(b => b.textContent).join();
    checkEq("a button for each length, the one in force chosen", buttons.map(b => b.textContent).join() + " / " + chosen(), "Day,Week,Month,Year,All time / Day");
    const press = n => buttons[n].dispatchEvent(new Ev("click"));
    press(3);
    checkEq("a press sets his list and tells it", [select.value, asked.join(), chosen()].join(" | "), "Year | Year | Year");
    press(3);
    checkEq("the chosen one pressed again asks nothing", asked.join(), "Year");
    press(4);
    checkEq("his own word for all time is what is sent", asked.join() + " / " + chosen(), "Year,Lifetime / All time");
}

console.log("\nThe ways on");
{
    const { shadow } = build(), make = tag => shadow.ownerDocument.createElement(tag), plain = shadow.querySelector.bind(shadow), boxes = {};
    for (const at of [".sidebar .panel + .panel", ".chartpanel > .charthead", ".statpanel > .charthead", "#pvDialog > .dlg", "#homeDialog > .dlg"]) {
        const box = boxes[at] = make("div");
        box.className = at.slice(at.lastIndexOf(".") + 1);
        box.appendChild(make("h3")); box.appendChild(make("p"));
        check(at + " is in his card", at.match(/[.#][A-Za-z]+/g).every(n => new RegExp(n[0] === "#" ? `id="${n.slice(1)}"` : `class="[^"]*\\b${n.slice(1)}\\b`).test(CARD)));
    }
    shadow.querySelector = c => boxes[c] || plain(c);
    LOOK.dress(shadow);
    checkEq("beside a card's name, and at the foot of a window, the page that says more", Object.values(boxes).map(b => b.kids.map(k => (k.tag === "a" ? k.href + " " + k.textContent : k.tag)).join(", ")).join(" | "),
            "h3, battery.html Battery health, p | h3, plan.html Battery plan, p | h3, energy-history.html Energy history, p | h3, p, solar.html Solar | h3, p, plugs.html Plugs");
}

console.log("\nIts sizes");
{
    check("his own heading, with its clock, is out of sight: the page has a title", /^\.header \{ display: none; \}$/m.test(CSS) && /<div class="header">.*id="stamp"/.test(CARD));
    const sizes = [...CSS.matchAll(/font-size: ([^;}]+)/g)].map(m => m[1]);
    checkEq("the look has only the theme's sizes", sizes.filter(s => !/^var\(--t-[a-z]+\)$/.test(s)).join(), "");
    const drawn = [...cut("    _drawStat() {", "    async _loadHistory()").matchAll(/font-size="([^"]+)"/g), ...CARD.matchAll(/'font-size': ([\d.]+)/g)].map(m => m[1]);
    checkEq("no word in a chart is under 12 px", drawn.filter(s => /^[\d.]+$/.test(s) && Number(s) < 12).join(), "");
    check("and there are words in the charts to look at", drawn.length >= 5, String(drawn.length));
    // His own sheet has smaller ones. Each rule of his that sets one is given a size by the look.
    const his = cut("<style>", "</style>").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\$\{[^{}]*\}/g, "0"), small = [];
    for (const m of his.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const size = /font-size:(?:clamp\()?([\d.]+)px/.exec(m[2]);
        if (size && Number(size[1]) < 12) small.push(...m[1].split(",").map(s => s.trim()));
    }
    const given = s => CSS.split("}").some(r => r.includes("font-size") && r.split("{")[0].split(",").some(x => x.trim().replace(/^:is\(|\)$/g, "") === s));
    check("his small ones are found", small.includes(".node em") && small.includes(".node small"), small.join());
    checkEq("and none is left small", small.filter(s => !given(s) && !/^\.pill|^\.lifetime/.test(s)).join(), "");
}

console.log("\nIts colours");
{
    const styles = vm.runInContext("(" + cut("const STYLES = {", "const styleVars").replace("const STYLES = ", "").trim().replace(/;$/, "") + ")", vm.createContext({}));
    // The photograph and what lies on it keep his: they are made for a picture.
    const PHOTO = /^(node-|fade|scene$|leader$|wire-on$|comet$)/, GONE = /^(card$|card-line$|bar$|tip|pill)/;
    const host = /:host, :host\(\[day\]\) \{([\s\S]*?)\n\}/.exec(CSS)[1], theirs = new Set([...host.matchAll(/--([a-z0-9-]+): var\(/g)].map(m => m[1]));
    checkEq("every one of his outside the photograph is the theme's", Object.keys(styles.day).filter(k => !PHOTO.test(k) && !GONE.test(k) && !theirs.has(k)).join(), "");
    checkEq("by night as well", Object.keys(styles.night).filter(k => !(k in styles.day)).join(), "");
    const known = new Set([...THEME.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]).concat(["--fl-card", "--fl-line", "--fl-bar"], [...theirs].map(k => "--" + k)));
    checkEq("and every name the look uses is one the theme has", [...new Set([...CSS.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]))].filter(n => !known.has(n)).join(), "");
    checkEq("the page hands in the three he has too", (PAGE.match(/--fl-(?:card|line|bar): var\(--(?:card|card-line|bar)\)/g) || []).length, 3);
    check("on the box his card is in", /<div class="d-wrap flow-look">/.test(PAGE) && /\.flow-look \{[^}]*--fl-card/.test(PAGE));
    // White on the drive at the battery's figure was 3.8 to 1 on a phone: the shade is at its full depth up to there.
    check("and deep enough for the readings at its foot", /linear-gradient\(to top, var\(--picture-shade\) 1[6-9]%, transparent 46%\)/.test(CSS));
    check("the photograph is shaded under its words, by night as by day", /(?:^|\n|\})\s*\.scene::after \{[^}]*var\(--picture-shade\)/.test(CSS) && !/:host\(\[day\]\) \.scene::after/.test(CSS));
}

console.log("\nThe page");
{
    const at = f => PAGE.indexOf(`<script src="${f}"></script>`);
    check("the look and the words are there before his card", at("energy-words.js") > 0 && at("energy-words.js") < at("flow-popups.js") && at("flow-look.js") > 0 && at("flow-look.js") < at("sigenergy-flow-card.js"));
    check("each fresh card is dressed", /function markTaps\(\) \{\s*const root = card\.shadowRoot;\s*if \(!root\) return;\s*FlowLook\.dress\(root\);/.test(PAGE));
    check("no empty picture: it is out of sight until it can be drawn", /<sigenergy-flow-card id="card" hidden>/.test(PAGE) && /sigenergy-flow-card\[hidden\] \{ display: none; \}/.test(PAGE));
    check("a failure is a sentence, never a code", !/HTTP|\be\.(?:message|status)\b/.test(PAGE) && (PAGE.match(/EnergyWords\.whySentence\(|EnergyView\.causeSentence\(/g) || []).length === 1);
    check("the windows close with the shared cross", /id="pop-close"[^>]*aria-label="Close"><span data-icon="cross">/.test(PAGE) && /DashIcons\?\.svg\('cross', 20\)/.test(CARD) && /\.dsh-icon \{[^}]*stroke: currentColor/.test(CSS));
}

done("flow look");
