// Filename:    test_charts_reading.mjs
// Description: Reading a value from a chart (dashboards-charts.js): with a
//              mouse, with one finger that may also be on its way to scroll the
//              page, and with the arrow keys. The read-out names the time and
//              every value with its unit, and it stands where it stood when the
//              figures come again. Nothing is drawn under a finger. A page that
//              makes its card anew has its chart back as it was. What a screen
//              reader is told, and the same figures as a table.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_charts_reading.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { chartPage, part, HOUR } from "./lib/charts.mjs";

const NOW = Date.UTC(2026, 11, 22, 14, 38), T0 = Date.UTC(2026, 11, 22), at = h => T0 + h * HOUR;
const level = (list, more = {}) => ({ id: "c", name: "Battery level", says: "It fell all day.", height: 240, x: { from: at(0), to: at(12) }, y: { from: 0, to: 100, unit: "%" },
    marks: [{ kind: "line", name: "Battery", colour: "--e-battery", data: list.map((v, i) => ({ at: at(i), v })) }], ...more });
const FALL = [90, 85, 80, 75, 70, 65, 60, 55, 50];
const day = (made, more = {}) => ({ id: "c", name: "Sun", says: "Sunny.", height: 240, x: { day: true }, y: { unit: "kWh" }, now: { at: 14 * 60 + 38, word: "Now" },
    marks: [{ kind: "bars", name: "Made", colour: "--e-solar", data: made }, { kind: "line", dash: true, name: "Forecast", colour: "--text", data: Array(24).fill(1.5) }], ...more });
const hours = list => [...list, ...Array(24 - list.length).fill(null)];      // the rest of the day is still to come
// where along the plot a figure of the line stands
const xOf = (p, i) => p.lines()[0][i][0];

await part("With the arrow keys", async () => {
    const p = await chartPage();
    p.show(level(FALL));
    checkEq("before anything is read it says the last figure", [p.said(), p.reading()], ["8am: Battery 50%", null]);
    p.plot().focus(); p.doc.fire(p.plot(), "focus", { bubbles: false }); await p.pass(0);
    checkIs("coming to it by keyboard reads that one", p.reading(), "8am Battery 50%");
    const said = [];
    for (const k of ["ArrowLeft", "ArrowLeft", "ArrowRight", "Home", "ArrowLeft", "End", "ArrowRight", "PageDown"]) { const e = await p.key(p.plot(), k); said.push(p.said()); if (!e.defaultPrevented) said.push("the page moved too"); }
    checkEq("left and right go one at a time, and stop at the ends", said, ["7am: Battery 55%", "6am: Battery 60%", "7am: Battery 55%", "Midnight: Battery 90%", "Midnight: Battery 90%", "8am: Battery 50%", "8am: Battery 50%", "6am: Battery 60%"]);
    checkEq("a slider with its place among them", ["role", "tabindex", "aria-label", "aria-valuemin", "aria-valuenow", "aria-valuemax"].map(a => p.plot().getAttribute(a)), ["slider", "0", "Battery level", "1", "7", "9"]);
    checkIs("described by the page's sentence", p.plain(p.one("#" + p.plot().getAttribute("aria-describedby"))), "It fell all day.");
    const up = await p.key(p.plot(), "ArrowUp"), back = p.doc.fire(p.plot(), "keydown", { key: "ArrowLeft", metaKey: true });
    checkEq("up, down and the browser's own keys are left to the page", [up.defaultPrevented, back.defaultPrevented, p.said()], [false, false, "6am: Battery 60%"]);
    await p.key(p.plot(), "Escape");
    checkEq("Escape puts it away", [p.reading(), p.said()], [null, "8am: Battery 50%"]);
    await p.key(p.plot(), "ArrowRight");
    checkIs("and an arrow brings it back at the last figure", p.reading(), "8am Battery 50%");
    p.plot().blur(); p.doc.fire(p.plot(), "blur", { bubbles: false }); await p.pass(1);
    checkIs("leaving it puts it away", p.reading(), null);
});

