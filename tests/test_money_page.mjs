// Filename:    tests/test_money_page.mjs
// Description: Money and The whole bill, whole, on a made-up house: what each
//              asks for and how often, that a press, a choice and an open part
//              outlive a new answer, what is on the page when the house or one
//              of the replies is missing, and that Cost and Savings, which they
//              replace, still lead there from every place that names them.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_money_page.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { copy, moneySource, noPrice } from "./lib/money-house.mjs";

const MIN = 60000, HOUR = 60 * MIN;
/* `given` holds what the house answers, and may be changed as a test goes on: a
   part that is an Error or a number is that refusal. */
async function open(name, { edit, gas, given = {}, ...page } = {}) {
    const { src, now } = moneySource({ edit, gas }), h = { live: src.status, report: src.report, bills: src.bills, ...given };
    let p = null;
    p = await openPage(name, { at: now, ...page, answer: (what, body) => {
        const is = v => v instanceof Error || typeof v === "number" || (v && v.httpStatus) || v instanceof Promise;
        if (what === "savingsReport") return is(h.report) ? h.report : { ok: true, ...h.report, at: Math.floor((p ? p.clock.now() : now) / 1000) - (h.age || 0) };
        if (what !== "sigenApi") return 404;
        if (body.path === "bills") return h.bills === null ? 404 : h.bills;
        if (is(h.live)) return h.live;
        return { stamp: "", whole: true, data: body.part === "economics" ? h.live.economics : h.live };
    } });
    const asks = k => p.asked.filter(a => (k === "report" ? a[0] === "savingsReport" : a[0] === "sigenApi" && (a[1].part || a[1].path) === k)).length;
    return Object.assign(p, { h, asks, title: () => p.text("#ans-title"), shows: id => !p.one("#" + id).hidden && p.one("#" + id).words !== "",
        // A fold as a reader opens it.
        unfold: async (id, on = true) => { const d = p.one(`[data-fold="${id}"]`); if (on) d.setAttribute("open", ""); else d.removeAttribute("open"); p.doc.fire(d, "toggle"); await p.pass(50); return p.one(`[data-fold="${id}"]`); },
        gone: async on => { p.doc.hidden = on; p.doc.visibilityState = on ? "hidden" : "visible"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); await p.pass(100); } });
}
const chosen = p => p.all("[data-days]").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.words);

