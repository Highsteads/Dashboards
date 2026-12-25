// Filename:    tests/test_money_view.mjs
// Description: The words and the rows of Money (money-view.js), on made-up
//              houses: a figure on it is the sum of what stands beside it, in
//              whole pence, and each thing that a house may lack, or that has
//              not come, is said or left out and never shown as nought. Takes
//              the place of test_savings_view.mjs and of what the tests of the
//              old Cost page held.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_money_view.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { at, TARIFFS } from "./lib/energy-house.mjs";
import { card, copy, moneyHouse, noPrice } from "./lib/money-house.mjs";

const pence = t => { const m = /([\u2212-]?)\u00a3([\d,]+\.\d\d)/.exec(t); return m ? (m[1] || /worse off/.test(t) ? -1 : 1) * Math.round(Number(m[2].replace(/,/g, "")) * 100) : 0; };
const all = (h, key) => ["head", "today", "since", "prices", "months", "days", "weeks", "table", "tariffs", "source", "notes", "doors"].map(k => JSON.stringify(h.M[k](h.src, h.now))).join(" ") + JSON.stringify(h.M.steps(h.src, h.now, key || "1m"));
const rowsOf = list => Object.fromEntries(list.map(r => [r.key, r.text]));
const on = (name, options) => { const h = moneyHouse(options); return Object.assign(h, { get: (k, ...a) => h.M[k](h.src, h.now, ...a), name }); };
const summer = (src, more) => { const t = src.report.money.periods["1m"]; Object.assign(t, { cost: -3772, sold: t.bill + 3772, better: t.std + 3772 + t.axle + t.free }, more); };

console.log("the first sentence");
{
    const h = on();
    checkEq("the last thirty days, and what they are compared with", [h.get("head").title, h.get("head").line, h.get("head").late],
        ["\u00a368 better off in 30 days: electricity cost \u00a3103.",
         "On Octopus\u2019s standard tariff, with no solar or battery, it would have cost *\u00a3163.96*. You were also paid *\u00a36.31*, for free hours and for helping the grid. These are the 30 days to 23 December.", ""]);
    checkIs("it does not follow the choice", h.get("head").title, on().get("head").title);
    checkIs("a month that paid", on("", { edit: s => summer(s) }).get("head").title, "\u00a3208 better off in 30 days: electricity paid you \u00a337.72.");
    checkIs("worse off is not called a saving", on("", { edit: s => Object.assign(s.report.money.periods["1m"], { better: -912 }) }).get("head").title, "\u00a39.12 worse off in 30 days: electricity cost \u00a3103.");
    checkIs("nothing paid on top: not a word of it", /also paid|free hours|grid/.test(on("", { edit: s => Object.assign(s.report.money.periods["1m"], { axle: 0, free: 0 }) }).get("head").line), false);
    const kinds = more => /You were also paid [^.]*\.\d\d\*, for ([^.]*)\./.exec(on("", { edit: s => Object.assign(s.report.money.periods["1m"], more) }).get("head").line)[1];
    checkEq("what it was paid for, and only that", [kinds({ axle: 0 }), kinds({ free: 0 })], ["free hours", "helping the grid"]);
    const span = more => on("", { edit: s => Object.assign(s.report.money.periods["1m"], more) }).get("head").line.split("grid. ")[1];
    checkEq("the days are named so that they are true with a hole in them, and for a single one", [span({ days: 29 }), span({ days: 1, from: "2026-12-23" })], ["These are the 29 days on record to 23 December.", "This is 23 December alone."]);
    checkIs("a record that has stopped", on("", { edit: s => { Object.assign(s.report.money.periods["1m"], { from: "2026-11-20", to: "2026-12-19" }); } }).get("head").line.split("grid. ")[1], "These are the 30 days to 19 December. No newer day is on record.");
}

console.log("\nbefore there is anything to say, and when nothing comes");
{
    const none = (more, options) => { const h = on("", { ...options, edit: s => Object.assign(s, { report: null, reportAt: 0 }, more) }); return h; };
    checkEq("the first wait", [none().get("head").state, none().get("head").title], ["waiting", "Adding it up\u2026"]);
    checkIs("the plugin is still adding it up", none({ reportErr: Object.assign(new Error("x"), { status: 503, body: { pending: true } }) }).get("head").state, "waiting");
    const silent = none({ reportErr: Object.assign(new Error("HTTP 503"), { status: 503 }) }).get("head");
    checkEq("no answer: it says so and why", [silent.state, silent.title, silent.line], ["failed", "Money is not answering.", "The house is not answering. This page keeps asking."]);
    const unable = none({ reportErr: Object.assign(new Error("ValueError: x"), { status: 500, body: { ok: false, state: "failed", error: "ValueError: x" } }) }).get("head");
    checkEq("the plugin answers that its sum failed: that, and not that it is silent", [unable.state, unable.title, unable.line], ["failed", "The figures could not be worked out.", "The plugin\u2019s log says why. This page keeps asking."]);
    const old = on("", { edit: (s, now) => Object.assign(s, { reportErr: new Error("Failed to fetch"), reportAt: now - 2 * 3600000 }) });
    checkEq("figures already read stay, with their time", [old.get("head").title.startsWith("\u00a368 better off"), old.get("head").late], [true, "These figures are from 3pm."]);
    const empty = why => on("", { edit: (s, now) => { s.reportAt = now - 5 * 3600000; if (why) s.report.behind = why; } }).get("head");
    checkEq("five hours on, with the plugin's last sum standing in: the figures, their time, and what is wanting", [empty("empty").title.startsWith("\u00a368 better off"), empty("empty").late], [true, "These figures are from noon. The energy manager has sent no records since."]);
    checkEq("for any other fault the time alone", [empty("failed").late, empty().late], ["These figures are from noon.", "These figures are from noon."]);
    checkIs("a quarter of an hour is no news", on("", { edit: (s, now) => Object.assign(s, { reportErr: new Error("x"), reportAt: now - 900000 }) }).get("head").late, "");
    check("today stands alone while the rest is being added up", none().get("today").rows.length > 4);
    checkEq("and nothing else is drawn", ["steps", "since", "months", "days", "weeks", "table", "tariffs", "source", "notes"].map(k => none().get(k)), Array(9).fill(null));
    checkIs("a plugin from before the page: it waits, and does not call it a fault", on("", { edit: s => { delete s.report.money; } }).get("head").state, "waiting");
    const broken = on("", { edit: s => { s.report.money = { state: "failed" }; } });
    checkEq("the plugin's own sum failed: said, and nothing claimed", [broken.get("head").title, broken.get("steps"), broken.get("days")], ["The figures could not be worked out.", null, null]);
    const first = on("", { edit: s => { Object.assign(s.report.money, { days: [], months: [], seven: null, sevenBefore: null, periods: {}, first: null, last: null, leftOut: [] }); s.report.periods = {}; } });
    checkEq("the first day", [first.get("head").title, first.get("head").line], ["Nothing to add up until midnight.", "The first whole day is counted when it is over."]);
    checkEq("with today and its prices", [!!first.get("today"), !!first.get("prices"), first.get("months"), first.get("days"), first.get("since")], [true, true, null, null, null]);
}

