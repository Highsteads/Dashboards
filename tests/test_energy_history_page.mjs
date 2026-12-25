// Filename:    tests/test_energy_history_page.mjs
// Description: The Energy history page, whole, on a made-up house: one choice
//              of time that moves the answer and the chart together, missing
//              time left open and said (F-039), the totals of each chart in
//              words (F-206), the share of its own sun in winter (F-029),
//              never two of the longer replies on their way at once, and what
//              it says when the house is silent or lacks something.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { house } from "./lib/energy-house.mjs";
import { openPage, read } from "./lib/page.mjs";

const MIN = 60000, HOUR = 60 * MIN, NOW = "2026-12-10 13:10";
const sync = (rows = []) => ({ available: true, tolerance_pct: 5, window_days: 7, settle_days: 3, summary: { days_compared: rows.length, days_unsettled: 0, days_partial: 0, mean_diff_pct: 0.5 }, rows });
const day = (date, status = "ok") => ({ date, sigen_kwh: 6, octopus_kwh: status === "ok" ? 5.9 : 4, diff_kwh: status === "ok" ? 0.1 : 2, diff_pct: status === "ok" ? 1.7 : 50, status });
const made = (o = {}) => house({ now: NOW, hours: 170, days: 40, ...o, edit: s => { s.sync = sync([day("2026-12-05"), day("2026-12-06")]); if (o.edit) o.edit(s); } });
async function open(h, { fails = null, slow = {}, older = false, savings = null, ...rest } = {}) {
    const is = { src: h.src, fails, slow, now: 0, most: 0 };
    const p = await openPage("energy-history.html", { at: h.now, ...rest, answer: async (what, body, page) => {
        if (what !== "sigenApi" && what !== "savingsReport") return 404;
        const path = body.path || what, long = !/^(status|day-patterns|export-sync)$/.test(path);
        is.most = Math.max(is.most, is.now += long ? 1 : 0);
        await new Promise(r => { page.clock.setTimeout(r, is.slow[path] || 20); });
        is.now -= long ? 1 : 0;
        const bad = is.fails && (is.fails[path] || (is.fails instanceof Error || is.fails.httpStatus || typeof is.fails === "number" ? is.fails : null));
        if (bad) return bad;
        const wait = what === "savingsReport" && savings && savings(page);
        if (wait) return wait;
        const s = is.src, q = body.query || {};
        const data = { status: s.status, history: { hours: q.hours, slots: s.slots.slice(-2 * q.hours) }, daily: { days: s.days.length, records: s.days }, "day-patterns": s.patterns, "export-sync": s.sync, savingsReport: { ok: true } }[path];
        return what === "savingsReport" || older ? data : { stamp: "", whole: true, data, first: s.first, partly: s.partly };
    } });
    const charts = {}, spy = p.win.DashChart.show; p.win.DashChart.show = (box, spec) => { charts[spec.id] = spec; return spy(box, spec); };
    let address = ""; p.win.history.replaceState = (a, b, u) => { address = u; };
    return Object.assign(p, { is, charts, address: () => address, says: () => [p.text("#ans-title"), p.text("#ans-line")], asks: path => p.asked.filter(a => (a[1] && a[1].path || a[0]) === path),
        chosen: () => p.all("#when button").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.words), bars: id => charts[id].marks[0].data });
}
/* What energy-view.js makes of the same house, with the half hours that the page has. */
const told = (h, hours, now = h.now, wide = 0, had = hours === 24 || hours === 720 ? 96 : 168) => h.E.history({ ...h.src, slots: h.src.slots.slice(-2 * had), slotHours: had }, now, hours, wide);
const said = h => [h.say, h.line], sum = l => l.reduce((t, x) => t + (x.v || 0), 0);
const show = (p, on) => { p.doc.hidden = !on; p.doc.visibilityState = on ? "visible" : "hidden"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); };
const narrow = q => /max-width: 699px/.test(q);