console.log("Money");
{
    const p = await open("money.html"), told = () => p.text("#ans-late");
    await p.pass(200);
    const was = p.h.report, answer = [told()];
    p.h.report = new Error("Failed to fetch"); await p.pass(80 * MIN);
    answer.push(told().replace(/ from .*/, " from"), p.title().slice(0, 14));
    p.h.report = was; await p.pass(20 * MIN);
    checkEq("a record it cannot get: the last one stays, with its time, until the next comes", [...answer, told()], ["", "These figures are from", "\u00a368 better off", ""]);
}
{
    // The plugin sends its last sum while a new one fails: nothing is refused, and still it is old.
    const p = await open("money.html"), told = () => p.text("#ans-late").replace(/ from .*/, " from"); await p.pass(200);
    const seen = [told()];
    for (const minutes of [75, 110]) { p.h.age = minutes * 60; await p.pass(16 * MIN); seen.push(told()); }
    checkEq("an old sum says how old it is, though the plugin answered", [...seen, p.title().slice(0, 14)], ["", "", "These figures are from", "\u00a368 better off"]);
}
{
    const p = await open("money.html", { given: { live: new Promise(() => {}), report: new Promise(() => {}) } });
    checkEq("before the house has answered nothing is claimed", [p.has("#ans-title .d-skel"), p.one("#parts").hidden, /\u00a3/.test(p.text("#content"))], [true, true, false]);
}
{
    const p = await open("money.html");
    await p.pass(200);
    checkIs("the answer", p.title(), "\u00a368 better off in 30 days: electricity cost \u00a3103.");
    checkEq("every part is there", ["b-today", "b-steps", "since", "b-prices", "b-months", "b-days", "b-doors", "b-folds"].filter(id => !p.shows(id)), []);
    checkEq("their names", p.all("main h2").map(x => x.words), ["Today so far", "How it adds up", "Since 15 June", "Each month", "Prices", "Each day", "More about money", "How the figures are made"]);
    checkEq("one question for each", [p.asks("live"), p.asks("report"), p.asks("bills")], [1, 1, 1]);
    checkEq("with nothing kept, thirty days", chosen(p), ["30 days"]);
    checkIs("the words of a step are there to be opened", p.all("details.m-step").length, 5);
    checkEq("the price in force is marked", p.all("#b-prices .m-now").map(x => x.words), ["Peak, now until 7pm 35p buy, 30p sell"]);
    checkEq("a closed part holds nothing until it is opened", ["weeks", "table", "tariffs", "source", "notes"].map(k => p.one(`[data-fold="${k}"]`).querySelectorAll("p,table").length), [0, 0, 0, 0, 0]);
    checkIs("a sum under a pound is said in pence", /\u00a30\.78 more/.test(p.text("#say-days")) || /78p more than the 7 before/.test(p.text("#say-days")), true);
    checkIs("and is never a nought of pounds in a sentence", p.all("p").some(x => /\u00a30\.[1-9]/.test(x.words)), false);

    const head = p.text("#b-steps");
    await p.press(p.all("[data-days]").find(b => b.words === "All"));
    checkEq("the choice: every day", [chosen(p), p.text("#b-steps") !== head, p.title()], [["All"], true, "\u00a368 better off in 30 days: electricity cost \u00a3103."]);
    checkIs("it stays on this device", p.win.localStorage.getItem("dash_money_days"), "all");
    await p.unfold("s-std"); await p.unfold("table");
    checkEq("a part that is opened is drawn", [p.one('[data-fold="table"]').querySelectorAll("tbody tr").length, p.one('[data-fold="s-std"]').open], [8, true]);
    checkEq("each figure in it knows its column on a phone", p.one('[data-fold="table"] tbody td[data-l="Bought"]').words, "\u00a3122.02");
    await p.pass(MIN + 100);
    checkEq("a new answer leaves open what is open, and the choice", [p.asks("live") >= 3, p.one('[data-fold="table"]').open, p.one('[data-fold="s-std"]').open, chosen(p)], [true, true, true, ["All"]]);
    await p.press("#b-months [data-all]");
    checkIs("the other months", p.one("#b-months").classList.contains("m-open"), true);
    // The button hides itself: the keyboard goes on from the first month that it showed.
    checkEq("and the keyboard is at the first of them", [p.doc.activeElement.classList.contains("m-more"), p.doc.activeElement === p.one("#b-months .m-more"), p.doc.activeElement.getAttribute("tabindex")], [true, true, "-1"]);
    await p.unfold("weeks");
    checkEq("the weeks, with the sun under them", [p.has("#ch-weeks svg"), p.has("#ch-sun svg"), p.has("#ch-days svg")], [true, true, true]);
    await p.pass(15 * MIN);
    checkEq("today every half minute, the record every quarter of an hour, the bills once an hour", [p.asks("report"), p.asks("bills")], [2, 1]);
    const n = p.asks("live");
    await p.gone(true); await p.pass(10 * MIN);
    checkIs("nothing is asked for while nobody can see it", p.asks("live"), n);
    await p.gone(false);
    checkIs("shown again it asks at once", p.asks("live"), n + 1);
    checkEq("nothing is ordered of the house", p.commands, []);
}
{
    const start = async o => { const p = await open("money.html", o); await p.pass(200); return p; };
    checkEq("the choice that Savings kept is taken over", chosen(await start({ stored: { dash_savings_period: "3m" } })), ["3 months"]);
    checkEq("Money's own comes first", chosen(await start({ stored: { dash_savings_period: "3m", dash_money_days: "all" } })), ["All"]);
    checkEq("a kept choice that this record has not got: thirty days", chosen(await start({ stored: { dash_savings_period: "ytd" } })), ["30 days"]);
    const p = await start({ search: "?days=all", hash: "#since", stored: { dash_money_days: "3m" } });
    checkEq("the address wins, is not kept, and the page moves to what has been saved", [chosen(p), p.win.localStorage.getItem("dash_money_days"), p.one("#since").scrolled.length], [["All"], "3m", 1]);
    await p.pass(MIN);
    checkIs("once, and not at every answer", p.one("#since").scrolled.length, 1);
}
{
    const p = await open("money.html", { given: { report: { httpStatus: 503, ok: false, pending: true } } });
    await p.pass(1500);
    checkEq("the record is still being added up: today, the prices and the ways on are there", [p.title(), p.shows("b-today"), p.shows("b-prices"), p.shows("b-doors"), p.shows("b-steps"), p.shows("b-months")], ["Adding it up\u2026", true, true, true, false, false]);
    p.h.report = moneySource().src.report;
    await p.pass(5 * MIN);
    check("and the rest when it has been", /better off in 30 days/.test(p.title()) && p.shows("b-steps"), p.title());
}
{
    const p = await open("money.html", { given: { report: 500 } });
    await p.pass(1000);
    const sum = await open("money.html", { given: { report: { httpStatus: 500, ok: false, state: "failed", error: "x" } } });
    await sum.pass(1000);
    checkEq("the plugin says its sum failed: that is what the page says", [sum.title(), sum.shows("b-today")], ["The figures could not be worked out.", true]);
    checkEq("no record: said, and today is there", [p.title(), p.shows("b-today"), p.shows("b-steps"), p.shows("b-folds")], ["Money is not answering.", true, false, false]);
    const q = await open("money.html", { given: { live: new Error("Failed to fetch") } });
    await q.pass(1000);
    checkEq("no status: the record is there and today says why it is not", [/better off/.test(q.title()), q.text("#b-today"), q.shows("b-steps"), q.shows("b-doors")], [true, "Today so far The house is not answering.", true, true]);
    const none = await open("money.html", { given: { live: new Error("Failed to fetch"), report: new Error("Failed to fetch"), bills: null } });
    await none.pass(1000);
    checkEq("nothing at all: why, and no nought", [none.title(), none.text("#ans-line"), none.one("#parts").hidden, /\u00a3/.test(none.text("#content"))], ["Money is not answering.", "The house is not answering. This page keeps asking.", true, false]);
}
{
    const p = await open("money.html", { edit: s => { noPrice(s.report, "no_region"); Object.assign(s.status.money_today, { state: "no_region", std: null, held: null, better: null }); } });
    await p.pass(200);
    for (const k of ["table", "notes"]) await p.unfold(k);
    checkEq("no standard price: what it cost, and nobody is told they are better off", [p.title(), /better off|worse off/.test(p.text("#content")), p.has('[data-fold="weeks"]'), p.has('[data-fold="tariffs"]')], ["Electricity cost \u00a3103 in 30 days.", false, false, false]);
}
{
    const p = await open("money.html", { edit: s => { s.report.periods.all.eras[0].name = "<img src=x>"; s.report.money.months[0].month = "2026-06"; } });
    await p.pass(200); await p.unfold("tariffs");
    checkEq("a name that is markup is text", [p.all("img").length, /<img src=x>/.test(p.text('[data-fold="tariffs"]'))], [0, true]);
    // A part that cannot be drawn: the others are.
    p.run("MoneyView.months = () => { throw new Error('x'); }"); await p.pass(MIN);
    checkEq("a part that cannot be drawn says so in its own place", [p.text("#b-months"), p.shows("b-steps"), p.shows("b-folds")], ["This part of the page could not be drawn.", true, true]);
}

