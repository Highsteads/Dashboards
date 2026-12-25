// Filename:    test_charts.mjs
// Description: What dashboards-charts.js draws, read back from the picture
//              itself. The rules it holds: a figure that is missing is a gap,
//              never a line drawn over it and never nought; a heap of bars is
//              as high as its figures; no word lies over another or over an
//              edge, at any width and with the reader's text at twice the
//              size; only the part that changed is drawn again; and colours
//              come by the theme's names alone.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_charts.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";
import { chartPage, clash, part, HOUR } from "./lib/charts.mjs";

const NOW = Date.UTC(2026, 11, 22, 14, 38), T0 = Date.UTC(2026, 11, 22), at = h => T0 + h * HOUR;
const near = (a, b, by = 1.1) => Math.abs(a - b) <= by;
const hourly = (list, from = 0) => list.map((v, i) => ({ at: at(from + i), v }));
const line = (data, more = {}, x = { from: at(0), to: at(12) }) => ({ id: "c", name: "Level", says: "It fell.", height: 240, x, y: { from: 0, to: 100, unit: "%" }, marks: [{ kind: "line", name: "Battery", colour: "--e-battery", data, ...more }] });
const bars = (data, more = {}) => ({ id: "c", name: "Sun", height: 240, x: { day: true }, y: { unit: "kWh" }, marks: [{ kind: "bars", name: "Made", colour: "--e-solar", data }], ...more });

await part("A plan", async () => {
    const p = await chartPage(), s = line(hourly([50, 60, 70]));
    p.show({ ...s, marks: [...s.marks, { kind: "line", dash: true, name: "The plan", colour: "--e-battery", data: hourly([70, 80, 90], 2) }] });
    checkEq("is a dashed line, in the picture and in the key", [p.lines().length, p.parts("dash").length, p.all("#box .d-ch-key .d-line").length, p.all("#box .d-ch-key .d-dash").length], [2, 1, 1, 1]);
});

await part("A figure that is missing", async () => {
    const p = await chartPage();
    p.show(line(hourly([50, 60, null, 70, 80, 90])));
    checkEq("cuts the line in two", p.lines().map(l => l.length), [2, 3]);
    const foot = Math.max(...p.lines().flat().map(q => q[1])), nought = p.levelOf("0%");
    check("and is not drawn as nought", foot < nought - 40, `lowest point ${foot}, nought at ${nought}`);
    p.show(line(hourly([50, 60, undefined, "", false, "x", 90])));
    checkEq("whatever way it is missing", p.lines().map(l => l.length), [2, 1]);
    p.show(line(hourly([50, 60, 0, 70])));
    checkEq("but nought itself is a figure", p.lines().map(l => l.length), [4]);
    check("drawn on the line for nought", near(Math.max(...p.lines()[0].map(q => q[1])), nought));
    p.show(line([0, 1, 2, 3, 4, 7, 8, 9].map(h => ({ at: at(h), v: 40 + h }))));
    checkEq("one that did not come when it was due is a gap as well", p.lines().map(l => l.length), [5, 3]);
    p.show(line([0, 1, 2, 3, 4, 7, 8, 9].map(h => ({ at: at(h), v: 40 + h })), { dash: true }));
    checkEq("a plan with an uneven step is not", p.lines().map(l => l.length), [8]);
    p.show(line([0, 1, 5, 6].map(h => ({ at: at(h), v: 40 })), { gap: 2 * HOUR }));
    checkEq("a page may say how long a silence is one", p.lines().map(l => l.length), [2, 2]);
    p.show(line([0, 1, 5, 6, 11].map(h => ({ at: at(h), v: 40 }))));
    checkEq("a line that reports when it likes is joined", p.lines().map(l => l.length), [5]);
    p.show(line(hourly([50, null, 60, null, 70, 71])));
    checkEq("one reading between two gaps is still there, as a dot", p.parts("line").map(e => /h\.01$/.test(e.getAttribute("d"))), [true, true, false]);
});

await part("A value that holds until it is changed", async () => {
    const p = await chartPage(), set = [0, 2, 3, 9, 12].map((h, i) => ({ at: at(h), v: [40, 60, 40, 80, 80][i] }));
    p.show(line(set, { step: true }));
    const l = p.lines();
    check("is square: flat to the next change, then straight up or down", l.length === 1 && l[0].length === 9 && l[0].every((q, i) => !i || q[0] === l[0][i - 1][0] || q[1] === l[0][i - 1][1]), JSON.stringify(l));
    checkEq("the table says from when to when", (await p.rows()).slice(1).map(r => r.join(" ")), ["Midnight to 2am 40%", "2am to 3am 60%", "3am to 9am 40%", "9am to noon 80%", "Noon 80%"]);
    const x = (l[0][3][0] + l[0].at(-1)[0]) / 2;
    check("and a finger in the middle of a stretch reads that stretch, not the change nearest to it", (await p.mouse(x)).startsWith("3am to 9am"), p.reading());
    p.show(line([...set.slice(0, 3), { at: at(5), v: null }, ...set.slice(3)], { step: true }));
    checkEq("a time with no record is still a gap", p.lines().map(q => q.at(-1)[0] - q[0][0] > 0), [true, true]);
    // Beside a line of another kind each keeps its own places, and what holds is told at every one of them.
    p.show({ ...line(set, { step: true, name: "Set" }), marks: [...line(set, { step: true, name: "Set" }).marks, { kind: "line", name: "Room", colour: "--c-1", data: hourly([50, 51, 52, 53, 54, 55]) }] });
    checkEq("beside a reading it is told at each of its times", (await p.rows()).slice(1, 7).map(r => r.join(" ")), ["Midnight 40% 50%", "1am 40% 51%", "2am 60% 52%", "3am 40% 53%", "4am 40% 54%", "5am 40% 55%"]);
});

