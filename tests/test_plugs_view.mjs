// Filename:    test_plugs_view.mjs
// Description: The words and the sums of the Plugs page (plugs-view.js, 3.113.0):
//              the rows from the plugin's two replies, their order, that what is
//              shown and what is folded away come to the first row, and every
//              sentence. A plug that has nothing on record is not one that used
//              nothing (3.73.4), and one that does not answer has no "today".
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_plugs_view.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { house, NOON, openPlugs, THINGS } from "./lib/plugs.mjs";

const page = await openPlugs(), V = page.win.PlugsView, plain = v => JSON.parse(JSON.stringify(v ?? null));
const ORDERS = ["now", ...V.SPANS];
/* One house, as the page has it. */
function see(things, more = {}, { old = false, now = NOON, without = "" } = {}) {
    const h = house(things, more), b = old ? {} : { brief: true };
    const c = without === "costs" ? null : V.asOf(V.costs(h.costs(b)), now), m = without === "meters" ? null : V.meters(h.meters(b));
    const rows = V.rows(c, m, now, more.rooms || null);
    return { h, c, m, rows, row: name => rows.find(r => r.name === name), list: (by, held) => V.list(rows, c, m, by, held), answer: err => plain(V.answer(rows, c, m, err)) };
}
const names = l => plain(l.map(r => r.name));
// Forty things, no two alike, one of them gone. fed: some fed through others.
const many = fed => Array.from({ length: 40 }, (_, i) => ({ id: i + 1, name: `Thing ${i + 1} Plug`, room: i % 3 ? "Hall" : "Study", each: Array.from({ length: 30 }, (_, d) => ((i * 7 + d) % 11) / 10), w: (i * 37) % 90, on: true, rate: 10 + (i % 5), ...(fed && i % 9 === 4 ? { in: i } : {}) }))
    .concat({ id: 0, name: "Plugs since removed", gone: ["Old Plug", "Older Plug"], each: [3, ...Array(29).fill(0)] });
const crowd = many(true), alone = many(false);

console.log("figures as this page writes them");
checkEq("money", [null, 0, 0.02, 4.64, 9.96, 46.2, 99.4, 99.6, 102400].map(V.money), ["\u2013", "0p", "under 0.1p", "4.6p", "10p", "46p", "99p", "£1.00", "£1,024.00"]);
checkEq("energy: a small one has the figure that tells it from another", [null, 0, 0.002, 0.2, 9.44, 443.51, 1234.5].map(V.kwh), ["\u2013", "0 kWh", "under 0.01 kWh", "0.20 kWh", "9.4 kWh", "443.5 kWh", "1,234.5 kWh"]);
checkEq("power", [null, 0, 0.4, 6.4, 1500].map(V.watts), ["\u2013", "0 W", "under 1 W", "6 W", "1.50 kW"]);

console.log("the list adds up");
for (const by of ORDERS) {
    const s = see(by === "now" ? crowd : alone), l = s.list(by), at = V.SPANS.indexOf(by);
    const pick = r => (at < 0 ? r.watts : r.pence[at]), total = at < 0 ? s.m.measured : s.c.total.pence[at];
    const own = list => list.filter(r => at >= 0 || r.countsNow).reduce((a, r) => a + (pick(r) || 0), 0);
    check(by + ": what is shown and what is not come to the first row", Math.abs(own(l.first) + own(l.rest) - total) < 0.01, own(l.first) + " + " + own(l.rest) + " is not " + total);
    const left = total - own(l.first), say = at < 0 ? V.watts(left) : V.money(left);
    check(by + ": and the button says so, in the same figures", l.rest.length > 0 && l.more === `Show the other ${l.rest.length}, ${say} between them`, l.more);
    checkEq(by + ": the first row is the plugin's own total", plain(at < 0 ? l.all.watts : l.all.pence[at]), at < 0 ? s.h.meters().meteredWatts : s.h.top.totals[by].pence);
    const sizes = plain(l.first.concat(l.rest).filter(r => !r.removed).map(r => pick(r) || 0));
    checkEq(by + ": the largest first", sizes, sizes.slice().sort((a, b) => b - a));
}
{
    const l = see(crowd).list("now");
    check("by watts: all that take ten or more, and nothing that has gone", l.first.every(r => r.watts >= 10) && l.rest.every(r => r.watts < 10) && !names(l.first.concat(l.rest)).includes("Plugs since removed"));
    check("by cost: twelve, with what has gone at the foot", see(crowd).list("month").first.length === 12 && names(see(crowd).list("month").rest).pop() === "Plugs since removed");
    // One that was counted in another on some of the days only has its own money in the total for the rest,
    // and its row cannot say how much: a heater on a strip that had no figure for ten days (plugs 8).
    checkEq("where a cost is counted in another, the button gives no sum", V.SPANS.map(by => see(crowd).list(by).more), V.SPANS.map(by => "Show the other " + see(crowd).list(by).rest.length));
    checkEq("a short list is shown whole, with no button", [see(THINGS).list("month").rest.length, see(THINGS).list("month").more], [0, ""]);
}