await part("With a mouse", async () => {
    const p = await chartPage();
    p.show(level(FALL));
    checkIs("the nearest figure is read", await p.mouse(xOf(p, 3) + 9), "3am Battery 75%");
    checkIs("and the next as it moves on", await p.mouse(xOf(p, 4) - 9), "4am Battery 70%");
    const dot = p.parts("read-dot")[0], line = p.parts("read")[0];
    check("its dot stands on the figure and the line stands at its time", Math.abs(dot.getAttribute("cx") - xOf(p, 4)) < 1 && Math.abs(/M([\d.]+)/.exec(line.getAttribute("d"))[1] - xOf(p, 4)) < 1.2);
    check("the read-out is over the chart, never on it", !p.one("#box .d-ch-out").parentNode.contains(p.plot()) && !p.plot().contains(p.one("#box .d-ch-out")));
    await p.mouse(0, "pointerleave");
    checkEq("the mouse gone, so is the reading and all it drew", [p.reading(), p.parts("read").length, p.parts("read-dot").length], [null, 0, 0]);
    p.show(day(hours([null, null, 1, 2, 3, 4, 5, 6, 7, null, 1.25, 1, 1, 1])));
    const mid = h => 0.5 * (p.bars()[0].l + p.bars()[0].r) + (h - 2) * (p.bars()[1].l - p.bars()[0].l);
    checkIs("a bar is read with its stretch, and with the line's figure there", await p.mouse(mid(10)), "10am to 11am Made 1.25 kWh Forecast 1.50 kWh");
    checkIs("the bar's own column is lit", p.parts("read-col").length, 1);
    checkIs("a missing one says so, and is not nought", await p.mouse(mid(9)), "9am to 10am Made no reading Forecast 1.50 kWh");
    checkIs("one still to come has only its forecast", await p.mouse(mid(16)), "4pm to 5pm Forecast 1.50 kWh");
    const slot = (from, to, v = 1) => ({ at: at(from), to: at(to), v }), kWh = marks => ({ id: "w", name: "Bought", x: { from: at(0), to: at(12) }, y: { unit: "kWh" }, marks: marks.map(([name, data]) => ({ kind: "bars", name, data })) }), foot = h => { const [l, , r] = p.parts("base").map(e => e.getAttribute("d").match(/[\d.]+/g).map(Number)).find(d => d.length === 3); return l + (r - l) * h / 12; };
    p.show(kWh([["Bought", [slot(1, 1.5), slot(1.5, 2), slot(2, 7, 6), slot(7, 7.5)]]]));
    checkEq("a wide bar is read all over, and not the narrow one beside it", [await p.mouse(foot(2.2)), await p.mouse(foot(6.8)), await p.mouse(foot(1.9))], ["2am to 7am Bought 6.00 kWh", "2am to 7am Bought 6.00 kWh", "1:30am to 2am Bought 1.00 kWh"]);
    p.show(kWh([["Hour", [0, 1, 2, 3, 4].map(h => slot(h, h + 1, 2))], ["Half", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => slot(i / 2, (i + 1) / 2))]]));
    checkEq("where bars of two widths stand over one another both can be read", [await p.mouse(foot(3.1)), await p.mouse(foot(3.5)), await p.mouse(foot(3.9))], ["3am to 3:30am Half 1.00 kWh", "3am to 4am Hour 2.00 kWh", "3:30am to 4am Half 1.00 kWh"]);
    p.show(level([90, 85, null, null, 70, 65]));
    checkIs("a place with nothing at all says that", await p.mouse((xOf(p, 1) + p.lines()[1][0][0]) / 2 - 20), "1am to 4am Nothing recorded");
    p.show({ id: "c", name: "Usual", x: { from: at(0), to: at(4) }, y: { unit: "kWh" }, marks: [{ kind: "range", name: "Usual", colour: "--e-solar", data: [0, 1, 2, 3].map(h => ({ at: at(h), low: h, high: h + 1.5 })) }] });
    await p.mouse(500);
    checkIs("a band is read as its two ends, with one unit", p.reading(), "2am Usual 2.00 to 3.50 kWh");
    p.show({ id: "c", name: "Usual", x: { from: at(0), to: at(4) }, y: { unit: "kWh" }, marks: [{ kind: "range", name: "Usual", colour: "--e-solar", data: [0, 1, 2, 3].map(h => ({ at: at(h), low: h, high: h })) }] });
    checkIs("and as one figure where the two are the same", p.reading(), "2am Usual 2.00 kWh");
});

