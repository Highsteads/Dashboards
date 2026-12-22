// Filename:    test_flow_split_totals.mjs
// Description: The Flow page's energy picture: each box says what the records
//              hold. The split between boxes is fitted so that every interval
//              adds up, and the boxes used to be summed from it, so two days
//              whose own records did not add up put energy nobody bought into
//              the year. A flow is one figure whichever box is tapped, neither
//              box gives or takes more than it recorded, and what is left is
//              said to be not accounted for. Runs the card's own functions.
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
const { splitIntervals, statNodes, statUnexplained, STAT_SOURCES, STAT_SINKS } = new Function(
    block("const STAT_SOURCES = [", "\n];") + "\n" + block("const STAT_SINKS = [", "\n];") + "\n" +
    block("const STAT_AFFINITY = [", "\n];") + "\n" +
    block("const allocateFlows = ", "\n};") + "\n" + block("const splitIntervals = ", "\n};") + "\n" +
    block("const statNodes = ", "node => node.shown);") + "\n" + block("const statUnexplained = ", ";\n") +
    "\nreturn { splitIntervals, statNodes, statUnexplained, STAT_SOURCES, STAT_SINKS };")();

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
    check([...statNodes(STAT_SOURCES, ALL, s), ...statNodes(STAT_SINKS, ALL, s)].every(n => statUnexplained(n) === 0),
          "and nothing is left unexplained");
}
{
    const s = splitIntervals([FROM_NOWHERE]);
    checkEq(r2(from(s, "GRID").total), 0.01, "a day that does not add up: bought is what the meter said");
    checkEq(r2(from(s, "BATTERY").total), 14.75, "and what the battery gave out is still on its box");
    checkEq(r2(into(s, "BATTERY").total), 14.9, "and what it took in is not scaled down");
    checkEq(r2(s.flows[3][0]), 0.01, "the grid gives the battery what was bought and no more (the split had made it 14.76)");
    checkEq(r2(statUnexplained(into(s, "BATTERY"))), 14.89, "the rest of the charge is not accounted for");
    checkEq(r2(statUnexplained(from(s, "BATTERY"))), 14.75, "nor is what the battery gave out");
    checkEq(statUnexplained(from(s, "GRID")), 0, "every unit bought is");
}
{
    const s = splitIntervals([ORDINARY, FROM_NOWHERE]);
    checkEq(r2(from(s, "GRID").total), 7.01, "over a longer spell the bad day adds only what it recorded");
    checkEq(r2(into(s, "BATTERY").total), 22.9, "and both days' charge is on the battery's box");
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
checkEq(statNodes(STAT_SOURCES, [1, 1, null, 1], splitIntervals([ORDINARY])).map(n => n.name).join(), "SOLAR,BATTERY,GRID",
        "a source this house has not got is left out");
checkEq(statNodes(STAT_SOURCES, ALL, splitIntervals([])).map(n => n.total).join(), "0,0,0,0", "no records: noughts, nothing made up");
{
    // What is drawn: the figure on a box is [total]; ribbons and percentages are shares of [split].
    const draw = block("    _drawStat() {", "\n    async _loadHistory()");
    check(/statNodes\(STAT_SOURCES, stat\.sourceIds, stat\)/.test(draw), "the picture is drawn from these boxes");
    check(/kWh\(exchanged \?\? node\.total\)/.test(draw) && /<b>\$\{kWh\(picked\.total\)\}<\/b>/.test(draw), "a box shows the records' total");
    checkEq((draw.match(/value \/ (?:r\.a|r\.b|picked)\.total \* 100/g) || []).length, 3, "every percentage is a share of the box's own figure");
    check(/const heightA = value \/ a\.split \* a\.h, heightB = value \/ b\.split \* b\.h/.test(draw), "the ribbons fill the boxes");
    check(/card\(statUnexplained\(picked\), 'Not accounted for'\)/.test(draw), "what is left over has a line of its own");
}
done("flow split totals");