console.log("the order");
{
    // Ten units bought dear cost more than twelve bought cheap (F-102), and one with no price goes by its energy.
    const s = see([{ id: 1, name: "Cheap", each: [12], rate: 15, w: 1 }, { id: 2, name: "Dear", each: [10], rate: 25, w: 2 }]);
    checkEq("the dearest first goes by the money", names(s.list("month").first), ["Dear", "Cheap"]);
    checkEq("where no price is known, by the energy", names(see([{ id: 1, name: "Little", each: [1], w: 1 }, { id: 2, name: "Lot", each: [2], w: 2 }], { rate: null }).list("month").first), ["Lot", "Little"]);
    const a = see([{ id: 1, name: "A", each: [1], w: 50 }, { id: 2, name: "B", each: [1], w: 40 }]), held = a.list("now").held;
    const b = see([{ id: 1, name: "A", each: [1], w: 5 }, { id: 2, name: "B", each: [1], w: 400 }, { id: 3, name: "New", each: [1], w: 900 }]);
    checkEq("Now keeps the order it was given, and what is new comes after", names(b.list("now", held).first), ["A", "B", "New"]);
    checkEq("until it is asked again", names(b.list("now").first), ["New", "B", "A"]);
}
{
    // Twenty things, six of them drawing, and then the last of them starts (plugs 3).
    const twenty = w => see(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: "Thing " + String(i + 1).padStart(2, "0"), each: [1], w: w[i + 1] === undefined ? (i < 6 ? 60 - i : 0) : w[i + 1], on: true }))).list;
    const at = [1, 2, 3, 4, 5, 6].map(i => "Thing 0" + i), first = twenty({})("now");
    checkEq("Now, a long list: those that draw", names(first.first), at);
    const on = twenty({ 20: 2900 })("now", first.held);
    checkEq("one that starts behind the button comes out, after all that were there", [names(on.first), on.more], [[...at, "Thing 20"], "Show the other 13"]);
    const more = twenty({ 20: 2900, 7: 30 })("now", on.held);
    checkEq("the next one too, and it moves nothing", names(more.first), [...at, "Thing 20", "Thing 07"]);
    checkEq("one that stops stays where it is", names(twenty({ 1: 0, 2: 0 })("now", more.held).first), [...at, "Thing 20", "Thing 07"]);
    checkEq("with all of them open, nothing moves", names(on.whole), names(first.whole));
}