await part("With one finger", async () => {
    const p = await chartPage(), touch = (type, x) => { const e = p.doc.fire(p.plot(), type, { pointerType: "touch", clientX: x, clientY: 10 }); return e; };
    p.show(level(FALL));
    const first = touch("pointerdown", xOf(p, 3));
    await p.pass(60);
    checkIs("a finger just put down reads nothing yet", p.reading(), null);
    touch("pointercancel", xOf(p, 3)); await p.pass(400);
    checkIs("and one that was on its way to scroll the page never does", p.reading(), null);
    check("nor is the page told not to scroll", !first.defaultPrevented);
    touch("pointerdown", xOf(p, 3)); await p.pass(130);
    checkIs("a finger that stays reads what is under it", p.reading(), "3am Battery 75%");
    const move = touch("pointermove", xOf(p, 5)); await p.pass(0);
    checkEq("and what it moves over", [p.reading(), move.defaultPrevented], ["5am Battery 65%", false]);
    touch("pointerup", xOf(p, 5)); touch("pointerleave", xOf(p, 5)); await p.pass(1000);
    checkIs("the reading stays when it is lifted", p.reading(), "5am Battery 65%");
    touch("pointerdown", xOf(p, 2)); touch("pointerup", xOf(p, 2)); await p.pass(0);
    checkIs("a quick tap reads too", p.reading(), "2am Battery 80%");
    p.doc.fire(p.one("#other"), "pointerdown", { pointerType: "touch" }); await p.pass(0);
    checkIs("and a touch anywhere else puts it away", p.reading(), null);
    touch("pointerdown", xOf(p, 2)); await p.pass(130); touch("pointercancel", xOf(p, 2)); await p.pass(0);
    checkIs("so does a scroll that begins after the reading", p.reading(), null);
});

await part("The room of the read-out is kept", async () => {
    const p = await chartPage(), room = () => p.plain(p.one("#box .d-ch-ghost"));
    p.show({ id: "c", name: "Two", x: { from: at(-14), to: at(2) }, y: { unit: "ppm", dp: 0 }, marks: [{ kind: "line", name: "Hall", data: [{ at: at(-14), v: 9 }, { at: at(-13) + 10 * 60000, v: 1250 }, { at: at(1), v: 80 }] }] });
    check("for the longest time and the widest value, before anything is read", p.reading() === null && /^Yesterday, 11:10am Hall 1,250 ppm/.test(room()), room());
    await p.mouse(xOf(p, 2));
    checkEq("and not only for the one that is read", [p.reading(), /1,250 ppm/.test(p.one("#box .d-ch-out").innerHTML), /^Yesterday, 11:10am Hall 1,250 ppm/.test(room())], ["Today, 1am Hall 80 ppm", true, true]);
});

await part("Two charts on a page", async () => {
    const p = await chartPage(), other = { ...level([1, 2, 3, 4]), id: "d", name: "Other" };
    p.show(level(FALL)); p.show(other, p.one("#box2"));
    const plot = p.all(".d-ch-plot")[1], on = () => p.all(".d-ch-top").map(e => e.classList.contains("on"));
    await p.mouse(xOf(p, 3));
    checkEq("one is read", on(), [true, false]);
    await p.key(plot, "ArrowLeft");
    checkEq("and then the other: never two at a time", [on(), p.reading(), plot.getAttribute("aria-valuetext")], [[false, true], null, "3am: Battery 4%"]);
    p.show(level(FALL));
    checkEq("and new figures for the one leave the other as it is", on(), [false, true]);
});

await part("When the figures come again", async () => {
    const p = await chartPage();
    p.show(level(FALL));
    await p.mouse(xOf(p, 3));
    const place = p.one("#box .d-ch-out").style.transform, x = xOf(p, 3);
    p.show(level([90, 85, 80, 74, 70, 65, 60, 55, 50, 45]));
    checkEq("the reading stands at its time, with the new figure there", [p.reading(), p.one("#box .d-ch-out").style.transform], ["3am Battery 74%", place]);
    p.show(level([91, 86, 81, 74, 70, 65, 60, 55, 50, 45], { x: { from: at(1), to: at(13) } }));
    checkIs("also when the chart has moved on along its time", p.reading(), "3am Battery 74%");
    check("with its line at that time and not where the mouse is", Math.abs(/M([\d.]+)/.exec(p.parts("read")[0].getAttribute("d"))[1] - x) > 20);
    p.show(level(FALL, { x: { from: at(4), to: at(12) } }));
    checkIs("a time that has gone off the chart is no longer read", p.reading(), null);
    p.show(level(FALL)); await p.key(p.plot(), "Home"); p.show(level(Array(9).fill(null)));
    check("nor is one of a chart that has nothing any more", p.none() !== null);
    p.show(level(FALL));
    checkIs("and it does not come back with the figures", p.reading(), null);
});