{
    const p = await open(made(), { fails: new Promise(() => {}) });
    checkEq("before the house has answered, nothing is claimed", [p.has("#ans-title .d-skel"), p.text("#ans-line"), p.one("#parts").hidden, p.chosen()], [true, "Asking the house", true, ["24 hours"]]);
}
{
    const h = made(), t = told(h, 24), p = await open(h);
    await p.pass(MIN);
    checkEq("the answer, with the winter's share of its own sun (F-029)", [p.says(), /\b[1-9]\d?% of it was its own sun/.test(p.says()[0])], [said(t), true]);
    checkEq("every part is there", ["o-where", "o-usual", "o-weeks", "o-sync"].map(i => p.one("#" + i).hidden), Array(4).fill(false));
    checkEq("two bars, whose parts are the shares", p.all(".e-sides .d-split").map(b => Math.round(b.querySelectorAll("i").reduce((s, i) => s + parseFloat(i.getAttribute("style").slice(6)), 0))), [100, 100]);
    checkEq("the chart: above the line what came in, below it what went out", p.charts.history.marks.map(m => [m.name, m.down]), [["Sun", false], ["From the battery", false], ["Bought", false], ["House", true], ["Into the battery", true], ["Sold", true]]);
    check("each name has its total, and it is what its bars come to (F-206)", p.charts.history.marks.every(m => Math.abs(sum(m.data) - parseFloat(m.total)) < 0.15), JSON.stringify(p.charts.history.marks.map(m => [m.name, m.total, sum(m.data)])));
    checkEq("those who hear the page are told the sums in a sentence", [p.text("#say-history"), p.charts.history.saysAt], [t.balance, "say-history"]);
    check("what a bar is", /^Each bar is half an hour: above the line/.test(p.text("#o-where .p-quiet")), p.text("#o-where .p-quiet"));
    const u = h.E.usual(h.src, h.now, "");
    check("a usual day: what is planned, and what today came to", p.text("#say-usual").includes(u.line) && p.text("#o-usual").includes("Worked out from"), p.text("#o-usual"));
    checkEq("with today beside it", p.charts.usual.marks.map(m => [m.name, Math.round(sum(m.data))]), [["Today", Math.round(sum(u.hours.map(x => ({ v: x.today }))))], ["Usual", Math.round(sum(u.hours.map(x => ({ v: x.usual }))))], ["Everyday pattern", Math.round(sum(u.hours.map(x => ({ v: x.everyday }))))]]);
    checkEq("the everyday pattern, which the sentence holds it against, is a thin line behind", [/everyday pattern/.test(p.text("#o-usual")), p.charts.usual.marks.map(m => !!m.quiet)], [true, [false, false, true]]);
    const alone = await open(made(), { search: "?day=sat" });
    await alone.pass(MIN);
    checkEq("a kind of day without a pattern of its own has no second one to be held against", alone.charts.usual.marks.map(m => m.name), ["Today", "Usual"]);
    check("the page that shows a day by the minute has the name that the menu gives it", /History has today minute by minute/.test(p.text("#o-where .p-quiet")) && p.one('#o-where a[href="timeline.html"]').words === "History", p.text("#o-where .p-quiet"));
    const dawn = await open(made({ now: "2026-12-10 07:30" }));
    await dawn.pass(MIN);
    checkEq("in the morning the last 24 hours are mostly yesterday, so its link is to that day", [dawn.one("#o-where a").getAttribute("href"), /History has yesterday minute by minute/.test(dawn.text("#o-where .p-quiet"))], ["timeline.html?date=2026-12-09", true]);
    await dawn.press(dawn.button("7 days")); await dawn.pass(MIN);
    checkEq("a week is no one day", [dawn.one("#o-where a").getAttribute("href"), /History has a day minute by minute/.test(dawn.text("#o-where .p-quiet"))], ["timeline.html", true]);
    checkEq("the title is black on a day like any other", p.one("#ans-title").className, "");
    checkEq("the heads of the table on a phone", p.charts.history.marks.map(m => m.short || m.name), ["Sun", "Battery out", "Bought", "House", "Battery in", "Sold"]);
    const w = h.E.weeks(h.src, h.now);
    checkEq("the two weeks, with the difference in words", p.all("#o-weeks tbody tr").map(r => r.children.map(c => c.words)), w.rows.map(r => [r.name, r.now, r.before, r.change]));
    const x = made(), five = x.src.days.slice(-7);
    five.forEach(d => { d.home_kwh *= 1.2; });
    const more = await open(x);
    await more.pass(MIN);
    const row = x.E.weeks(x.src, x.now).rows.find(r => r.key === "house"), cell = more.all("#o-weeks tbody tr")[1].children[3];
    checkEq("with how much of the hundred it is, which a narrow table leaves out", [/^\d+%$/.test(row.part), cell.words, cell.querySelector(".e-part").words, /@container \(max-width: 27\.99em\) \{ \.e-part \{ display: none; \} \}/.test(read("energy-history.html"))], [true, `${row.change}, ${row.part}`, ", " + row.part, true]);
    checkEq("each figure is read out with its row, in both tables", [...new Set(p.all("#o-weeks tbody tr, #sync tbody tr").map(r => { const h = r.children[0]; return [h.localName, h.getAttribute("scope"), h.getAttribute("role"), r.querySelectorAll("th").length].join(); }))], ["th,row,rowheader,1"]);
    checkEq("the inverter against Octopus is closed, last, and asks for no look", [p.one("#sync").open, p.all("#sync tbody tr").length, p.has(".e-later")], [false, 2, false]);
    checkEq("nothing is ordered of the house", [p.commands, p.reads], [[], []]);
}
{
    const h = made(), p = await open(h);
    await p.pass(MIN);
    checkEq("half hours of four days for one day, because the battery holds the sun of those before", p.asks("history").map(a => a[1].query.hours), [96]);
    checkEq("thirty days, and the week of a year ago", p.asks("daily").map(a => a[1].back), [[[0, 29], [364, 370]]]);
    check("no column that the page does not use", p.asks("history")[0][1].fields.length === 8 && p.asks("daily")[0][1].fields.length === 6 && p.asks("status").every(a => a[1].part === "live"));
    checkIs("the long report on savings is not asked for a day", p.asks("savingsReport").length, 0);
    for (const [hours, name, bars, each] of [[48, "48 hours", 96, "half an hour"], [168, "7 days", 168, "an hour"], [720, "30 days", 30, "a day"]]) {
        await p.press(p.button(name));
        await p.pass(MIN);
        const t = told(h, hours, p.clock.now(), 0, 168);
        checkEq(`${name}: the answer and the chart move together`, [p.chosen(), p.says(), Math.abs(p.bars("history").length - bars) <= 1, p.text("#o-where .p-quiet").startsWith(`Each bar is ${each}:`), p.address()], [[name], said(t), true, true, `/public/dashboards/energy-history.html?h=${hours}`]);
    }
    checkEq("one longer reply for the week, and none twice", [p.asks("history").map(a => a[1].query.hours), p.asks("daily").length, p.asks("savingsReport").length], [[96, 168], 1, 1]);
    checkIs("never more than one of the longer replies at a time (F-045)", p.is.most, 1);
    await p.press(p.button("24 hours"));
    checkEq("back to a day, at once and with a clean address", [p.chosen(), p.address()], [["24 hours"], "/public/dashboards/energy-history.html"]);
}
{
    // The plugin says "still adding it up" for a minute.
    const h = made(), p = await open(h, { savings: page => (page.clock.now() < h.now + 3 * MIN ? { httpStatus: 503, ok: false, pending: true, error: "still adding it up" } : null) });
    await p.pass(MIN);
    await p.press(p.button("30 days"));
    await p.pass(1000);
    await p.press(p.button("7 days"));
    await p.pass(5000);
    checkEq("a long report that is still being worked out holds up no other choice", [p.chosen(), p.all("#when .d-waiting").length, /7 days/.test(p.says()[0])], [["7 days"], 0, true]);
    await p.press(p.button("30 days"));
    await p.pass(4 * MIN);
    check("and it is asked for again until it is there", p.asks("savingsReport").length > 3 && p.asks("savingsReport").length < 60, p.asks("savingsReport").length);
    const n = p.asks("savingsReport").length;
    await p.pass(10 * MIN);
    checkIs("then no more", p.asks("savingsReport").length, n);
}
for (const [name, hours] of [["48 hours", 48], ["7 days", 168]]) {
    const h = made(), p = await open(h, { slow: { history: 5000 } });
    await p.pass(MIN);
    const was = p.says();
    await p.press(p.button(name));
    await p.pass(1000);
    checkEq(name + ": while it is on its way the last picture stands, and the choice says so", [p.says(), p.all("#when .d-waiting").map(b => b.words), p.chosen()], [was, [name], []]);
    await p.pass(MIN);
    checkEq(name + ": then it is there", [p.chosen(), p.all("#when .d-waiting").length, p.says()[0]], [[name], 0, told(h, hours, p.clock.now()).say]);
}
{
    const p = await open(made(), { search: "?h=720&day=sun", slow: { history: 5000, daily: 1000 } });
    await p.pass(2500);
    checkEq("a link opens the same time and the same kind of day, and what it shows is asked for first", [p.chosen(), /30 days/.test(p.says()[0]), p.asks("daily").length], [["30 days"], true, 1]);
    await p.pass(MIN);
    checkEq("so", p.all("#o-usual button").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.words), ["Sun"]);
    await p.press(p.button("Mon"));
    check("another kind of day", /^Mondays/.test(p.text("#say-usual")) && /day=mon/.test(p.address()) && /h=720/.test(p.address()), p.text("#say-usual") + p.address());
    const q = await open(made(), { search: "?h=999" });
    await q.pass(MIN);
    checkEq("an address that means nothing is a day", q.chosen(), ["24 hours"]);
}
{
    const h = made(), p = await open(h, { media: narrow, search: "?h=168" });
    await p.pass(MIN);
    checkEq("a phone has wider bars, and says so", [p.bars("history").length < 60, /^Each bar is three hours:/.test(p.text("#o-where .p-quiet")), p.charts.history.height], [true, true, 240]);
}
{
    const p = await open(made());
    await p.pass(5 * MIN - 1000);
    checkEq("the half hours once in five minutes, the days once in thirty", [p.asks("history").length, p.asks("daily").length, p.asks("export-sync").length], [1, 1, 1]);
    p.one("#sync").setAttribute("open", ""); p.doc.fire(p.one("#sync"), "toggle");
    await p.pass(26 * MIN);
    checkEq("so", [p.asks("history").length, p.asks("daily").length, p.asks("export-sync").length, p.one("#sync").open], [6, 2, 1, true]);
    show(p, false);
    const before = p.asked.length;
    await p.pass(30 * MIN);
    checkIs("nothing is asked for while nobody can see it", p.asked.length, before);
    await p.pass(2 * HOUR);
    p.is.slow = { history: 3000 };
    show(p, true);
    await p.pass(1000);
    check("shown again it asks at once, and does not call the time since then missing", p.asked.length > before && !/missing/.test(p.says()[1]), p.says()[1]);
}

