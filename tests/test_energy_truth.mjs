// Filename:    test_energy_truth.mjs
// Description: The Energy page says what was measured (3.73.5, review
//              26-11-2026):
//                - today's flow diagram invented a LOSSES figure and said
//                  "the counters disagree" on every day the battery sold at
//                  the peak and the grid fed the house (every Flux day);
//                - three of the manager's actions had no words, so the page
//                  printed their raw codes;
//                - a free hour still being measured read "Nothing owed,
//                  every free hour is settled";
//                - a failing Axle feed read "Standby";
//                - readings held over from before the inverter link dropped
//                  were stamped as live.
//              And four figures that told the wrong story (22-12-2026):
//                - money that is mostly the battery and the cheap rate was
//                  called "from solar";
//                - the battery's change since midnight was not listed among
//                  the parts of the day's saving;
//                - the battery at sunrise left out the charge still to come;
//                - the energy flow split a whole day's totals at once, so a
//                  day that charged at noon and sold at 5pm showed energy
//                  "lost" and nothing from the battery to the house.
//              Fixtures are made-up round numbers.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_energy_truth.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, checkOk, done } from "./lib/check.mjs";
import { houseContext } from "./lib/home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const ctx = { console, window: {}, Math, Date, JSON, String, Number, isFinite, isNaN, parseFloat, parseInt };
vm.createContext(ctx);
vm.runInContext(read("energy-calc.js"), ctx);
const C = ctx.window.DashCalc;
const near = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;

console.log("today's flow: a day the battery sold at the peak");
// 25-Nov-2026, a Flux day: 28.0 kWh into the battery, 26.4 out, 31.8 imported, 11.1 exported.
const f = C.computeFlows({ pv_kwh: 4.7, import_kwh: 31.8, export_kwh: 11.1, home_kwh: 23.8 }, 28.0, 26.4);
check("no losses are invented", f.loss < 0.05, "loss " + f.loss.toFixed(2));
check("no use is left without a source", f.unmet < 0.05, "unmet " + f.unmet.toFixed(2));
check("every source is spent", near(f.s2l + f.s2b + f.s2g, 4.7) && near(f.b2l + f.b2g, 26.4) && near(f.g2l + f.g2b, 31.8),
      JSON.stringify({ s: f.s2l + f.s2b + f.s2g, b: f.b2l + f.b2g, g: f.g2l + f.g2b }));
check("every sink is filled", near(f.s2l + f.b2l + f.g2l, 23.8) && near(f.s2b + f.g2b, 28.0) && near(f.s2g + f.b2g, 11.1));
check("the battery's sale and the grid's share of the house are both shown", f.b2g > 10 && f.g2l > 3);
check("no ribbon is negative", [f.s2l, f.s2b, f.s2g, f.b2l, f.b2g, f.g2l, f.g2b].every(v => v >= 0));

console.log("\ntoday's flow: real disagreements are still said");
const lossy = C.computeFlows({ pv_kwh: 10, import_kwh: 0, export_kwh: 0, home_kwh: 8 }, 0, 0);
check("solar with nowhere to go is still a loss", near(lossy.loss, 2) && lossy.unmet < 0.01);
const short = C.computeFlows({ pv_kwh: 2, import_kwh: 0, export_kwh: 0, home_kwh: 8 }, 0, 0);
check("use with no source is still called out", near(short.unmet, 6) && short.loss < 0.01);
const plain = C.computeFlows({ pv_kwh: 20, import_kwh: 1, export_kwh: 6, home_kwh: 10 }, 8, 3);
check("a summer day keeps its order, and its one imported kWh goes to the house rather than nowhere",
      near(plain.s2l, 9) && near(plain.s2b, 8) && near(plain.s2g, 3) && near(plain.b2g, 3) && near(plain.g2l, 1)
      && plain.loss < 0.01 && plain.unmet < 0.01, JSON.stringify(plain));
const noImport = C.computeFlows({ pv_kwh: 20, import_kwh: 0, export_kwh: 5, home_kwh: 10 }, 8, 3);
check("with nothing imported nothing is moved", near(noImport.s2l, 10) && near(noImport.s2b, 8) && near(noImport.s2g, 2) && near(noImport.b2g, 3));

console.log("\nfree hours still being measured");
const s1 = C.octopusSummary({ free_hour_credits: [{ state: "measuring", owed_p: null }] });
checkEq("a measuring hour is open, with nothing yet known to be owed", [s1.openClaims, s1.owedP, s1.unknownClaims], [1, 0, 1]);
const s2 = C.octopusSummary({ free_hour_credits: [{ state: "awaiting", owed_p: 265 }, { state: "paid", owed_p: 0 }] });
checkEq("an awaited credit is counted as before", [s2.openClaims, s2.owedP, s2.unknownClaims], [1, 265, 0]);
checkEq("nothing open", C.octopusSummary({ free_hour_credits: [{ state: "paid" }, { state: "nothing_due" }] }).openClaims, 0);
checkEq("the words for it", [C.owedWords(s1), C.owedWords(s2), C.owedWords({ openClaims: 0, owedP: 0, unknownClaims: 0 })],
        [["Being worked out", "waiting for the meter reading"], ["£2.65", "waiting for Octopus to credit it"], ["Nothing", "every free hour is settled"]]);

console.log("\nthe page's words");
const page = read("energy.html");
for (const code of ["vpp_export", "saving_session", "happy_hour_import"]) {
    check(`${code} has a label`, new RegExp(code + ":\\s+'[A-Z]").test(page));
    check(`${code} has words in the Flow pop-up`, new RegExp(code + ":\\s+'[A-Z]").test(read("flow-popups.js")));
}
check("the VPP chip compares with the state the manager really sends", /=== 'active' \? 'warn'/.test(page) && !/'vpp_active'/.test(page));
check("a failing Axle feed is not 'Standby'", /api_status && d\.vpp\.api_status !== 'OK'/.test(page) && /Feed failing/.test(page));
check("readings from before the inverter link dropped are not stamped as live",
      /const linkDown = !!\(d\.flags && d\.flags\.modbus_connected === false\);/.test(page) && /if \(!linkDown\) _liveness\.mark\(\);/.test(page));
check("the Octopus card uses the shared words", /DashCalc\.owedWords\(sum\)/.test(page));