await part("Nothing is drawn under a finger", async () => {
    const p = await chartPage(), touch = (type, x) => p.doc.fire(p.plot(), type, { pointerType: "touch", clientX: x, clientY: 10 }), group = () => p.svg().children[2].children[0];
    p.show(level(FALL));
    const was = group(), x = xOf(p, 3);
    touch("pointerdown", x); await p.pass(130);
    p.show(level([10, 20, 30, 40, 50, 60, 70, 80, 90]));
    check("the figures wait while it is down", group() === was && p.reading() === "3am Battery 75%", p.reading());
    await p.pass(4000);
    check("for as long as that is", group() === was);
    touch("pointerup", x); await p.pass(700);
    check("and are drawn when it is lifted", group() !== was && p.reading() === "3am Battery 40%", p.reading());
    const next = group(), summary = p.one("#box .d-ch-sum");
    p.doc.fire(summary, "pointerdown", { pointerType: "mouse", button: 0 });
    p.show(level(FALL));
    check("a mouse button held on 'Show as a table' counts as one", group() === next);
    p.doc.fire(p.one("#other"), "pointerup", { pointerType: "mouse" }); await p.pass(700);
    check("wherever it is let go", group() !== next);
    p.doc.fire(p.plot(), "pointerdown", { pointerType: "mouse", clientX: x, button: 0 });     // and its end never comes
    p.show(level([10, 20, 30, 40, 50, 60, 70, 80, 90])); await p.pass(10400);
    checkIs("a finger whose end was lost holds nothing up for ever", p.said(), "3am: Battery 40%");
});

await part("A page that makes its card anew", async () => {
    const p = await chartPage(), again = () => { p.one("#card").innerHTML = '<div id="box"></div>'; p.box = p.one("#box"); p.show(level(FALL), p.box); };
    p.show(level(FALL));
    const el = p.one("#box .d-ch");
    p.plot().focus(); p.doc.fire(p.plot(), "focus", { bubbles: false }); await p.key(p.plot(), "Home");
    await p.rows();
    again(); await p.pass(1);
    check("has the same chart back", p.one("#box .d-ch") === el && p.all(".d-ch").length === 1);
    checkEq("with its reading, its open table and the focus", [p.reading(), p.one("#box .d-ch-fold").open, p.doc.activeElement === p.plot()], ["Midnight Battery 90%", true, true]);
    const table = p.one("#box .d-ch-rows"), words = p.one("#box .d-ch-sum"), focus = (to, from) => { if (from) p.doc.fire(from, "blur", { bubbles: false }); to.focus(); p.doc.fire(to, "focus", { bubbles: false }); };
    const scroll = (left, top) => { [table.scrollLeft, table.scrollTop] = [left, top]; p.doc.fire(table, "scroll", { bubbles: false }); };
    // taken off the page a box goes back to its top, as a browser does it, and says so when it is no longer there
    const thrown = async (then = () => {}) => { p.one("#card").innerHTML = '<div id="box"></div>'; scroll(0, 0); then(); p.box = p.one("#box"); p.show(level(FALL), p.box); await p.pass(1); };
    scroll(30, 200); await thrown();
    checkEq("its table stands where the reader had it", [table.scrollLeft, table.scrollTop], [30, 200]);
    const kept = []; let from = p.plot();
    for (const el of [words, table]) { focus(el, from); await p.pass(1); await thrown(); kept.push(p.doc.activeElement === el); from = el; }
    checkEq("the focus is given back to its table as well, and to the words that open it", kept, [true, true]);
    await thrown(() => p.one("#other").focus());
    check("but not taken from where the page has just put it", p.doc.activeElement === p.one("#other"));
    p.doc.fire(table, "blur", { bubbles: false }); await p.pass(1);
    p.one("#other").blur(); await thrown();
    check("nor any that it did not have", p.doc.activeElement === p.doc.body);
});