await part("Bars that are missing, and bars still to come", async () => {
    const p = await chartPage(), day = Array(24).fill(1).map((v, h) => (h === 4 || h === 5 ? null : h > 14 ? null : h === 7 ? 0 : v));
    p.show(bars(day));
    checkIs("a bar for each figure and none for nought or nothing", p.bars().length, 12);
    checkIs("one pale ground where two are missing", p.parts("lost").length, 1);
    check("with the words, as there is room", p.words().some(w => w.word === "No record"));
    checkIs("and none for the hours still to come", p.words().filter(w => /record/.test(w.word)).length, 1);
    const sun = bars(day), over = { kind: "line", dash: true, name: "Forecast", colour: "--text", data: Array(24).fill(1.2) };
    p.show({ ...sun, marks: [...sun.marks, over] });
    const [, l, r] = /^M([\d.]+) [\d.]+H([\d.]+)/.exec(p.parts("lost")[0]?.getAttribute("d") || "").map(Number), b = p.bars();
    checkEq("the ground is there under a forecast as well, and only there", [p.parts("lost").length, l > b[3].r && r < b[4].l, r - l > 1.9 * (b[1].l - b[0].l)], [1, true, true]);
    p.show({ ...bars(day), now: { at: 17 * 60, word: "Now" } });
    checkIs("unless their time has passed", p.parts("lost").length, 2);
    p.show({ ...bars(day), x: { day: true, until: 1440 } });
    checkEq("as all of them have on a day that is over", [p.parts("lost").length, p.plot().getAttribute("aria-valuemax")], [2, "24"]);
    p.show(bars(Array(24).fill(0)));
    checkEq("a day of noughts is a chart, not a day with no record", [p.none(), p.bars().length], [null, 0]);
    const slots = n => n.map(i => ({ at: at(i / 2), to: at((i + 1) / 2), v: 1 })), x = { from: at(0), to: at(12) };
    p.show({ ...bars(slots([0, 1, 2, 3, 8, 9, 10, 11])), x });
    const [before, after] = p.bars().slice(3, 5), read = await p.mouse((before.r + after.l) / 2 - 4);
    checkEq("half hours that never came are missing too, each a place of its own, and those after the last to the very end of an axis that is over", [p.parts("lost").length, p.plot().getAttribute("aria-valuemax"), read], [2, "24", "2:30am to 3am Nothing recorded"]);
    p.show({ ...bars(slots([0, 2, 10, 12, 22])), x });
    checkIs("bars that come when they like leave none", p.parts("lost").length, 0);
});

await part("Bars that stopped coming", async () => {
    const p = await chartPage(), run = (n, make) => Array.from({ length: n }, (_, i) => make(i)), halves = run(6, i => ({ at: at(7 + i / 2), to: at(7.5 + i / 2), v: 1 })), hours = run(6, i => ({ at: 240 + i * 60, to: 300 + i * 60, v: 1 }));
    const gone = async (data, x, now) => { p.show({ ...bars(data), x, now }); const list = (await p.rows()).slice(1).filter(r => r[1] === "Nothing recorded").map(r => r[0]); return [list.length, list[0], list.at(-1), p.parts("lost").length]; }, today = { from: at(7), to: at(24) };
    checkEq("the last was at 10am, and it is 2:38pm: one that has had half its time to come in is missing, and the next is not yet", await gone(halves, today), [8, "10am to 10:30am", "1:30pm to 2pm", 1]);
    await p.pass(8 * 60000);
    checkEq("eight minutes later that one is late as well", await gone(halves, today), [9, "10am to 10:30am", "2pm to 2:30pm", 1]);
    checkEq("an axis that ends a little after a bar has no sliver of another there", await gone(halves, { from: at(7), to: at(12) + 10 * 60000 }), [4, "10am to 10:30am", "11:30am to noon", 1]);
    checkEq("it is so on one day by the hour, as far as now", await gone(hours, { day: true }, { at: 14 * 60 + 38 }), [4, "10am to 11am", "1pm to 2pm", 1]);
    checkEq("or as far as the page says, to the minute", await gone(hours, { day: true, until: 1440 }), [14, "10am to 11am", "11pm to midnight", 1]);
    checkEq("and with neither nothing can be late", await gone(hours, { day: true }), [0, undefined, undefined, 0]);
    const days = run(7, i => `2026-12-${16 + i}`);
    checkEq("on days yesterday is late and today is not", await gone(run(5, i => ({ at: days[i], v: 9 })), { days }), [1, "Yesterday", "Yesterday", 1]);
});

await part("Too little to show", async () => {
    const p = await chartPage();
    p.show(bars(Array(24).fill(null)));
    checkIs("nothing at all is said in a sentence", p.none(), "Nothing has been recorded yet.");
    checkIs("and no empty axes stand beside it", p.one("#box .d-ch-all").hidden, true);
    p.show({ ...bars([]), empty: "No sun is recorded for today." });
    checkIs("in the page's own words if it has some", p.none(), "No sun is recorded for today.");
    p.show(line([{ at: at(14) + 8 * 60000, v: 62 }], {}, { from: at(12), to: at(15) }));
    checkIs("one reading is said, not drawn", p.none(), "Only one reading so far: 62% (2:08pm).");
    const one = line([{ at: at(3), v: 62 }]), waiting = { empty: "" };
    p.show({ ...one, empty: "No reading has come." });
    checkIs("also where the page has its own words for none, which would not be true", p.none(), "Only one reading so far: 62% (3am).");
    checkEq("and a page that waits for its figures has it say nothing", [bars([]), one].map(s => { p.show({ ...s, ...waiting }); return p.none(); }), ["", ""]);
    p.show(line(hourly([50, 60])));
    checkEq("with two the chart is back", [p.none(), p.one("#box .d-ch-all").hidden, p.lines().length], [null, false, 1]);
    p.show({ id: "c", name: "Bad", x: { from: "nonsense", to: null }, marks: [{ kind: "line", data: [{ at: 1, v: 2 }] }] });
    checkIs("an axis that cannot be read is nothing recorded, and no error", p.none(), "Nothing has been recorded yet.");
    p.show(line(hourly([1, 2, 3]), {}, { from: null, to: at(3) }));
    checkIs("nor is one whose beginning is not known, which is not 1970", p.none(), "Nothing has been recorded yet.");
    p.show({ id: "c", name: "Bare" });
    checkIs("nor is a chart with no marks", p.none(), "Nothing has been recorded yet.");
});