console.log("\ntoday so far");
{
    const h = on(), t = h.get("today"), r = rowsOf(t.rows);
    checkIs("one figure, the one on Home", t.say.replace(/\*/g, "").split(" ")[0], h.ctx.HomeView.money(h.src.status, h.now, { statusAtMs: h.src.statusAtMs }).figure);
    checkEq("bought, standing and sold add up to the cost", pence(r.bought) + pence(r.standing) + pence(r.sold), pence(r.cost));
    checkEq("the standard bill less the cost, and what the battery holds, is the first line", pence(r.std) - pence(r.cost) - pence(r.held), pence(t.say));
    checkEq("each with its kWh and the price it went at", t.rows.slice(0, 3).map(x => x.name), ["Bought 12.9 kWh at 15p", "Standing charge", "Sold 4.5 kWh at 30p"]);
    check("and what the battery holds more than at midnight", t.foot[0] === "The battery holds 5.9 kWh more than at midnight.");
    checkIs("yesterday, from the record", t.foot[1], "Yesterday cost \u00a33.44, and you were \u00a31.88 better off.");
    checkIs("the gas is said not to be in it", t.foot[2], "Gas is not in this. It has come to about *\u00a351.75* so far this month, with its standing charge.");
    checkEq("and is not said at all while the bill holds another number of days than the record",
        on("", { edit: s => { s.status.economics.whole_house.month.days += 1; } }).get("today").foot.filter(f => /^Gas/.test(f)), []);
    // From midnight until Octopus settles yesterday the record holds a day more than the bill does.
    const early = on("", { edit: s => { const wh = s.status.economics.whole_house.month, last = s.report.money.days[s.report.money.days.length - 1]; wh.days -= 1; wh.bill_gbp = Math.round(wh.bill_gbp * 100 - last.bill - 225) / 100; } });
    check("yesterday not settled: the settled days are set beside the settled days", h.src.report.money.days.filter(d => !d.settled).length === 1 && early.get("today").foot.includes("Gas is not in this. It has come to about *\u00a349.50* so far this month, with its standing charge."), JSON.stringify(early.get("today").foot));
    checkEq("the way to the whole bill does not come and go with the gas line", on("", { edit: s => { s.status.economics.whole_house.month.days += 1; } }).get("today").link, { href: "bill.html", text: "The whole bill" });
    const lost = on("", { edit: s => { const m = s.status.money_today; Object.assign(m, { held: -120, heldKwh: -7.1, better: m.std - m.cost - 120 }); } }).get("today");
    checkEq("a battery with less in it than at midnight", [lost.rows.find(x => x.key === "held").name, lost.rows.find(x => x.key === "held").text, lost.foot[0]], ["Taken from the battery since midnight", "+\u00a31.20", "The battery holds 7.1 kWh less than at midnight."]);
    const level = on("", { edit: s => { const m = s.status.money_today; Object.assign(m, { held: 0, heldKwh: 0.01, better: m.std - m.cost }); } }).get("today");
    checkEq("nought is no row, and no minus nought", [level.rows.some(x => x.key === "held"), level.foot[0]], [false, "The battery holds about what it did at midnight."]);
    const wait = on("", { edit: s => { Object.assign(s.status.money_today, { state: "adding", std: null, bought: null, sold: null, standing: null, cost: null, held: null, better: null, heldKwh: null }); } }).get("today");
    check("while the prices are fetched no figure is claimed, and what was bought is still known", !/better|worse/.test(wait.say) && wait.rows.some(x => x.key === "bought") && !wait.rows.some(x => x.key === "cost"), wait.say);
    const failed = on("", { edit: s => { Object.assign(s.status.money_today, { state: "failed", std: null, cost: null, held: null, better: null }); } }).get("today");
    checkIs("a sum that failed", failed.say, "Today\u2019s saving could not be worked out.");
    const part = on("", { edit: s => { Object.assign(s.status.money_today, { state: "partial", missing: ["import"], bought: null, cost: null, better: null }); } }).get("today");
    check("a meter that was not read: no cost and no nought", !part.rows.some(x => ["cost"].includes(x.key)) && !/\u00a30\.00/.test(JSON.stringify(part)), JSON.stringify(part));
    const unpaid = on("", { tariff: "go", sun: 6, edit: s => { s.status.money_today.sold = 0; s.status.economics.today.export_revenue_gbp = 0; s.status.today_summary.export_kwh = 11.2; } }).get("today");
    check("power that went out for nothing is said, and is no row of \u00a30.00", unpaid.foot.includes("11.2 kWh went to the grid and nothing is paid for it.") && !unpaid.rows.some(x => x.key === "sold"), JSON.stringify(unpaid));
    // The rows come to the first line again, from the first to the last.
    checkEq("cost, less what is held, against the standard tariff: the last row is the first line", [t.rows.slice(-5).map(x => x.key), t.rows.slice(-3).map(x => x.name), pence(r.cost) + pence(r.held) === pence(r.after), pence(r.std) - pence(r.after) === pence(r.better), pence(r.better) === pence(t.say), t.rows[t.rows.length - 1].sum],
        [["cost", "held", "after", "std", "better"], ["After that", "On the standard tariff", "Better off so far"], true, true, true, true]);
    check("the rows end on it, so no small sentence says it a third time", !/less \u00a3|\u00a3[\d.]+ better off\./.test(t.foot.filter(f => !/^Yesterday/.test(f)).join(" ")), t.foot.join(" "));
    checkEq("nothing held: no row between, for it would be the cost again", level.rows.map(x => x.key).slice(-3), ["cost", "std", "better"]);
    const day = m => on("", { edit: s => { const d = s.status.money_today; Object.assign(d, m); d.cost = d.bought + d.standing - d.sold; d.better = d.std - d.cost + d.held; } }).get("today"), end = d => d.rows.slice(-3).map(x => `${x.name} ${x.text}`);
    checkEq("a day that paid", end(day({ std: 243, bought: 60, standing: 60, sold: 320, held: 0 })), ["Paid you so far \u00a32.00", "On the standard tariff \u00a32.43", "Better off so far \u00a34.43"]);
    checkEq("held power that turns a cost into a gain", end(day({ std: 243, bought: 60, standing: 60, sold: 0, held: 150 })), ["After that, it paid you \u00a30.30", "On the standard tariff \u00a32.43", "Better off so far \u00a32.73"]);
    checkEq("worse off is called so", end(day({ std: 100, bought: 100, standing: 60, sold: 0, held: 0 })), ["Cost so far \u00a31.60", "On the standard tariff \u00a31.00", "Worse off so far \u00a30.60"]);
    const even = day({ std: 160, bought: 100, standing: 60, sold: 0, held: 0 });
    checkEq("no difference: said once in the rows, and no sum of nothing", [even.say, even.rows[even.rows.length - 1].name, /better off|worse off/.test(even.foot[0])], ["No better or worse off so far.", "No difference so far", false]);
    checkEq("without a standard price there is neither row", on("", { edit: s => { Object.assign(s.status.money_today, { state: "no_prices", std: null, held: null, better: null }); } }).get("today").rows.some(x => /after|std|better/.test(x.key)), false);

    // The price is the one that Now shows: the manager's own, and not whole pence over a tenth of a kWh.
    const little = (kwh, more) => on("", { edit: s => { Object.assign(s.status.money_today, { bought: 32 }); s.status.today_summary.import_kwh = kwh; Object.assign(s.status.economics.today, { import_cost_gbp: .32, import_rate_p: 15, ...more }); } }).get("today").rows[0].name;
    checkIs("a little bought early in the day has the tariff's price", little(2.15), "Bought 2.2 kWh at 15p");
    checkEq("no price sent: worked out from a whole kWh up, and left out under it", [little(2, { import_rate_p: null }), little(.3, { import_rate_p: null })], ["Bought 2.0 kWh at 16p", "Bought 0.3 kWh"]);
    const e = h.ctx.EnergyView.money(h.src, h.now);
    checkEq("kWh are rounded as Now rounds them", [2.15, 1.25, .35, 12.949].map(h.M.tools.kwh), ["2.2 kWh", "1.3 kWh", "0.4 kWh", "12.9 kWh"]);
    check("and the two pages say the same of today", e.trade.includes(h.M.tools.kwh(e.bought.kwh)), e.trade);

    // In the first minutes the manager may still give yesterday's totals.
    const opening = (now, state) => on("", { now, edit: s => { Object.assign(s.status.money_today, { state, std: null, bought: null, sold: null, standing: null, cost: null, held: null, better: null, heldKwh: null }); } });
    const first = opening("2026-12-24 00:01", "adding"), later = opening("2026-12-24 09:00", "adding");
    checkEq("just after midnight, while the day is added up, yesterday's kWh are not shown as today's", [first.get("today").rows.filter(x => /kWh/.test(x.name)), first.ctx.EnergyView.money(first.src, first.now).trade || ""], [[], ""]);
    checkEq("nor when that reading is still on the page six minutes in", first.M.today(first.src, first.now + 6 * 60000) === null || first.M.today(first.src, first.now + 6 * 60000).rows.some(x => /kWh/.test(x.name)), false);
    check("later in the day what was bought is still told while it waits", later.get("today").rows.some(x => /kWh/.test(x.name)));
    checkIs("with no status there is no card yet", on("", { edit: s => { s.status = null; } }).get("today"), null);
}

