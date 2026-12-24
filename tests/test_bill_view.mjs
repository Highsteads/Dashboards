// Filename:    tests/test_bill_view.mjs
// Description: The words and the rows of The whole bill (bill-view.js), on
//              made-up houses: each total is the sum of the rows over it, in
//              whole pence, each charge has its minus or none, and a price, a
//              meter, a day or a bill that is missing is said and is never a
//              nought. Takes the place of test_cost_figures.mjs,
//              test_cost_incomplete_period.mjs and test_cost_rate_tiers.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_bill_view.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { card, moneyHouse, noPrice } from "./lib/money-house.mjs";

const pence = t => { const m = /([\u2212-]?)\u00a3([\d,]+\.\d\d)/.exec(t); return m ? (m[1] ? -1 : 1) * Math.round(Number(m[2].replace(/,/g, "")) * 100) : null; };
const KEYS = ["head", "days", "month", "last30", "weeks", "octopus", "gasNote"];
const on = options => { const h = moneyHouse(options); return Object.assign(h, { get: k => h.B[k](h.src, h.now), all: () => KEYS.map(k => JSON.stringify(h.B[k](h.src, h.now))).join(" ") }); };
const whole = f => on({ edit: s => f(s.status.economics.whole_house, s) });
const row = (part, key) => part.rows.find(r => r.key === key), texts = (part, key) => row(part, key).cells.map(c => c.text);

console.log("day by day");
{
    const d = on().get("days");
    checkEq("the days are named", d.heads, ["", "Today so far", "Yesterday", "Tuesday"]);
    checkEq("the rows, in the order of a bill", d.rows.map(r => r.name), ["Electricity bought", "Electricity standing charge", "Gas used", "Gas standing charge", "The bill", "Sold", "Free hours", "Came to"]);
    for (let i = 0; i < 3; i++) {
        const at = k => pence(texts(d, k)[i]) || 0;
        checkIs(`${d.heads[i + 1]}: the four charges add up to the bill`, at("bought") + at("standing") + at("gas") + at("gasStanding"), at("bill"));
        checkIs(`${d.heads[i + 1]}: less what was sold and the free hours, it is what it came to`, at("bill") + at("sold") + at("free"), at("came"));
    }
    checkEq("the credit for a free hour has its own row, and is empty on the days without one", texts(d, "free"), ["", "", "\u2212\u00a31.20"]);
    checkIs("what selling covered, day by day, credits named", d.foot[0], "Selling and free hours covered 28%, 26% and 59% of the bill, day by day.");
    checkIs("and when that is all of it", whole(wh => { for (const k of ["today", "yesterday", "day_before"]) wh[k] = card({ export_gbp: 9 }); }).get("days").foot[0], "Selling covered the whole bill on each day.");
    check("today is still open, and its gas is a copy", /so today can still change\. Gas has no live meter: until then it is a copy of the latest settled day\./.test(d.foot[1]));
    const half = whole(wh => { wh.yesterday = card({ electric_unit_gbp: 1.005, electric_standing_gbp: 0.605, gas_unit_gbp: 0.335, gas_standing_gbp: 0.305 }); }).get("days");
    checkIs("a charge of half a penny does not make the total a penny out", ["bought", "standing", "gas", "gasStanding"].reduce((t, k) => t + pence(texts(half, k)[1]), 0), pence(texts(half, "bill")[1]));
    checkIs("a day that brought in more than it cost has a minus", texts(whole(wh => { wh.yesterday = card({ export_gbp: 9 }); }).get("days"), "came")[1], "\u2212\u00a32.75");
    checkEq("nothing sold on a day is \u00a30.00, with no minus", texts(whole(wh => { wh.yesterday = card({ export_gbp: 0, export_kwh: 0 }); }).get("days"), "sold")[1], "\u00a30.00");
}