await part("Bars in heaps, above and below nought", async () => {
    const p = await chartPage(), k = (name, colour, v, more) => ({ kind: "bars", name, colour, data: [{ at: at(0), to: at(1), v }, { at: at(1), to: at(2), v: 1 }], ...more });
    p.show({ id: "c", name: "Flow", height: 300, stack: true, x: { from: at(0), to: at(2) }, y: { unit: "kWh" },
        marks: [k("Sun", "--e-solar", 1.5), k("Bought", "--e-buy", .5), k("House", "--e-home", 1.2, { down: true }), k("Sold", "--e-sell", .8, { down: true })] });
    const of = c => p.bars().filter(b => b.colour === c)[0], nought = p.levelOf("0"), one = nought - p.levelOf("1");
    const [sun, bought, house, sold] = ["--e-solar", "--e-buy", "--e-home", "--e-sell"].map(of), up = v => nought - v * one;
    check("the first stands on the line for nought", near(sun.b, nought) && near(sun.t, up(1.5)), JSON.stringify([sun, nought, up(1.5)]));
    check("the next on top of it, a hair apart", near(bought.b, sun.t, 2.2) && near(bought.t, up(2)), JSON.stringify([bought, up(2)]));
    check("those that go down hang below", near(house.t, nought) && near(house.b, up(-1.2)));
    check("one under the other", near(sold.t, house.b, 2.2) && near(sold.b, up(-2)));
    check("the axis has no minus on either side", p.up().every(w => !w.includes("\u2212")), p.up().join(" "));
    checkIs("and one that goes down is read as it was given", /House 1\.20 kWh/.test(p.said()) || /House 1\.00 kWh/.test(p.said()), true);
    p.show({ id: "c", name: "Flow", height: 300, stack: true, x: { from: at(0), to: at(2) }, y: { unit: "kWh" }, marks: [k("House", "--e-home", -1.2, { down: true }), k("Sold", "--e-sell", -.8, { down: true })] });
    const h = of("--e-home"), low = p.bars().reduce((a, b) => Math.max(a, b.b), 0);
    checkEq("so is one that came with a minus, and it hangs in the same place", [await p.mouse((h.l + h.r) / 2), near(h.t, p.levelOf("0 kWh")), h.b > h.t + 20, low > h.b + 20], ["Midnight to 1am House 1.20 kWh Sold 0.80 kWh", true, true, true]);
    const money = { id: "c", name: "Net", height: 200, x: { names: ["Mon", "Tue", "Wed"] }, y: { unit: "\u00a3" }, marks: [{ kind: "bars", name: "Net", colour: "--text-2", data: [1.5, -1.64, .42] }] };
    p.show(money);
    const b = p.bars(), zero = p.levelOf("\u00a30");
    check("a figure below nought hangs below it", near(b[0].b, zero) && near(b[1].t, zero) && b[1].b > zero + 20);
    check("and there the axis has its minus", p.up()[0].startsWith("\u2212\u00a3"), p.up().join(" "));
    p.show({ ...money, marks: [{ ...money.marks[0], data: [.31, .5, .42] }] });
    checkEq("a scale in pence begins at 0p, and one in pounds at £0", [p.up().filter(w => /^(0p|£0)$/.test(w)), (p.show(money), p.up().filter(w => /^(0p|£0)$/.test(w)))], [["0p"], ["£0"]]);
    p.show({ ...money, x: { names: ["Mon"] }, stack: false, marks: ["--c-1", "--c-2", "--c-3"].map((colour, i) => ({ kind: "bars", name: "k" + i, colour, data: [i + 1] })) });
    const side = p.bars();
    check("without a heap they stand side by side and do not touch", side[0].r < side[1].l && side[1].r < side[2].l && side.every(x => near(x.b, side[0].b)), JSON.stringify(side));
    checkEq("every one of them with round corners", p.parts("fill").map(e => /q/.test(e.getAttribute("d"))), [true, true, true]);
    // Money that is hung below nought came off a bill: it is less, and the axis says so. Energy that hangs there only went the other way.
    p.show({ ...money, name: "Bill", stack: true, marks: [{ kind: "bars", name: "The bill", colour: "--text-2", data: [5, 4, 6] }, { kind: "bars", name: "Sold", colour: "--e-sell", down: true, data: [2, 1, 3] }] });
    check("money that is hung below nought on purpose has its minus too", p.up().some(w => w.startsWith("\u2212\u00a3")) && p.up().some(w => /^\u00a3[1-9]/.test(w)), p.up().join(" "));
});

await part("A band of uncertainty, quiet bands, levels, now and points", async () => {
    const p = await chartPage(), band = [0, 1, 2, 3].map(h => ({ at: at(h), low: h, high: h * 2 + 1 }));
    p.show({ id: "c", name: "Total", height: 240, x: { from: at(0), to: at(3) }, y: { unit: "kWh" }, marks: [{ kind: "range", name: "Usual", colour: "--e-solar", data: band }] });
    checkIs("a band is one soft shape", p.parts("soft").length, 1);
    p.show({ id: "c", name: "Total", height: 240, x: { from: at(0), to: at(5) }, y: { unit: "kWh" }, marks: [{ kind: "range", name: "Usual", colour: "--e-solar", data: [...band.slice(0, 2), { at: at(2), low: null, high: 5 }, ...band.slice(3), { at: at(4), low: 3, high: 6 }] }] });
    checkIs("and two where one of its ends is missing", p.parts("soft").length, 2);
    const s = line(hourly([50, 60, 70, 80, 90, 80, 70, 60, 50, 40, 30, 20, 15]));
    p.show({ ...s, bands: [{ from: at(-3), to: at(2), word: "Cheap", colour: "--e-buy" }, { from: at(4), to: at(7), word: "Peak", colour: "--e-sell" }, { from: at(20), to: at(22), word: "Never" }],
        levels: [{ at: 15, word: "Reserve 15%" }], now: { at: at(5), v: 80, word: "Now 80%" }, points: [{ at: at(12), v: 15, word: "Low", colour: "--e-battery" }, { at: at(40), v: 15, word: "Off it" }, { at: at(3), v: null, word: "No figure" }] });
    checkIs("a band outside the axis is not drawn", p.parts("band").length, 2);
    const first = /M([\d.]+)/.exec(p.parts("band")[0].getAttribute("d"))[1], left = Math.min(...p.lines()[0].map(q => q[0]));
    check("and one that starts before it is cut there", near(Number(first), left), `${first} and ${left}`);
    const said = p.words().map(w => w.word);
    check("each has its word", ["Cheap", "Peak", "Reserve 15%", "Now 80%", "Low"].every(w => said.includes(w)), said.join(", "));
    check("a point with no figure, or off the axis, is left out with its word", !said.includes("Off it") && !said.includes("No figure"));
    checkEq("and says it once, however wide it is", ["Cheap", "Peak"].map(w => said.filter(x => x === w).length), [1, 1]);
    checkIs("no word lies over another", clash(p.words(), 900), null);
    p.doc.width = 200;
    p.show({ ...s, bands: [0, 1, 2, 3, 4, 5].map(i => ({ from: at(i * 2), to: at(i * 2 + 1), word: ["Cheap", "Peak"][i % 2] + " and a long word", colour: "--e-buy" })) });
    const key = p.plain(p.one("#box .d-ch-key"));
    check("a band whose word has no room has it in the key", /Peak and a long word/.test(key) || p.words().some(w => /Peak/.test(w.word)), key);
    p.show({ ...s, y: { from: 0, to: 40, unit: "%" }, points: [{ at: at(4), v: 130, word: "Over it" }] });
    const tops = p.lines().flat().map(q => q[1]), ring = Number(p.parts("ring")[0].getAttribute("cy"));
    check("a figure over the page's own top is not cut off, nor a point", Math.min(...tops) > ring && ring >= 0, `${Math.min(...tops)} ${ring}`);
    p.show({ ...s, bands: [{ from: undefined, to: at(2), word: "Cheap" }, { from: at(4), to: null, word: "Peak" }, { from: at(6), to: at(7), word: "Free" }] });
    checkEq("a band with only one end is not drawn from the edge", [p.parts("band").length, p.words().map(w => w.word).filter(w => /Cheap|Peak|Free/.test(w))], [1, ["Free"]]);
    const holds = more => { try { p.show({ ...s, ...more }); return [p.lines().length, p.parts("ring").length, p.parts("level").length, p.parts("band").length]; } catch (e) { return e.message; } }, low = { at: at(3), v: 80, word: "Low" };
    checkEq("null stands for what is not there, in each of the four lists", [holds({ points: [null, low] }), holds({ levels: [null, { at: null, word: "Reserve" }, { at: 15 }] }), holds({ bands: [null, { from: at(1), to: at(2) }] }), holds({ marks: [null, s.marks[0], undefined] })],
        [[1, 1, 0, 0], [1, 0, 1, 0], [1, 0, 0, 1], [1, 0, 0, 0]]);
    p.show({ ...line(hourly([1, 2, 3])), marks: [{ name: "No kind", data: hourly([1, 2, 3]) }], points: [{ at: at(1), v: 2 }], bands: [{ from: at(1), to: at(2) }] });
    checkEq("a mark of no kind is a line, and what has no colour has one that can be seen", [p.lines().length, ...["line", "ring", "band"].map(c => /--k:var\((--[\w-]+)\)/.exec(p.parts(c)[0].getAttribute("style"))[1])], [1, "--c-1", "--c-1", "--text-2"]);
});