console.log("\nhow it adds up");
{
    const h = on(), sums = key => {
        const s = h.get("steps", key), v = Object.fromEntries(s.rows.map(r => [r.key, pence(r.text)])), paid = /paid/.test(s.rows.find(r => r.key === "cost").name) ? -1 : 1, left = /paid/.test((s.rows.find(r => r.key === "after") || {}).name || "") ? -1 : 1;
        return [v.std + (v.solar || 0) + (v.tariff || 0) + (v.battery || 0) - paid * v.cost, paid * v.cost + (v.top || 0) - left * (v.after === undefined ? paid * v.cost : v.after)];
    };
    for (const k of ["1m", "3m", "all"]) checkEq(`${k}: the steps come to the cost, and what was paid on top to what is left`, sums(k), [0, 0]);
    checkEq("the choice", h.get("steps", "3m").choices.map(c => c.name), ["30 days", "3 months", "All"]);
    checkEq("a choice this record has not got falls back to the first", h.get("steps", "ytd").key, "1m");
    checkEq("the year and twelve months are offered when they are there", on("", { edit: s => { const p = s.report.money.periods; p.ytd = { ...p.all, days: 180 }; p["12m"] = { ...p.all, days: 190 }; } }).get("steps", "ytd").choices.map(c => c.name), ["30 days", "3 months", "This year", "12 months", "All"]);
    const short = n => on("", { edit: s => { const m = s.report.money; for (const k of ["1m", "3m", "all"]) if (k !== "1m" || n < 30) m.periods[k] = { ...m.periods["1m"], days: n }; } });
    checkEq("a few days on record: one choice and not three with the same figures", [short(5).M.choices(short(5).src).map(c => c.name), short(5).get("steps", "1m").key, short(5).get("steps", "3m").key], [["All"], "all", "all"]);
    checkEq("forty days: thirty of them, and all; whoever had chosen three months has them all", [short(40).M.choices(short(40).src).map(c => c.name), short(40).get("steps", "3m").key], [["30 days", "All"], "all"]);
    const used = (key, days) => on("", { edit: s => { s.report.money.periods[key] = { ...s.report.money.periods["3m"], days }; } }).get("steps", key).rows[0].words.split(",")[0];
    checkEq("three months are called that when they are there, and else by their days", [used("3m", 91), used("3m", 70), used("12m", 365), used("12m", 170)], ["in three months", "in 70 days", "in twelve months", "in 170 days"].map(w => "The electricity the house used " + w));
    checkEq("a dearer tariff puts on, the rest takes off", h.get("steps", "1m").rows.map(r => r.text[0]).join(""), "\u00a3\u2212+\u2212\u00a3\u2212\u00a3\u00a3");
    const last = s => { const r = s.rows[s.rows.length - 1]; return [r.key, r.name, r.text, r.sum]; }, ends = more => last(on("", { edit: s => Object.assign(s.report.money.periods["1m"], more) }).get("steps", "1m"));
    checkEq("the last row is the answer, in bold, as in Today beside it", last(h.get("steps", "1m")), ["better", "Better off", "\u00a367.70", true]);
    checkEq("and says when it is the other way, or neither", [ends({ better: -912 }), ends({ better: 0 })], [["better", "Worse off", "\u00a39.12", true], ["better", "No difference", "\u00a30.00", true]]);
    for (const k of ["1m", "3m", "all"]) { const v = Object.fromEntries(h.get("steps", k).rows.map(r => [r.key, pence(r.text)])); checkIs(`${k}: it is the first row less what was left`, v.std - v.after, v.better); }
    checkIs("so the foot has no sum in small words", h.get("steps", "1m").foot, "Press a line to see what it means.");
    const paid = on("", { edit: s => summer(s) }), sp = paid.get("steps", "1m");
    checkEq("a month that paid says so in its row, with no minus", [sp.rows.find(r => r.key === "cost").name, sp.rows.find(r => r.key === "cost").text, sp.rows.find(r => r.key === "after").name], ["Electricity paid you", "\u00a337.72", "After that, it paid you"]);
    checkEq("and the last row adds what it paid", last(sp), ["better", "Better off", "\u00a3207.99", true]);
    const words = k => h.get("steps", "1m").rows.find(r => r.key === k).words;
    check("what the standard step leaves out is said with its size, and that it was measured", /That leaves out about 39 kWh lost as the battery fills and empties, which you would not lose without a battery\. The loss is measured from your own half hours\./.test(words("std")), words("std"));
    const lossy = v => on("", { edit: s => { s.report.periods["1m"].lossKwh = v; } }).get("steps", "1m").rows[0].words;
    checkEq("a loss that was not measured, none, a small one, next to none", [/may be a little high/.test(lossy(null)), /leaves out/.test(lossy(null)), /leaves out|little high/.test(lossy(0)), /about 1 kWh lost/.test(lossy(1)), /leaves out/.test(lossy(0.4))], [true, false, false, true, false]);
    check("the solar step names the limit on what may be sold", /Outgoing Octopus, no faster than your 4 kW limit\./.test(words("solar")));
    check("no limit, nothing said of one", !/limit/.test(on("", { edit: s => { s.report.exportLimitKw = null; } }).get("steps", "1m").rows.find(r => r.key === "solar").words));
    check("the tariff step names the tariff", /\(Octopus Flux\)/.test(words("tariff")) && /that cost \u00a30\.93 more\./.test(words("tariff")), words("tariff"));
    const nought = on("", { edit: s => { const t = s.report.money.periods["1m"]; t.steps.solar += t.steps.tariff; t.steps.tariff = 0; } }).get("steps", "1m").rows.find(r => r.key === "tariff");
    checkEq("a step of nothing has no sign", [nought.text, /made no difference/.test(nought.words)], ["\u00a30.00", true]);
    const step = v => on("", { edit: s => { const t = s.report.money.periods["1m"]; t.steps.solar += t.steps.battery - v; t.steps.battery = v; } }).get("steps", "1m").rows.find(r => r.key === "battery").words;
    checkEq("what the battery did, in words", [/ It took \u00a30\.15 off\.$/.test(step(15)), / It added \u00a30\.15\.$/.test(step(-15))], [true, true]);
    check("who paid on top", words("top").includes("\u00a33.27 from Axle and \u00a33.04 back from Octopus for free hours"));
    const owed = on("", { edit: s => { s.status.octopus_sessions.free_hour_credits = [{ date: "2026-12-20", start: "2026-12-20T11:00:00+00:00", end: "2026-12-20T12:00:00+00:00", state: "awaiting", expect_p: 304 }]; } });
    check("a free hour still owed is said beside the sum it is not in", owed.get("steps", "1m").owed.length > 10, owed.get("steps", "1m").owed);
    checkIs("and not where it does not fall", h.get("steps", "1m").owed, "");
    const older = on("", { edit: s => { const m = s.report.money; m.stepsWhy = "no_half_hours"; Object.values(m.periods).forEach(t => { t.steps = null; }); } }).get("steps", "1m");
    checkEq("a manager that sends no half hours: one step for all of it, and why", [older.rows.map(r => r.key), /needs an update to show how the saving is made/.test(older.foot)], [["std", "kit", "cost", "top", "after", "better"], true]);
}