console.log("nothing measured is not nothing used");
{
    const s = see([...THINGS, { id: 5, name: "Printer Plug", each: [0, 0, 0], w: 0 }, { id: 6, name: "New Plug", each: [null, null], w: 3 }, { id: 7, name: "Bare Switch", w: 12 }]);
    const f = V.idle(s.rows, s.c);
    checkEq("each of the three is said for what it is", plain(f), { title: "Used nothing, or no record", count: "3 things", says: ["Used nothing in the last 30 days: Printer Plug.",
        "This has never sent an energy figure, so there is nothing to add up: New Plug.", "This measures its power but keeps no count, so there is no cost: Bare Switch."] });
    check("and none of them has a row by cost", !names(s.list("month").first).some(n => /Printer|New|Bare/.test(n)));
    check("all of them have one by watts", ["Printer Plug", "New Plug", "Bare Switch"].every(n => names(s.list("now").first).includes(n)));
    checkEq("nothing to say, nothing there", plain(V.idle(see(THINGS).rows, see(THINGS).c)), null);
    const off = V.disabled(see([...THINGS, { id: 8, name: "Loft Plug", disabled: true, w: 5, each: [1] }]).m);
    checkEq("what is disabled is told apart, and why it is not counted", plain(off), { title: "Disabled in Indigo", count: "1", says: ["Indigo does not talk to this one, so what it last sent is not counted: Loft Plug."] });
}

console.log("a thing that does not answer");
{
    const made = dead => see([{ id: 1, name: "Shed Plug", each: [1, 1, 0], w: 40, dead }, ...THINGS.slice(1)]).row("Shed Plug");
    const r = made("fault");
    checkEq("no figure for now, nor for today", [V.nowWords(r), r.kwh[0], r.pence[0]], ["\u2013", null, null]);
    checkEq("but its finished days stand", plain(r.kwh.slice(1)), [1, 2, 2]);
    check("in red, with words", r.silent && r.tone === "bad" && r.note.length > 5, JSON.stringify(r));
    const used = see([{ id: 1, name: "Shed Plug", each: [1, 1, 0.4], w: 40, dead: "fault" }, ...THINGS.slice(1)]).row("Shed Plug");
    checkEq("what it used today before it stopped was used (F-098)", used.kwh[0], 0.4);
    const tv = see([{ id: 1, name: "TV", each: [1], w: 40, dead: "old" }, ...THINGS.slice(1)]).row("TV");
    check("a machine that goes off the network when it is off is no fault, as on What's on (F-110)", tv.silent && tv.normal && tv.tone === "", JSON.stringify(tv));
    // In fault, and nothing used in 30 days: its row is the only place that says so (plugs 9).
    const pump = { id: 50, name: "Sump Pump Plug", each: [0, 0, 0], w: 0, dead: "fault" };
    for (const by of ORDERS) {
        const s = see([...THINGS, pump]), l = see([...alone, pump]).list(by);
        check(by + ": one in fault is in the list though it used nothing", names(s.list(by).first).includes(pump.name) && s.row(pump.name).tone === "bad");
        check(by + ": and in a long list not behind the button", names(l.first).pop() === pump.name && !names(l.rest).includes(pump.name), names(l.first).join());
        checkEq(by + ": and is not told as one that only used nothing", plain(V.idle(s.rows, s.c)), null);
    }
    const resting = see([...THINGS, { ...pump, name: "TV", dead: "old" }]);
    check("one that is off with its machine is no fault, and stays in the closed part", !names(resting.list("month").first).includes("TV") && /TV\./.test(V.idle(resting.rows, resting.c).says[0]));
    const all = see(THINGS.map(t => ({ ...t, dead: "fault" })));
    check("none of them answers: said once, with the money that is known", /None of them is answering\./.test(all.answer().line), JSON.stringify(all.answer()));
}

console.log("a thing that is in one reply only has a row all the same");
{
    const h = house([...THINGS]), costs = h.costs({ brief: true }), meters = h.meters({ brief: true });
    costs.plugs = costs.plugs.filter(p => p.id !== 2);
    meters.meters = meters.meters.filter(m => m.id !== 3);
    const c = V.costs(costs), m = V.meters(meters), rows = V.rows(c, m, NOON, null);
    checkEq("all four are there", names(rows).sort(), THINGS.map(t => t.name).sort());
    const lamp = rows.find(r => r.name === "Desk Lamp");
    checkEq("without watts it has its cost, and a dash for now", [V.nowWords(lamp), V.kwh(lamp.kwh[3])], ["\u2013", "0.75 kWh"]);
    checkEq("with no costs yet, the list is by watts", names(see(THINGS, {}, { without: "costs" }).list("month").first), ["Pump Plug", "Fridge Plug", "Desk Lamp", "Kettle Plug"]);
}