console.log("\na charge that is missing");
{
    const blind = whole(wh => { wh.today = card({ rate_missing: true, electric_unit_gbp: 0, bill_gbp: 2.25 }); }), d = blind.get("days");
    checkEq("no price yet: the kWh, no sum, no total", [row(d, "bought").cells[0], texts(d, "bill")[0], texts(d, "came")[0]], [{ text: "No price", under: "20.0 kWh" }, "\u2013", "\u2013"]);
    check("it is said, and no share of it is worked out", d.foot[0] === "There is no price for today yet, so the bill cannot be added up." && !d.foot.some(f => /covered/.test(f)), JSON.stringify(d.foot));
    const lost = whole(wh => { wh.yesterday = card({ gas_standing_gbp: null }); }).get("days");
    checkEq("a standing charge that did not come is a dash, and so is the total", [texts(lost, "gasStanding")[1], texts(lost, "bill")[1], texts(lost, "came")[1]], ["\u2013", "\u2013", "\u2013"]);
    const unread = whole(wh => { wh.yesterday = card({ export_gbp: null, export_kwh: null }); }).get("days");
    checkEq("what was sold is not known: the bill stands, what it came to does not", [texts(unread, "bill")[1], texts(unread, "sold")[1], texts(unread, "came")[1]], ["\u00a36.25", "\u2013", "\u2013"]);
    checkEq("a day that is not there is no column", whole(wh => { wh.day_before = null; }).get("days").heads, ["", "Today so far", "Yesterday"]);
    checkIs("no days at all: no table", whole(wh => { wh.today = wh.yesterday = wh.day_before = null; }).get("days"), null);
}

console.log("\nthe month");
{
    const h = on(), m = h.get("month"), v = Object.fromEntries(m.rows.map(r => [r.key, pence(r.text)])), one = f => whole((wh, s) => f(wh.month, wh, s));
    checkIs("the rows add up", v.bill + v.sold + v.free, v.came);
    checkEq("the first sentence says the same sum, and that it is not over", [h.get("head").title, h.get("head").line.split(". The")[0]], ["December has come to \u00a3128.30 so far, electricity and gas.", "That is after *\u00a356.46* for what was sold and \u00a33.04 for free hours, over 23 settled days"]);
    checkIs("the account, as Octopus has it", h.get("head").line.split("days. ")[1], "The Octopus account is *\u00a352.40* in credit.");
    const saying = more => one((x, wh) => Object.assign(wh, more)).get("head").line;
    checkEq("the account in debt, at nothing, and not known", [/The Octopus account owes \*\u00a312\.10\*\./.test(saying({ balance_gbp: -12.1 })), /stands at nothing/.test(saying({ balance_gbp: 0 })), /account/.test(saying({ balance_gbp: null }))], [true, true, false]);
    checkIs("what sums came off, with their names", m.say, "Selling and free hours covered 32% of the bill. At this rate December will come to about \u00a3174 with them taken off.");
    // The free hour is added once: at a daily rate it would come out about a pound lower.
    checkIs("a month at this rate: the bill and the selling go on, a free hour does not", Math.round((pence(m.rows[0].text) + v.sold) / 23 * 31 / 100 - 3.04), 174);
    check("few days, and a month that is full: no guess at it", [1, 6].every(n => !/At this rate/.test(one(x => { x.days = n; }).get("month").say)) && !/At this rate/.test(one(x => { x.days = 31; }).get("month").say));
    checkIs("seven days are enough", /At this rate/.test(one(x => { x.days = 7; }).get("month").say), true);
    const paid = one(x => { x.export_gbp = 250; });
    checkEq("a month that pays", [paid.get("head").title, row(paid.get("month"), "came").name, row(paid.get("month"), "came").text, paid.get("month").say], ["December has paid you \u00a365.24 so far, gas included.", "Paid you so far", "\u00a365.24", "Selling and free hours covered all of the bill. At this rate December will pay you about \u00a387."]);
    // The bill before anything comes off it is more than the month will come to: its row says which of the two it is.
    const alone = one(x => { delete x.free_gbp; }).get("month"), gross = one(x => { delete x.free_gbp; x.export_gbp = 0; }).get("month"), below = one(x => { delete x.free_gbp; x.bill_gbp = -5; }).get("month");
    checkEq("the first row says what is not off it yet", [m, alone, gross].map(x => x.rows[0].name), ["Before selling and free hours", "Before selling", "The bill so far"]);
    checkEq("one thing taken off, none, and a bill that is below nothing by itself", [alone, gross, below].map(x => x.say.replace(/\u00a3\d+/, "\u00a3n")), ["Selling covered 30% of the bill. At this rate December will come to about \u00a3n with that taken off.", "At this rate December will come to about \u00a3n.", "At this rate December will pay you about \u00a3n."]);
    checkEq("no free hours: they are not named", [one(x => { delete x.free_gbp; }).get("month").rows.map(r => r.key), /free/i.test(JSON.stringify(one(x => { delete x.free_gbp; }).get("month")))], [["bill", "sold", "came"], false]);
    checkIs("days that selling covered whole", one((x, wh) => { wh.self_funded = { covered_days: 2, settled_days: 23 }; }).get("month").foot[0], "On 2 days of the 23, selling and free hours covered the whole bill.");
    check("where this and Money differ it is said why", m.foot.includes("Money counts what comes back for free hours as paid on top, so its cost is before them."));
    // F-198: whatever clock the browser goes by, the month is the house's. At 12:30am on 1 May it is still April in New York.
    const zone = process.env.TZ; process.env.TZ = "America/New_York";
    checkIs("the month is the house's own", on({ now: "2027-05-01 00:30" }).get("head").title.split(" ")[0], "May");
    if (zone) process.env.TZ = zone; else delete process.env.TZ;
    // F-063: the same free hour on the same day of the month, a year apart, and on Money.
    checkIs("the electricity in it is Money's own", pence(m.rows[0].text) - h.src.report.money.months[6].bill, 5175);
}