await part("On an axis of days or of names", async () => {
    const p = await chartPage(), days = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"], s = { id: "c", name: "Cost", x: { days }, y: { unit: "kWh" }, marks: [{ kind: "bars", name: "Used", colour: "--e-home", data: [4, 2, 3, 1] }] };
    p.show({ ...s, points: [{ at: days[1], v: 2, word: "Least" }], now: { at: days[3], word: "Now" }, bands: [{ from: days[1], to: days[2], word: "Away" }] });
    const b = p.bars(), mid = k => (b[k].l + b[k].r) / 2, half = (mid(1) - mid(0)) / 2, x = (cls, k = 0) => Number(/^M?([\d.]+)/.exec(p.parts(cls)[k].getAttribute("d") || p.parts(cls)[k].getAttribute("cx"))[1]);
    check("a point and now stand in the middle of their day, as its bar does", near(x("ring"), mid(1)) && near(x("now"), mid(3)), `${x("ring")} ${mid(1)}, ${x("now")} ${mid(3)}`);
    const [, l, r] = /^M([\d.]+) [\d.]+H([\d.]+)/.exec(p.parts("band")[0].getAttribute("d")).map(Number);
    check("a band goes from the start of its first day to the end of its last", near(l, mid(1) - half) && near(r, mid(2) + half), `${l} to ${r}`);
    p.show({ ...s, x: { names: ["Mon", "Tue", "Wed", "Thu"] }, bands: [{ from: "Thu", to: "Thu", word: "Late" }], points: [{ at: "Sun", v: 1 }] });
    checkEq("one of a single name is that name, and a name that is not there has no point", [p.parts("band").length, p.parts("ring").length], [1, 0]);
});

await part("The axis takes in all that is drawn", async () => {
    const p = await chartPage(), free = (more, kind = "line") => ({ ...line(hourly([50, 60, 55])), y: { unit: "%" }, marks: [{ kind, name: "Level", data: hourly([50, 60, 55]) }], ...more });
    const ends = () => [p.up()[0], p.up().at(-1)], held = list => { const [foot, top] = ends().map(p.levelOf); return list.length > 0 && list.every(h => h >= top - 1 && h <= foot + 1); };
    p.show(free());
    checkEq("a line has the round figures about its own", ends(), ["50%", "60%"]);
    p.show(free({}, "area"));
    checkIs("an area stands on nought", ends()[0], "0%");
    p.show(free({ now: { at: at(2), v: 95 } }));
    check("what it is now", held(p.parts("now-dot").map(e => Number(e.getAttribute("cy")))), ends().join(" to "));
    p.show(free({ levels: [{ at: 15, word: "Reserve" }] }));
    check("a level", held(p.parts("level").map(e => Number(/ ([\d.]+)H/.exec(e.getAttribute("d"))[1]))), ends().join(" to "));
    p.show(free({ points: [{ at: at(1), v: 7 }] }));
    check("a point", held(p.parts("ring").map(e => Number(e.getAttribute("cy")))), ends().join(" to "));
    p.show(free({ marks: [{ kind: "range", name: "Usual", data: [0, 1, 2].map(h => ({ at: at(h), low: 12, high: 88 })) }] }));
    check("and both ends of a range", held(p.parts("soft")[0].getAttribute("d").match(/ -?[\d.]+/g).map(Number)), ends().join(" to "));
    p.show(free({ y: { unit: "%", ticks: [0, 25, 100] } }));
    checkEq("the marks a page asks for", p.up(), ["0%", "25%", "100%"]);
    const most = lows => Math.max(...lows.flatMap(low => Array.from({ length: 60 }, (_, i) => { p.show({ ...bars([low, 1 + i * .7]), height: 300 }); return p.up().length; })));
    checkEq("four lines across at the most, and five where it goes both ways", [most([1]), most([-1, -9, -30])], [4, 5]);
});