console.log("\nsince the first day");
{
    const h = on(), s = h.get("since");
    checkEq("the sum of the months", [s.title, s.fig], ["Since 15 June", "\u00a3395 better off"]);
    checkIs("how far it has paid", s.say, "That is 4% of the \u00a39,000 the panels and battery cost. At this pace they will have paid for themselves around December 2038.");
    checkEq("the year against the quote, and what is paid on top apart from both", s.rows.map(r => [r.name, r.text]), [["Panels and battery, a year", "\u00a3718"], ["The quote promised", "\u00a3740"], ["Paid on top, a year", "\u00a337.98"], ["Solar a year, promised 3,500", "3,716 kWh"]]);
    const cured = (more, f) => on("", { edit: s2 => { Object.assign(s2.report.money, more); if (f) f(s2.report); } }).get("since");
    checkEq("no cost in Settings: where to put it", [cured({ payback: null }).say, cured({ payback: null }).link.href, cured({ payback: null }).pct], ["Put what the system cost in Settings, and this says how far it has paid for itself.", "settings.html", null]);
    checkIs("paid for", cured({ payback: { cost: 900000, back: 901200, pct: 100, done: true, date: "2036-01-01", years: 9 } }).say, "The panels and battery have paid for themselves: \u00a39,012 back on \u00a39,000.");
    const share = (pct, f) => cured({ payback: { cost: 900000, back: pct * 9000, pct, done: false, date: "2038-12-01", years: 12 } }, f).say, alone = r => { r.money.periods.all.kwh.solar = 0; };
    checkEq("a very little, nothing yet, and a house with a battery alone", [share(.4), share(-1).split(". ")[0], share(7, alone)], ["That is less than 1% of the \u00a39,000 the panels and battery cost. At this pace they will have paid for themselves around December 2038.",
        "None of the \u00a39,000 the panels and battery cost has come back yet", "That is 7% of the \u00a39,000 the battery cost. At this pace it will have paid for itself around December 2038."]);
    checkEq("no quote, no row of it", cured({}, r => { r.quote = {}; }).rows.map(r => r.key), ["year", "top", "pv"]);
    const young = cured({ year: { uncoveredDays: 84 } });
    checkEq("no yearly figure yet: said, and none shown", [young.rows.map(r => r.key), young.foot], [["quote"], "A year\u2019s figure needs more days."]);
    checkIs("better than the quote", cured({}, r => { r.money.year.better = 80000; }).foot, "\u00a360 a year more than the quote, before what is paid on top.");
}

console.log("\nprices");
{
    const p = (o, now) => { const h = on("", { now: now || "2026-12-24 17:00", ...o }); return h.get("prices"); };
    checkEq("Flux: the hours in the order they come, buying and selling on one row", p({}).lists[0].rows.map(r => [r.name, r.text, r.now]), [["Peak, now until 7pm", "35p buy, 30p sell", true], ["Day, 7pm to 2am", "25p buy, 10p sell", false], ["Cheap, 2am to 5am", "15p buy, 5p sell", false], ["Day, 5am to 4pm", "25p buy, 10p sell", false]]);
    checkIs("and at 3am", p({}, "2026-12-24 03:00").lists[0].rows[0].name, "Cheap, now until 5am");
    checkEq("Tracker: today, tomorrow and the change", p({ tariff: "tracker" }).lists[0].rows.map(r => [r.name, r.text]), [["Today", "22.4p"], ["Tomorrow", "23.1p, 0.7p more"]]);
    const soon = p({ tariff: "tracker", edit: s => { s.status.tariff.tomorrow_p = null; } }, "2026-12-24 10:00");
    checkEq("tomorrow's not out: no row of dashes and no change left standing", [soon.lists[0].rows.length, /comes out this afternoon/.test(soon.foot)], [1, true]);
    checkEq("the same price and a lower one", [23.1, 20].map(v => p({ tariff: "tracker", edit: s => { s.status.tariff.today_p = 23.1; s.status.tariff.tomorrow_p = v; } }).lists[0].rows[1].text), ["23.1p, the same", "20p, 3.1p less"]);
    const agile = p({ tariff: "agile" });
    checkEq("Agile: now alone, and where the rest is", [agile.lists[0].rows[0], /changes every half hour/.test(agile.foot), agile.link.href], [{ name: "Now", text: "17.2p", now: true }, true, "plan.html"]);
    checkEq("one price and nothing for what is sold", p({ tariff: "go" }).lists.map(l => l.rows.map(r => r.name + " " + r.text)), [["Buying, any time 28p"]]);
    check("a half penny is not rounded away", p({ edit: s => { s.status.tariff.import_side.tiers[0].p = 12.5; } }).lists[0].rows[2].text === "12.5p buy, 5p sell");
    checkIs("the standing charge, the standard price, and that it goes up", p({}).foot, "Octopus Flux, with a standing charge of 60p a day. The standard tariff is 25.5p. On 1 January 2027 it goes up to 31.7p.");
    const std = more => p({ edit: s => { Object.assign(s.report.money.standard, more); } }, "2027-01-04 12:00").foot;
    const up = { unitP: 31.7, beforeP: 25.45, since: "2027-01-01", next: null };
    checkEq("after it has: what it was, and nothing of the saving until a day is settled at it", [/It went up on 1 January, from 25\.5p\.$/.test(std({ ...up, settledSince: false })), /from 25\.5p, so the standard bill is higher\.$/.test(std({ ...up, settledSince: true }))], [true, true]);
}