console.log("\nThe whole bill");
{
    const p = await open("bill.html");
    await p.pass(200);
    checkIs("the answer", p.title(), "December has come to \u00a3128.30 so far, electricity and gas.");
    checkEq("its parts", p.all("main h2").map(x => x.words), ["Day by day", "Electricity, week by week", "December", "What Octopus billed", "The last 30 days"]);
    checkEq("one question for each", [p.asks("economics"), p.asks("report"), p.asks("bills")], [1, 1, 1]);
    checkEq("the corner of a table has a name for a screen reader", p.all("#b-days th").map(t => t.words)[0], "Charge");
    checkEq("no table of it is stacked on a small phone, where a figure would lose its day", [p.all(".d-rows-box").length, p.all(".b-box > table").length], [0, 3]);
    await p.unfold("earlier"); await p.unfold("gas");
    checkEq("the bills before, and how sure the gas is", [p.one('[data-fold="earlier"]').querySelectorAll("tbody tr").length, /cubic metres/.test(p.text('[data-fold="gas"]'))], [2, true]);
    await p.pass(5 * MIN + 100);
    checkEq("every five minutes, and what was open stays open", [p.asks("economics"), p.asks("report"), p.one('[data-fold="earlier"]').open, p.one('[data-fold="gas"]').open], [2, 1, true, true]);
    check("the picture has the bill, what was sold and the free hours", p.has("#ch-last svg"));
    p.h.live = new Error("Failed to fetch"); await p.pass(80 * MIN);
    checkEq("the house is silent: the figures stay, with their time", [p.title(), /^These figures are from /.test(p.text("#ans-late"))], ["December has come to \u00a3128.30 so far, electricity and gas.", true]);
    checkEq("nothing is ordered of the house", p.commands, []);
}
{
    const shown = async o => { const p = await open("bill.html", o); await p.pass(1000); return p; };
    const older = await shown({ given: { bills: null } });
    checkEq("a manager from before bills: that card is left out and nothing is said", [older.shows("b-octopus"), older.shows("b-days"), /not billed|No bill/.test(older.text("#content"))], [false, true, false]);
    const alone = await shown({ given: { report: 500 } });
    checkEq("no record: the bill stands, without the weeks", [alone.shows("b-weeks"), alone.shows("b-month"), /is gas, with/.test(alone.text("#b-month"))], [false, true, false]);
    const none = await shown({ given: { live: new Error("Failed to fetch"), report: 500, bills: null } });
    checkEq("nothing at all", [none.title(), none.one("#parts").hidden, /\u00a3/.test(none.text("#content"))], ["The bills are not answering.", true, false]);
    const gasless = await shown({ gas: 0 });
    checkEq("no gas: no row, no fold", [gasless.has('[data-fold="gas"]'), /gas/i.test(gasless.text("#b-days") + gasless.text("#b-month") + gasless.title())], [false, false]);
}