await part("A total, and a bar that still runs", async () => {
    const p = await chartPage(), key = () => p.plain(p.one("#box .d-ch-key")), run = [1, 2, 3].map(v => ({ at: at(v - 1), to: at(v), v, open: v === 3 })), of = (name, more) => ({ kind: "bars", name, colour: "--e-solar", data: run, ...more });
    p.show({ ...bars([]), x: { from: at(0), to: at(3) }, stack: true, marks: [of("Sun", { total: "6.00 kWh" }), of("Sold", { total: 0 }), of("Lost", { total: null }), of("House", { down: true })] });
    checkIs("a mark's total stands beside its name in the key, nought as well", key(), "Sun 6.00 kWh Sold 0 Lost House");
    checkEq("and in no other place", [await p.mouse(p.bars()[0].l + 2), (await p.rows())[0]], ["Midnight to 1am Sun 1.00 kWh Sold 1.00 kWh Lost 1.00 kWh House 1.00 kWh", ["Time", "Sun", "Sold", "Lost", "House"]]);
    checkEq("a bar that still runs says so far, and those before it do not", (await p.rows()).slice(2), [["1am to 2am", ...Array(4).fill("2.00 kWh")], ["2am to 3am", ...Array(4).fill("3.00 kWh so far")]]);
    checkEq("it is a shape of its own, paler than the rest of its colour", [p.parts("fill").map(e => [e.classList.contains("open"), e.getAttribute("d").split("z").length - 1]), p.bars().length], [Array(4).fill([[false, 2], [true, 1]]).flat(), 12]);
});

await part("No word over another or over an edge, at any width or size of text", async () => {
    const p = await chartPage(), days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 23 + i)).toISOString().slice(0, 10));
    const wavy = n => Array.from({ length: n }, (_, i) => Math.round(50 + 45 * Math.sin(i / 3)));
    const three = { ...line(Array.from({ length: 72 }, (_, i) => ({ at: at(i - 24), v: 50 + 45 * Math.sin(i / 5) })), {}, { from: at(-24), to: at(48), hours: [2, 5, 12, 16, 19] }), now: { at: NOW, v: 60, word: "Now 60%" },
        bands: [-1, 0, 1].flatMap(d => [{ from: at(d * 24 + 2), to: at(d * 24 + 5), word: "Cheap" }, { from: at(d * 24 + 16), to: at(d * 24 + 19), word: "Peak" }]), levels: [{ at: 15, word: "Reserve 15%" }], points: [{ at: at(29), v: 95, word: "Full" }, { at: at(47), v: 5, word: "21%" }] };
    const kinds = { three, day: bars(wavy(24)), part: { ...bars(wavy(24)), x: { day: [5, 22] } }, week: { ...three, x: { from: at(-168), to: at(0) }, bands: [], points: [], marks: [{ kind: "line", data: wavy(100) }] },
        thirty: { id: "c", name: "Thirty", x: { days }, y: { unit: "\u00a3" }, marks: [{ kind: "bars", data: wavy(30).map(v => v - 50) }] }, year: { id: "c", name: "Year", x: { days: Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)) }, marks: [{ kind: "bars", data: wavy(365) }] },
        hour: { ...line(wavy(60), {}, { from: NOW - HOUR, to: NOW }) }, week7: { id: "c", name: "Week", x: { names: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] }, marks: [{ kind: "bars", data: wavy(7) }] } };
    const cross = w => p.parts("grid").map(e => /^M([\d.]+) 0V/.exec(e.getAttribute("d"))).filter(Boolean).some(m => Number(m[1]) > w.l && Number(m[1]) < w.r);
    let bad = [], empty = [], lastOne = [], crossed = [], unsaid = [];
    for (const [name, spec] of Object.entries(kinds)) for (const px of [12, 18, 24]) for (let w = 240; w < 1900; w += w < 700 ? 23 : 190) {
        p.px = px; p.doc.width = w;
        p.show({ ...spec, id: name });
        const box = p.one("#box .d-ch-svg"), why = clash(p.words(), w);
        if (why) bad.push(`${name} at ${w}, ${px} px: ${why}`);
        if (!p.along().length) empty.push(`${name} at ${w}, ${px} px`);
        if (name === "thirty" && p.along().at(-1) !== "22 Dec") lastOne.push(`${w}, ${px} px: ${p.along().at(-1)}`);
        if (name === "three") ["Cheap", "Peak", "Reserve 15%"].filter(word => !p.words().some(x => x.word === word) && !p.plain(p.one("#box .d-ch-key")).includes(word)).forEach(word => unsaid.push(`${word} at ${w}, ${px} px`));
        if (name === "three") p.words().filter(x => /^(Cheap|Peak|Today|Tomorrow)$/.test(x.word) && cross(x)).forEach(x => crossed.push(`${x.word} at ${w}, ${px} px`));
        if (Number(box.getAttribute("height")) < 100) bad.push(`${name} at ${w} is ${box.getAttribute("height")} high`);
    }
    check("in 8 charts at 28 widths and 3 sizes of text", !bad.length, `${bad.length}: ${bad.slice(0, 3).join("; ")}`);
    check("and every one has words along the bottom", !empty.length, empty.slice(0, 4).join("; "));
    check("the last day always has its own", !lastOne.length, lastOne.slice(0, 4).join("; "));
    check("what a band or a level is stands in the picture, or in the key", !unsaid.length, `${unsaid.length}: ${unsaid.slice(0, 4).join("; ")}`);
    check("and no word above the chart has the line of a new day through it", !crossed.length, `${crossed.length}: ${crossed.slice(0, 4).join("; ")}`);
    // two days on a narrow phone with twice the text: a point's word finds its places taken, one after another
    const two = { ...line([]), x: { from: at(0), to: at(48) }, height: 284, now: { at: at(14.6), v: 79, word: "Now 79%" }, points: [{ at: at(29), v: 100, word: "Full" }],
        marks: [[[0, 79], [14.6, 79]], [[14.6, 79], [19, 25], [26, 28], [29, 100], [40, 81], [43, 30], [48, 33]]].map((data, i) => ({ dash: i > 0, name: "Level " + i, data: data.map(([h, v]) => ({ at: at(h), v })) })) }, beside = [];
    let drawn = 0;
    p.px = 24;
    for (let w = 220; w < 420; w += 4) {
        p.doc.width = w; p.show(two);
        const x = Number(p.parts("now-dot")[0].getAttribute("cx")), word = p.words().find(a => a.word === "Full");
        drawn += word ? 1 : 0;
        if (word && word.l < x + 9 && word.r > x - 9) beside.push(w);
    }
    check("a point's word does not stand by the dot of now, where it would pass for its own", drawn > 5 && !beside.length, `${drawn} drawn; ${beside.join(" ")}`);
    // the lowest of a plan, a little above what is kept back: the dotted line does not go through its words
    // Energy's own, on a made-up day: "17% at 2am" stood over the 33% that the charge comes to, and read as its name.
    const plan = [[14.5, 97], [15, 100], [16, 100], [18, 40], [20, 32], [22, 24], [24, 20], [26, 17], [26.5, 30], [27, 33], [29, 33], [32, 29], [33, 31], [35, 45], [38, 76]].map(([h, v]) => ({ at: at(h), v }));
    for (const [width, height] of [[652, 180], [340, 180], [900, 240], [1100, 180]]) {
        const p = await chartPage({ width }), s = { ...line([]), height, x: { from: at(0), to: at(38), hours: "bands" }, y: { unit: "%", from: 0, to: 100 }, levels: [{ at: 10, word: "Kept back 10%", key: true }], points: [{ at: at(26), v: 17, word: "17% at 2am" }],
            marks: [{ kind: "line", name: "The plan", dash: true, data: plan }] };
        p.show(s);
        const w = p.words().find(x => x.word === "17% at 2am"), y0 = p.levelOf("0%"), dot = y0 - (y0 - p.levelOf("100%")) * .17, at2 = Number(p.parts("ring")[0].getAttribute("cx")), off = w && Math.abs(w.y - 12 * .355 - dot);
        check(`the lowest point's name stands beside its own dot, ${width} wide and ${height} high`, !!w && off < 9 && Math.min(Math.abs(w.l - at2), Math.abs(w.r - at2)) < 14 && !clash(p.words(), width), w ? [off, w.l - at2].map(Math.round).join() : "left out");
    }
    const low = { ...line([]), x: { from: at(0), to: at(36) }, levels: [{ at: 15, word: "Kept back 15%" }], points: [{ at: at(26), v: 20, word: "20% at 2am" }],
        marks: [{ dash: true, name: "The plan", data: [[12, 82], [16, 76], [18.5, 43], [26, 20], [29, 56], [36, 73]].map(([h, v]) => ({ at: at(h), v })) }] }, through = [];
    p.px = 12;
    for (const height of [200, 260]) for (let w = 270; w < 1200; w += 10) {
        p.doc.width = w; p.show({ ...low, height });
        const y = Number(/ ([\d.]+)H/.exec(p.parts("level")[0].getAttribute("d"))[1]), word = p.words().find(a => a.word === "20% at 2am");
        if (!word || (word.t < y - 1 && word.b > y + 1)) through.push(`${w} x ${height}`);
    }
    check("nor on the line of a level, on a phone or a Mac", !through.length, through.slice(0, 6).join(", "));
    p.px = 12; p.doc.width = 960; p.show({ ...bars(wavy(24)), id: "day" });
    checkEq("hours are said as people say them", p.along(), ["midnight", "2am", "4am", "6am", "8am", "10am", "noon", "2pm", "4pm", "6pm", "8pm", "10pm", "midnight"]);
    p.show({ ...three, id: "three" });
    checkEq("a page's own hours come first, and midnight has the day's name", [p.along().slice(0, 5), ["Yesterday", "Today", "Tomorrow"].every(d => p.words().some(w => w.word === d))], [["2am", "5am", "noon", "4pm", "7pm"], true]);
    const by = (hours, more = {}) => { p.show({ ...bars(wavy(24)), ...more, x: { from: at(0), to: at(24), hours }, id: "hours" }); return p.along().filter(w => !/day/.test(w)); };
    const band = (a, b) => ({ from: at(a), to: at(b), word: "Cheap" });
    checkEq("a page may ask for every third hour", by(3), ["midnight", "3am", "6am", "9am", "noon", "3pm", "6pm", "9pm", "midnight"]);
    checkEq("or for the hours at which its bands begin and end, whatever the tariff", [by("bands", { bands: [band(2, 5), band(16, 19)] }), by("bands", { bands: [band(-.5, 5.5), band(23.5, 29.5)] })], [["2am", "5am", "4pm", "7pm"], ["5:30am", "11:30pm"]]);
    p.doc.width = 250;
    checkEq("with no room for both ends, where they begin; and a single band has no other hours", [by("bands", { bands: [band(2, 5), band(16, 19)] }), by("bands", { bands: [band(2, 3)] })], [["2am", "4pm"], ["2am"]]);
    p.doc.width = 960;
    checkEq("without bands the chart chooses for itself", by("bands").length > 7, true);
    p.show({ ...three, id: "three" });
    const full = p.words().find(w => w.word === "Full"), ring = p.parts("ring").map(e => ["cx", "cy"].map(a => Number(e.getAttribute(a)))).sort((a, b) => a[1] - b[1])[0], many = w => p.words().filter(x => x.word === w).length;
    checkEq("where there is room every band has its word, and a point has its own beside it", [many("Cheap"), many("Peak"), full.l - ring[0] > 5 && full.l - ring[0] < 12 && Math.abs((full.t + full.b) / 2 - ring[1]) < 12], [3, 3, true]);
});