console.log("the plugin from before");
{
    const lean = see(crowd), whole = see(crowd, {}, { old: true });
    for (const by of ORDERS) checkEq(by + ": its long replies give the same list", [names(whole.list(by).first), whole.list(by).more], [names(lean.list(by).first), lean.list(by).more]);
    checkEq("and the same answer", whole.answer(), lean.answer());
}

console.log("the answer");
{
    checkEq("cost, energy, the hungriest and the month", see(THINGS).answer(), { say: "The plugs have cost 32p so far today.", line: "That is 2.1 kWh. The pump takes the most now, 300 W. The last 8 days, with today, came to £3.92." });
    const one = see([{ id: 1, name: "Heater Plug", each: [1, 1, 1, 1], w: 900 }]);
    checkEq("one plug is not 'the plugs'", one.answer(), { say: "The plug has cost 15p so far today.", line: "That is 1.0 kWh. It takes 900 W now. The last 4 days, with today, came to 60p." });
    checkEq("nothing used yet: what yesterday was", see([{ id: 1, name: "A", each: [2, 0], w: 0 }, { id: 2, name: "B", each: [1, 0], w: 0 }]).answer().say, "The plugs have used nothing yet today. Yesterday they cost 45p.");
    checkEq("no price: energy", see(THINGS, { rate: null }).answer().say, "The plugs have used 2.1 kWh so far today.");
    checkEq("the costs not in", see(THINGS, {}, { without: "costs" }).answer(), { say: "The plugs are using 386 W.", line: "The costs are being worked out." });
    check("or refused", /^What they cost is not in\. /.test(see(THINGS, {}, { without: "costs" }).answer(new Error("HTTP 503")).line));
    checkEq("neither: nothing to say yet", V.answer([], null, null, null), null);
    check("a house with no meter is told how to have one", see([]).answer().none && see([]).answer().say === "Nothing here measures its own energy.");
}

console.log("figures of another day (plugs 2)");
{
    const late = Date.UTC(2026, 11, 23, 0, 1), s = see(THINGS, {}, { now: late }), was = see(THINGS);
    checkEq("a minute after midnight nothing is \u201cso far today\u201d", s.answer(), { say: "The plugs are using 386 W.", line: "What they have cost today is not in yet. The pump takes the most now, 300 W. The last 8 days, to 22 December, came to £3.92." });
    checkEq("without the watts either", see(THINGS, {}, { now: late, without: "meters" }).answer(), { say: "Today\u2019s figures are not in yet.", line: "The last 8 days, to 22 December, came to £3.92.", later: true });
    check("and why, when that is known", / to £3\.92\. .{10,}\.$/.test(see(THINGS, {}, { now: late, without: "meters" }).answer(new Error("HTTP 503")).line), JSON.stringify(see(THINGS, {}, { now: late, without: "meters" }).answer(new Error("HTTP 503"))));
    checkEq("no price: energy", see(THINGS, { rate: null }, { now: late }).answer().line, "What they have used today is not in yet. The pump takes the most now, 300 W. The last 8 days, to 22 December, came to 26.1 kWh.");
    checkEq("one plug is not 'they'", see([{ id: 1, name: "Heater Plug", each: [1, 1, 1, 1], w: 900 }], {}, { now: late }).answer(), { say: "The plug is using 900 W.", line: "What it has cost today is not in yet. The last 4 days, to 22 December, came to 60p." });
    checkEq("no row has a figure for today, nor the day before's for yesterday, and the rest stand", plain(s.row("Pump Plug").pence), [null, null, ...plain(was.row("Pump Plug").pence.slice(2))]);
    checkEq("nor has the first row", plain(V.all(s.c, s.m).pence), [null, null, ...plain(V.all(was.c, was.m).pence.slice(2))]);
    checkEq("the reply itself is as it came: the next day's draws afresh", plain(was.row("Pump Plug").pence[0]), 22.5);
    checkEq("it says when they are from, however young they are", [V.late(s.c, NOON), V.late(was.c, NOON)], ["Figures as at 11:59am.", ""]);
    checkEq("and so do old ones of today", V.late(was.c, NOON + 13 * 60000), "Figures as at 11:59am.");
    checkEq("no figure at all for today is not nought", see([{ id: 1, name: "A", each: [1, 1, null], w: 0 }, { id: 2, name: "B", each: [1, 1, null], w: 0 }]).answer().say, "What the plugs have used today is not on record.");
}