console.log("\nweek on week, where the grid filled the battery");
{
    const from = page.indexOf("const _winSum = "), to = page.indexOf("document.querySelectorAll('#pm-tabs button')");
    const els = {}, el = id => (els[id] = els[id] || { style: {}, innerHTML: "", textContent: "" });
    const table = async week => {        // week: [home, import] for the last seven days, the seven before and the seven a year ago
        const day = i => new Date(Date.parse("2030-06-30T12:00:00Z") - i * 86400000).toISOString().slice(0, 10), records = [];
        for (let i = 370; i >= 0; i--) { const w = i < 7 ? 0 : i < 14 ? 1 : i >= 364 ? 2 : 1; records.push({ date: day(i), pv_kwh: 3, grid_export_kwh: 1, home_kwh: week[w][0] / 7, grid_import_kwh: week[w][1] / 7 }); }
        const run = vm.createContext({ document: { hidden: false, getElementById: el }, DashCalc: C, Map, Date, Math, String, console,
            EnergyWords: { table: (heads, rows) => JSON.stringify(rows) }, sigenFetch: async () => ({ ok: true, json: async () => ({ records }) }) });
        vm.runInContext(page.slice(from, to), run);
        await vm.runInContext("refreshWeekCompare()", run);
        return JSON.parse(el("wow-table").innerHTML).find(r => r[0] === "Self-sufficiency").slice(1).map(c => c.trim());
    };
    const gaps = async (unknown, home) => {      // the newest day bought 60 kWh for the battery, and what the house used that day is not known
        const day = i => new Date(Date.parse("2030-06-30T12:00:00Z") - i * 86400000).toISOString().slice(0, 10), records = [];
        for (let i = 13; i >= 0; i--) records.push({ date: day(i), pv_kwh: 3, grid_export_kwh: 1, home_kwh: 20, grid_import_kwh: 10 });
        Object.assign(records[13], { home_kwh: home, grid_import_kwh: 60, energy_unknown: unknown });
        const run = vm.createContext({ document: { hidden: false, getElementById: el }, DashCalc: C, Map, Date, Math, String, console, EnergyWords: { table: (heads, rows) => JSON.stringify(rows) }, sigenFetch: async () => ({ ok: true, json: async () => ({ records }) }) });
        vm.runInContext(page.slice(from, to), run); await vm.runInContext("refreshWeekCompare()", run);
        return JSON.parse(el("wow-table").innerHTML).find(r => r[0] === "Self-sufficiency")[1].replace(/<[^>]+>/g, " ").trim().split(" ")[0];
    };
    checkEq("a day whose use is not known is left out of both sums", [await gaps([], null), await gaps(["home"], 0), await gaps(["home", "gridImport"], 0), await gaps([], 20)], ["50.0%", "50.0%", "50.0%", "14.3%"]);
    const week = more => new Map(Array.from({ length: 7 }, (_, i) => ["2030-06-" + (24 + i), { home_kwh: 20, grid_import_kwh: 5, ...(i === 6 ? more : {}) }])), share = more => { const w = C.winShare(week(more), Date.parse("2030-06-30T12:00:00Z"), 0); return [w.used, w.bought, w.found]; };
    checkEq("a day that bought nothing is a day like any other, and one whose buying is not known is not counted", [share({ grid_import_kwh: 0 }), share({ grid_import_kwh: null }), share({ home_kwh: null })], [[140, 30, 7], [120, 30, 6], [120, 30, 6]]);
    checkEq("a week that used nothing has no share", (await table([[0, 0], [0, 0], [0, 0]])).map(c => c.replace(/<[^>]+>/g, "").trim()), ["&#8212;", "&#8212;", "&#8212;"]);
    const words = "None: the grid also charged the battery", changed = '<span class="wow-delta';
    checkEq("more was bought than used in both weeks: words and no nought, and no change from one", await table([[130, 210], [120, 200], [70, 35]]), [words, words, "50.0%"]);
    const [now, before] = await table([[100, 40], [120, 200], [70, 35]]);
    checkEq("nor a change from such a week to an ordinary one", [now, before], ["<strong>60.0%</strong>", words]);
    const usual = await table([[100, 40], [100, 50], [70, 35]]);
    check("two ordinary weeks are compared as before, and more of one's own is good", usual[0] === "<strong>60.0%</strong> " + changed + ' good">20% more</span>' && usual[1] === "50.0%", usual[0]);
    checkEq("a week or a year ago with 3 kWh more bought than used", (await table([[100, 103], [100, 40], [70, 73]])).filter((_, i) => i !== 1), [words, words]);
    checkEq("a house that bought all it used, with no battery to fill, reads nought", (await table([[100, 100], [100, 100], [70, 70]])).slice(1), ["0.0%", "0.0%"]);
}

/* ── the four figures of 22-12-2026 ─────────────────────────────────── */
{
const ok = checkOk;
const energy = read("energy.html"), cost = read("cost.html"), hub = read("index.html");
function extractFn(src, name) {
    const start = src.indexOf(`function ${name}(`);
    if (start < 0) return `function ${name}() { throw new Error("${name} is not in the page"); }`;
    let depth = 0;
    for (let j = src.indexOf("{", start); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && --depth === 0) {
            const lead = src.slice(Math.max(0, start - 6), start) === "async " ? "async " : "";
            return lead + src.slice(start, j + 1);
        }
    }
    throw new Error("unbalanced: " + name);
}
/* A check that throws is a failure of that check, not the end of the run. */
function attempt(label, fn) {
    try { fn(); } catch (e) { ok(false, label + " (threw: " + e.message + ")"); }
}

const near = (got, want) => typeof got === "number" && Math.abs(got - want) < 0.005;
const KEYS = ["s2l", "s2b", "s2g", "b2l", "b2g", "g2l", "g2b"];
const ribbons = (f) => Object.fromEntries(KEYS.map((k) => [k, Math.round(f[k] * 100) / 100]));
const want = (o) => ({ s2l: 0, s2b: 0, s2g: 0, b2l: 0, b2g: 0, g2l: 0, g2b: 0, ...o });

// ═══ The energy flow, half hour by half hour ══════════════════════════════
const DAY = "2026-10-10";
const slot = (hhmm, pv, imp, exp, home, chg, dis, more) => ({
    t: DAY + "T" + hhmm, pv_kwh: pv, import_kwh: imp, export_kwh: exp, home_kwh: home,
    charge_kwh: chg, discharge_kwh: dis, ...more });