await part("What a page may ask of a line and a level", async () => {
    const p = await chartPage(), spec = more => ({ ...line([20, 60, 40, 80]), levels: [{ at: 15, word: "Kept back 15%", ...more }] });
    p.show(spec());
    const there = p.words().some(w => w.word === "Kept back 15%");
    p.show(spec({ key: true }));
    checkEq("the word of a level goes to the key where the picture is too low for it", [there, p.words().some(w => w.word === "Kept back 15%"), /Kept back 15%/.test(p.plain(p.one("#box .d-ch-key")))], [true, false, true]);
    p.show({ ...line([1, 2, 3]), marks: [{ kind: "line", name: "Usual", data: [1, 2, 3] }, { kind: "line", name: "Everyday", quiet: true, data: [2, 2, 2] }] });
    checkEq("a quiet line is a thin one", p.parts("line").map(e => e.getAttribute("class")), ["line", "line thin"]);
    const css = read("dashboards-blocks.css");
    check("every word has an edge of the card's colour, so that no line or band runs through it", /svg\.d-chart text\{[^}]*paint-order:stroke;stroke:var\(--card\);stroke-width:3px/.test(css) && /\.d-ch svg\.d-chart text\{fill:CanvasText;stroke:Canvas\}/.test(css));
    check("and the thin line is thin", /\.d-ch \.thin\{stroke-width:1\.5\}/.test(css) && css.indexOf(".d-ch .thin{") > css.indexOf(".d-ch .line{"));
});