console.log("\nthe months, the days and the closed parts");
{
    const h = on(), m = h.get("months"), t = h.get("table"), sum = rows => rows.reduce((x, r) => x + pence(r), 0);
    checkEq("newest first; a part month says how many days", [m.rows[0].name, m.rows[0].part, m.rows[1].part, m.rows[m.rows.length - 1].part], ["December", "23 days", "", "16 days"]);
    checkIs("they add up to the figure since the first day", sum(m.rows.map(r => r.figure)), h.src.report.money.periods.all.better);
    checkIs("and it says so, and which day is left out and why", m.foot, "The months add up to \u00a3395.15 since 15 June. 15 September is left out: its solar was not recorded.");
    checkIs("a month that paid", on("", { edit: s => { s.report.money.months[0].cost = -512; } }).get("months").rows.pop().under, "Paid you \u00a35.12");
    checkIs("a day with no price is left out, and said apart", on("", { edit: s => { s.report.money.leftOut.push("2026-09-17", "2026-09-18"); } }).get("months").foot.split("recorded. ")[1], "17 September and 18 September are left out: there is no price for them.");
    for (let c = 1; c < t.heads.length - 1; c++) checkIs(`the last row is the sum of the column: ${t.heads[c]}`, sum(t.rows.slice(0, -1).map(r => r[c])), pence(t.rows[t.rows.length - 1][c]));
    checkEq("bought and its standing charge are columns of their own, and there is one for a day", t.heads, ["Month", "Days", "Standard", "Bought", "Standing", "Sold", "Cost", "On top", "Better off", "A day"]);
    const two = on("", { now: "2027-01-04 12:00", edit: s => { s.report.money.months.push({ ...copy(s.report.money.months[0]), month: "2027-01", days: 3, whole: false }); } });
    checkEq("two years: a choice, the newest first and chosen", [two.get("table").years, two.get("table").year, two.get("table").rows.length, two.get("table", "2026").rows.length], [["2027", "2026"], "2027", 1, 8]);
    checkEq("and each month says its year", two.get("months").rows.slice(0, 2).map(r => r.name), ["January 2027", "December 2026"]);

    const d = h.get("days");
    checkEq("a place for each day, and the two lines of the picture", [d.days.length, d.cost.length, d.std.length], [30, 30, 30]);
    checkIs("the week, and the dearest day with what it still waits for", d.say, "The last 7 days cost *\u00a325.25*, \u00a30.78 more than the 7 before. Of the 30 days, the dearest was 20 December, \u00a34.09, and Octopus still owes for its free hours.");
    // The whole bill takes the credit for a free hour off the same days: where either week had one, this page says that it does not.
    const freed = (a, b, more) => on("", { edit: s => { s.report.money.seven.free = a; if (b === null) s.report.money.sevenBefore = null; else s.report.money.sevenBefore.free = b; Object.assign(s.report.money.seven, more); } }).get("days").say.split(" Of the")[0].replace(/^The last 7 days [^.]*\.\d\d\*(, [^.]*\.\d\d more than the 7 before)?\. ?/, "");
    checkEq("free hours in the week before, in this one, in both and in neither", [freed(0, 527), freed(304, 0), freed(304, 527), freed(0, 0)], ["That leaves out \u00a35.27 that came back for free hours in the 7 before.", "That leaves out \u00a33.04 that came back for free hours in the last 7.",
        "That leaves out what came back for free hours: \u00a33.04 in the last 7 and \u00a35.27 in the 7 before.", ""]);
    checkEq("with no week before it, and in the first days", [freed(304, null), freed(304, null, { days: 5 })], ["That leaves out \u00a33.04 that came back for free hours.", "The 5 days on record of the last 7 cost *\u00a325.25*. That leaves out \u00a33.04 that came back for free hours."]);
    const both = on("", { edit: s => { s.report.money.sevenBefore.free = 527; } }), w7 = both.src.report.money, bill = both.B.weeks(both.src, both.now);
    checkIs("with it the two pages come to one answer", pence(bill.rows.find(r => r.key === "came").cells[1]), w7.sevenBefore.cost - 527);
    check("a day that is not settled says so", /^23 December is not settled yet/.test(d.note) && d.rows[0][0] === "23 December, not settled");
    const gap = on("", { edit: s => { s.report.money.days.splice(10, 1); } }).get("days");
    checkEq("a day that was left out is a gap in the picture and not a nought", [gap.days.length, gap.cost[10], gap.std[10], gap.rows.length], [30, null, null, 29]);
    checkEq("the table adds up across", d.rows.map(r => pence(r[1]) - pence(r[2]) - pence(r[3]) - pence(r[4])).filter(Boolean), []);
    checkEq("what was paid on top has a minus here too, as in the months and the steps", [d.rows.some(r => /^\u2212\u00a3/.test(r[3])), d.rows.some(r => /^\u00a3/.test(r[3]))], [true, false]);
    // The first week: the chart takes what a screen reader hears of it from this sentence.
    const young = (n, cost, whole = true) => on("", { edit: s => { const m = s.report.money; m.days = m.days.slice(-n); m.seven = { ...m.seven, days: n, cost }; m.sevenBefore = null; if (whole) m.periods.all.days = n; } }).get("days").say;
    checkEq("fewer than seven days have a sentence", [young(1, 123), young(5, 921), young(5, -921)], ["The first day cost *\u00a31.23*.", "The first 5 days cost *\u00a39.21*.", "The first 5 days paid you *\u00a39.21*."]);
    checkIs("and a week with a hole in it is not called the first", young(5, 921, false), "The 5 days on record of the last 7 cost *\u00a39.21*.");

    const w = h.get("weeks");
    checkIs("the best day and the poorest, with the sun they had", w.say, "The best day was 6 December, *\u00a35.17 better off*, \u00a33.04 of it back for its free hour, with 4.7 kWh of solar. The poorest was 7 September, *\u00a31.23 better off*, with 11.2 kWh of solar. Money for grid events is not in these two.");
    check("a day that came out dearer is not called a saving", /\*\u00a31\.20 worse off\*/.test(on("", { edit: s => { s.report.periods.all.worst.saved = -1.2; } }).get("weeks").say));
    checkEq("the picture and the sun under it have one place for each week", [w.days.length, w.better.length, w.solar.length], [28, 28, 28]);
    checkIs("one week is no picture", on("", { edit: s => { s.report.periods.all.weeks.length = 1; } }).get("weeks"), null);
    checkEq("tariff by tariff", h.get("tariffs").rows.map(r => r.slice(0, 2)), [["Octopus Tracker, 15 June to 19 September", "96"], ["Octopus Flux, 20 September to 23 December", "95"]]);
    const eras = (...saved) => on("", { edit: s => { saved.forEach((v, i) => { const e = s.report.periods.all.eras[i]; e.saved = v * e.days; }); } }).get("tariffs").short;
    checkEq("closed, it says which way: better off, worse off, and one of each", [eras(8.24, 5.58), eras(-1, -.5), eras(8.24, -1.2), eras(0, 1.2)], ["Better off by \u00a38.24 a day on Tracker, \u00a35.58 on Flux", "Worse off by \u00a31.00 a day on Tracker, \u00a30.50 on Flux",
        "\u00a38.24 a day better off on Tracker, \u00a31.20 worse off on Flux", "No better or worse off on Tracker, \u00a31.20 better off on Flux"]);
    checkIs("a tariff of one day has one date", on("", { edit: s => { s.report.periods.all.eras[1].first = "2026-12-23"; } }).get("tariffs").rows[1][0], "Octopus Flux, 23 December");
    checkIs("and so has a record of one day", on("", { edit: s => { s.report.money.first = "2026-12-23"; s.report.daysBeforeRecords = 0; } }).get("notes").lines.find(l => /23 December/.test(l) && /record/i.test(l)), "There is one day on record, 23 December.");
    check("a summer tariff and a winter one are not set side by side without a word", /cannot be compared by the pound alone/.test(h.get("tariffs").note));
    const s = h.get("source"), parts = b => b.parts.reduce((x, p) => x + p.v, 0);
    checkEq("each bar is made of its parts", s.bars.map(b => Math.abs(parts(b) - Number(b.total.replace(/[^\d]/g, ""))) < 1), [true, true]);
    const kwhs = b => [b.parts.reduce((x, p) => x + Number(p.text.replace(/[^\d]/g, "")), 0), Number(b.total.replace(/[^\d]/g, ""))];
    const odd = on("", { edit: s => { Object.assign(s.report.periods.all.energy, { home: 5953.4, home_solar: 4512.7, direct: 2714.4, home_grid_battery: 1130.4, home_grid_direct: 310.3, pv: 8663.4, solar_direct: 2760.4, solar_stored: 2775.4, solar_exported: 3127.6 }); } }).get("source");
    checkEq("and the figures as they are printed come to the total beside them", odd.bars.map(b => kwhs(b)[0] - kwhs(b)[1]), [0, 0]);
    checkEq("each is its own figure rounded up or down", odd.bars.map(b => b.parts.every(p => Math.abs(Number(p.text.replace(/[^\d]/g, "")) - p.v) < 1)), [true, true]);
    checkIs("a gap that is no rounding is not hidden in one", (b => b[1] - b[0])(kwhs(on("", { edit: s => { const e = s.report.periods.all.energy; Object.assign(e, { home: 6000, home_solar: 4000, direct: 3000, home_grid_battery: 1000, home_grid_direct: 900 }); } }).get("source").bars[0])), 100);
}