/* Charge from the sun at noon, sell at 5pm, run the house on it at night. */
const SLOTS = [
    slot("12:30:00", 10, 0, 0, 1, 9, 0),
    slot("17:00:00", 0, 0, 8, 0, 0, 8),
    slot("21:00:00", 0, 0, 0, 1, 0, 1),
];
const SUM = { pv_kwh: 10, import_kwh: 0, export_kwh: 8, home_kwh: 2 };

attempt("a charge-then-sell day", () => {
    const old = C.computeFlows(SUM, 9, 9);
    ok(near(old.loss, 1) && near(old.unmet, 1), "the day-level split does lose a kWh on this day (the fixture bites)");
    const f = C.computeDayFlows(SUM, 9, 9, SLOTS, DAY, 35);
    checkEq("worked out by half hour", f.bySlot, true);
    checkEq("the battery ran the house at night", ribbons(f), want({ s2l: 1, s2b: 9, b2l: 1, b2g: 8 }));
    ok(near(f.loss, 0) && near(f.unmet, 0), "nothing lost and nothing untraced");
    ok(near(f.totalIn, f.totalOut), "both sides still add up");
});

attempt("rounding between half hours", () => {
    const f = C.computeDayFlows({ ...SUM, pv_kwh: 10.2, home_kwh: 2.2 }, 9, 9, SLOTS, DAY, 35);
    ok(near(f.s2l + f.s2b + f.s2g, 10.2), "the sun node shows the counter, not the half hours' sum");
    ok(near(f.s2l + f.b2l + f.g2l, 2.2), "so does the house");
    ok(near(f.loss, 0) && near(f.unmet, 0), "and the difference is not called a loss");
});

attempt("half hours that add to more than the counters", () => {
    const f = C.computeDayFlows({ ...SUM, pv_kwh: 9.5 }, 8.5, 9, SLOTS, DAY, 35);
    ok(f.s2l + f.s2b + f.s2g <= 9.5 + 1e-9, "no more sun drawn than was made");
    ok(f.s2b + f.g2b <= 8.5 + 1e-9, "no more charge drawn than went in");
    ok(f.s2l + f.b2l + f.g2l <= 2 + 1e-9, "no more to the house than it used");
    ok(KEYS.every((k) => f[k] >= 0), "and nothing negative");
});

attempt("the half hour that ends just after midnight", () => {
    const yesterdays = slot("00:01:09", 0, 6, 0, 6, 0, 0);
    const otherDay = { ...slot("18:00:00", 0, 6, 0, 6, 0, 0), t: "2026-10-09T18:00:00" };
    const f = C.computeDayFlows(SUM, 9, 9, [yesterdays, otherDay, ...SLOTS], DAY, 35);
    checkEq("belongs to yesterday, and so does yesterday's evening", ribbons(f),
            want({ s2l: 1, s2b: 9, b2l: 1, b2g: 8 }));
    const early = C.computeDayFlows({ pv_kwh: 0, import_kwh: 2, export_kwh: 0, home_kwh: 2 }, 0, 0,
                                    [slot("00:02:00", 0, 2, 0, 2, 0, 0)], DAY, 35);
    checkEq("one ending at two minutes past is today's", early.bySlot, true);
});

attempt("how much of the day the half hours must cover", () => {
    const day = { pv_kwh: 0, import_kwh: 10, export_kwh: 0, home_kwh: 10 };
    const part = (kwh) => [slot("06:00:00", 0, kwh, 0, kwh, 0, 0)];
    checkEq("four fifths is enough", C.computeDayFlows(day, 0, 0, part(8), DAY, 35).bySlot, true);
    checkEq("less is not", C.computeDayFlows(day, 0, 0, part(7.9), DAY, 35).bySlot, false);
    checkEq("nor is far more than the day's totals", C.computeDayFlows(day, 0, 0, part(12.1), DAY, 35).bySlot, false);
    const none = C.computeDayFlows(SUM, 9, 9, [], DAY, 35), old = C.computeFlows(SUM, 9, 9);
    checkEq("no half hours: the day-level split, marked as such",
            [none.bySlot, ribbons(none), none.loss], [false, ribbons(old), old.loss]);
});

attempt("when the day cannot be shared out", () => {
    checkEq("a count that started part-way", C.computeDayFlows({ ...SUM, partial: true }, 9, 9, SLOTS, DAY, 35).bySlot, false);
    checkEq("no charge counter", C.computeDayFlows(SUM, null, 9, SLOTS, DAY, 35).bySlot, false);
    checkEq("no house counter", C.computeDayFlows({ pv_kwh: 10, import_kwh: 0, export_kwh: 8 }, 9, 9, SLOTS, DAY, 35).bySlot, false);
    checkEq("no date", C.computeDayFlows(SUM, 9, 9, SLOTS, "", 35).bySlot, false);
    checkEq("history not fetched yet", C.computeDayFlows(SUM, 9, 9, null, DAY, 35).bySlot, false);
});

attempt("an older SigenEnergyManager", () => {
    // no charge_kwh / discharge_kwh: a 10 kWh battery going 0% to 90% to 10% to 0%
    const bare = (s, a, b) => { const o = { ...s, soc_start: a, soc_end: b }; delete o.charge_kwh; delete o.discharge_kwh; return o; };
    const slots = [bare(SLOTS[0], 0, 90), bare(SLOTS[1], 90, 10), bare(SLOTS[2], 10, 0)];
    const f = C.computeDayFlows(SUM, 9, 9, slots, DAY, 10);
    checkEq("the change of level stands in", [f.bySlot, ribbons(f)], [true, want({ s2l: 1, s2b: 9, b2l: 1, b2g: 8 })]);
    const nulls = slots.map((s) => ({ ...s, charge_kwh: null, discharge_kwh: null }));
    checkEq("and does when they are null", ribbons(C.computeDayFlows(SUM, 9, 9, nulls, DAY, 10)), ribbons(f));
    const blind = slots.map((s) => ({ ...s, soc_end: null }));
    checkEq("with neither, the half hours are not used", C.computeDayFlows(SUM, 9, 9, blind, DAY, 10).bySlot, false);
    // a night grid charge, a sunny top-up and an evening sale: which way the level moved matters here
    const lvl = (hhmm, pv, imp, exp, home, a, b) => ({ ...slot(hhmm, pv, imp, exp, home), soc_start: a, soc_end: b });
    const day = [lvl("03:00:00", 0, 6, 0, 1, 0, 50), lvl("11:00:00", 5, 0, 0, 0, 50, 100),
                 lvl("12:00:00", 1, 0, 0, 1, 100, 100), lvl("17:00:00", 0, 0, 9, 1, 100, 0)];
    checkEq("a rise is charge and a fall is discharge",
            ribbons(C.computeDayFlows({ pv_kwh: 6, import_kwh: 6, export_kwh: 9, home_kwh: 3 }, 10, 10, day, DAY, 10)),
            want({ s2l: 1, s2b: 5, b2l: 1, b2g: 9, g2l: 1, g2b: 5 }));
});