await part("Figures as the pages write them", async () => {
    const p = await chartPage(), { say, ladder } = p.win.DashChart.parts, pound = { unit: "\u00a3" };
    checkEq("money", [.42, .994, 0, 1, 4.468, -1.64, 123.4, -1234.5, .996].map(v => say(pound, v)), ["42p", "99p", "0p", "\u00a31.00", "\u00a34.47", "\u2212\u00a31.64", "\u00a3123", "\u2212\u00a31,235", "\u00a31.00"]);
    checkEq("an axis that is all pence begins at 0p (eyes 30)", [0, .2, .4].map(v => say({ ...pound, pence: true }, v, 1)), ["0p", "20p", "40p"]);
    checkEq("money on an axis", [0, .5, 1, 2.5, -5, 102.5, 1500].map(v => say(pound, v, 1)), ["\u00a30", "50p", "\u00a31", "\u00a32.50", "\u2212\u00a35", "\u00a3102.50", "\u00a31,500"]);
    checkEq("other units", [say({ unit: "%", dp: 0 }, 62.4), say({ unit: "kWh", dp: 2 }, 1.239), say({ unit: "kWh", dp: 2 }, 0), say({ unit: "p", dp: 2 }, 26.4), say({ unit: "\u00b0", dp: 1 }, -3.25), say({ unit: "W", dp: 0 }, 12345), say({ dp: 1 }, 7)],
        ["62%", "1.24 kWh", "0 kWh", "26.4p", "\u22123.3\u00b0", "12,345 W", "7.0"]);
    check("a figure that rounds to nought has no minus", say({ unit: "kWh", dp: 1 }, -.01) === "0.0 kWh");
    checkEq("an axis goes up in round steps", [ladder(0, 1.47, 4), ladder(0, 29, 5), ladder(420, 840, 5), ladder(-1.9, 1.3, 5)], [[0, .5, 1, 1.5], [0, 10, 20, 30], [400, 500, 600, 700, 800, 900], [-2, -1, 0, 1, 2]]);
    checkEq("from below nought to above it too, however few there is room for", ladder(-.1, .1, 1), [-.1, 0, .1]);
    checkEq("whole ones where the figures are whole", ladder(0, 3, 6, true), [0, 1, 2, 3]);
    checkEq("6 and 8 have a scale of their own, not one of 10, both ways and one", [ladder(-6, 5.4, 4), ladder(-7.6, 7, 4), ladder(0, 8, 3), ladder(0, 7.9, 3)], [[-6, -3, 0, 3, 6], [-8, -4, 0, 4, 8], [0, 4, 8], [0, 4, 8]]);
    checkEq("and a part of a hundred goes by halves, as before", ladder(0, 100, 3), [0, 50, 100]);
    p.show(bars([1, 2, 3]));
    checkEq("the unit is said once, at the top", p.up(), ["0", "0.5", "1", "1.5", "2", "2.5", "3 kWh"].filter(w => p.up().includes(w)));
    check("and by the top one alone", p.up().filter(w => /kWh/.test(w)).length === 1 && /kWh/.test(p.up().at(-1)), p.up().join(" "));
    p.show(line(hourly([10, 20])));
    check("a % stands against each", p.up().every(w => /%$/.test(w)), p.up().join(" "));
    p.show({ ...bars([1, 2]), y: { say: v => `${v} rooms` } });
    check("a page may have words of its own", /Made 2 rooms/.test(p.said()), p.said());
});

await part("Only what changed is drawn again", async () => {
    const p = await chartPage(), spec = v => ({ ...line(hourly([50, 60, 70, v])), now: { at: at(3), word: "Now" }, bands: [{ from: at(1), to: at(2), word: "Cheap" }] });
    p.show(spec(80));
    const groups = () => p.svg().children.map(g => g.children[0]), first = groups(), drawn = p.svg();
    p.show(spec(80));
    check("the same figures draw nothing", groups().every((g, i) => g === first[i]) && p.svg() === drawn);
    p.show(spec(81));
    checkEq("a new figure draws its own line and no other part", groups().map((g, i) => g === first[i]), [true, true, false, true, true]);
    check("the box holds one chart, however often it is shown", p.box.children.length === 1 && p.all("#box .d-ch").length === 1);
    p.show(line(hourly([10, 20, 30])), p.one("#box2"));
    check("a chart asked for in a second place is a second chart", p.all(".d-ch").length === 2);
});

await part("Colours, names and what is shut away", async () => {
    const p = await chartPage();
    p.show({ ...line(hourly([1, 2, 3])), name: 'A "name" & <b>more</b>', says: "<i>Sentence</i>", marks: [{ kind: "line", name: "<img src=x>", colour: "red;background:url(x)", data: hourly([1, 2, 3]) }] });
    const html = p.box.outerHTML;
    check("a colour that is no name of the theme's never reaches the page", !/url\(x\)|red;/.test(html) && /--k:var\(--c-1\)/.test(html));
    p.show({ id: "c", name: "Level", x: { from: at(0), to: at(6) }, y: { unit: "%" }, marks: [{ data: hourly([50, 60, 70]) }] });
    checkEq("one mark needs no name: it is read by the chart's, and has no key", [p.said(), await p.mouse(0), (await p.rows())[0], p.plain(p.one("#box .d-ch-key"))], ["2am: Level 70%", "Midnight Level 50%", ["Time", "Level"], ""]);
    p.show({ id: "c", name: "Level", x: { from: at(0), to: at(6) }, y: { unit: "%" }, marks: [{ data: hourly([50, 60, 70]) }, { name: "Loft", data: hourly([40, 45, 55]) }, { data: hourly([20, 30, 35]) }] });
    checkEq("a figure is never kept back for want of one", [p.said(), (await p.rows())[1], p.plain(p.one("#box .d-ch-key"))], ["Midnight: Level 50%, Loft 40%, Level 20%", ["Midnight", "50%", "40%", "20%"], "Loft"]);
    p.show({ ...line(hourly([1, 2, 3])), name: 'A "name" & <b>more</b>', says: "<i>Sentence</i>", marks: [{ kind: "line", name: "<img src=x>", colour: "red;background:url(x)", data: hourly([1, 2, 3]) }] });
    check("nor does a page's word as markup", !p.all("#box img").length && !p.all("#box .d-ch-says i").length && p.plain(p.one("#box .d-ch-says")).includes("Sentence"));
    p.doc.width = 0;
    p.show(line(hourly([1, 2, 3, 4, 5])));
    checkEq("a chart in a part that is shut is left until it has a width", p.lines().map(l => l.length), [3]);
    p.win.DashChart.show(null, line(hourly([1, 2])));
    check("and a box that is not there is no error", true);
    p.doc.width = 300;
    p.show({ ...line(hourly([20, 40, 30])), id: "small", small: true, height: 40 });
    checkEq("a small line has no words, and its name says it all", [p.words().length, p.plot().getAttribute("role"), p.plot().getAttribute("aria-label"), p.one("#box .d-ch-top").hidden, p.one("#box .d-ch-fold").hidden], [0, "img", "Level. It fell.", true, true]);
    checkIs("it ends in a dot, where it is now", p.svg().children.flatMap(g => g.children).filter(e => e.localName === "circle").length, 1);
});