console.log("\nwhen the settled days fall behind, and the month turns");
{
    const upTo = date => (wh, s) => { wh.series30 = wh.series30.filter(d => d.date <= date); };
    checkIs("two days are the usual wait and nothing is said", /settled nothing|is settled to/.test(whole(upTo("2026-12-22")).get("head").line), false);
    const gas = whole(upTo("2026-12-18")).get("head").line;
    checkIs("a week without gas readings: which fuel, and what that means", /Gas is settled to 18 December, so the days since are guessed\.$/.test(gas), true);
    const both = whole((wh, s) => { upTo("2026-12-18")(wh); s.report.money.days.forEach(d => { if (d.date > "2026-12-18") d.settled = false; }); });
    check("nothing of either: that, and not only the gas", /Octopus has settled nothing since 18 December\.$/.test(both.get("head").line), both.get("head").line);
    const first = on({ now: "2027-01-01 09:00", edit: s => { s.status.economics.whole_house.month = null; } });
    checkEq("the first of a month: no \u00a30.00 and no month", [first.get("head").title, first.get("month")], ["January has no settled day yet.", null]);
    const none = whole(wh => { wh.month = { days: 0, bill_gbp: 0, export_gbp: 0 }; wh.series30 = []; wh.balance_gbp = null; });
    checkEq("a new house", [none.get("head").state, none.get("head").title, none.get("head").line, none.get("month"), none.get("last30")], ["none", "Nothing is settled yet.", "Octopus settles a day about a day later.", null, null]);
    check("no word blames anybody", !/behind|\bshort\b|\bowing\b|overdue|late\b/i.test(on().all().replace(/"(late|short)":/g, "") + gas));
}

console.log("\na reading from before midnight");
{
    // Read at 11:58pm on 31 December and drawn at 12:01am, and again at 9am with the manager silent since.
    const h = on({ now: "2026-12-31 23:58" }), at = (k, hours) => h.B[k](h.src, h.now + hours * 3600000);
    checkEq("the month is the one that was read, by its name and its length", [at("head", .05), at("month", .05).title, at("month", .05).short], [h.get("head"), "December", "23 of 31 days settled"]);
    checkEq("the days are called by their dates", [h.get("days").heads, at("days", .05).heads, at("days", 72).heads], [["", "Today so far", "Yesterday", "Tuesday"], ["", "Yesterday", "Wednesday", "Tuesday"], ["", "Thursday", "Wednesday", "Tuesday"]]);
    checkEq("the last of them is not a whole day, and that is said", [h.get("days").foot.some(f => /as it stood/.test(f)), at("days", .05).foot[0]], [false, "Yesterday is as it stood at 11:57pm, when the figures were last read."]);
    checkIs("ten days on, a day has its date", at("days", 240).heads[1], "31 December 2026");
    const nov = on({ now: "2026-11-30 23:58" });
    checkEq("a month of thirty days has thirty after midnight too", [nov.get("month").short, nov.B.month(nov.src, nov.now + 180000).short, nov.B.month(nov.src, nov.now + 180000).title], ["23 of 30 days settled", "23 of 30 days settled", "November"]);
    checkEq("before the month turns too", (() => { const d = on({ now: "2026-12-23 23:58" }); return d.B.days(d.src, d.now + 180000).heads; })(), ["", "Yesterday", "Tuesday", "Monday"]);
}