// ── what is missing ─────────────────────────────────────────────────────────
{
    const h = made({ drop: [["2026-12-10 03:00", "2026-12-10 05:00"]] }), t = told(h, 24), p = await open(h);
    await p.pass(MIN);
    checkEq("two hours that were not recorded are an open gap (F-039)", p.charts.history.marks[0].data.filter(x => x.v == null && new Date(x.at).getUTCHours() >= 3 && new Date(x.at).getUTCHours() < 5).length, 4);
    check("and are said, in the head and under the chart", /2 hours are missing/.test(p.says()[1]) && t.gaps && p.text("#o-where .p-quiet").includes(t.gaps), p.says()[1] + p.text("#o-where .p-quiet"));
}
{
    const p = await open(made({ hours: 20, days: 0 }), { search: "?h=48" });
    await p.pass(MIN);
    checkEq("a new house: what there is of a record, and no empty table of weeks", [/a record of/.test(p.says()[0]), p.one("#o-weeks").hidden, p.one("#o-where").hidden], [true, true, false]);
}
{
    const p = await open(made({ battery: 0 }));
    await p.pass(MIN);
    checkEq("without a battery none is named", [p.charts.history.marks.map(m => m.name), /battery/i.test(p.text("#content"))], [["Sun", "Bought", "House", "Sold"], false]);
}
{
    const p = await open(made({ edit: s => { s.sync = sync([day("2026-12-05"), day("2026-12-06", "drift")]); } }));
    await p.pass(MIN);
    checkEq("a day that does not agree with Octopus is said while the table is closed, in amber", p.all(".e-later").map(e => e.words), ["One day needs a look."]);
    check("and what the limit is", /More than 5% apart/.test(p.text("#sync")));
}
{
    const p = await open(made(), { older: true });
    await p.pass(MIN);
    checkEq("a plugin that sends whole replies is read too", [p.says()[0], p.one("#o-weeks").hidden], [told(made(), 24).say, false]);
}