console.log("where it goes now");
{
    const w = (more, things = THINGS) => V.where(see(things, more).m);
    checkEq("a part is measured", plain(w({ house: 500 })), { say: "The house is using 500 W. The plugs measure 386 W of it. The other 114 W goes to things with no meter, or is lost as the battery fills and empties.", part: 386.4 / 500 * 100 });
    check("no battery: nothing of what it loses", w({ house: 500, reference: { battery: false } }).say.endsWith("goes to things with no meter."));
    const own = (inverterWatts, unmeteredWatts, meteredWatts = 386) => V.where(V.meters({ meters: [{ id: 1, name: "Lamp", watts: meteredWatts }], meteredWatts, unmeteredWatts, reference: { houseWatts: 963, battery: true, inverterWatts } }));
    checkEq("the inverter's own use has words of its own", own(172, 405).say, "The house is using 963 W. The plugs measure 386 W of it, and the inverter itself uses 172 W. The other 405 W goes to things with no meter.");
    checkEq("the bar is still the plugs' part", own(172, 405).part, 386 / 963 * 100);
    checkEq("with nothing left", own(577, 0).say, "The house is using 963 W. The plugs measure 386 W of it, and the inverter itself uses 577 W. That is all of it.");
    checkEq("with no plug in use", own(172, 791, 0).say, "The house is using 963 W. The plugs measure none of it, and the inverter itself uses 172 W. The other 791 W goes to things with no meter.");
    checkEq("with too little left", own(172, null).say, "The house is using 963 W. The plugs add up to 386 W, and the inverter itself uses 172 W. The meters differ by more than what is left, so what is not measured cannot be told.");
    checkEq("where it is not measured, or is nothing, the words are as they were", [own(undefined, 577).say, own(0, 577).say, own(null, 577).say].map(t => /or is lost as the battery fills and empties\.$/.test(t)), [true, true, true]);
    checkEq("none of it", w({ house: 500 }, THINGS.map(t => ({ ...t, w: 0 }))).say, "The house is using 500 W. The plugs measure none of it. All of it goes to things with no meter, or is lost as the battery fills and empties.");
    checkEq("all of it", w({ house: 386.4 }).say, "The house is using 386 W. The plugs measure all of it.");
    const more = w({ house: 300 });
    check("more than the house uses: no guess, and no bar", more.part === null && /cannot be told\.$/.test(more.say), more.say);
    check("the inverter gives nothing: said", /own figure is not in/.test(w({ house: null, keepsReference: true }).say));
    checkEq("and in a house without one, the card is not there", w({ house: null }), null);
}

