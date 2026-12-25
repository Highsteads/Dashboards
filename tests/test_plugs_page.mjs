// Filename:    test_plugs_page.mjs
// Description: The Plugs page, run whole on a made-up house (3.113.0): what it
//              asks for and when, the table and a phone's rows, choosing a
//              figure, the closed parts, Mains as one of them, and what it says
//              when a reply does not come. Its words and sums are in
//              test_plugs_view.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_plugs_page.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { house, NOON, openPlugs, table, THINGS } from "./lib/plugs.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const MIN = 60000;
const crowd = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Thing ${i + 1} Plug`, room: "Hall", each: [1, 1, 1, (i + 1) / 10], w: i * 5, on: true, volts: 240, off: i / 10 }));
const names = p => table(p).map(r => r[0]);
const count = (p, what) => p.asked.filter(a => a[0] === what).length;
const open = async (p, id) => { const d = p.one("#" + id); d.setAttribute("open", ""); p.doc.fire(d, "toggle"); await p.pass(200); };

console.log("what it asks, and when");
{
    const p = await openPlugs();
    checkEq("the watts first and then the costs, both the short replies", p.asked.filter(a => a[0] !== "rooms.json"), [["mainsMeters", { brief: true }], ["plugCosts", { brief: true }]]);
    await p.pass(5 * MIN + 1000);
    checkEq("the watts every half minute, the costs every five", [count(p, "mainsMeters"), count(p, "plugCosts")], [11, 2]);
    check("and never the long one while nobody looks at it", p.asked.every(a => a[0] === "rooms.json" || a[1].brief));
    p.doc.hidden = true;
    const before = p.asked.length;
    await p.pass(10 * MIN);
    checkEq("a page nobody can see asks nothing", p.asked.length, before);
    checkEq("it changes nothing in the house", p.commands, []);
    checkEq("and the browser complains of nothing", p.warnings, []);
}

console.log("the table");
{
    const p = await openPlugs();
    checkEq("the answer", [p.text("#ans-title"), p.text("#ans-line")], ["The plugs have cost 32p so far today.", "That is 2.1 kWh. The pump takes the most now, 300 W. The last 8 days, with today, came to £3.92."]);
    checkEq("the total, then the dearest month first", table(p), [["All of them", "386 W", "32p", "53p", "£3.40", "£3.92"], ["Pump Plug", "300 W", "23p", "30p", "£2.02", "£2.33"], ["Fridge Plug", "80 W", "7.5p", "15p", "99p", "£1.16"],
        ["Kettle Plug", "Off", "1.5p", "6.0p", "29p", "33p"], ["Desk Lamp", "6 W", "0.8p", "1.5p", "9.8p", "11p"]]);
    checkEq("each heading is a button, and only the chosen one says that it sorts", p.all("th[scope=col]").map(th => [th.words, th.getAttribute("aria-sort") || ""]), [["Name", ""], ["Now", ""], ["Today", ""], ["Yesterday", ""], ["7 days", ""], ["30 days", "descending"]]);
    checkEq("each row has its name for its heading, so that a screen reader says whose figure it is (eyes 24)", p.all(".p-table tbody tr").map(tr => tr.querySelectorAll('th[scope="row"]').length), [1, 1, 1, 1, 1]);
    const marks = () => [p.all(".p-table thead button .dsh-icon").length, p.all(".p-table tbody tr").map(tr => tr.querySelectorAll("td .dsh-icon").length)];
    checkEq("each heading that sorts has a mark, and each row that opens a page an arrow (eyes 30)", marks(), [5, [0, 1, 1, 1, 1]]);
    checkEq("and the order says which days it goes by", p.text(".p-all .d-s"), "The dearest in 30 days first");
    check("the energy is under the money", p.all(".p-table tbody tr")[1].words.includes("15.5 kWh"), p.all(".p-table tbody tr")[1].words);
    await p.press('[data-by="yesterday"]');
    checkEq("another day, another word", p.text(".p-all .d-s"), "The dearest yesterday first");
    await p.press('[data-by="now"]');
    checkEq("Now goes by watts, and has no days to name", p.one(".p-all th").querySelectorAll(".d-s").length, 0);
    checkEq("Now: by watts", names(p).slice(1), ["Pump Plug", "Fridge Plug", "Desk Lamp", "Kettle Plug"]);
    p.say.h = house(THINGS.map(t => (t.id === 2 ? { ...t, w: 2400, on: true } : t)));
    await p.pass(31000);
    checkEq("the kettle goes on: its figure moves and no row does, so that nothing jumps under a finger", [names(p).slice(1), table(p)[4][1]], [["Pump Plug", "Fridge Plug", "Desk Lamp", "Kettle Plug"], "2.40 kW"]);
    await p.press('[data-by="now"]');
    checkEq("Now pressed again puts them in order", names(p)[1], "Kettle Plug");
    await p.press('[data-by="today"]');
    checkEq("Today: by what they cost today", names(p)[1], "Pump Plug");
    await p.press(p.one("tr[data-go]").querySelectorAll("td")[2]);
    checkEq("a press anywhere on a row opens that meter", p.went, "meter.html?id=4");
    check("and its name is a link of its own, for the keyboard", p.one("tr[data-go] a").getAttribute("href") === "meter.html?id=4");
}
{
    const p = await openPlugs(house(crowd));
    const all = () => p.all(".p-table tbody tr").length - 1;
    checkEq("a long list: twelve", all(), 12);
    const b = p.one("[data-rest]");
    check("and a button that says how many more, and what they come to", /^Show the other 8, £.* between them$/.test(b.words.replace(/\u00a0/g, " ")), b.words);
    await p.press("[data-rest]");
    checkEq("which shows them, and can be taken back", [all(), p.text("[data-rest]"), p.one("[data-rest]").getAttribute("aria-expanded")], [20, "Show fewer", "true"]);
    await p.press("[data-rest]");
    checkEq("so it is", all(), 12);
    const q = await openPlugs(house(crowd), { search: "?by=now" });
    checkEq("an address can name the figure", q.one("[aria-sort]").words, "Now");
}

{
    // Now, a long list: one that starts comes out from behind the button (plugs 3).
    const w = more => house(crowd.map((t, i) => ({ ...t, w: i < 6 ? 60 - i : 0, ...(more[t.id] || {}) }))), p = await openPlugs(w({}), { search: "?by=now" });
    const was = names(p);
    checkEq("six draw, and are shown", was.length, 7);
    p.say.h = w({ 20: { w: 2900 } });
    await p.pass(31000);
    checkEq("the twentieth starts: under the six, none of which moved", names(p), [...was, "Thing 20 Plug"]);
    check("so the answer names a row that is there", p.text("#ans-line").includes("thing 20 takes the most now") || p.text("#ans-line").includes("Thing 20 takes the most now"), p.text("#ans-line"));
    p.say.h = w({ 20: { w: 0 } });
    await p.pass(31000);
    checkEq("it stops: it stays, at nought", names(p), [...was, "Thing 20 Plug"]);
    await p.press("[data-rest]");
    const open = names(p);
    p.say.h = w({ 15: { w: 700 } });
    await p.pass(31000);
    checkEq("with all of them open one that starts moves nothing", names(p), open);
}

console.log("the price and the day, in sight");
{
    const under = p => p.text("#o-list > .p-quiet");
    const p = await openPlugs();
    check("the rate stands under the list, not only in the closed part (plugs 1)", /^Priced at each day\u2019s cheap rate, now 15p a unit/.test(under(p)), under(p));
    // Open over midnight, and the plugin does not answer (plugs 2).
    const q = await openPlugs(house(THINGS, { at: Date.UTC(2026, 11, 22, 23, 58) }), { at: Date.UTC(2026, 11, 22, 23, 58) });
    checkEq("two minutes to midnight", q.text("#ans-title"), "The plugs have cost 32p so far today.");
    q.say.fails = { plugCosts: 503 };
    await q.pass(3 * MIN);
    check("a minute past: not \u201cso far today\u201d", !/so far today/.test(q.text("#ans-title") + q.text("#ans-line")) && q.text("#ans-title").replace(/\u00a0/g, " ") === "The plugs are using 386 W.", q.text("#ans-title"));
    checkEq("no figure under Today or Yesterday", table(q)[1], ["Pump Plug", "300 W", "\u2013", "\u2013", "£2.02", "£2.33"]);
    check("and what time the rest are from", under(q).startsWith("Figures as at Tue 22 Dec 11:57pm."), under(q));
    q.say.fails = {}; q.say.h = house(THINGS, { at: Date.UTC(2026, 11, 23, 0, 3) });
    await q.pass(6 * MIN);
    checkEq("the next answer puts it right", q.text("#ans-title"), "The plugs have cost 32p so far today.");
    // Ten minutes to midnight, and nothing after it.
    const s = await openPlugs(house(THINGS, { at: Date.UTC(2026, 11, 22, 23, 50) }), { at: Date.UTC(2026, 11, 22, 23, 50) });
    s.say.fails = { mainsMeters: 503, plugCosts: 503 };
    await s.pass(2 * MIN);
    check("two minutes without the watts: they stand", table(s)[1][1].replace(/\u00a0/g, " ") === "300 W");
    await s.pass(12 * MIN);
    const all = s.text("#plugs").replace(/\u00a0/g, " ");
    check("after it nothing is said to be so now, or today", !/so far today|most now|is using|are using|\d W\b/.test(all), all.slice(0, 600));
    checkEq("but the days that are over stand", [s.text("#ans-title"), table(s)[1]], ["Today\u2019s figures are not in yet.", ["Pump Plug", "\u2013", "\u2013", "\u2013", "£2.02", "£2.33"]]);
    await s.press('[data-by="now"]');
    checkEq("and Now has its rows still", names(s).length, 5);
}

console.log("on a phone");
{
    const p = await openPlugs(house([...THINGS, { id: 5, name: "Shed Plug", room: "Shed", each: [1, 1, 0], w: 5, dead: "fault" }, { id: 6, name: "Hub Plug", room: "Study", each: [0, 0, 0, 0, 0, 1, 1, 1], w: 5, in: 4, on: true }]), { width: 358 });
    check("one figure a row, and no table", !p.has(".p-table") && p.all(".p-phone li").length === 7);
    check("and the order in words", p.text(".p-phone li").replace(/\u00a0/g, " ").includes("The dearest in 30 days first, "), p.text(".p-phone li"));
    checkEq("the five choices, each whole to a screen reader", p.all("[data-by]").map(b => [b.words, b.getAttribute("aria-label") || b.words, b.getAttribute("aria-pressed")]), [["Now", "Now", "false"], ["Today", "Today", "false"], ["Yest.", "Yesterday", "false"], ["7 days", "7 days", "false"], ["30 days", "30 days", "true"]]);
    const row = n => p.all(".p-phone li").map(l => l.words.replace(/\u00a0/g, " ")).find(w => w.startsWith(n));
    checkEq("what it takes now is under its name", row("Pump Plug"), "Pump Plug Shed, 300 W now £2.33 15.5 kWh");
    checkEq("so is what it is counted in", row("Hub Plug"), "Hub Plug Study, 5 W now, Counted in Pump Plug 45p 3.0 kWh");
    await p.press('[data-by="now"]');
    check("one that does not answer says why, in red", /^Shed Plug Shed\. /.test(row("Shed Plug")) && p.all(".p-phone li").find(l => l.words.startsWith("Shed Plug")).querySelector(".d-bad"), row("Shed Plug"));
    check("each row is one link", p.all(".p-phone li a").length === 6 && p.all(".p-phone li a")[0].getAttribute("href") === "meter.html?id=4");
}

console.log("the closed parts");
{
    const p = await openPlugs(house([...THINGS, { id: 5, name: "Printer Plug", each: [0, 0, 0], w: 0 }, { id: 6, name: "Loft Plug", each: [1], w: 5, disabled: true }]));
    checkEq("what used nothing, what is disabled, the meters and how it is worked out", p.all("#folds details").map(d => [d.id, d.hasAttribute("open")]), [["idle", false], ["off", false], ["meters", false], ["how", false]]);
    check("each with its count", p.text("#o-idle summary").includes("1") && p.text("#o-off summary").includes("1"));
    check("one with nothing in it is not there", (await openPlugs()).one("#o-off").hidden);
    checkEq("the way to Settings is at the foot", p.one("#o-how a").getAttribute("href"), "settings.html#fed-by");
}

console.log("Mains, as a part of this page");
{
    const p = await openPlugs();
    check("closed, the long reply is not asked for", !p.asked.some(a => a[0] === "mainsMeters" && !a[1].brief));
    await open(p, "meters");
    checkEq("opened, it is, once", p.asked.filter(a => a[0] === "mainsMeters" && !a[1].brief).length, 1);
    check("and it says how far apart they are, the furthest out first", p.text("#o-meters summary").replace(/\u00a0/g, " ").includes("2.1 V apart") && /^Fridge Plug 241\.2 V 1\.20 V high$/.test(p.text(".p-volts li").replace(/\u00a0/g, " ")), p.text("#o-meters"));
    await p.pass(1000);
    check("a new reading does not shut it", p.one("#meters").hasAttribute("open"));
    p.one("#meters").removeAttribute("open");
    p.doc.fire(p.one("#meters"), "toggle");
    const before = p.asked.filter(a => a[0] === "mainsMeters" && !a[1].brief).length;
    await p.pass(11 * MIN);
    checkEq("shut again, it stops asking", p.asked.filter(a => a[0] === "mainsMeters" && !a[1].brief).length, before);
    const old = await openPlugs(house(), { hash: "#meters" });
    const kept = house(); kept.meters = (m => b => { const r = m.call(kept, b); if (r.offsets) r.offsets.generated = NOON / 1000 - 40 * 3600; return r; })(kept.meters);
    const late = await openPlugs(kept, { hash: "#meters" }), whole = () => late.asked.filter(a => a[0] === "mainsMeters" && !a[1].brief).length;
    await late.pass(31000); const twice = whole(); await late.pass(120000);
    checkEq("an old comparison is asked for once more, not for ever (F-009)", [twice, whole()], [2, 2]);
    check("the old page's address opens it", old.one("#meters").hasAttribute("open") && old.asked.some(a => a[0] === "mainsMeters" && !a[1].brief));
    check("which every old bookmark, favourite and opening page is sent to", /<meta http-equiv="refresh" content="0; ?url=plugs\.html#meters">/.test(read("mains.html")) && /location\.replace\("plugs\.html(?:\?[^"]*)?#meters"\)/.test(read("mains.html")) && read("mains.html").includes('href="plugs.html#meters"'), read("mains.html").slice(0, 700));
}

console.log("when a reply does not come");
{
    const p = await openPlugs(house(), { fails: { plugCosts: { httpStatus: 503, error: "x" } } });
    checkEq("no costs: what they take now, and why", [p.text("#ans-title").replace(/\u00a0/g, " "), /^What they cost is not in\./.test(p.text("#ans-line"))], ["The plugs are using 386 W.", true]);
    checkEq("the list is there, by watts", names(p).slice(1), ["Pump Plug", "Fridge Plug", "Desk Lamp", "Kettle Plug"]);
    check("no £0.00 for a figure nobody has", !/£0|\b0p\b/.test(p.text("#o-list")), p.text("#o-list"));
    p.say.fails = {};
    await p.pass(MIN);
    checkEq("asked again soon, and then it is as ever", p.text("#ans-title"), "The plugs have cost 32p so far today.");
    p.say.fails = { mainsMeters: 503, plugCosts: 503 };
    await p.pass(13 * MIN);
    check("both stop: the figures stay, with the time they are from", names(p).length === 5 && /Figures as at /.test(p.text("#o-list")), p.text("#o-list"));
    const none = await openPlugs(house(), { fails: { mainsMeters: new Error("Failed to fetch"), plugCosts: new Error("Failed to fetch") } });
    check("nothing at all: said in words, and not as the browser put it", none.text("#ans-title") === "Nothing to show yet." && !/Failed to fetch|undefined|HTTP/.test(none.text("#ans-line")) && none.one("#parts").hidden, none.text("#ans-line"));
    const slow = await openPlugs(house(), { fails: { plugCosts: new Promise(() => {}) } });
    check("while the costs are worked out: names, watts and pale blocks", slow.all(".p-table .d-skel").length === 20 && slow.text("#ans-line") === "The costs are being worked out.", String(slow.all(".p-table .d-skel").length));
    check("no meter in the house: how to have one, and no empty cards", (await openPlugs(house([]))).one("#parts").hidden);
}
{
    const p = await openPlugs(house(), { fails: { mainsMeters: 503 } });
    checkEq("no watts: the costs all the same", [p.text("#ans-title"), names(p).length, table(p)[1][1]], ["The plugs have cost 32p so far today.", 5, "\u2013"]);
}

console.log("a house of counters that send no watts");
{
    // They are well: nothing says that they do not answer, that they use nothing, or where the house's power goes (houses 16).
    const COUNTERS = [{ id: 1, name: "Meter Tails", room: "Hall", each: [1, 1, 1], w: null }, { id: 2, name: "Garage Tails", room: "Garage", each: [2, 2, 2], w: null }];
    for (const [what, things] of [["one", COUNTERS.slice(0, 1)], ["two", COUNTERS]]) {
        const p = await openPlugs(house(things)), all = p.text("#plugs").replace(/\u00a0/g, " ");
        check(`${what}: what they cost, and not a word of watts`, /^The plugs? (has|have) cost /.test(p.text("#ans-title")) && !/answering|measure none|nothing|\b0 W\b/.test(all), all);
        check(`${what}: no card of where it goes now`, p.one("#o-now").hidden && table(p)[0][1] === "\u2013");
        const q = await openPlugs(house(things), { fails: { plugCosts: 503 } });
        check(`${what}: with no costs either, that is said, and not that they use nothing`, q.text("#ans-title") === "Nothing to show yet.", q.text("#ans-title"));
    }
    const mute = await openPlugs(house(THINGS.map(t => ({ ...t, dead: "fault", w: null }))));
    check("those that are silent are said to be so", /None of them is answering\./.test(mute.text("#ans-line")) && mute.one("#o-now").hidden, mute.text("#ans-line"));
}

console.log("an older plugin, and a name from outside");
{
    const p = await openPlugs(house(), { old: true }), q = await openPlugs();
    checkEq("its long replies give the same page", [table(p), p.text("#ans-line")], [table(q), q.text("#ans-line")]);
    const x = await openPlugs(house([{ id: 1, name: "<img src=x> & Co", room: "<b>Hall</b>", each: [1, 1, 1, 1], w: 500, on: true }, ...THINGS.slice(1)]));
    check("a name is text, not a tag", !x.has("#plugs img") && !x.has("#o-list b") && x.text("#o-list").includes("<img src=x> & Co"), x.text("#o-list"));
    const one = await openPlugs(house([{ id: 1, name: "Kettle Plug", each: [1, 1, 1, 1], w: 5 }]));
    checkEq("what they cost a day, and what the only one does", [q, one].map(o => o.text("#say-days").replace(/\u00a0/g, " ").split(" about")[0]), ["The plugs cost", "The plug costs"]);
    const half = await openPlugs(house([{ id: 1, name: "Kettle Plug", each: [1, 1, 1, 1], w: 5 }, { id: 2, name: "Lamp Plug", bare: true, w: 7 }]));
    checkEq("one that counts what it uses beside one that does not: the head and the chart both say the plugs", [half.text("#ans-title").slice(0, 9), half.text("#say-days").slice(0, 9)], ["The plugs", "The plugs"]);
    const w = await openPlugs(house([{ ...THINGS[0], disagrees: { days: 7, kwh: 12, wattsKwh: 6 } }, ...THINGS.slice(1)]));
    check("a meter that disagrees with its watts says so under its name, in amber", w.one("tr .p-late").words.replace(/\u00a0/g, " ").startsWith("Its two readings disagree: its counter says 12.0 kWh for the last 7 full days"), w.text("#o-list"));
}
{
    const p = await openPlugs(house(), { config: { apiKey: "" } });
    // Three refusals in a row, of the watts or of the costs, and the page goes to ask for the key (code 39).
    const NO = { httpStatus: 401, error: "no" }, by = async fails => { const q = await openPlugs(); q.say.fails = fails; await q.pass(20 * MIN); return q.went; };
    checkEq("a key that is refused, and an answer that does not come", [await by({ mainsMeters: NO }), await by({ mainsMeters: 503, plugCosts: NO }), await by({ mainsMeters: 503, plugCosts: 503 })], ["index.html", "index.html", ""]);
    checkEq("a guest is sent Home, and nothing is asked", [p.went, p.asked.length], ["index.html", 0]);
}
const src = read("plugs.html");
check("what stands in sight stays under the strip that says the page is out of date", /body:has\(\.dn-stale:not\(:empty\)\) \{ --p-top:/.test(src));
check("and nothing shows through it on Glass", [/\.p-table thead th \{[^}]*\}/, /\.p-pick \{[^}]*\}/].every(r => /background: linear-gradient\([^;]*\), var\(--page\);/.test((r.exec(src) || [""])[0])));
check("on a touch screen a heading is as tall as a finger, and so is a meter's name (plugs 4)", /@media \(pointer: coarse\) \{[^@]*\.p-table thead button \{ min-height: 44px; \}[^@]*\.p-volts a \{ padding: 12px 0;/.test(src));
check("the choice that stays in sight stands at the very edge: no strip of the rows behind shows over it (eyes 26)", /\.p-pick \{ position: sticky; top: var\(--p-top\);/.test(src));
check("the page does not glide (F-208)", !/smooth/.test(src));

done();