await part("The box and the reader's text change size", async () => {
    const p = await chartPage(), seen = [];
    p.win.ResizeObserver = class { constructor(f) { this.f = f; seen.push(this); } observe(el) { (this.on ||= []).push(el); } };
    p.show(line(hourly([50, 60, 70])));
    const wide = p.svg().getAttribute("viewBox");
    p.doc.width = 420; seen[0].f(); await p.pass(20);
    checkEq("it is drawn again in the new width's pixels", [wide, p.svg().getAttribute("viewBox")], ["0 0 900 240", "0 0 420 240"]);
    checkEq("and says for the paper how high it was drawn", p.svg().getAttribute("style"), "--drawn:240px");
    p.px = 24; seen[0].f(); await p.pass(20);
    check("and when the text grows, with room for its rows of words", Number(p.svg().getAttribute("height")) > 250 && !clash(p.words(), 420), p.svg().getAttribute("height"));
    checkIs("both are watched", seen[0].on.length, 2);
    p.doc.width = 0; seen[0].f(); await p.pass(20);
    p.show(line(hourly([50, 60, 70, 80, 90])));
    p.doc.width = 420; seen[0].f(); await p.pass(20);
    checkEq("figures that came while it was shut away stand there when it is opened, though it is as wide as before", p.lines().map(l => l.length), [5]);
});

await part("The script itself", async () => {
    const js = read("dashboards-charts.js"), code = js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, ""), css = read("dashboards-blocks.css").split("charts drawn by dashboards-charts.js")[1] || "";
    check("is small enough to go with every page", Buffer.byteLength(js) < 40500, `${Buffer.byteLength(js)} bytes`);
    check("has no look-behind, which Safari 16 cannot read", !/\(\?<[=!]/.test(code));
    check("asks nothing of the network and has no canvas", !/fetch\(|XMLHttpRequest|import\(|getContext|https?:\/\/(?!www\.w3\.org)/.test(code));
    check("has no colour of its own", !/#[0-9a-f]{3,8}\b|rgba?\(|hsl/i.test(code));
    const used = new Set([...code.matchAll(/d-ch(?:-[a-z]+)?/g)].map(m => m[0]));
    check("and the sheet has its block, with the shapes it draws", css.length > 500 && ["line", "dash", "ring", "soft", "band", "lost", "grid", "base", "level", "now", "now-dot", "read", "read-col", "read-dot", "fill"].every(c => new RegExp(`\\.${c}\\b`).test(css)), [...used].join(" "));
    const rule = sel => (css.split("\n").find(l => l.startsWith(sel + "{")) || "");
    check("the table breaks no word and no figure in two, as the pages' own rule would: it scrolls in its box", /overflow:auto/.test(rule(".d-ch-rows")) && /overflow-wrap:normal/.test(rule(".d-ch-rows")), rule(".d-ch-rows"));
    check("its head hides the rows that go under it, in Glass too, where a card is see-through and the page is not", /position:sticky/.test(rule(".d-ch-rows thead th")) && /background:linear-gradient\(var\(--card\),var\(--card\)\),var\(--page\)/.test(rule(".d-ch-rows thead th")), rule(".d-ch-rows thead th"));
    const card = css.split("\n").find(l => l.startsWith(":is(.d-pad>")) || "";
    check("open or closed the fold has the room under its last line that a finger needs, and with nothing after it in its card that room is not added to the card's own foot",
        /--room:max\(0px,\(44px - 1\.467em\)\/2\)/.test(rule(".d-ch-fold")) && /padding-bottom:var\(--room\)/.test(rule(".d-ch-fold[open]")) && /padding-bottom:0/.test(rule(".d-ch-rows tbody tr:last-child>*")) && /margin-bottom:calc\(-1\*var\(--room\)\)/.test(card), card);
    check("what is empty, hidden or for a screen reader alone does not count as coming after it", /^:is\(\.d-pad>\.d-ch,\.d-pad>:nth-last-child\(1 of :not\(:empty,\.sr-only,\[hidden\]\)\)>\.d-ch\) \.d-ch-fold\{/.test(card), card);
    check("and a bar that still runs is paler", /opacity:\.[3-6]/.test(rule(".d-ch .open")), rule(".d-ch .open"));
    check("one finger can still scroll the page over it", /\.d-ch-plot\{[^}]*touch-action:pan-y/.test(css));
    check("on paper it is no taller than it was drawn: stretched to the sheet's width it was twice as high while the sheets were counted, and the last came out empty (eyes 12)",
        /\.d-ch-svg\{height:auto;max-height:var\(--drawn\)\}/.test(css.split("@media print")[1] || ""), css.split("@media print")[1]);
    check("it is right in forced colours and in print", /forced-colors:active/.test(css) && /@media print/.test(css));
});

await part("On paper", async () => {
    // A phone's page: 390 wide, the box 350 in it.
    const p = await chartPage({ width: 350 }), El = p.doc.body.constructor;
    const size = Object.getOwnPropertyDescriptor(El.prototype, "clientWidth");
    Object.defineProperty(El.prototype, "clientWidth", { configurable: true, get() { return this === p.doc.body ? 390 : this.doc.width; } });
    const tell = type => (p.win.listeners[type] || []).forEach(f => f({ type })), wide = () => Number(p.svg().getAttribute("viewBox").split(" ")[2]);
    p.show(line(hourly([50, 60, 70, 80])));
    const was = [wide(), p.words().length];
    tell("beforeprint");
    checkEq("from a phone it is drawn as wide as the sheet has room, not as the phone had", [was[0], wide()], [350, 350 + 718 - 390]);
    check("with no word over another", clash(p.words(), wide()) === null, clash(p.words(), wide()));
    tell("afterprint");
    checkEq("and as it was when that is done", [wide(), p.words().length], was);
    p.show({ ...line(hourly([50, 60, 70, 80])), paper: .5 });
    tell("beforeprint");
    checkEq("a page may say that it has half the sheet", wide(), (350 + 718 - 390) / 2);
    tell("afterprint");
    p.doc.width = 1000; Object.defineProperty(El.prototype, "clientWidth", { configurable: true, get() { return this === p.doc.body ? 1100 : 1000; } });
    p.show(line(hourly([50, 60, 70, 80])));
    tell("beforeprint");
    checkEq("a wide one is only made smaller, by the sheet", wide(), 1000);
    Object.defineProperty(El.prototype, "clientWidth", size);
});

done();