console.log("each day");
{
    const days = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"], d = (list, name = "The plugs", o) => V.daily(days, list, name, o);
    const some = d([{ kwh: 1, pence: 100 }, { kwh: 2, pence: 200 }, { kwh: 3, pence: 300 }, { kwh: 1, pence: 40 }]);
    checkEq("finished days only are in the average, and today is marked as not over", [some.say, plain(some.data.map(x => [x.v, x.open]))], ["The plugs cost about £2.00 a day. The dearest day was Monday 21 December, £3.00, and the cheapest Saturday 19 December, £1.00.", [[1, false], [2, false], [3, false], [0.4, true]]]);
    const unpriced = [1, 2, 3, 1].map(kwh => ({ kwh, pence: null })), even = [1, 1, 1, 1].map(kwh => ({ kwh, pence: 20 }));
    checkEq("one plug, or one meter's page, and a house without a price", [d(unpriced).say, d(unpriced, "The plug").say, d(unpriced, "It", { short: true }).say, d(even, "It", { short: true }).say, d(even).say], [
        "The plugs use about 2.0 kWh a day. The most was on Monday 21 December, 3.0 kWh, and the least on Saturday 19 December, 1.0 kWh.", "The plug uses about 2.0 kWh a day. The most was on Monday 21 December, 3.0 kWh, and the least on Saturday 19 December, 1.0 kWh.",
        "It uses about 2.0 kWh a day, from 1.0 kWh to 3.0 kWh.", "It costs about 20p a day.", "The plugs cost about 20p a day."]);
    checkEq("fewer than three: no chart", plain(d([{ kwh: null, pence: null }, { kwh: 1, pence: 1 }, { kwh: 1, pence: 1 }, { kwh: 1, pence: 1 }])), { say: "The chart starts when there are three finished days.", data: null });
    checkEq("a day with nothing recorded has no bar and is said", plain(V.daily(["2026-12-18", ...days], [{ kwh: 1, pence: 10 }, { kwh: null, pence: null }, { kwh: 1, pence: 10 }, { kwh: 1, pence: 10 }, { kwh: 0, pence: 0 }], "It").note), "1 of these days was not recorded.");
    checkEq("the first row says it too", plain(V.all(V.costs({ plugs: [], days, daily: [{ kwh: 1 }, { kwh: null }, { kwh: 1 }, { kwh: 1 }], totals: {} }), null).notes), ["", "", "1 day not recorded", "1 day not recorded"]);
    checkEq("or from how many days it is, while the count is young", V.all(see(THINGS, { days: 30 }).c, null).notes[3], "from 8 days");
}

console.log("a meter that disagrees with its watts");
{
    const odd = { days: 7, kwh: 12.34, wattsKwh: 6 }, s = see([{ ...THINGS[0], disagrees: odd }, { ...THINGS[1], disagrees: odd, in: 1 }, { ...THINGS[2], disagrees: odd }, THINGS[3]]);
    checkEq("the row says both figures and which way it errs", s.row("Fridge Plug").warn, "Its two readings disagree: its counter says 12.3 kWh for the last 7 full days, and its watts add up to about 6.0. The cost goes by the counter, so it may be too high.");
    checkEq("the others say nothing", s.row("Pump Plug").warn, "");
    const how = V.how(s.c, s.m).says.join(" ");
    check("the totals name those that are in them, and not one that is counted in another", how.includes("The totals include Fridge Plug and Desk Lamp, whose counters and watts disagree."), how);
}