attempt("a half hour with a reading missing", () => {
    const holed = slot("13:00:00", null, 5, 0, 5, 0, 0);
    const f = C.computeDayFlows(SUM, 9, 9, [...SLOTS, holed], DAY, 35);
    checkEq("is left out, not read as nought", ribbons(f), want({ s2l: 1, s2b: 9, b2l: 1, b2g: 8 }));
});

attempt("a battery that ran both ways within one half hour", () => {
    const one = (pv, imp, exp, home) => C.computeDayFlows(
        { pv_kwh: pv, import_kwh: imp, export_kwh: exp, home_kwh: home }, 0.4, 0.4,
        [slot("10:00:00", pv, imp, exp, home, 0.4, 0.4)], DAY, 35);
    const sun = one(1, 0, 0, 1);
    checkEq("by day the sun went in and the battery fed the house", ribbons(sun), want({ s2l: 0.6, b2l: 0.4, s2b: 0.4 }));
    ok(near(sun.loss, 0) && near(sun.unmet, 0), "so nothing is lost");
    const night = one(0, 1, 0, 1);
    checkEq("by night the grid went in", ribbons(night), want({ g2l: 0.6, b2l: 0.4, g2b: 0.4 }));
    const sold = one(1, 0, 1, 0);
    checkEq("selling the sun, the battery sold and the sun went in", ribbons(sold), want({ s2g: 0.6, b2g: 0.4, s2b: 0.4 }));
});

attempt("settling against the counters can itself need the two moves", () => {
    /* The counters saw 1 kWh bought and 1 sold that no half hour did. */
    const sold = C.computeDayFlows({ pv_kwh: 0, import_kwh: 1, export_kwh: 1, home_kwh: 10 }, 0, 10,
                                   [slot("10:00:00", 0, 0, 0, 10, 0, 10)], DAY, 35);
    checkEq("bought and sold: the battery sold and the grid fed the house", ribbons(sold), want({ b2l: 9, b2g: 1, g2l: 1 }));
    ok(near(sold.loss, 0) && near(sold.unmet, 0), "so nothing is lost or untraced");
    /* The battery counters moved 0.4 both ways that no half hour did, at night. */
    const both = C.computeDayFlows({ pv_kwh: 0, import_kwh: 10, export_kwh: 0, home_kwh: 10 }, 0.4, 0.4,
                                   [slot("02:30:00", 0, 10, 0, 10, 0, 0)], DAY, 35);
    checkEq("both ways: the grid went in and the battery fed the house", ribbons(both), want({ g2l: 9.6, b2l: 0.4, g2b: 0.4 }));
    ok(near(both.loss, 0) && near(both.unmet, 0), "so nothing is lost or untraced");
});

// ── the page: which split it draws, what it says, and redrawing ───────────
const els = {};
const el = (id) => (els[id] = els[id] || {
    id, textContent: "", innerHTML: "", hidden: false, className: "", dataset: {}, style: {},
    clientWidth: 600, setAttribute() {}, getAttribute: () => null, querySelectorAll: () => [],
    classList: { toggle() {}, add() {}, remove() {} }, closest: () => null });
const page = vm.createContext({
    document: { getElementById: el }, DashCalc: C, console,
    cssVar: (n, d) => d, esc: String, BATTERY_KWH: 35,
    num: C.num, _findInverter: () => ({ states: { batteryDailyChargeKwh: "9", batteryDailyDischargeKwh: "9" } }),
    _serverClock: () => ({ todayStr: DAY, nowMin: 1300 }),
});
attempt("the page draws from the half hours", () => {
    vm.runInContext(`var _skSig = null, _solSlots = null, _lastStatus = { today_summary: ${JSON.stringify(SUM)} };\n`
        + extractFn(energy, "drawnWidth") + extractFn(energy, "redrawSankey") + extractFn(energy, "renderSankey"), page);
    page.redrawSankey();
    ok(/best fit from the daily totals/.test(el("sk-note").textContent), "before the history arrives the note says best fit from the daily totals");
    ok(/could not be traced/.test(el("sk-note").textContent), "and the day-level split is what is drawn");
    page._solSlots = SLOTS;
    page.redrawSankey();
    ok(/half hour by half hour/.test(el("sk-note").textContent), "once it has arrived the note says half hour by half hour");
    ok(!/could not be traced|Losses/.test(el("sk-note").textContent), "and nothing is lost or untraced");
    // With no charge_kwh the change of level needs this battery's size, not the default.
    page.BATTERY_KWH = 10;
    page._solSlots = [[0, 90], [90, 10], [10, 0]].map(([a, b], i) => ({ ...SLOTS[i], charge_kwh: null, discharge_kwh: null, soc_start: a, soc_end: b }));
    vm.runInContext("_skSig = null;", page);
    page.redrawSankey();
    ok(/half hour by half hour/.test(el("sk-note").textContent), "the page tells the split how big the battery is");
    // 0.03 kWh over is rounding: no LOSSES node reading "0.0 kWh". 0.4 kWh over is shown.
    const draw = (home) => {
        vm.runInContext(`_skSig = null; _solSlots = null; _lastStatus = { today_summary: ${JSON.stringify({ pv_kwh: 0, import_kwh: 10, export_kwh: 0 })} };`, page);
        page._lastStatus.today_summary.home_kwh = home;
        page._lastStatus.today_summary.battery_charge_kwh = 0;
        page._lastStatus.today_summary.battery_discharge_kwh = 0;
        page.redrawSankey();
        return el("sankey-svg").innerHTML;
    };
    ok(!/Losses/.test(draw(9.97)), "a loss too small for the note draws no node");
    ok(/Losses/.test(draw(9.6)), "a real one still does");
    // F-041: 0.03 kWh sold drew "Grid 0.0 kWh 0.1%" from about 9am to 4pm on most days.
    const sold = kwh => {
        vm.runInContext("_skSig = null; _solSlots = null; _lastStatus = { today_summary: " + JSON.stringify({ pv_kwh: 10, import_kwh: 0, export_kwh: kwh, home_kwh: 10 - kwh, battery_charge_kwh: 0, battery_discharge_kwh: 0 }) + " };", page);
        page.redrawSankey();
        return el("sankey-svg").innerHTML;
    };
    ok(!/Grid|>0\.0 kWh/.test(sold(0.03)) && /Home/.test(sold(0.03)), "next to nothing sold is no block, and its ribbon goes with it");
    ok(/Grid/.test(sold(0.2)), "a fifth of a unit is one");
});