console.log("\nwhich gas is a copy");
{
    const gas = (o, all) => row(whole(wh => { for (const k in o) Object.assign(wh[k], o[k]); wh.series30.splice(30 - Object.keys(o).length); if (all) wh.series30 = []; }).get("days"), "gas").cells.map(c => c.as || "");
    checkEq("today's is yesterday's, and says so in its own place", gas({}), ["as yesterday", "", ""]);
    checkEq("yesterday not settled either: both name the day they are a copy of", gas({ yesterday: { gas_estimated: true } }), ["as Tuesday", "as Tuesday", ""]);
    checkEq("a day whose electricity is settled and whose gas is not is no copy of itself", whole(wh => { wh.yesterday.gas_estimated = true; }).get("days").rows.find(r => r.key === "gas").cells.map(c => c.as || ""), ["as yesterday", "", ""]);
    const days = { yesterday: { gas_estimated: true }, day_before: { gas_estimated: true } };
    checkEq("the settled day may be one that is not on the card, and where there is none no day is named", [gas(days), gas(days, true)], [["as Monday", "as Monday", "as Monday"], ["", "", ""]]);
    const bare = on({ gas: 0 }).get("days");
    checkEq("with no gas there is one standing charge, and it needs no other name", [bare.rows.filter(r => /standing/i.test(r.name)).map(r => r.name), bare.rows.some(r => r.cells.some(c => c.as))], [["Standing charge"], false]);
}