console.log("\nno difference, and worse off");
{
    const same = (s, more = {}) => { for (const t of Object.values(s.report.money.periods)) if (t) Object.assign(t, { std: t.cost + t.axle * 0, better: 0, axle: 0, free: 0 }, more); s.report.money.months.forEach(m => { m.better = 0; }); };
    const h = on("", { edit: s => same(s) });
    checkIs("the first sentence", h.get("head").title, "No better or worse off in 30 days: electricity cost \u00a3103.");
    check("no figure of nothing is called better off, anywhere", !/\u00a30\.00 (better|less|more|worse)/.test(["head", "since", "months"].map(k => JSON.stringify(h.get(k))).join() + JSON.stringify(h.M.steps(h.src, h.now, "1m"))));
    checkEq("the steps, since the first day, and a month", [/better|worse/i.test(JSON.stringify(h.M.steps(h.src, h.now, "1m").rows.map(r => r.name))), h.get("since").fig, h.get("months").rows[0].figure], [false, "No better or worse off", "No better or worse off"]);
    check("the months together", /come to no difference since 15 June\./.test(h.get("months").foot), h.get("months").foot);
    // A house with neither panels nor battery has its tariff alone to thank, or to blame.
    const bare = better => on("", { edit: s => { Object.assign(s.report.periods.all.energy, { solar_stored: 0, home_grid_battery: 0, batt_export: 0 }); s.report.money.periods.all.kwh.solar = 0; for (const t of Object.values(s.report.money.periods)) if (t) Object.assign(t, { better, axle: 0, free: 0 }); } });
    checkEq("with neither panels nor battery: the title and what it is due to", [900, 0, -900].map(b => [bare(b).get("head").title, bare(b).get("since").say]), [
        ["Electricity cost \u00a3103 in 30 days, \u00a39.00 less than the standard tariff.", "That is what your tariff has saved against the standard one."],
        ["Electricity cost \u00a3103 in 30 days, the same as on the standard tariff.", "Your tariff has cost the same as the standard one."],
        ["Electricity cost \u00a3103 in 30 days, \u00a39.00 more than the standard tariff.", "That is what your tariff has cost over the standard one."]]);
    const best = (a, b) => on("", { edit: s => { const p = s.report.periods.all; p.best.saved = a; p.worst.saved = b; } }).get("weeks");
    checkEq("a best day that is level, and days that are all alike", [/The best day was [^,]*, \*the same as on the standard tariff\*/.test(best(0, -.03).say), best(.5, .5).say, best(.5, .5).short], [true, "", "What each week came to"]);
}

console.log("\nan energy manager that sends no half hours");
{
    const h = on("", { edit: s => { const m = s.report.money; m.stepsWhy = "no_half_hours"; Object.values(m.periods).forEach(t => { if (t) { t.steps = null; t.estimated = t.days; } }); } }), notes = JSON.stringify(h.get("notes"));
    checkIs("where the electricity came from is not known, and is no 0%", h.get("source"), null);
    check("the notes say so, and tell nothing that rests on half hours", /sends no half hours/.test(notes) && !/less than 20 hours|scaled to|By that meter/.test(notes), notes);
    check("with them it is all there", on().get("source") !== null && /scaled to/.test(JSON.stringify(on().get("notes"))));
}