// ═══ Solar by hour: the server read nothing ═══════════════════════════════
attempt("the hourly chart and its score line", () => {
    const drawn = (stringHours, slots, nowMin) => {
        let model = null;
        const h = vm.createContext({
            document: { getElementById: el, documentElement: { dataset: {} } }, DashCalc: C, console, esc: String, Date, JSON,
            DashUI: { solarHoursChart: (svg, m) => { model = m; }, STRING_STACK_ORDER: [], STRING_COLOURS: [] },
            _serverClock: () => ({ todayStr: DAY, nowMin }), _stringLabels: () => [], refreshStringHours() {},
            _solStatus: { hourly_forecast: { "10:00": 1 } }, _solStringHours: stringHours, _solSlots: slots,
        });
        vm.runInContext("var _solStringAskedAt = 0, _solHoursModel = null, _solHoursSig = '';\n"
            + extractFn(energy, "drawnWidth") + extractFn(energy, "renderSolarHours") + "renderSolarHours();", h);
        return { ten: model.rows[10].total, score: el("sol-score").textContent };
    };
    const slots = [slot("10:30:00", 0.4, 0, 0, 0, 0, 0), slot("11:00:00", 0.4, 0, 0, 0, 0, 0)];
    checkEq("empty lists: the half hours still draw the hour",
            drawn({ date: DAY, hours: [], site: [] }, slots, 660).ten, 0.8);
    checkEq("no reply yet: the same", drawn(null, slots, 660).ten, 0.8);
    const site = Array(24).fill(null);
    checkEq("a list from the server: its gap stays a gap", drawn({ date: DAY, hours: [], site }, slots, 660).ten, null);
    checkEq("one hour is an hour", drawn(null, slots, 660).score,
            "Level with or above the forecast in 0 of 1 daylight hour so far");
    checkEq("two are hours",
            drawn(null, slots.concat(slot("11:30:00", 0.3, 0, 0, 0, 0, 0)), 720).score,
            "Level with or above the forecast in 1 of 2 daylight hours so far");
});

{
    let redraws = 0, asked = [];
    const charts = vm.createContext({
        document: { hidden: false, getElementById: el }, console, currentRange: 24, _solSlots: null,
        sigenFetch: async (p) => { asked.push(p); return { ok: true, json: async () => ({ slots: SLOTS }) }; },
        renderSolarProgress() {}, renderSolarHours() {}, renderSocSparkline() {},
        redrawSankey() { redraws++; }, chartWords() {},
    });
    vm.runInContext(extractFn(energy, "refreshCharts"), charts);
    await charts.refreshCharts();
    checkEq("the history reply redraws the flow, with no second request", [redraws, asked], [1, ["history"]]);
}

// ═══ Whose saving it is ═══════════════════════════════════════════════════
ok(/<div class="hs-lab">Saved today<\/div>/.test(energy), "Energy's tile says Saved today");
{
    // F-074: the day's averages were printed as if they were the prices now.
    const told = (more) => {
        const c = vm.createContext({ document: { getElementById: () => null }, DashCalc: C, fmtGbp: String, tweenNumber() {}, said: {}, setText(id, t) { c.said[id] = t; } });
        vm.runInContext(extractFn(energy, "renderEconomics").replace("benefitEl.textContent = '\u2014';", ""), c);
        c.renderEconomics("eco-", { solar_benefit_gbp: null, ...more });
        return c.said["eco-rates"];
    };
    checkEq("the averages say that they are averages", told({ import_rate_p: 15.63, import_cost_gbp: 5.01, export_rate_p: 28.95, export_revenue_gbp: 2.5 }),
            "Average paid today 15.63p, average earned 28.95p. The standing charge and gas are on the Cost page.");
    // Just after midnight: bought and sold nothing, and the manager sends its bands averaged by the hour.
    checkEq("nothing sold yet has no average", told({ import_rate_p: 15.63, import_cost_gbp: 5.01, export_rate_p: 11.82, export_revenue_gbp: 0 }),
            "Average paid today 15.63p. The standing charge and gas are on the Cost page.");
    checkEq("nor has nothing at all", told({ import_rate_p: 25.63, import_cost_gbp: 0, export_rate_p: 11.82, export_revenue_gbp: 0 }), told({}));
    checkEq("sold and not bought", C.dayAverages({ import_rate_p: 25.63, import_cost_gbp: 0, export_rate_p: 28.95, export_revenue_gbp: 2.5 }), "Average earned today 28.95p");
    checkEq("a cost that is not known gives no average", C.dayAverages({ import_rate_p: 25.63, import_cost_gbp: null, export_rate_p: 28.95, export_revenue_gbp: undefined }), "");
    ok(/setText\('hero-rates', DashCalc\.dayAverages\(t\)\);/.test(cost), "Cost says them by the same rule");
    checkEq("with neither known only the rest is said", told({}), "The standing charge and gas are on the Cost page.");
}
ok(/id="hs-benefit-sub">solar, battery and the cheap rate</.test(energy), "with solar, battery and the cheap rate under it");
ok(!/from solar<|Benefit today|without solar|no solar<\/div>/.test(energy), "no words on Energy give it to the sun alone");
ok(/<div class="hero-lab">saved today<\/div>/.test(cost), "Cost's hero says saved today");
checkEq("Cost's two column heads", (cost.match(/<th>Saved<\/th>/g) || []).length, 2);
ok(!/Solar benefit|by solar|solar savings|no solar behind/.test(cost), "no words on Cost give it to the sun alone");
// The Energy card's row left Home with the card (3.109.0); "Better off today"
// says it now (HomeView.money, drawn by renderMoneyCard).
attempt("Home's card", () => {
    const h = houseContext(Date.now());
    const m = benefit => (h.ctx.__ST = { economics: { today: { solar_benefit_gbp: benefit } } },
        h.run("HomeView.money(__ST, Date.now(), { statusAtMs: Date.now() })"));
    ok(m(2).title === "Better off today" && m(2).figure === "\u00a32.00", "Home says Better off today");
    ok(m(-2).title === "Behind the grid today" && m(-2).figure === "\u00a32.00", "and keeps Behind for a loss");
});

