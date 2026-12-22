// Filename:    test_flow_split_totals.mjs
// Description: The Flow page's energy picture: each box says what the records
//              hold. The split between boxes is fitted so that every interval
//              adds up, and the boxes used to be summed from it, so two days
//              whose own records did not add up put energy nobody bought into
//              the year. Runs the card's own functions.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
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
const { splitIntervals, statNodes, statPart, STAT_SOURCES, STAT_SINKS } = new Function(
    block("const STAT_SOURCES = [", "\n];") + "\n" + block("const STAT_SINKS = [", "\n];") + "\n" +
    block("const STAT_AFFINITY = [", "\n];") + "\n" +
    block("const allocateFlows = ", "\n};") + "\n" + block("const splitIntervals = ", "\n};") + "\n" +
    block("const statNodes = ", "node => node.shown);") + "\n" + block("const statPart = ", ";\n") +
    "\nreturn { splitIntervals, statNodes, statPart, STAT_SOURCES, STAT_SINKS };")();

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
    checkEq(["SOLAR", "BATTERY", "GRID"].map(n => r2(from(s, n).total)).join(), "10,5,7", "an ordinary day: what came in");
    checkEq(["BATTERY", "LOAD", "GRID"].map(n => r2(into(s, n).total)).join(), "8,13,1", "an ordinary day: where it went");
    check([...statNodes(STAT_SOURCES, ALL, s), ...statNodes(STAT_SINKS, ALL, s)].every(n => Math.abs(n.total - n.split) < 0.02),
          "on a day that adds up the split gives each box its own total");
}
{
    const s = splitIntervals([FROM_NOWHERE]);
    checkEq(r2(from(s, "GRID").total), 0.01, "a day that does not add up: bought is what the meter said");
    checkEq(r2(from(s, "BATTERY").total), 14.75, "and what the battery gave out is still on its box");
    checkEq(r2(into(s, "BATTERY").total), 14.9, "and what it took in is not scaled down");
    check(from(s, "GRID").split > 14, "the split had put it all on the grid (the old figure)");
}
{
    const s = splitIntervals([ORDINARY, FROM_NOWHERE]);
    checkEq(r2(from(s, "GRID").total), 7.01, "over a longer spell the bad day adds only what it recorded");
    checkEq(r2(into(s, "BATTERY").total), 22.9, "and both days' charge is on the battery's box");
    for (const [list, side] of [[STAT_SOURCES, "src"], [STAT_SINKS, "snk"]]) {
        for (const n of statNodes(list, ALL, s)) {
            const parts = side === "src" ? s.flows[n.i] : s.flows.map(row => row[n.i]);
            const shares = parts.reduce((a, v) => a + (n.split > 0 ? v / n.split : 0), 0);
            check(n.split === 0 || Math.abs(shares - 1) < 1e-9, `${side} ${n.name}: its ribbons fill it and its shares add up to 100%`);
            const kwh = parts.reduce((a, v) => a + (n.split > 0 ? statPart(n, v) : 0), 0);
            check(n.split === 0 || Math.abs(kwh - n.total) < 1e-9, `${side} ${n.name}: tapped, its parts add up to its own figure`);
        }
    }
}
checkEq(statNodes(STAT_SOURCES, [1, 1, null, 1], splitIntervals([ORDINARY])).map(n => n.name).join(), "SOLAR,BATTERY,GRID",
        "a source this house has not got is left out");
checkEq(statNodes(STAT_SOURCES, ALL, splitIntervals([])).map(n => n.total).join(), "0,0,0,0", "no records: noughts, nothing made up");
{
    // What is drawn: the figure on a box is [total]; ribbons and percentages are shares of [split].
    const draw = block("    _drawStat() {", "\n    async _loadHistory()");
    check(/statNodes\(STAT_SOURCES, stat\.sourceIds, stat\)/.test(draw), "the picture is drawn from these boxes");
    check(/kWh\(exchanged \?\? node\.total\)/.test(draw) && /<b>\$\{kWh\(picked\.total\)\}<\/b>/.test(draw), "a box shows the records' total");
    check(!/\/ (?:r\.)?(?:a|b|picked)\.total/.test(draw), "no share is worked out from the records' total");
    checkEq((draw.match(/statPart\(picked, /g) || []).length, 2, "a tapped box's parts, on the cards and on the boxes opposite, are parts of its own figure");
}
done("flow split totals");
