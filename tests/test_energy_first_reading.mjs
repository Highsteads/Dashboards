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
const energy = read("energy.html"), cost = read("cost.html"), sheet = read("energy-pages.css");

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
for (const [page, src, words] of [["energy", energy, "Reading the house&#8217;s energy&#8230;"], ["cost", cost, "Adding up the bills&#8230;"]]) {
    check(`${page}: the page opens as one card that says what it is doing`,
          src.includes(`<main class="main no-reading">\n  <section class="card" id="no-reading"><p class="muted">${words}</p></section>`));
    check(`${page}: nothing in it still says it is loading, and no box stands in for a figure`, !/Loading&#8230;|Loading the|Waiting for today|\bskel\b/.test(src));
    check(`${page}: a price's p comes with the price, not with a dash`, !/<span id="(?:tar|exp)-rate">&#8212;<\/span>p/.test(src));
}
check("the rest of the page is out of sight until then, and the card after it",
      /\.no-reading > :not\(#no-reading, #ev-card, #ev-label\), \.main:not\(\.no-reading\) > #no-reading \{ display: none; \}/.test(sheet));
check("but not the car charger, which answers for itself and is on no other page",
      /<[a-z]+ [^>]*id="ev-card"[^>]*style="[^"]*display:\s*none/.test(energy) && /<\w+ [^>]*id="ev-label"/.test(energy));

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
for (const [name, page, shown] of [["Cost", cost, "_costShown"], ["Energy", energy, "_lastStatus"]]) {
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
check("the plan is waited for too, by the one shared asker", /DashUI\.message\("sigenApi", \{ path: "plan", query: \{\} \}, \{ pendingMs: 20000 \}\)/.test(read("plan.html")) && !/sigen_pending/.test(read("plan.html")));

console.log("\na chart whose records did not come");
{
    const els = {};
    const el = id => els[id] || (els[id] = { id, textContent: "", hidden: false, parentNode: { hidden: false } });
    let reply = null;
    const ctx = vm.createContext({
        document: { hidden: false, getElementById: el, documentElement: { dataset: {} } }, window: {}, console, EnergyWords,
        sigenFetch: async () => reply, currentRange: 24, energyChart: null, dailyChart: null, _solSlots: null, BATTERY_KWH: 10,
        CHART_BASE: { plugins: { tooltip: {} }, scales: { x: { ticks: {} }, y: { ticks: {} } } }, chartColours: () => ({}), cssVar: () => "", fmtT: t => t,
        DashCalc, DashUI: { chartRender: (c, conf) => ({ on: c.id, n: conf.data.labels.length, conf }), serverTime: t => Date.parse(t + "Z"), serverNow: () => ({ ymd: "2030-01-15" }) },
        redrawSankey() {}, renderSolarProgress() {}, renderSolarHours() {}, renderSocSparkline() {},
    });
    vm.runInContext(fn(energy, "function chartWords(") + "\n" + fn(energy, "async function refreshCharts()") + "\n" + fn(energy, "async function refreshDailyChart()"), ctx);
    const state = id => [el(id).parentNode.hidden, el(id + "-words").hidden, el(id + "-words").textContent];
    const refuse = (status, body) => { reply = { ok: false, status, error: { status, body, message: "HTTP " + status } }; };

    refuse(503, { reason: "sigen_pending" });
    await ctx.refreshCharts(); await ctx.refreshDailyChart();
    checkEq("the half hours: no empty box, and why, and when it asks again", state("chart-energy"),
            [true, false, "The half-hour records have not come: the figures are still being fetched. This page asks again in half a minute."]);
    checkEq("the days: the same", state("chart-daily"),
            [true, false, "The daily totals have not come: the figures are still being fetched. This page asks again in half a minute."]);
    // What it says of the next time is what the page does.
    const slow = ["refreshCharts", "refreshDailyChart", "refreshPatterns", "refreshWeekCompare", "refreshExportSync"];
    check("all five are asked for by the poll that asks again in half a minute, and once (F-195)",
          slow.every(f => new RegExp("DashUI\\.poll\\(" + f + ", \\d").test(energy) && !new RegExp("\\n  " + f + "\\(\\);|setInterval\\(" + f).test(energy)));
    check("the four that change once a day are not fetched anew at every glance", slow.slice(1).every(f => new RegExp("DashUI\\.poll\\(" + f + ", [^)]*, DAILY\\)").test(energy)));
    Object.assign(ctx, { setText() {}, renderPatterns() {}, _patPayload: null });
    vm.runInContext(slow.slice(2).map(f => fn(energy, "async function " + f + "()")).join("\n"), ctx);
    checkEq("an answer that does not come is told to that poll", await Promise.all(slow.map(f => ctx[f]())), [false, false, false, false, false]);
    refuse(404, {});
    checkEq("a battery plugin too old to have a card is not asked for it twice a minute", [await ctx.refreshPatterns(), await ctx.refreshExportSync()], [true, true]);

    reply = { ok: true, json: async () => ({ slots: [{ t: "2030-01-15T00:00:00", pv_kwh: 0, soc_end: 50 }] }) };
    await ctx.refreshCharts();
    reply = { ok: true, json: async () => ({ records: [{ date: "2030-01-14", pv_kwh: 1 }] }) };
    await ctx.refreshDailyChart();
    checkEq("the records come: the words go and the charts are drawn",
            [state("chart-energy"), state("chart-daily"), vm.runInContext("energyChart.n", ctx), vm.runInContext("dailyChart.n", ctx)],
            [[false, true, ""], [false, true, ""], 1, 1]);
    refuse(502, null);
    await ctx.refreshCharts(); await ctx.refreshDailyChart();
    checkEq("one already drawn stays when a later question is refused", [state("chart-energy"), state("chart-daily")], [[false, true, ""], [false, true, ""]]);
    check("no word of a gap when there is none", el("chart-energy-gaps").hidden && el("chart-energy-gaps").textContent === "");
    // F-039: ninety-two minutes with no record, 10:30am to 12:02pm.
    const rec = (start, t) => ({ start, t, pv_kwh: 0, home_kwh: 0.5, import_kwh: 0, export_kwh: 0, charge_kwh: 0, discharge_kwh: 0.5, soc_end: 50 });
    reply = { ok: true, json: async () => ({ slots: [rec("2030-01-15T10:00:00", "2030-01-15T10:30:00"), rec("2030-01-15T12:02:00", "2030-01-15T12:30:00")] }) };
    await ctx.refreshCharts();
    checkEq("a gap in the records is said under the chart", [el("chart-energy-gaps").hidden, el("chart-energy-gaps").textContent],
            [false, "Nothing was recorded for 1 hour 32 minutes after 10:30am. The chart is empty there, and what was used then is in none of its bars."]);
    const tip = vm.runInContext("energyChart.conf.options.plugins.tooltip", ctx);
    checkEq("and the bars leave it empty", vm.runInContext("energyChart.conf.data.labels", ctx).map(String), ["2030-01-15T10:30:00", "", "", "", "2030-01-15T12:30:00"]);
    checkEq("a bar says both ends of its half hour, an empty place nothing",
            [tip.callbacks.title([{ dataIndex: 4 }]), tip.callbacks.title([]), tip.filter({ parsed: { y: null } }), tip.filter({ parsed: { y: 0 } })],
            ["2030-01-15T12:02:00 to 12:30pm", "", false, true]);
    // An older plugin sends no start. Its bar still says which day it is of.
    reply = { ok: true, json: async () => ({ slots: [{ t: "2030-01-14T23:30:00", pv_kwh: 0, soc_end: 50 }] }) };
    await ctx.refreshCharts();
    checkIs("with no start it says the end, and its day", vm.runInContext("energyChart.conf.options.plugins.tooltip.callbacks.title([{ dataIndex: 0 }])", ctx), "The half hour to 2030-01-14T23:30:00");
    check("and the word of the gap has gone with it", el("chart-energy-gaps").hidden && el("chart-energy-gaps").textContent === "");
    for (const id of ["chart-energy", "chart-daily"])
        check(`${id} has a place for its words, hidden until wanted`, energy.includes(`<p class="note" id="${id}-words" hidden></p>`));
}

console.log("\ntoday so far");
{
    const draw = (slots, solar, forecast) => {
        const els = {};
        const el = id => els[id] || (els[id] = { id, style: { display: "none" }, clientWidth: 600, innerHTML: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
        const ctx = vm.createContext({
            document: { getElementById: el, documentElement: { dataset: {} } }, DashCalc, EnergyWords,
            _solSlots: slots, _solStatus: { solar, hourly_forecast: forecast }, _solProgSig: "",
            _serverClock: () => ({ todayStr: "2030-01-15", nowMin: 1080 }),
        });
        vm.runInContext(fn(energy, "function drawnWidth(") + "\n" + fn(energy, "function renderSolarProgress()") + "\nrenderSolarProgress();", ctx);
        const svg = el("sol-prog-svg");
        const line = /<polyline points="([^"]*)"[^>]*stroke="var\(--e-solar\)"/.exec(svg.innerHTML);
        return { shown: [svg.style.display, el("sol-prog-head").style.display], dots: (svg.innerHTML.match(/<circle/g) || []).length,
                 points: line ? line[1].split(" ").length : 0 };
    };
    const forecast = { "10:00": 1, "11:00": 2, "12:00": 1 }, made = { actual_today_kwh: 3.2 };
    const slot = (t, kwh) => ({ t: "2030-01-15T" + t, pv_kwh: kwh });
    checkEq("no half-hour records: the total as a dot, and no line from midnight", draw(null, made, forecast), { shown: ["", ""], dots: 1, points: 0 });
    checkEq("yesterday's records only: the same", draw([{ t: "2030-01-14T12:00:00", pv_kwh: 4 }], made, forecast), { shown: ["", ""], dots: 1, points: 0 });
    checkEq("today's records: the line, up to the dot", draw([slot("10:00:00", 1), slot("10:30:00", 1), slot("11:00:00", 1)], made, forecast), { shown: ["", ""], dots: 1, points: 5 });
    checkEq("a house with no solar and no forecast: neither the drawing nor its title", draw(null, {}, null), { shown: ["none", "none"], dots: 0, points: 0 });
}
checkIs("its title and its drawing start hidden", (energy.match(/id="sol-prog-(?:head|svg)" style="display:none"/g) || []).length, 2);
done();