console.log("how it is worked out, and what is wanting");
{
    const kind = (rate, more = {}) => { const s = see(THINGS, { costs: { rate }, ...more }); return V.how(s.c, s.m).says[1]; };
    checkEq("one rate all day", kind({ pence: 24.5, kind: "one" }), "Each day is priced at that day\u2019s own rate, now 24.5p a unit.");
    checkEq("half hours", kind({ pence: 12, kind: "halfhour" }), "Priced at the cheapest half hour of each day, so the true cost is higher.");
    check("a cheap rate with a battery: why that is the right one", /because the battery the house runs from is filled then/.test(kind({ pence: 15, words: "15p a unit", kind: "few" })));
    check("without a battery: that the truth is higher", /so the true cost is higher\.$/.test(kind({ pence: 15, words: "15p a unit", kind: "few" }, { reference: { battery: false } })));
    // What stands in sight under the list: the price, and what it leaves out (plugs 1).
    const says = (more = {}, things = THINGS) => V.missing(see(things, more).c), PRICE = "Priced at each day\u2019s cheap rate, now 15p a unit, the 2am to 5am rate. Anything bought at another time costs more.";
    checkEq("all well: the rate, and that a dearer hour costs more", says(), PRICE);
    checkEq("one rate all day", says({ costs: { rate: { pence: 24.5, kind: "one" } } }), "Priced at each day\u2019s own rate, now 24.5p a unit.");
    checkEq("half hours", says({ costs: { rate: { pence: 12, kind: "halfhour" } } }), "Priced at the cheapest half hour of each day, so the true cost is higher.");
    checkEq("no price at all", says({ rate: null }), "No price is known, so this is in kWh.");
    checkEq("history that cannot be read", says({ costs: { history: false } }), "The house\u2019s history cannot be read just now, so the newest days may be missing. " + PRICE);
    // Eight days are on record of the thirty, and the plugin has no price for the other 22 (plugs 7).
    const bare = n => { const h = house(THINGS, { days: 30 }), r = h.costs({ brief: true }); r.unpricedDays = 22 + n; r.daily = r.daily.map((d, i) => (i >= 22 && i < 22 + n ? { ...d, pence: null } : d)); return V.missing(V.costs(r)); };
    checkEq("a day with no price on which nothing was used is not wanting", bare(0), PRICE);
    checkEq("one on which something was used is counted", [bare(1), bare(3)], [PRICE + " One day has no price on record, so what was used on it is not in the money.", PRICE + " 3 days have no price on record, so what was used on them is not in the money."]);
    const today = house(THINGS, { costs: { rate: null } }).costs({ brief: true });
    today.daily[today.daily.length - 1].pence = null;
    checkEq("none for today only", V.missing(V.costs(today)), "Priced at each day\u2019s cheapest rate. No price is known for today, so what is used today is not in the money.");
}

console.log("the volts, one against another");
{
    const v = V.volts(house([...THINGS, { id: 5, name: "Odd Plug", volts: 12, oddVolts: true, w: 5, off: 0.1 }]).meters({}));
    checkEq("what cannot be right first, then the furthest out", plain(v.rows.map(r => [r.name, r.volts, r.words, r.bad])), [["Odd Plug", "12.0 V", "12 V, which cannot be right while it is working", true], ["Fridge Plug", "241.2 V", "1.20 V high", false],
        ["Kettle Plug", "239.1 V", "0.90 V low", false], ["Pump Plug", "240.6 V", "0.60 V high", false], ["Desk Lamp", "240.0 V", "level", false]]);
    checkEq("how far apart they are, for the closed part's head", v.head, "The voltages they read are 2.1 V apart");
    const made = h => { const r = house(THINGS).meters({}); r.offsets.generated = NOON / 1000 - h * 3600; const x = V.volts(r, NOON); return [(/inverter( [^,]+)?, sat/.exec(x.says[0]) || [])[1] || "", x.old]; };
    checkEq("the comparison says its day once it is old, and is worth asking for again (F-009)", [1, 7, 13, 60, 24 * 20].map(made), [["", false], ["", true], [" yesterday", true], [" on Sunday", true], [" on 2 Dec", true]]);
    const none = V.volts(house(THINGS, { house: null }).meters({}), NOON);
    check("no inverter to compare with", /There is no inverter to compare them with/.test(none.says.join(" ")));
}

console.log("a date from another year says which (F-199)");
{
    const jan = await openPlugs(house([{ id: 1, name: "New Plug", each: Array(28).fill(1), w: 5 }, { id: 2, name: "Old Plug", each: Array(30).fill(1), w: 5 }], { at: Date.UTC(2027, 0, 1, 12) }), { at: Date.UTC(2027, 0, 1, 12) });
    check("records that begin in December, on New Year's Day", jan.text("#o-list").includes("Records from 5 December 2026"), jan.text("#o-list"));
    checkEq("and not in the same year", V.dayWords("2026-12-02"), "2 December");
}

done();