console.log("\nthe last 30 settled days, and week against week");
{
    const h = on(), l = h.get("last30"), sum = list => Math.round(list.reduce((t, v) => t + (v || 0), 0) * 100);
    checkIs("the sentence is the sum of the bars", l.say, `The bills came to *\u00a3187.50*. Selling and free hours covered 30% of that, which left \u00a3${((sum(l.bill) - sum(l.sold) - sum(l.free)) / 100).toFixed(2)}.`);
    checkEq("a bar for each day, selling and free hours apart", [l.days.length, l.bill.length, l.sold.length, l.free.filter(Boolean)], [30, 30, 30, [3.04]]);
    checkIs("nothing sold: no bars for it", whole(wh => wh.series30.forEach(d => { d.export = 0; delete d.free; })).get("last30").sold, null);
    const gap = whole(wh => { wh.series30.splice(9, 2); }).get("last30");
    checkEq("two days that are not settled: a gap, not two days at nothing, and it is said", [gap.days.length, gap.bill[9], gap.sold[10], gap.name, /Two days between them are not settled\.$/.test(gap.note)], [30, null, null, "The last 28 settled days", true]);
    check("more sold than bought", /, and selling and free hours brought in \u00a3[\d.]+ more than that\.$/.test(whole(wh => wh.series30.forEach(d => { d.export = 9; })).get("last30").say));

    const w = h.get("weeks"), cell = (k, i) => pence(row(w, k).cells[i]);
    checkEq("each column adds up", [0, 1].map(i => cell("bill", i) + cell("sold", i) - cell("came", i)), [0, 0]);
    checkEq("the difference in pounds under the total, a share beside a charge", [row(w, "bill").cells[2], row(w, "sold").cells[2], row(w, "came").cells[2]], ["2% more", "the same", "\u00a30.78 more"]);
    const freed = on({ edit: s => { s.report.money.sevenBefore.free = 614; } }).get("weeks");
    checkEq("a free hour in either week: the row, and why Money says another figure", [row(freed, "free").cells, row(freed, "came").cells[2], freed.foot.some(f => /^Money counts free hours as paid on top/.test(f)), w.foot.some(f => /Money/.test(f))], [["\u00a30.00", "\u2212\u00a36.14", "\u00a36.14 less"], "\u00a36.92 more", false, false]);
    // The month's own card says it where the month has a free hour. Without one it is said here.
    const none = on({ edit: s => { s.report.money.sevenBefore.free = 614; delete s.status.economics.whole_house.month.free_gbp; } });
    checkEq("and where the month has none, this card says why Money differs", [none.get("weeks").foot.filter(f => /^Money counts free hours as paid on top/.test(f)).length, none.all().split("Money counts").length - 1, on().all().split("Money counts").length - 1], [1, 1, 1]);
    // Weeks that paid: more is more money to the house, and never "less".
    const pair = (a, b, more) => on({ edit: s => { const m = s.report.money, set = (t, came) => Object.assign(t, { bill: 427, standing: 427, sold: 427 - came, cost: came, free: 0, axle: 0 }); set(m.seven, a); if (b === null) m.sevenBefore = null; else set(m.sevenBefore, b); Object.assign(m.seven, more); } }).get("weeks");
    checkEq("two weeks that paid, the better one now and then", [pair(-1000, -700).say, pair(-700, -1000).say], ["Electricity paid you *\u00a310.00* in the last 7 days, \u00a33.00 more than the 7 before.", "Electricity paid you *\u00a37.00* in the last 7 days, \u00a33.00 less than the 7 before."]);
    checkEq("and its row says the same, and to whom", [row(pair(-1000, -700), "came").cells[2], row(pair(-700, -1000), "came").cells[2]], ["\u00a33.00 more to you", "\u00a33.00 less to you"]);
    checkEq("one that paid beside one that cost: both are said", [pair(-1000, 500).say, pair(500, -1000).say], ["Electricity paid you *\u00a310.00* in the last 7 days, and the 7 before cost \u00a35.00.", "Electricity came to *\u00a35.00* in the last 7 days, and the 7 before paid you \u00a310.00."]);
    checkEq("no week before it", [pair(-1000, null, { days: 5 }).say, pair(1000, null, { days: 1 }).say], ["Electricity paid you *\u00a310.00* in the 5 days on record of the last 7.", "Electricity came to *\u00a310.00* in the one day on record of the last 7."]);
    const young = n => on({ edit: s => { const m = s.report.money; m.sevenBefore = null; m.seven.days = m.periods.all.days = n; } }).get("weeks");
    checkEq("a house in its first week has first days, and no last seven", [1, 5, 7].map(n => [/ (in|on) the .*\.$/.exec(young(n).say)[0], young(n).heads[1]]), [[" on the first day.", "First day"], [" in the first 5 days.", "First 5 days"], [" in the last 7 days.", "Last 7 days"]]);
    checkIs("three days are not \u2018the 7 before\u2019", on({ edit: s => { s.report.money.sevenBefore.days = 3; } }).get("weeks").heads.includes("The 7 before"), false);
    const part = on({ edit: s => { s.report.money.sevenBefore.days = 3; } }).get("weeks");
    checkEq("three days are not \u201cthe 7 before\u201d", [part.heads, /7 before/.test(part.say)], [["", "Last 7 days"], false]);
    checkEq("no year ago yet: no column of it", w.heads, ["", "Last 7 days", "The 7 before", "Difference"]);
    const year = on({ edit: s => { s.report.money.sevenYearAgo = { ...s.report.money.seven, bill: 5000, sold: 0, free: 0 }; } }).get("weeks");
    checkEq("and when there is one", [year.heads[4], row(year, "came").cells[3], year.foot.includes("The same week last year is matched by the day of the week.")], ["A year ago", "\u00a350.00", true]);
    checkEq("a first week has nothing to stand beside", on({ edit: s => { s.report.money.sevenBefore = null; } }).get("weeks").heads, ["", "Last 7 days"]);
    checkIs("no record at all: no table", on({ edit: s => { s.report = null; } }).get("weeks"), null);
}