console.log("\nthe last reading of a month, drawn after midnight");
{
    const h = on("", { now: "2026-12-31 23:58" }), after = h.now + 3 * 60000;
    checkEq("the bill is still December's, and so is the gas", [h.M.doors(h.src, after)[0].say, h.M.gasThisMonth(h.src, after)], [h.get("doors")[0].say, h.M.gasThisMonth(h.src, h.now)]);
    check("by its name", /^December has come to/.test(h.M.doors(h.src, after)[0].say) && h.M.gasThisMonth(h.src, after) !== null, h.M.doors(h.src, after)[0].say);
    checkEq("the day a reading is of: from its own yesterday, else from when it was read", [h.M.tools.readDay(h.src, after), h.M.tools.readDay({ status: {}, statusAtMs: h.now }, after), h.M.tools.readDay({ status: null }, after)], ["2026-12-31", "2026-12-31", "2027-01-01"]);
    checkIs("a manager whose own day has not turned yet is believed, though it was asked after midnight", h.M.tools.readDay({ ...h.src, statusAtMs: after }, after), "2026-12-31");
}

console.log("\nhow this is worked out");
{
    const h = on(), has = (re, h2) => h2.get("notes").lines.some(l => re.test(l)), year = y => on("", { edit: s => { s.report.money.year = y; } });
    check("the names of Octopus's products, not their codes", !/VAR-|OUTGOING-/.test(JSON.stringify(h.get("notes"))));
    check("days before the records are disclosed", has(/The system started 14 days before that, which are not counted\./, h));
    check("what is not counted", has(/^Gas, battery wear and OctoPoints are not counted\.$/, h));
    check("how much of the year was filled, from where and by what rule", has(/About 25 weeks with no record are taken from the matching autumn weeks, the same distance the other side of 21 December/, h) && has(/so this is a cautious figure\./, h));
    const y = { better: 70000, axle: 0, free: 0, pv: 3000, filledDays: 0, yearEarlierDays: 0, uncoveredDays: 0, from: "" };
    check("a full year needs no more words", has(/^A year\u2019s figure is the last 365 days, as recorded\.$/, year(y)));
    check("spring is not called cautious", has(/may be on the high side/, year({ ...y, filledDays: 91, from: "spring" })) && !has(/cautious/, year({ ...y, filledDays: 91, from: "spring" })));
    check("a mix is called rough", has(/This is a rough figure\./, year({ ...y, filledDays: 91, from: "both" })));
    check("a few days are named as days, and one reads as one", has(/ Three days with no record are taken from the matching days, /, year({ ...y, filledDays: 3, from: "autumn" })) && has(/ One day with no record is taken from the matching day, .* It counts /, year({ ...y, filledDays: 1, from: "autumn" })));
    check("days from a year earlier are said to be", has(/One day with no record, and none for the matching day either, is taken from the same date a year earlier\./, year({ ...y, yearEarlierDays: 1 })));
    check("no figure yet, and why", has(/There is no yearly figure yet\..* for about 12 weeks of the year there is no record of either day\./, year({ uncoveredDays: 84 })));
    check("days with no record at all are counted up", has(/^Ten days have no record at all, so they are not counted\.$/, on("", { edit: s => { s.report.money.periods.all.gaps = 11; } })) && has(/^One day has no record at all, so it is not counted\.$/, on("", { edit: s => { s.report.money.periods.all.gaps = 2; } })));
    check("estimated days", has(/^36 days have less than 20 hours of half hours/, on("", { edit: s => { s.report.money.periods.all.estimated = 36; } })) && has(/^One day has .* is estimated for it from/, on("", { edit: s => { s.report.money.periods.all.estimated = 1; } })));
    check("whose sum a settled day is, and how far the others can be trusted", has(/By that meter the settled days come to \u00a3263\.21 and not \u00a3264\.10, \u00a30\.89 apart/, h));
    check("beside Octopus's own bills, and which way this page errs", has(/^Over Octopus\u2019s last 3 bills this page came to \u00a30\.40 less than Octopus charged for electricity\.$/, h), h.get("notes").lines.join("\n"));
    const paying = on("", { edit: s => { s.bills.bills = s.bills.bills.slice(2); s.bills.bills[0].lines.sold.ours.gbp = 91; } }), dull = on("", { edit: s => { s.bills.bills = s.bills.bills.slice(2); s.bills.bills[0].lines.sold.ours.gbp = 89; } });
    checkEq("the same when electricity paid", [paying, dull].map(x => x.get("notes").lines.find(l => /last bill/.test(l))), ["Over Octopus\u2019s last bill this page had electricity paying you \u00a31.00 more than Octopus did.", "Over Octopus\u2019s last bill this page had electricity paying you \u00a31.00 less than Octopus did."]);
    check("which way the house's own meter leads", has(/^What was sold is counted by the house\u2019s own meter, .* electricity comes out a little cheaper here than it was\.$/, h));
    check("a bill that is not whole is not in that sum", has(/^Over Octopus\u2019s last 2 bills /, on("", { edit: s => { s.bills.bills[0].whole = false; } })));
    check("no bills, no word of them", !has(/last .*bill/, on("", { edit: s => { s.bills = null; } })));
    check("the last copy of a price list is said to be that", has(/That is the last copy, because Octopus could not be reached since\./, on("", { edit: s => { s.report.rates.stale = true; } })));
    check("the year is named when it is not this one", has(/read on 24 December\.$/, h) && has(/read on 24 December 2025\.$/, on("", { edit: (s, now) => { s.report.rates.fetched = at("2025-12-24 10:00") / 1000; } })));
    check("nothing claims to have checked a bill", !/bill-exact|checks out|\bcorrect\b|to pay\b(?! for itself)|grid-only/i.test(all(h)));
}