const gbpSum = (s) => (s.avoided + s.earned).toFixed(2);
// ═══ The battery's part of the saving ═════════════════════════════════════
/* Grid-only 3.00, import paid 4.00, export 0.50, battery +2.50: saved 2.00. */
const ECON = { no_solar_cost_gbp: 3, import_cost_gbp: 4, export_revenue_gbp: 0.5,
               net_today_gbp: -3.5, solar_benefit_gbp: 2, battery_change_gbp: 2.5, battery_change_kwh: 17.1 };
const OLD = { ...ECON, solar_benefit_gbp: -0.5 };
delete OLD.battery_change_gbp; delete OLD.battery_change_kwh;
/* The new plugin, on a day whose meters were first read late. */
const PART = { ...ECON, solar_benefit_gbp: null };
const UP   = { ...ECON, battery_change_gbp: 3.57, battery_change_kwh: 21.8 };
const DOWN = { ...ECON, battery_change_gbp: -1.1, battery_change_kwh: -6.7 };
const FLAT = { ...ECON, battery_change_gbp: 0, battery_change_kwh: 0.01 };
const UNKNOWN = { ...ECON, battery_change_gbp: null, battery_change_kwh: null, solar_benefit_gbp: null };
const NOT_KNOWN = "The change in the battery since midnight is not known, so there is no figure for the saving.";
const LATE = "Only part of today was recorded, so there is no figure for the saving.";

attempt("the one sentence for the battery's part", () => {
    const say = (e, subject) => C.batteryPart(e, subject).words;
    checkEq("Energy, holding more", say(UP), "Counts £3.57 for the 21.8 kWh more in the battery than at midnight.");
    checkEq("Cost, holding more", say(UP, "Saved on import"),
            "Saved on import counts £3.57 for the 21.8 kWh more in the battery than at midnight.");
    checkEq("Energy, holding less", say(DOWN), "After taking off £1.10 for the 6.7 kWh less in the battery than at midnight.");
    checkEq("Cost, holding less", say(DOWN, "Saved on import"),
            "Saved on import is after taking off £1.10 for the 6.7 kWh less in the battery than at midnight.");
    checkEq("under half a penny either way", [say(FLAT), say(FLAT, "Saved on import")],
            ["The battery holds about what it did at midnight.", "The battery holds about what it did at midnight."]);
    checkEq("a penny is not under half a penny", say({ ...FLAT, battery_change_gbp: 0.01, battery_change_kwh: 0.1 }),
            "Counts £0.01 for the 0.1 kWh more in the battery than at midnight.");
    checkEq("under 0.05 kWh is no change either, whatever the pennies",
            [say({ ...FLAT, battery_change_gbp: 0.01, battery_change_kwh: 0.04 }), say({ ...FLAT, battery_change_gbp: -0.01, battery_change_kwh: -0.04 })],
            ["The battery holds about what it did at midnight.", "The battery holds about what it did at midnight."]);
    checkEq("the battery known but not the price: it says it is the price",
            [say({ ...UNKNOWN, battery_change_kwh: 8.2 }), say({ ...UNKNOWN, battery_change_kwh: 8.2 }, "Saved on import")],
            ["The price is not known, so there is no figure for the saving.", "The price is not known, so there is no figure for the saving."]);
    checkEq("a change worth nought to the penny that is still a fall reads as a fall",
            say({ ...PART, battery_change_gbp: 0, battery_change_kwh: -0.2 }),
            "From the battery since midnight −£0.00, about 0.2 kWh. " + LATE);
    checkEq("no kWh", say({ ...UP, battery_change_kwh: null }),
            "Counts £3.57 for what is in the battery beyond midnight’s level.");
    checkEq("no kWh, holding less", say({ ...DOWN, battery_change_kwh: null }),
            "After taking off £1.10 for what the battery is short of midnight’s level.");
    checkEq("unknown is said, not shown as nought", [say(UNKNOWN), say(UNKNOWN, "Saved on import")], [NOT_KNOWN, NOT_KNOWN]);
    checkEq("a part-recorded day says why there is no saving", say(PART),
            "In the battery since midnight +£2.50, about 17.1 kWh. " + LATE);
    checkEq("on Cost too", say(PART, "Saved on import"), LATE);
    checkEq("with no price either, it claims no saving and does not blame the record",
            say({ ...PART, no_solar_cost_gbp: null }), "In the battery since midnight +£2.50, about 17.1 kWh");
    checkEq("an older plugin gets no line", [say(OLD), say(null), C.batteryPart(OLD).state], ["", "", "none"]);
    checkEq("the states", [UP, DOWN, FLAT, UNKNOWN, PART].map((e) => C.batteryPart(e).state),
            ["more", "less", "same", "unknown", "partial"]);
    ok(!/in the battery than at midnight|The battery holds about/.test(energy + cost), "neither page writes its own copy");
});

attempt("Energy's money block", () => {
    const r = vm.createContext({ document: { getElementById: el }, DashCalc: C,
        setText: (i, v) => { el(i).textContent = v; }, fmtGbp: (v) => String(v),
        tweenNumber: (e, v, o) => { e.textContent = (o.prefix || "") + v.toFixed(2); } });
    vm.runInContext(extractFn(energy, "renderEconomics"), r);
    r.renderEconomics("eco-", UP);
    checkEq("the line is shown", [el("eco-batt").hidden, el("eco-batt").textContent],
            [false, "Counts £3.57 for the 21.8 kWh more in the battery than at midnight."]);
    r.renderEconomics("eco-", OLD);
    checkEq("and hidden again for an older plugin", [el("eco-batt").hidden, el("eco-batt").textContent], [true, ""]);
    ok(/id="eco-batt"[^>]*hidden><\/div>/.test(energy), "it starts hidden");
});