console.log("\nthe tables on a small screen, and for the keyboard");
{
    const p = await open("money.html"); await p.pass(200); await p.unfold("table"); await p.unfold("tariffs"); await p.unfold("days");
    const b = await open("bill.html"); await b.pass(200); await b.unfold("earlier");
    const boxes = [...p.all(".m-wide"), ...b.all(".b-box")];
    checkEq("a table that can be wider than its box: the keyboard gets into it, and it has a name", [boxes.length, boxes.filter(x => x.getAttribute("tabindex") === "0" && x.getAttribute("role") === "region" && x.getAttribute("aria-label")).length], [5, 5]);
    const css = /<style>([\s\S]*?)<\/style>/.exec(read("money.html"))[1].replace(/\s+/g, " ");
    check("stacked, the figure at the end of a row says what it is", /\.m-pad \.d-rows td:last-child::before, \.m-in \.d-rows td:last-child::before \{[^}]*content: attr\(data-l\)/.test(css));
    checkEq("and each of them has a word to say", p.all(".d-rows tbody tr").map(r => r.querySelectorAll("td").pop().getAttribute("data-l")).filter((n, i, l) => l.indexOf(n) === i), ["Better off", "A day", "Solar a day"]);
    check("the widest table is stacked on every phone: the rule for it measures by a larger size", /\.m-wide \{ overflow-x: auto; font-size: var\(--t-figure\); \}/.test(css));
    const cells = p.all(".d-rows td").filter(c => c.hasAttribute("data-l") && /\d/.test(c.words));
    checkEq("a minus stays on the line of its figure, in every table", [/ \.m-num \{ white-space: nowrap; \}/.test(css), cells.length > 100, cells.filter(c => !c.querySelector(".m-num")).length], [true, true, 0]);
    // On the narrowest phone the small words under a figure ("as yesterday") would make a day's column too wide for the third day.
    const billCss = /<style>([\s\S]*?)<\/style>/.exec(read("bill.html"))[1].replace(/\s+/g, " ");
    check("the small words under a figure take two lines on the narrowest phone, and the figure keeps one", /@media \(max-width: 350px\) \{ \.b-days td small \{ white-space: normal; \} \}/.test(billCss) && /\.b-days td:not\(:first-child\) \{ white-space: nowrap; \}/.test(billCss));
    const paid = await open("bill.html", { edit: x => { x.bills.bills[2].lines.sold.ours.gbp = 91; } }); await paid.pass(200); await paid.unfold("earlier");
    checkEq("a difference in words may take two lines, \u201cto you\u201d and all", paid.all('[data-fold="earlier"] td.b-diff').map(c => c.words), ["20p more", "\u00a31.00 more to you"]);
    check("the name of a month is not broken", /#b-month h2 \{ flex: none; \}/.test(read("bill.html")));
    // A screen reader says a row's name with each figure in it.
    checkEq("every row of every table begins with its own name as a heading", [p, b].map(x => x.all("table tbody tr").filter(r => { const c = r.children[0]; return !(c.tagName === "TH" && c.getAttribute("scope") === "row" && c.words); }).length), [0, 0]);
    check("the last row, which adds up the others, is the bold one", /\.m-sums tbody tr:last-child > \* \{ font-weight: 600; \}/.test(css) && p.has(".m-sums tbody tr") && !/m-total/.test(read("money.html")));
    const shared = read("dashboards-blocks.css");
    check("the colour of a key and of a bar is there on paper and in the reader's own colours", /\.d-key,\.d-split i\{forced-color-adjust:none;[^}]*print-color-adjust:exact\}/.test(shared));
    check("the ways on and the closed parts stand as far apart as the cards over them", /#b-doors \.d-doors \{[^}]*gap: var\(--gap\)/.test(css) && /\.m-folds \{[^}]*gap: var\(--gap\)/.test(css));
    const phone = css.slice(css.indexOf("@media (max-width: 699px)"));
    check("on a phone the closed parts are one card, and an odd way on has the whole row", /\.m-folds \{[^}]*border: 1px solid var\(--card-line\)/.test(phone) && /\.m-folds > details \{[^}]*background: none/.test(phone) && /\.d-door:last-child:nth-child\(odd\) \{ grid-column: 1 \/ -1; \}/.test(phone));
    // A tablet's rule for the last column is the stronger one: the phone has to take it back by the same name.
    check("and every card its whole width", /\.m-top > \.d-stack:last-child \{ grid-column: 1 \/ -1; display: grid;/.test(css) && /\.m-top > \.d-stack:last-child \{ display: contents; \}/.test(phone));
    check("a price goes under its name where the two do not fit", /#b-prices \.d-kv \{ flex-wrap: wrap;/.test(css));
}

console.log("\nwhat is there at first, and what comes when it is asked for");
{
    const wide = await open("money.html", { width: 1440 }); await wide.pass(200);
    const css = /<style>([\s\S]*?)<\/style>/.exec(read("money.html"))[1].replace(/\s+/g, " ").replace(/@media.*$/, "");
    checkEq("four months at first, on a Mac as on a phone", [wide.all(".m-mon").length - wide.all(".m-more").length, wide.one("#b-months").classList.contains("m-open"), /#b-months:not\(\.m-open\) \.m-more \{ display: none; \}/.test(css)], [4, false, true]);
    wide.one("[data-all]").click(); await wide.pass(50);
    checkEq("all of them when they are asked for, and the keyboard goes on from the first new one", [wide.one("#b-months").classList.contains("m-open"), wide.doc.activeElement === wide.one("#b-months .m-more")], [true, true]);
    await wide.unfold("weeks");
    const heads = ["#ch-weeks", "#ch-sun"].map(id => { const d = wide.one(id + " details"); d.setAttribute("open", ""); wide.doc.fire(d, "toggle"); return wide.one(id + " table thead th").words; });
    checkEq("the tables of the weeks say what their first column is", heads, ["Week from", "Week from"]);
}
{
    const p = await open("bill.html"); await p.pass(200);
    checkEq("today's gas is marked in its own place", p.all("#b-days tbody tr").find(r => /^Gas used/.test(r.words)).querySelectorAll("small").map(x => x.words).filter(t => /^as /.test(t)), ["as yesterday"]);
    p.run("BillView.days = (f => (...a) => { const d = f(...a); d.rows[0].name = '<img src=x>'; d.rows[0].cells[0] = { text: '<img src=y>', under: '<img src=z>', as: '<img src=w>' }; d.heads[1] = '<img src=v>'; d.foot = ['<img src=u>']; return d; })(BillView.days); BillView.weeks = (f => (...a) => { const d = f(...a); d.say = '<img src=t>'; return d; })(BillView.weeks); BillView.head = () => ({ state: 'ok', title: '<img src=s>', line: '<img src=r>', late: '<img src=q>' });");
    await p.pass(5 * MIN + 100);
    checkEq("words that are markup are text on the bill", [p.all("img").length, ["x", "y", "z", "w", "v", "u", "t", "s", "r", "q"].filter(k => !p.text("#content").includes(`<img src=${k}>`))], [0, []]);
}

console.log("\nwho may see them");
for (const [name, words] of [["money.html", "Money"], ["bill.html", "The whole bill"]]) {
    const guest = await open(name, { config: { apiKey: "" } }); await guest.pass(200);
    checkEq(`${name}: a guest's device goes Home and asks nothing`, [guest.went, guest.asked.length], ["index.html", 0]);
    const absent = await open(name, { html: read(name).replace('<script src="dashboards-ui.js"></script>', m => m + "<script>window.DashFeatures = { sigenAbsent: n => { window.leaves = n; return true; } };</script>") }); await absent.pass(MIN);
    checkEq(`${name}: a house without an energy manager is told by its name, and nothing is asked`, [absent.win.leaves, absent.asked.length], [words, 0]);
    const refused = await open(name, { given: { live: 401, report: 401, bills: 401 } }); await refused.pass(200);
    const first = [refused.title() !== "", refused.went]; await refused.pass(11 * MIN);
    checkEq(`${name}: a refused key is said, and then asked for again`, [first, refused.went], [[true, ""], "index.html"]);
    // Either question of Money finds it out alone, while the other gets no answer at all. The bill has one that counts.
    for (const one of name === "money.html" ? ["live", "report"] : ["live"]) {
        const q = await open(name, { given: { live: new Error("Failed to fetch"), report: new Error("Failed to fetch"), bills: null, [one]: 401 } }); await q.pass(40 * MIN);
        checkIs(`${name}: and by ${one === "live" ? "the status" : "the record"} alone`, q.went, "index.html");
    }
}

console.log("\nCost and Savings lead there");
{
    // The two pages that are gone, as a browser runs them.
    const moved = (name, search = "", hash = "") => {
        const html = read(name); let went = "";
        vm.runInNewContext(/<script>([\s\S]*?)<\/script>/.exec(html)[1], { URLSearchParams, location: { search, hash, replace: u => { went = u; } } });
        return went;
    };
    checkEq("Cost, with what followed its name", [moved("cost.html"), moved("cost.html", "?mode=wall", "#x")], ["money.html", "money.html?mode=wall#x"]);
    checkEq("Savings opens Money on what has been saved, with every day chosen", [moved("savings.html"), moved("savings.html", "?mode=wall"), moved("savings.html", "?days=3m", "#top")], ["money.html?days=all#since", "money.html?mode=wall&days=all#since", "money.html?days=3m#top"]);
    checkEq("with scripts off there is still a link", ["cost.html", "savings.html"].map(f => /<a href="(money\.html[^"]*)">Money<\/a>/.exec(read(f))[1]), ["money.html", "money.html?days=all#since"]);

    const w = vm.createContext({ console }); w.window = w; vm.runInContext(read("dashboards-nav.js"), w);
    const nav = w.DashNav;
    checkEq("an old favourite is Money, under the name it has now", ["cost.html", "savings.html"].map(f => [nav.page(f).name, nav.page(f).href]), [["Money", "money.html"], ["Money", "money.html"]]);
    checkIs("the whole bill has a line of its own", nav.page("bill.html").name, "The whole bill");
    const files = read("dashboards-nav.js").match(/href: '[\w.-]+\.html'/g).map(s => s.slice(7, -1)), at = f => files.indexOf(f);
    checkEq("in the menu: Money, The whole bill, Paid on top", [at("bill.html") - at("money.html"), at("sessions.html") - at("bill.html"), at("cost.html"), at("savings.html")], [1, 1, -1, -1]);
    vm.runInContext(read("dashboards-home.js"), w);
    checkEq("a device that opens on Cost, on Savings, on Money or on the bill still opens", ["cost.html", "savings.html", "money.html", "bill.html"].map(f => w.DashHome.valid(f)), [true, true, true, true]);
}
{
    const { readdirSync } = await import("node:fs"), { PAGES } = await import("./lib/page.mjs");
    const still = readdirSync(PAGES).filter(f => /\.(html|js)$/.test(f) && !["cost.html", "savings.html", "dashboards-nav.js", "dashboards-home.js"].includes(f)).filter(f => /(cost|savings)\.html/.test(read(f)));
    // Home knows the old address too: a favourite pinned to it gets Money's line.
    checkEq("no other page still links to them", [still, /(?:cost|savings)\.html/.test(read("index.html").replace('MONEY_PAGES = ["money.html", "savings.html"]', ""))], [["index.html"], false]);
}
check("the made-up report is not changed by reading it", JSON.stringify(copy(moneySource().src.report)) === JSON.stringify(moneySource().src.report));

done();