console.log("\nhouses that lack something");
{
    const strip = (keys, rep) => { for (const t of [...Object.values(rep.money.periods), ...rep.money.months, ...rep.money.days]) if (t.steps) keys.forEach(k => { t.steps[k] = 0; }); };
    const noBattery = on("", { battery: 0, edit: s => { strip(["battery"], s.report); Object.values(s.report.periods).forEach(p => Object.assign(p.energy, { solar_stored: 0, home_grid_battery: 0, batt_export: 0 })); } });
    check("no battery: not a word of one in the head, the steps or today", /, with no solar, it would/.test(noBattery.get("head").line) && !noBattery.get("steps", "1m").rows.some(r => r.key === "battery") && !noBattery.get("today").rows.some(r => r.key === "held") && !/battery/i.test(noBattery.get("since").say), JSON.stringify(noBattery.get("today")));
    // Settled pence leave a few of them in a step for something that is not there. They belong to the tariff.
    const penny = (kill, keep) => on("", { battery: kill.includes("battery") ? 0 : 20, edit: s => {
        for (const t of [...Object.values(s.report.money.periods), ...s.report.money.months]) if (t.steps) { kill.forEach(k => { t.steps[keep] += t.steps[k] + 5; t.steps[k] = -5; }); if (kill.includes("solar") && t.kwh) t.kwh.solar = 0; }
        if (kill.includes("battery")) Object.values(s.report.periods).forEach(p => Object.assign(p.energy, { solar_stored: 0, home_grid_battery: 0, batt_export: 0 }));
    } });
    for (const [kill, line] of [[["battery"], "with no solar, it would"], [["solar"], "with no battery, it would"], [["solar", "battery"], "standard tariff it would"]]) {
        const p = penny(kill, "tariff"), st = p.get("steps", "all"), v = Object.fromEntries(st.rows.map(r => [r.key, pence(r.text)]));
        checkEq(`no ${kill.join(" and no ")}, and a few pence in the step of it: not a word of one, and the rows still add up`, [p.get("head").line.includes(line), st.rows.filter(r => kill.includes(r.key)).length, v.std + (v.solar || 0) + v.tariff + (v.battery || 0) - v.cost], [true, 0, 0]);
    }
    const noSun = on("", { edit: s => { strip(["solar"], s.report); for (const t of [...Object.values(s.report.money.periods), ...s.report.money.months]) if (t.kwh) t.kwh.solar = 0; } });
    checkEq("no solar: no row, no second picture, no bars and no promise of sun", [/with no battery/.test(noSun.get("head").line), noSun.get("steps", "1m").rows.some(r => r.key === "solar"), noSun.get("weeks").solar, noSun.get("source"), noSun.get("since").rows.some(r => r.key === "pv"), noSun.get("tariffs").heads.includes("Solar a day")], [true, false, null, null, false, false]);
    const why = { no_region: "The battery manager does not say which Octopus region this is, so there is no standard price to compare it with.", no_prices: "Octopus\u2019s price list could not be read, so there is no standard price to compare it with." };
    for (const [key, words] of Object.entries(why)) {
        const h = on("", { edit: s => { noPrice(s.report, key); Object.assign(s.status.money_today, { state: key, std: null, held: null, better: null, unitP: null }); } });
        checkEq(key + ": what it cost, and why there is nothing to compare it with", [h.get("head").title, h.get("head").line.startsWith(words)], ["Electricity cost \u00a3103 in 30 days.", true]);
        checkIs(key + ": it is said once", all(h).split(words).length - 1, 1);
        check(key + ": nobody is told they are better off", !/better off|worse off|NaN|undefined|null p|\u00a3NaN/.test(all(h).replace(/no better/g, "")), (/.{60}(better off|worse off|NaN|undefined).{20}/.exec(all(h)) || [""])[0]);
        checkEq(key + ": the months, the days and the rows are still there", [h.get("months").rows[0].figure, h.get("days").std, h.get("steps", "1m").rows.map(r => r.key), h.get("since")], ["Cost \u00a379.59", null, ["bought", "standing", "sold", "cost", "top", "after"], null]);
    }
    const flat = on("", { tariff: "go", edit: s => { for (const t of [...Object.values(s.report.money.periods), ...s.report.money.months, ...s.report.money.days]) { t.sold = 0; if (t.kwh) t.kwh.sold = 0; } } });
    check("nothing is ever sold: no column, no row and no price for it", !flat.get("table").heads.includes("Sold") && !/sell/i.test(JSON.stringify(flat.get("prices"))) && !flat.get("notes").lines.some(l => /What was sold/.test(l)));
    const gift = on("", { tariff: "go", edit: s => { for (const t of [...Object.values(s.report.money.periods), ...s.report.money.months, ...s.report.money.days]) t.sold = 0; } });
    checkEq("power goes out and nothing is paid for it: no column of \u00a30.00, and it is not called sold", [gift.get("table").heads.includes("Sold"), /, sold/.test(gift.get("table").short), gift.get("source").bars[1].parts.map(p => p.name).pop(), /sold/i.test(JSON.stringify(gift.get("source"))), /What was sold/.test(gift.get("notes").lines.join(" "))], [false, false, "Sent to the grid", false, false]);
    const noGas = on("", { gas: 0 });
    checkEq("no gas: the door is The bill, and today does not speak of gas", [noGas.get("doors")[0].name, noGas.get("today").foot.some(f => /Gas/.test(f)), noGas.get("today").link], ["The bill", false, null]);
}

console.log("\nthe ways on, and what may never stand on the page");
{
    const h = on(), d = h.get("doors");
    checkEq("the doors", d.map(x => [x.href, x.name, x.say]), [["bill.html", "The whole bill", "December has come to \u00a3128.30, gas included"], ["sessions.html", "Paid on top", "\u00a318.99 since 15 June"], ["plugs.html", "Plugs", "What each one costs to run"]]);
    check("a free hour that is booked", /^\u00a318\.99 since 15 June\. A free hour tomorrow$/.test(on("", { free: ["2026-12-25 08:00"] }).get("doors")[1].say), on("", { free: ["2026-12-25 08:00"] }).get("doors")[1].say);
    checkEq("nothing ever paid on top, and no Octopus: no door", on("", { edit: s => { delete s.status.octopus_sessions; Object.values(s.report.money.periods).forEach(t => { t.axle = t.free = 0; }); } }).get("doors").map(x => x.name), ["The whole bill", "Plugs"]);
    checkIs("the first of the month: last month has closed and none has begun", /has come to/.test(on("", { now: "2027-01-01 08:00", edit: s => { s.status.economics.whole_house.month = null; } }).get("doors")[0].say), false);
    for (const [name, o] of Object.entries({ plain: {}, agile: { tariff: "agile" }, go: { tariff: "go" }, tracker: { tariff: "tracker" }, flexible: { tariff: "flexible" }, "no tariff": { tariff: "none" }, summer: { edit: s => summer(s) }, "New Year": { now: "2027-01-03 09:00" },
        "no battery": { battery: 0 }, "no sun": { sun: 0 }, "midnight": { now: "2026-12-24 00:01" } }))
        for (const key of ["1m", "3m", "all"]) { const text = all(on(name, o), key); check(`${name}, ${key}: no broken figure`, !/NaN|undefined|Infinity|\[object|\u2212\u00a30\.00|\+\u00a30\.00/.test(text), (/.{50}(NaN|undefined|Infinity|\[object|\u2212\u00a30\.00).{20}/.exec(text) || [""])[0]); }
    const evil = on("", { edit: s => { s.report.periods.all.eras[0].name = "<img src=x>"; } });
    check("a name that is markup stays words: the page escapes all that comes from here", evil.get("tariffs").rows[0][0].startsWith("<img src=x>"));
}
check("the made-up day adds up", card().bill_gbp === 6.25 && Object.keys(TARIFFS).length === 6);

done();