await part("As a table", async () => {
    const p = await chartPage();
    p.show(day(hours([null, 1, 2, null, null, 3, ...Array(8).fill(1)])));
    checkIs("it is not made until it is asked for", p.all("#box .d-ch-rows tr").length, 0);
    const rows = await p.rows();
    checkEq("a row for every place, headed by what stands in it", [rows.length, rows[0], rows[2]], [25, ["Time", "Made", "Forecast"], ["1am to 2am", "1.00 kWh", "1.50 kWh"]]);
    checkEq("a missing figure is said there too", rows[4], ["3am to 4am", "no reading", "1.50 kWh"]);
    checkEq("and one to come is an empty place", rows[20], ["7pm to 8pm", "", "1.50 kWh"]);
    p.show(day(hours([null, 1, 2.5, null, null, 3, ...Array(8).fill(1)])));
    checkIs("open, it goes with the figures", p.plain(p.all("#box .d-ch-rows tr")[3].children[1]), "2.50 kWh");
    check("and is named after the chart", p.one("#box .d-ch-rows").getAttribute("aria-label") === "Sun, as a table");
    p.show(level([1, 2, 3, null, null, 4, 5]));
    checkEq("a row with nothing says it once, over all its places", p.all("#box .d-ch-rows tr")[4].children.map(p.plain), ["2am to 5am", "Nothing recorded"]);
    // six columns: a phone has the unit once and the time a row begins, a Mac both in full
    const from = Date.UTC(2026, 11, 21, 22), names = ["Sun", "From the battery", "Bought", "House", "Into the battery", "Sold"];
    const six = (step, n, start = from) => ({ id: "c", name: "Where", stack: true, x: { from: start, to: start + n * step }, y: { unit: "kWh" }, marks: names.map((name, i) => ({ kind: "bars", name, short: { 1: "Battery out", 4: "Battery in" }[i], down: i > 2, data: Array.from({ length: n }, (_, k) => ({ at: start + k * step, to: start + (k + 1) * step, v: 1 + i })) })) });
    const HALF = 1800000, table = () => p.all("#box .d-ch-rows tr").map(r => r.children.map(p.plain));
    p.doc.width = 324; p.show(six(HALF, 8));
    if (!p.one("#box .d-ch-fold").open) await p.rows();
    checkEq("a phone: short heads, no unit in a row, the time a row begins, and each day a line of its own", [table()[0], table()[1], table()[2], table()[6], table()[7]],
        [["Time", "Sun", "Battery out", "Bought", "House", "Battery in", "Sold"], ["Yesterday"], ["10pm", "1.0", "2.0", "3.0", "4.0", "5.0", "6.0"], ["Today"], ["Midnight", "1.0", "2.0", "3.0", "4.0", "5.0", "6.0"]]);
    checkIs("with the unit over it, and what a time means", p.plain(p.one("#box .d-ch-rows caption")), "In kWh, each row from its time to the next.");
    p.show(six(24 * HOUR, 5, Date.UTC(2026, 11, 17)));
    checkEq("whole days are days", [table()[0][0], table()[1][0], table().length, p.plain(p.one("#box .d-ch-rows caption"))], ["Day", "17 Dec", 6, "In kWh."]);
    p.doc.width = 900; p.show(six(HALF, 8));
    checkEq("a Mac: as every table", [table()[0][2], table()[1][0], table()[1][1], p.all("#box .d-ch-rows caption").length], ["From the battery", "Yesterday, 10pm to 10:30pm", "1.0 kWh", 0]);
    p.show(level(FALL, { table: false }));
    checkIs("a page may do without one", p.one("#box .d-ch-fold").hidden, true);
});

