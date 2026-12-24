// Filename:    test_flow_split_totals.mjs
// Description: The Flow page's energy picture: each box says what the records
//              hold. The split between boxes is fitted so that every interval
//              adds up, and the boxes used to be summed from it, so two days
//              whose own records did not add up put energy nobody bought into
//              the year. A flow is one figure whichever box is tapped, neither
//              box gives or takes more than it recorded, and what is left is
//              said to be not accounted for. Runs the card's own functions,
//              its drawing included.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026; 24-12-2026 (1.1, the boxes' names: House, Bought and
//              Sold, as on every other page)
// Version:     1.1
//
// Run: node tests/test_flow_split_totals.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARD = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages",
                                       "sigenergy-flow-card.js"), "utf8");
const block = (from, to) => {
    const a = CARD.indexOf(from), b = CARD.indexOf(to, a);
    if (a < 0 || b < 0) throw new Error("not found in the card: " + from);
    return CARD.slice(a, b + to.length);
};
const cardWith = affinity => new Function(
    block("const STAT_SOURCES = [", "\n];") + "\n" + block("const STAT_SINKS = [", "\n];") + "\n" + affinity + "\n" +
    block("const allocateFlows = ", "\n};") + "\n" + block("const settleFlows = ", "\n};") + "\n" +
    block("const splitIntervals = ", "\n};") + "\n" +
    block("const statNodes = ", "node => node.shown);") + "\n" + block("const statUnexplained = ", ";\n") +
    "\nreturn { splitIntervals, statNodes, statUnexplained, STAT_SOURCES, STAT_SINKS, STAT_AFFINITY };")();
const { splitIntervals, statNodes, statUnexplained, STAT_SOURCES, STAT_SINKS, STAT_AFFINITY: AFFINITY } = cardWith(block("const STAT_AFFINITY = [", "\n];"));

const ALL = [1, 1, 1, 1, 1];
const r2 = v => Math.round(v * 100) / 100;
const box = (list, stat, name) => statNodes(list, ALL, stat).find(n => n.name === name);
const from = (stat, name) => box(STAT_SOURCES, stat, name), into = (stat, name) => box(STAT_SINKS, stat, name);

// solar, battery, EV, grid  ->  battery, EV, load, EV charger, export
const ORDINARY = [[10, 5, 0, 7], [8, 0, 13, 0, 1]];
// The battery took in 14.9 kWh and the records hold no source for it.
const FROM_NOWHERE = [[0, 14.75, 0, 0.01], [14.9, 0, 0, 0, 0]];