// ── a house that does not answer ────────────────────────────────────────────
{
    const h = made(), p = await open(h);
    await p.pass(MIN);
    const was = p.says();
    p.is.fails = new Error("Failed to fetch");
    await p.pass(10 * MIN);
    checkEq("ten minutes without an answer change nothing", p.says(), was);
    await p.pass(2 * HOUR);
    check("two hours: the same figures, the cause, and their time", p.says()[0] === was[0] && /house is not answering/.test(p.says()[1]) && /from .*1:1\dpm/.test(p.says()[1]), p.says().join(" | "));
    const next = made({ now: "2026-12-10 15:20" });
    p.is.src = next.src; p.is.fails = null;
    await p.pass(MIN);
    checkEq("and heard again", [/not answering|figures below/.test(p.says()[1]), p.says()[0]], [false, told(next, 24, p.clock.now()).say]);
}
{
    const css = read("energy-history.html"), both = "#parts:has(> #o-usual:not([hidden]) + #o-weeks:not([hidden])):has(#sync:not([open]))";
    check("on a Mac the inverter's count stands under the two weeks while it is closed, and has the whole row when it is open", css.includes(both + " { grid-template-rows: auto auto 1fr; }") && css.includes(both + " > #o-usual { grid-row: span 2; }") && css.includes(both + " > #o-sync { grid-column: span 5; }"));
    const none = await open(made(), { fails: 502 });
    await none.pass(MIN);
    checkEq("nothing to show yet is amber", [none.says()[0], none.one("#ans-title").className], ["Nothing to show yet.", "d-later"]);
    const p = await open(made(), { fails: { "day-patterns": 404, "export-sync": 502, daily: 502 } });
    await p.pass(MIN);
    checkEq("a part that cannot be had leaves no hole and takes nothing with it", [p.one("#o-where").hidden, p.one("#o-usual").hidden, p.one("#o-weeks").hidden, p.one("#o-sync").hidden], [false, true, true, true]);
    check("and is asked for again before long, not at every look", p.asks("export-sync").length >= 2 && p.asks("export-sync").length <= 3, String(p.asks("export-sync").length));
}
const why = async fails => { const p = await open(made(), { fails }); await p.pass(MIN); return [p.says()[1], p.one("#o-where").hidden, p.has("#ans-title .d-skel")]; };
checkEq("no SigenEnergyManager", await why({ httpStatus: 503, ok: false, reason: "sem_absent", error: "SigenEnergyManager is not installed" }), ["SigenEnergyManager is not installed. This page keeps asking.", true, false]);
checkEq("one that does not answer", await why({ httpStatus: 502, ok: false, error: "bad gateway" }), ["SigenEnergyManager is not answering. This page keeps asking.", true, false]);
checkEq("no house at all", await why(new Error("Failed to fetch")), ["The house is not answering. This page keeps asking.", true, false]);
{
    const p = await open(made({ edit: s => { s.patterns.groups[1].label = "<img src=x>"; s.sync = sync([day("2026-12-05", "<b id=\"x\">")]); } }));
    await p.pass(MIN);
    checkEq("what comes from outside is text", [p.all("img").length, p.has("#x")], [0, false]);
}
{
    const p = await open(made(), { fails: 401 });
    await p.pass(2 * MIN);
    checkIs("a refused key is asked for again", p.went, "index.html");
}
{
    const p = await open(made(), { config: { apiKey: "" } });
    await p.pass(200);
    checkEq("a device without a key goes Home and asks nothing", [p.went, p.asked.length], ["index.html", 0]);
}
{
    const p = await open(made(), { html: read("energy-history.html").replace('<script src="dashboards-ui.js"></script>', m => m + `<script>window.DashFeatures = { sigenAbsent: name => { window.leaves = name; return true; } };</script>`) });
    await p.pass(MIN);
    checkEq("a house without SigenEnergyManager is told which page it was, and asks for nothing", [p.win.leaves, p.asked.length], ["Energy history", 0]);
}

done();