await part("Days, names and lines that report when they like", async () => {
    const p = await chartPage(), days = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"], said = async n => { const out = []; await p.key(p.plot(), "Home"); for (let i = 0; i < n; i++) { out.push(p.said()); await p.key(p.plot(), "ArrowRight"); } return out; };
    p.show({ id: "c", name: "Each day", x: { days }, y: { unit: "\u00a3" }, marks: [{ kind: "bars", name: "Cost", colour: "--e-buy", data: [1.2, -.42, null, 3, null, .5, null] }] });
    checkEq("days are named as people name them; today with no figure yet is not missing, and yesterday would be", await said(6), ["Wed 16 Dec: Cost \u00a31.20", "Thu 17 Dec: Cost \u221242p", "Fri 18 Dec: nothing recorded", "Sat 19 Dec: Cost \u00a33.00", "Sun 20 Dec: nothing recorded", "Yesterday: Cost 50p"]);
    p.show({ id: "c", name: "Each day", x: { days }, y: { unit: "\u00a3" }, marks: [{ kind: "bars", name: "Cost", colour: "--e-buy", data: [1, 1, 1, 1, 1, null, null] }] });
    checkEq("a day that has passed without one is missing, also at the end", [p.plot().getAttribute("aria-valuemax"), p.parts("lost").length], ["6", 1]);
    p.show({ id: "c", name: "Each day", x: { days: ["2025-12-31", "2026-01-01"] }, marks: [{ kind: "bars", name: "Cost", data: [1, 2] }] });
    checkEq("a day of another year says which", await said(2), ["Wed 31 Dec 2025: Cost 1.00", "Thu 1 Jan: Cost 2.00"]);
    p.show({ id: "c", name: "Rooms", x: { names: ["Hall", "Kitchen", "Loft"] }, y: { unit: "\u00b0", dp: 1 }, marks: [{ kind: "bars", name: "Now", colour: "--c-1", data: [18, 20.5, null] }] });
    checkEq("a name with no figure is missing at once: nothing is to come there", await said(3), ["Hall: Now 18.0\u00b0", "Kitchen: Now 20.5\u00b0", "Loft: nothing recorded"]);
    p.show({ id: "c", name: "Rooms", x: { names: ["Hall", "Kitchen", "Loft"] }, y: { unit: "\u00b0", dp: 1 }, marks: [{ kind: "bars", name: "Now", colour: "--c-1", data: [{ at: "Loft", v: 15 }, { at: "Attic", v: 40 }, { at: "Hall", v: 18 }] }] });
    checkEq("a figure goes to its own name, and one for a name not there is left out", await said(2), ["Hall: Now 18.0\u00b0", "Loft: Now 15.0\u00b0"]);
    const a = [0, 5, 10, 15, 20, 25].map(m => ({ at: at(9) + m * 60000, v: m })), b = [1, 6, 11, 16, 21, 26].map(m => ({ at: at(9) + m * 60000, v: m + 50 }));
    p.show({ id: "c", name: "Two rooms", x: { from: at(9), to: at(10) }, y: { unit: "ppm", dp: 0 }, marks: [{ kind: "line", name: "Hall", data: a }, { kind: "line", name: "Loft", data: b }] });
    checkEq("two lines a minute apart are read together", await said(2), ["9am: Hall 0 ppm, Loft 51 ppm", "9:05am: Hall 5 ppm, Loft 56 ppm"]);
    checkIs("so there are no more places than either has", p.plot().getAttribute("aria-valuemax"), "6");
});

await part("Every figure at its own time", async () => {
    const now = Date.UTC(2026, 11, 22, 10, 42), p = await chartPage({ at: now }), hourly = [7, 8, 9, 10, 11, 12].map(h => ({ at: at(h), v: h })), made = [7.05, 7.55, 8.05, 8.55, 9.05, 9.55, 10.05, 10.7].map(h => ({ at: at(h), v: h * 10 }));
    p.show({ id: "c", name: "The sun so far", x: { from: at(7), to: at(12) }, y: { unit: "kWh", dp: 1 }, now: { at: now }, marks: [{ kind: "line", dash: true, name: "Expected", data: hourly }, { kind: "line", name: "Made", data: made }] });
    checkIs("at 10:42am it does not say what is expected by 11am", p.said(), "10:42am: Made 107.0 kWh");
    checkEq("11am has that, and the two are read together where they are three minutes apart", (await p.rows()).slice(-4), [["10am", "10.0 kWh", "100.5 kWh"], ["10:42am", "", "107.0 kWh"], ["11am", "11.0 kWh", ""], ["Noon", "12.0 kWh", ""]]);
    const five = [0, 1, 2, 3, 4].map(i => ({ at: at(7.7 + i / 12), v: i })), late = hourly.map(e => ({ at: e.at + 20 * 60000, v: e.v }));
    p.show({ id: "c", name: "Three", x: { from: at(7.5), to: at(8.9) }, y: { dp: 0 }, marks: [["Hour", hourly], ["Often", five], ["Late", late]].map(([name, data]) => ({ kind: "line", dash: true, name, data })) });
    checkEq("the closest steps of all that share a place are what counts", (await p.rows()).slice(-2), [["8am", "8", "4", ""], ["8:20am", "", "", "8"]]);
});