{
    const s = splitIntervals([ORDINARY]);
    checkEq(["Solar", "Battery", "Bought"].map(n => r2(from(s, n).total)).join(), "10,5,7", "an ordinary day: what came in");
    checkEq(["Battery", "House", "Sold"].map(n => r2(into(s, n).total)).join(), "8,13,1", "an ordinary day: where it went");
    check([...statNodes(STAT_SOURCES, ALL, s), ...statNodes(STAT_SINKS, ALL, s)].every(n => Math.abs(n.total - n.split) < 0.02),
          "on a day that adds up the split gives each box its own total");
    check([...statNodes(STAT_SOURCES, ALL, s), ...statNodes(STAT_SINKS, ALL, s)].every(n => statUnexplained(n) === 0),
          "and nothing is left unexplained");
}
{
    const s = splitIntervals([FROM_NOWHERE]);
    checkEq(r2(from(s, "Bought").total), 0.01, "a day that does not add up: bought is what the meter said");
    checkEq(r2(from(s, "Battery").total), 14.75, "and what the battery gave out is still on its box");
    checkEq(r2(into(s, "Battery").total), 14.9, "and what it took in is not scaled down");
    checkEq(r2(s.flows[3][0]), 0.01, "the grid gives the battery what was bought and no more (the split had made it 14.76)");
    checkEq(r2(statUnexplained(into(s, "Battery"))), 14.89, "the rest of the charge is not accounted for");
    checkEq(r2(statUnexplained(from(s, "Battery"))), 14.75, "nor is what the battery gave out");
    checkEq(statUnexplained(from(s, "Bought")), 0, "every unit bought is");
}
{
    const s = splitIntervals([ORDINARY, FROM_NOWHERE]);
    checkEq(r2(from(s, "Bought").total), 7.01, "over a longer spell the bad day adds only what it recorded");
    checkEq(r2(into(s, "Battery").total), 22.9, "and both days' charge is on the battery's box");
    for (const [list, side] of [[STAT_SOURCES, "src"], [STAT_SINKS, "snk"]]) {
        for (const n of statNodes(list, ALL, s)) {
            const parts = side === "src" ? s.flows[n.i] : s.flows.map(row => row[n.i]);
            const sum = parts.reduce((a, v) => a + v, 0);
            check(Math.abs(sum - n.split) < 1e-9, `${side} ${n.name}: its ribbons fill it`);
            check(parts.every(v => v <= n.total + 1e-9), `${side} ${n.name}: no flow is more than the box recorded`);
            check(Math.abs(sum + statUnexplained(n) - n.total) < 0.005, `${side} ${n.name}: tapped, its parts and what is not accounted for add up to its own figure`);
        }
    }
}
checkEq(statNodes(STAT_SOURCES, [1, 1, null, 1], splitIntervals([ORDINARY])).map(n => n.name).join(), "Solar,Battery,Bought",
        "a source this house has not got is left out");
checkEq(statNodes(STAT_SOURCES, ALL, splitIntervals([])).map(n => n.total).join(), "0,0,0,0", "no records: noughts, nothing made up");
const missing = s => Math.max(...statNodes(STAT_SOURCES, ALL, s).map(statUnexplained), ...statNodes(STAT_SINKS, ALL, s).map(statUnexplained));
{
    // The fitting stops short on some days that do add up. That is its own
    // shortfall, so it is never put down to the records.
    checkEq(missing(splitIntervals([[[60, 0, 0, 20], [0, 0, 20.5, 0, 59.5]]])), 0, "no battery, a sunny day that adds up: nothing unaccounted for");
    const s = splitIntervals([[[9.02, 14.61, 0, 23.54], [14.93, 0, 8.61, 0, 23.63]]]);
    checkEq(missing(s), 0, "nor on a battery's day that sells what it bought cheap");
    checkEq([r2(s.flows[1][0]), r2(s.flows[3][4])].join(), "0,0", "and nothing is said to feed itself");
    // Days made by adding up flows that can happen, so each of them adds up.
    let seed = 7, worst = 0, itself = 0, below = 0;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let n = 0; n < 3000; n++) {
        const sources = [0, 0, 0, 0], sinks = [0, 0, 0, 0, 0];
        AFFINITY.forEach((row, i) => row.forEach((may, j) => {
            const v = may > 0 && rnd() > .5 && (n % 3 || i !== 1 && j !== 0) ? rnd() * 15 : 0;
            sources[i] += v; sinks[j] += v;
        }));
        const day = splitIntervals([[sources, sinks]]);
        worst = Math.max(worst, missing(day));
        day.flows.forEach((row, i) => row.forEach((v, j) => { if (v < 0) below++; if (v > 0 && !(AFFINITY[i][j] > 0)) itself++; }));
    }
    checkEq([worst, itself, below].join(), "0,0,0", "3,000 made-up days that add up: every unit is placed, none feeds itself, none is below nothing");
}
{
    // The battery has some over and is short of some, and the only other flow is
    // solar to the house: the battery takes the solar, the house the battery.
    const s = splitIntervals([[[5, 5, 0, 0], [5, 0, 5, 0, 0]]]);
    checkEq(missing(s), 0, "a charge and a discharge in one spell are both placed");
}
{
    // A house whose table allows less: solar may not charge the battery either.
    const bars = AFFINITY.map((row, i) => row.map((v, j) => (i === 0 && j === 0 ? 0 : v)));
    const s = cardWith("const STAT_AFFINITY = " + JSON.stringify(bars) + ";").splitIntervals([[[5, 5, 0, 0], [5, 0, 5, 0, 0]]]);
    checkEq([s.flows[0][0], s.flows[1][0]].join(), "0,0", "what is left over is never placed where the table allows no flow");
}