console.log("\nwhat Octopus billed");
{
    const h = on(), o = h.get("octopus"), v = i => o.rows.map(r => pence(r.cells[i])), sums = i => v(i).slice(0, -1).reduce((t, x) => t + x, 0) - v(i)[v(i).length - 1];
    const bill = f => on({ edit: s => f(s.bills.bills[0], s.bills) }).get("octopus");
    checkEq("both columns add up", [sums(0), sums(1)], [0, 0]);
    checkIs("the bill in one sentence", o.say, "Octopus\u2019s last bill, *15 November to 14 December*, was \u00a3170.50.");
    checkIs("how far apart, and which way", o.foot[0], "This page makes it 50p less than Octopus did.");
    checkIs("the kWh stand beside money that has a standing charge in it, and that is said", o.foot[1], "Electricity bought and gas have their standing charges in them.");
    const charge = f => bill(f).foot.filter(t => /standing charge/.test(t));
    checkEq("of one fuel, of a bill whose charge is nothing, and of selling alone", [charge(b => { delete b.lines.gas; }), charge(b => { b.whole = false; b.waiting = ["electricity"]; delete b.lines.bought; }), charge(b => { b.lines.bought.standing_gbp = 0; }), charge(b => { delete b.lines.gas; delete b.lines.bought; })],
        [["Electricity bought has its standing charge in it."], ["The gas has its standing charge in it."], ["The gas has its standing charge in it."], []]);
    checkEq("no credit, and one that is not known: not a word of either", [0, null, undefined].map(v => bill(b => { b.credits_gbp = v; }).foot.some(f => /free hours/.test(f))), [false, false, false]);
    checkIs("the credit is said, not mixed in", o.foot[2], "Octopus also paid back \u00a33.04 for free hours in those weeks, which is not in the table.");
    checkEq("the earlier ones, one that paid included", o.earlier.rows, [["15 October to 14 November", "\u00a370.00", "\u00a370.20", "20p more"], ["15 September to 14 October", "\u2212\u00a330.00", "\u2212\u00a330.00", "the same"]]);
    checkEq("a wide gap, the same, and one that is dearer here", [h.B.tools.apart(16000, 17050), h.B.tools.apart(5, 5), h.B.tools.apart(17075, 17050)], ["This page makes it \u00a310.50 less than Octopus did, a wider gap than usual.", "The two are the same, to the penny.", "This page makes it 25p more than Octopus did."]);
    checkEq("a bill that paid: paying more is not \u201cless\u201d", [h.B.tools.apart(-2742, -2713), h.B.tools.apart(-2700, -2713), h.B.tools.apart(-5000, -2713), h.B.tools.apart(-20, 30), h.B.tools.apart(30, -20)], ["This page has it paying you 29p more than Octopus did.", "This page has it paying you 13p less than Octopus did.", "This page has it paying you \u00a322.87 more than Octopus did, a wider gap than usual.", "This page makes it 50p less than Octopus did.", "This page makes it 50p more than Octopus did."]);
    checkEq("and so in the earlier bills", [-31, -29].map(v => bill((b, all) => { all.bills[2].lines.sold.ours.gbp = 60 - v; }).earlier.rows[1][3]), ["\u00a31.00 more to you", "\u00a31.00 less to you"]);
    const lost = bill(b => { b.lines.gas.ours = { gbp: null, days: 28, missing: 2 }; });
    checkEq("days that are not on record here: no sum of ours, and why", [row(lost, "gas").cells[1], row(lost, "total").cells[1], lost.foot[0]], ["\u2013", "\u2013", "Two of its days are not settled here, so the whole is not compared."]);
    const waits = bill(b => { b.whole = false; b.waiting = ["gas"]; delete b.lines.gas; });
    checkEq("the gas is billed later: no total yet", [waits.say, row(waits, "total"), waits.foot[0]], ["Octopus\u2019s last bill for electricity, *15 November to 14 December*.", undefined, "The gas for those weeks is not billed yet."]);
    const torn = bill(b => { b.whole = false; b.waiting = []; });
    checkEq("a bill that is not whole has nothing of ours beside it", [waits, torn].map(o => [o.heads, o.rows.map(r => r.cells.length)]), [[["", "Octopus"], [1, 1]], [["", "Octopus"], [1, 1, 1]]]);
    check("and it is said why it is not added up", torn.foot.includes("The house cannot read all of this bill, so it is not added up."), JSON.stringify(torn.foot));
    checkEq("a manager from before bills, and one that has never looked: nothing at all", [on({ edit: s => { s.bills = null; } }).get("octopus"), bill((b, all) => { all.read_at = null; })], [null, null]);
    checkEq("no bill has closed", [bill((b, all) => { all.bills = []; }).say, bill((b, all) => { all.bills = []; }).rows], ["Octopus has not closed a bill yet.", []]);
    check("bills that nobody has looked for in days", bill((b, all) => { all.read_at -= 5 * 86400; }).foot.includes("Bills last looked for on 19 December."));
    check("a bill that is long past", bill((b, all) => { all.bills.splice(0, 2); }).foot.some(f => f === "The newest bill the house can find ended on 14 October."));
    checkEq("the days of the month in words", [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(h.B.tools.ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "31st"]);
}

console.log("\nhouses that lack something, and no answer");
{
    const plain = on({ gas: 0 });
    check("no gas: no row, no note and no word of it", !/gas/i.test(plain.all().replace(/"gasNote"/g, "").replace(/Gas, 1,000 kWh|Gas, |"key":"gas"|Electricity bought and gas have their/g, "")) && plain.get("gasNote") === null, plain.all().match(/.{40}gas.{20}/i));
    checkEq("and the sentence is about the bill", plain.get("head").title, "December has come to \u00a376.55 so far.");
    const nosale = whole(wh => { for (const k of ["today", "yesterday", "day_before"]) wh[k] = card({ export_gbp: 0, export_kwh: 0, free_gbp: 0 }); Object.assign(wh.month, { export_gbp: 0, free_gbp: 0 }); });
    checkEq("nothing is sold: the bill is the last row", [nosale.get("days").rows.map(r => r.key).pop(), nosale.get("month").rows.map(r => r.key), nosale.get("head").line.startsWith("That is over 23 settled days.")], ["bill", ["bill"], true]);
    checkEq("a gas factor from a bill: the guess at it is not spoken of", on({ edit: s => { for (const k of ["today", "yesterday", "day_before"]) s.status.economics.whole_house[k].gas_estimated_factor = false; } }).get("gasNote").lines.some(l => /cubic metres/.test(l)), false);
    // Nobody settles the days of a house that is with another supplier.
    const other = (more, f) => on({ edit: s => { noPrice(s.report, "no_region"); s.report.money.days.forEach(d => { d.settled = false; }); s.bills = null; Object.assign(s.status.economics.whole_house, { month: null, self_funded: null, balance_gbp: null, series30: [] }, more); if (f) f(s); } });
    checkEq("another supplier: nothing is promised of Octopus", [other().get("head").title, other().get("head").line, /Octopus settles|has settled nothing/.test(other().all())], ["Nothing is settled yet.", "This page adds up the days that Octopus has settled, and there are none.", false]);
    checkEq("a new house that is with Octopus still waits a day", [/Octopus settles a day about a day later\./.test(other({}, s => { s.report.money.why = "no_prices"; }).get("head").line), /Octopus settles a day about a day later\./.test(other({ balance_gbp: 12 }).get("head").line)], [true, true]);
    checkIs("before the record has come nothing is promised either", /Octopus settles/.test(other({}, s => { s.report = null; }).all()), false);
    // Paid for nothing: the same mistake as a column of £0.00 on Money.
    const gift = whole(wh => { for (const k of ["today", "yesterday", "day_before"]) wh[k] = card({ export_gbp: 0, export_kwh: 8, free_gbp: 0 }); Object.assign(wh.month, { export_gbp: 0, free_gbp: 0 }); }).get("days");
    checkEq("power goes out and nothing is paid for it: no row Sold of \u00a30.00, and it is said", [gift.rows.map(r => r.key).pop(), gift.foot[0]], ["bill", "24.0 kWh went to the grid and nothing is paid for it."]);
    const gone = err => on({ edit: s => Object.assign(s, { status: null, statusErr: err }) }).get("head");
    checkEq("before the first answer, and when none comes", [gone(null).state, gone(new Error("Failed to fetch")).state, gone(new Error("Failed to fetch")).title], ["waiting", "failed", "The bills are not answering."]);
    checkEq("an older manager with no whole bill", [on({ edit: s => { delete s.status.economics.whole_house; } }).get("head").title, on({ edit: s => { delete s.status.economics.whole_house; } }).get("days")], ["No bill can be shown.", null]);
    checkIs("no answer for an hour and a half: the figures keep their time", on({ edit: (s, now) => Object.assign(s, { statusErr: new Error("x"), statusAtMs: now - 5400000 }) }).get("head").late, "These figures are from 3:30pm.");
    for (const [name, h] of Object.entries({ plain: on(), "no gas": plain, "nothing sold": nosale, "New Year": on({ now: "2027-01-01 00:01" }), "nothing in the month": whole(wh => { wh.month = {}; }) }))
        check(`${name}: no broken figure`, !/NaN|undefined|Infinity|\[object|\u2212\u00a30\.00/.test(h.all()), (/.{50}(NaN|undefined|Infinity|\[object|\u2212\u00a30\.00).{20}/.exec(h.all()) || [""])[0]);
    check("nothing says a bill was checked, or what is to pay", !/bill-exact|\bexact|checks out|\bcorrect\b|to pay\b/i.test(on().all()));
}

done();