attempt("Cost's two halves", () => {
    const c = vm.createContext({ DashCalc: C });
    vm.runInContext(extractFn(cost, "savingSplit") + "\nglobalThis.s = savingSplit;", c);
    const s = c.s(ECON);
    checkEq("the import half carries the battery, so the halves add to the headline",
            [s.avoided, s.earned, s.avoided + s.earned], [1.5, 0.5, ECON.solar_benefit_gbp]);
    checkEq("more paid for import than grid-only, and the battery makes the half positive: both names, nothing was avoided",
            [s.label, s.battery], ["Import and battery",
             "Import and battery counts £2.50 for the 17.1 kWh more in the battery than at midnight."]);
    const spared = c.s({ no_solar_cost_gbp: 6, import_cost_gbp: 5, export_revenue_gbp: 0.5,
                         solar_benefit_gbp: 2.5, battery_change_gbp: 1, battery_change_kwh: 6.1 });
    checkEq("less paid than grid-only: import really was avoided",
            [spared.avoided, spared.label, spared.battery], [2, "Saved on import",
             "Saved on import counts £1.00 for the 6.1 kWh more in the battery than at midnight."]);
    checkEq("not known: the plain name beside its dash",
            [c.s({ ...ECON, battery_change_gbp: null, solar_benefit_gbp: null }).avoided,
             c.s({ ...ECON, battery_change_gbp: null, solar_benefit_gbp: null }).label], [null, "Saved on import"]);
    checkEq("a negative half has its other name, and the sentence says the import figure",
            [c.s({ ...DOWN, solar_benefit_gbp: -1.6 }).label, c.s({ ...DOWN, solar_benefit_gbp: -1.6 }).battery],
            ["More import than a grid-only day",
             "The import figure is after taking off £1.10 for the 6.7 kWh less in the battery than at midnight."]);
    /* Less was paid for import than grid-only, and the battery alone makes the
       first half negative: it must not claim more import. */
    const fell = c.s({ no_solar_cost_gbp: 6, import_cost_gbp: 5.8, export_revenue_gbp: 3,
                       solar_benefit_gbp: 2.7, battery_change_gbp: -0.5, battery_change_kwh: -3 });
    checkEq("negative because of the battery alone: its own name, and the sentence starts the same way",
            [fell.avoided, fell.label, fell.battery],
            [-0.3, "Import and battery",
             "Import and battery is after taking off £0.50 for the 3.0 kWh less in the battery than at midnight."]);
    /* The plugin rounds each figure from its own unrounded sum, so grid-only
       less import can be a penny out from the headline: £0.41 = £0.40 + £0.00. */
    const penny = c.s({ no_solar_cost_gbp: 5, import_cost_gbp: 4.6, export_revenue_gbp: 0,
                        solar_benefit_gbp: 0.41, battery_change_gbp: 0, battery_change_kwh: 0 });
    checkEq("the halves add to the headline to the penny", [penny.avoided, penny.earned], [0.41, 0]);
    const sold = c.s({ no_solar_cost_gbp: 3, import_cost_gbp: 3.11, export_revenue_gbp: 2.07, solar_benefit_gbp: 1.95 });
    checkEq("with export, and for an older plugin", [sold.avoided, gbpSum(sold)], [-0.12, "1.95"]);
    const o = c.s(OLD);
    checkEq("an older plugin: as before, no line", [o.avoided, o.label, o.battery], [-1, "More import than a grid-only day", ""]);
    const u = c.s(UNKNOWN);
    checkEq("unknown battery: no import half and no bar", [u.avoided, u.bars, u.label], [null, [0, 0], "Saved on import"]);
    checkEq("and it says why", u.battery, NOT_KNOWN);
    const p = c.s(PART);
    checkEq("a part-recorded day: no import half and no bar", [p.avoided, p.bars], [null, [0, 0]]);
    checkEq("and it says why", p.battery, LATE);
    checkEq("no import half, no claim about what it includes", c.s({ ...UP, import_cost_gbp: null }).battery, "");

    const r = vm.createContext({ document: { getElementById: el }, DashCalc: C,
        setText: (i, v) => { el(i).textContent = v; }, setBar() {}, gbp: C.gbp,
        tweenNumber: (e, v, o2) => { e.textContent = (o2.prefix || "") + v.toFixed(2); } });
    vm.runInContext(extractFn(cost, "savingSplit") + extractFn(cost, "renderHero"), r);
    r.renderHero({ today: ECON });
    checkEq("the hero shows the line", [el("key-batt").hidden, /^Import and battery counts £2\.50 /.test(el("key-batt").textContent)], [false, true]);
    r.renderHero({ today: OLD });
    checkEq("and hides it for an older plugin", el("key-batt").hidden, true);
    ok(/id="key-batt" hidden/.test(cost), "it starts hidden");
    const helps = cost.match(/data-help-title="(Saved today|Saved on import)" data-help="[^"]*"/g) || [];
    checkEq("both help texts say the battery counts only where the energy manager reports it",
            helps.map((h) => /Where the energy manager reports/.test(h)), [true, true]);
});

// ═══ The battery at sunrise ═══════════════════════════════════════════════
const RISE = "2026-12-22T08:29:00Z";          // the house is on UTC in December
const UI = { serverNow: (ms) => { const d = new Date(ms); return { ymd: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), known: true }; } };
const PLAN = { action: "self_consumption", dawn_viable: true, soc_at_dawn_kwh: 31.8, soc_at_dawn_pct: 90.7,
               dawn_at: RISE, soc_at_dawn_basis: "plan", soc_at_dawn_after_charge: true };
/* The plan stops short of sunrise: with tonight's charge left out, "lasts" is
   worth saying and "runs low" is no verdict at all. */
const BARE = { action: "self_consumption", dawn_viable: true, soc_at_dawn_kwh: 0.3 };   // an older plugin
const LASTS = { ...BARE, dawn_viable: true, soc_at_dawn_kwh: 12.4, soc_at_dawn_pct: 35.4, dawn_at: RISE,
                soc_at_dawn_basis: "no-charge", soc_at_dawn_after_charge: false };
const OPEN  = { ...LASTS, dawn_viable: null, soc_at_dawn_kwh: 2.8, soc_at_dawn_pct: 8 };
const NONE  = { action: "self_consumption", dawn_viable: null, soc_at_dawn_kwh: null, soc_at_dawn_pct: null,
                dawn_at: RISE, soc_at_dawn_basis: null, soc_at_dawn_after_charge: null };