// The drawing itself, run on a page that is not there: every box tapped on both
// sides, and what each shows compared with the other end.
const drawOn = new Function("statNodes", "statUnexplained", "STAT_SOURCES", "STAT_SINKS", "return {" +
    block("    _drawStat() {", "\n    async _loadHistory()").replace(/\n    async _loadHistory\(\)$/, "") + "};")(statNodes, statUnexplained, STAT_SOURCES, STAT_SINKS);
function tap(stat, side, index, clientWidth = 600, bare = false) {
    const el = () => ({ innerHTML: "", hidden: false, style: {}, attrs: {}, clientWidth, setAttribute(k, v) { this.attrs[k] = v; },
                        removeAttribute() {}, replaceChildren() { this.innerHTML = ""; } });
    const els = { statChart: el(), statSummary: el(), statCards: el() };
    const card = Object.assign(Object.create(drawOn), { _id: k => els[k], _letters: () => 1, _bare: bare,
        _stat: { ...stat, sourceIds: ALL, sinkIds: ALL, selection: side ? { side, index } : null } });
    card._drawStat();
    const n = s => Number(String(s).replace(/,/g, ""));
    const boxes = {};
    for (const m of els.statChart.innerHTML.matchAll(/<g class="skn[^"]*" data-side="(\w+)" data-index="(\d)"[^>]*aria-label="[^"]*?, ([\d.,]+) kWh"><rect class="skbox"[^>]* y="([\d.]+)"[^>]* height="([\d.]+)"/g)) {
        boxes[m[1] + m[2]] = { value: n(m[3]), y: Number(m[4]), h: Number(m[5]) };
    }
    const cards = [...els.statCards.innerHTML.matchAll(/<b>([\d.]+)%<\/b><span>([^<]*)<\/span><span>([\d.,]+) kWh<\/span>/g)]
        .map(m => ({ share: n(m[1]), caption: m[2], value: n(m[3]) }));
    const labels = [...els.statChart.innerHTML.matchAll(/class="skpct"[^>]*>([\d.]+)%</g)].map(m => m[1]).sort().join();
    // Each ribbon's two ends, top and bottom.
    const ribbons = [...els.statChart.innerHTML.matchAll(/url\(#skg(\d)-(\d)\)" d="M[\d.]+ ([\d.]+) C[^L]* ([\d.]+) L[\d.]+ ([\d.]+) C[^Z]* ([\d.]+) ?Z"/g)]
        .map(m => ({ from: Number(m[1]), to: Number(m[2]), y0: Number(m[3]), y1: Number(m[4]), b1: Number(m[5]), b0: Number(m[6]) }));
    return { boxes, cards, ribbons, labels, summary: n(/<b>([\d.,]+)<\/b>/.exec(els.statSummary.innerHTML)?.[1]) };
}
{
    const seen = tap(splitIntervals([ORDINARY]));
    checkEq([Object.keys(seen.boxes).length, seen.ribbons.length > 4, seen.cards.length].join(), "9,true,0", "the drawing is read: nine boxes, its ribbons, no cards until a box is tapped");
    checkEq(tap(splitIntervals([ORDINARY]), "snk", 0).cards.length > 1, true, "and then there are");
    const boxes = (days, bare) => Object.keys(tap(splitIntervals(days), null, 0, 600, bare).boxes).length, still = [[[1, 0, 0, 2], [0, 0, 2.5, 0, .5]]];
    checkEq([boxes(still, false), boxes(still, true), boxes([ORDINARY], true)].join(), "9,7,9", "a house without a battery has no boxes for one, unless the records hold something");
}
for (const [name, days] of [["a day that adds up", [ORDINARY]], ["a day that does not", [FROM_NOWHERE]], ["both", [ORDINARY, FROM_NOWHERE]],
                            ["a third of a unit short", [[[0, 0, 0, 5], [5.3, 0, 0, 0, 0]]]]]) {
    const s = splitIntervals(days), plain = tap(s);
    const caption = { src: STAT_SOURCES.map(d => d.caption), snk: STAT_SINKS.map(d => d.caption) };
    const wrong = [];
    for (const [side, other, list] of [["src", "snk", STAT_SOURCES], ["snk", "src", STAT_SINKS]]) {
        list.forEach((_, i) => {
            const here = tap(s, side, i), sum = here.cards.reduce((a, c) => a + c.value, 0), own = plain.boxes[side + i].value;
            if (Math.abs(here.summary - own) > 1e-9) wrong.push(`${side}${i} says ${here.summary}, its box ${own}`);
            if (own && Math.abs(sum - own) > .025) wrong.push(`${side}${i} cards add up to ${sum}, not ${own}`);
            if (own && Math.abs(here.cards.reduce((a, c) => a + c.share, 0) - 100) > .06) wrong.push(`${side}${i} shares are not 100%`);
            if (here.cards.some(c => !(c.value > 0) && c.share < .005)) wrong.push(`${side}${i} has a card for nothing`);
            const said = here.cards.filter(c => c.caption !== "Not accounted for").map(c => c.share.toFixed(2)).sort().join();
            if (here.labels !== said) wrong.push(`${side}${i} ribbons say ${here.labels}, its cards ${said}`);
            for (const c of here.cards) {
                if (c.caption === "Not accounted for") continue;
                const j = caption[other].indexOf(c.caption), there = tap(s, other, j);
                const back = there.cards.find(x => x.caption === caption[side][i]);
                if (!back || back.value !== c.value) wrong.push(`${side}${i} to ${c.caption}: ${c.value} here, ${back?.value} from the other end`);
                if (here.boxes[other + j].value !== c.value) wrong.push(`${side}${i}: the box opposite says ${here.boxes[other + j].value}, the card ${c.value}`);
                if (c.value > plain.boxes[other + j].value + .005) wrong.push(`${side}${i} to ${c.caption}: more than that box recorded`);
            }
        });
    }
    checkEq(wrong.join("; "), "", name + ": every box tapped, both ends agree and its cards add up to it");
    // Ribbons: from the top of each box down, no gap or overlap, and as deep as the share that is explained.
    const bad = [];
    for (const [side, key, top, foot, list, flowsOf] of [["src", "from", "y0", "b0", STAT_SOURCES, i => s.flows[i]],
                                                         ["snk", "to", "y1", "b1", STAT_SINKS, j => s.flows.map(r => r[j])]]) {
        list.forEach((_, i) => {
            const b = plain.boxes[side + i], own = plain.ribbons.filter(r => r[key] === i).sort((p, q) => p[top] - q[top]);
            if (!own.length) return;
            const total = (side === "src" ? s.totals.src : s.totals.snk)[i], share = flowsOf(i).reduce((a, v) => a + v, 0) / total;
            let y = b.y;
            for (const r of own) { if (Math.abs(r[top] - y) > .01) bad.push(`${side}${i} gap at ${y}`); y = r[foot]; }
            if (Math.abs(y - b.y - b.h * share) > .02) bad.push(`${side}${i} ribbons are ${(y - b.y).toFixed(2)} deep, should be ${(b.h * share).toFixed(2)}`);
        });
    }
    checkEq(bad.join("; "), "", name + ": the ribbons are as deep as what is explained, and the rest of the box is bare");
}
checkEq(tap(splitIntervals([[[0, 0, 0, 5], [5.3, 0, 0, 0, 0]]]), "snk", 0).cards.map(c => c.caption + " " + c.value).join(), "Bought from the grid 5,Not accounted for 0.3",
        "a third of a unit the records cannot explain is said");
done("flow split totals");