await part("A gap in a line", async () => {
    const p = await chartPage(), run = (a, b, v = 60) => Array.from({ length: (b - a) * 2 + 1 }, (_, i) => ({ at: at(a + i / 2), v })), none = h => ({ at: at(h) + 1, v: null });
    const rows = async (marks, x = { from: at(0), to: at(12) }, more) => { p.show({ id: "c", name: "Level", x, y: { unit: "%" }, marks: marks.map((data, i) => ({ kind: "line", name: ["Hall", "Loft"][i], data })), ...more }); return (await p.rows()).slice(1).map(r => r.join(" ")); };
    const both = [...run(4, 6), ...run(8.5, 10)], told = ["6am 60%", "6am to 8:30am Nothing recorded", "8:30am 60%"], near = list => list.slice(4, 7);
    checkEq("is one place, from the last reading to the next, whether it was never sent, has a null a moment after the last, or one for each that is missing",
        [near(await rows([both])), near(await rows([[...run(4, 6), none(6), ...run(8.5, 10)]])), near(await rows([[...run(4, 6), ...run(6.5, 8, null), ...run(8.5, 10)]]))], [told, told, told]);
    const minutes = list => list.map(e => ({ at: Math.round((e.at - T0) / 60000), v: e.v }));
    checkEq("also on one day by the hour, where a time is in minutes", near(await rows([minutes([...run(4, 6), ...run(6.5, 8, null), ...run(8.5, 10)])], { day: true }, { now: { at: 878 } })), told);
    checkEq("two lines that are silent together say it once", near(await rows([both, both])), ["6am 60% 60%", "6am to 8:30am Nothing recorded", "8:30am 60% 60%"]);
    checkEq("where another line goes on, each of its places says that this one has no reading", (await rows([both, run(4, 10, 70)])).slice(4, 10), ["6am 60% 70%", "6:30am no reading 70%", "7am no reading 70%", "7:30am no reading 70%", "8am no reading 70%", "8:30am 60% 70%"]);
    checkEq("one at the end goes on to now, and one at the beginning from there", [(await rows([[...run(4, 10), none(10)]], { from: at(0), to: at(24) })).at(-1), (await rows([[{ at: at(0), v: null }, ...run(4, 10)]]))[0]], ["10am to 2:38pm Nothing recorded", "Midnight to 4am Nothing recorded"]);
    checkEq("one that goes over an edge of the axis is told as far as the edge", [(await rows([both], { from: at(7), to: at(12) }))[0], (await rows([both], { from: at(0), to: at(7) })).at(-1)], ["7am to 8:30am Nothing recorded", "6am to 7am Nothing recorded"]);
    const days = [16, 17, 18, 19, 20, 21, 22].map(d => `2026-12-${d}`), at5 = i => ({ at: days[i], v: 60 });
    checkEq("days that were never given are named by the first and the last of them", (await rows([[0, 1, 2, 3, 6].map(at5)], { days }, { marks: [{ name: "Hall", gap: 1, data: [0, 1, 2, 3, 6].map(at5) }] })).slice(3), ["Sat 19 Dec 60%", "Sun 20 Dec to yesterday Nothing recorded", "Today 60%"]);
    await rows([both]);
    const [a, b] = [p.lines()[0].at(-1)[0], p.lines()[1][0][0]], reads = []; for (const f of [.2, .3, .7, .8]) reads.push(await p.mouse(a + (b - a) * f));
    checkEq("a mouse near either end of it reads the reading there, and between them the gap", reads, ["6am Hall 60%", "6am to 8:30am Nothing recorded", "6am to 8:30am Nothing recorded", "8:30am Hall 60%"]);
});

done();