attempt("Energy's sunrise row", () => {
    const d = vm.createContext({ DashUI: UI });
    vm.runInContext(extractFn(energy, "dawnRow") + "\nglobalThis.d = dawnRow;", d);
    const row = (x) => { const r = d.d(x, 35.04); return [r.value, r.when]; };
    checkEq("from the plan", row(PLAN), ["31.8 kWh, 91%", "at 8:29am, after the 2am charge"]);
    checkEq("from the plan, nothing to buy", row({ ...PLAN, soc_at_dawn_after_charge: false }), ["31.8 kWh, 91%", "at 8:29am"]);
    checkEq("no plan, and it lasts even with nothing bought", row(LASTS),
            ["12.4 kWh, 35%", "at 8:29am, even without tonight’s charge"]);
    checkEq("no plan, and no verdict: the figure is not the answer", row(OPEN),
            ["not known yet", "without tonight’s charge it would be 2.8 kWh, 8%"]);
    checkEq("a false with the charge left out is no verdict either", row({ ...OPEN, dawn_viable: false }),
            ["not known yet", "without tonight’s charge it would be 2.8 kWh, 8%"]);
    checkEq("nothing to say", [row(NONE), row({ ...NONE, soc_at_dawn_kwh: 2.8 })], [["—", ""], ["—", ""]]);
    const EARLY = { ...OPEN, soc_at_dawn_kwh: null, soc_at_dawn_pct: null };
    checkEq("no sum yet for the next sunrise", [row(EARLY), row({ ...EARLY, soc_at_dawn_basis: "plan" })],
            [["not known yet", ""], ["not known yet", ""]]);
    checkEq("an older plugin does not pass its sum off as the whole night", row(BARE),
            ["0.3 kWh, 1%", "not counting any charge still to come"]);
    checkEq("on the hour", row({ ...PLAN, dawn_at: "2026-12-22T08:00:00Z" })[1], "at 8am, after the 2am charge");
    checkEq("the minutes keep their nought", row({ ...PLAN, dawn_at: "2026-12-22T08:05:00Z" })[1], "at 8:05am, after the 2am charge");
    checkEq("half past noon is twelve, not nought", row({ ...PLAN, dawn_at: "2026-12-22T12:30:00Z" })[1], "at 12:30pm, after the 2am charge");
    checkEq("unknown is a dash", row({ dawn_viable: null, soc_at_dawn_kwh: null, soc_at_dawn_basis: null }), ["—", ""]);
    ok(!/>SOC at dawn</.test(energy) && />Battery at sunrise</.test(energy), "the row is named in plain words");
});

attempt("Energy's page puts it on the row", () => {
    const d = vm.createContext({ DashUI: UI });
    ok(/const rise = dawnRow\(d\.decision, BATTERY_KWH\);\s*setText\('dec-soc-dawn', rise\.value\);/.test(energy),
          "the value goes to the row");
    ok(/whenEl\.hidden = !rise\.when; whenEl\.textContent = rise\.when;/.test(energy), "and the time to the line under it");
});

attempt("the Flow page's pop-up", () => {
    const ctx = vm.createContext({ window: { DashUI: UI }, console, Date, Math, JSON });
    vm.runInContext(read("flow-popups.js"), ctx);
    const P = ctx.window.FlowPopups;
    const line = (dec) => P.batteryView({ battery: { soc_pct: 61, power_w: 0, capacity_kwh: 35.04 }, decision: dec },
                                        Date.parse("2026-12-21T18:00:00Z")).lines.find((l) => l.key === "dawn");
    checkEq("from the plan", line(PLAN).text,
            "It should last until the sun comes up at 8:29am, with about 31.8 kWh (91%) left at dawn, after the 2am charge.");
    checkEq("running low with a charge to come", line({ ...PLAN, dawn_viable: false }).text,
            "It is expected to run low before the sun comes up at 8:29am. After the 2am charge it should have about 31.8 kWh (91%) at dawn.");
    checkEq("running low with none", line({ ...PLAN, dawn_viable: false, soc_at_dawn_after_charge: false }).text,
            "It is expected to run low before the sun comes up at 8:29am, with about 31.8 kWh (91%) left at dawn.");
    checkEq("no plan, and it lasts even with nothing bought", line(LASTS).text,
            "It should last until the sun comes up at 8:29am even without tonight's charge, with about 12.4 kWh (35%) left at dawn.");
    const unsure = "How much will be left when the sun comes up at 8:29am is not known yet. Without tonight's charge it would be about 2.8 kWh (8%).";
    checkEq("no plan, and no verdict", [line(OPEN).text, line(OPEN).tone], [unsure, ""]);
    checkEq("a false with the charge left out is not a warning", [line({ ...OPEN, dawn_viable: false }).text, line({ ...OPEN, dawn_viable: false }).tone], [unsure, ""]);
    const early = { ...OPEN, soc_at_dawn_kwh: null, soc_at_dawn_pct: null };
    checkEq("no sum yet for the next sunrise", [line(early) && line(early).text, line(early) && line(early).tone],
            ["How much will be left when the sun comes up at 8:29am is not known yet.", ""]);
    checkEq("nor a time for it", line({ ...early, dawn_at: null }) && line({ ...early, dawn_at: null }).text,
            "How much will be left when the sun comes up is not known yet.");
    checkEq("an older plugin with no figure: no line", line({ ...BARE, soc_at_dawn_kwh: null }), undefined);
    checkEq("nothing to say: no line", [line(NONE), line({ ...NONE, soc_at_dawn_kwh: 2.8 })], [undefined, undefined]);
    checkEq("no verdict", line({ ...PLAN, dawn_viable: null }).text,
            "About 31.8 kWh (91%) is expected to be left at dawn, 8:29am, after the 2am charge.");
    /* In summer the house is an hour ahead of the time the reply is sent in. */
    const summer = vm.createContext({ window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl });
    vm.runInContext(read("dashboards-ui.js"), summer);
    vm.runInContext(read("flow-popups.js"), summer);
    const july = summer.window.FlowPopups.batteryView({ battery: { soc_pct: 61, capacity_kwh: 35.04 },
        decision: { ...PLAN, dawn_at: "2026-07-01T04:05:00Z" } }, Date.parse("2026-06-30T18:00:00Z")).lines.find((l) => l.key === "dawn");
    ok(/comes up at 5:05am,/.test(july.text), "the pop-up says the house's time in summer");
    checkEq("an older plugin", line(BARE).text,
            "It should last until the sun comes up, with about 0.3 kWh (1%) left at dawn, not counting any charge still to come.");
});
}

done();
