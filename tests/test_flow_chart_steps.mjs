// The Flow page's power chart draws steps, not sloped lines (06-Dec-2026): half-hour averages joined by straight
// lines showed grid import for 15 minutes after the import had stopped. Where nothing was recorded the line has a gap
// (24-Dec-2026): it ran level over it, as if the reading before it had gone on. Runs the card's own helpers.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const card = fs.readFileSync(path.join(here, "..", "Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.js"), "utf8");
const m = card.match(/\/\/ BEGIN STEP CHART\n([\s\S]*?)\/\/ END STEP CHART/);
check(!!m, "the card carries its step-chart helpers between markers");
const { stepPath, stepValueAt, inUnit } = new Function(`${m ? m[1] : ""}; return { stepPath, stepValueAt, inUnit };`)();

// The 06-Dec-2026 night: 8.5 kW centred on 04:47, then 0 centred on 05:17 (minutes, x = minutes, y = -kW).
const pts = [{ t: 287, v: 8.5 }, { t: 317, v: 0 }];
check(stepValueAt(pts, 295) === 8.5, "8.5 kW holds until halfway");
check(stepValueAt(pts, 315) === 0, "05:15 reads 0, not a slope of 0.6");
check(stepValueAt(pts, 302) === 0 && stepValueAt(pts, 301) === 8.5, "the switch is at the midpoint, 05:02");
check(stepValueAt(pts, 100) === null, "before the first reading: nothing");
check(stepValueAt(pts, 9999) === 0, "after the last reading: the last value");
check(stepValueAt([], 5) === null, "no points: null");

const d = stepPath(pts, t => t, v => -v);
check(d === "M287.0,-8.5 L302.0,-8.5 L302.0,0.0 L317.0,0.0", `path steps at the midpoint (got ${d})`);
check(stepPath([{ t: 1, v: 2 }, { t: 2, v: 2 }, { t: 3, v: 2 }], t => t, v => v) === "M1.0,2.0 L2.0,2.0 L3.0,2.0", "a flat run adds no steps");
check(stepPath([{ t: 1, v: 2 }], t => t, v => v) === "M1.0,2.0", "one point: just a move");

// F-039: a record of 2 kW to 3am, nothing until 5am, then 1 kW. A null is where the record stops.
const holed = [{ t: 165, v: 2 }, { t: 180, v: null }, { t: 300, v: 1 }, { t: 315, v: 1 }];
const plain = pts => stepPath(pts, t => t, v => v);
check(plain(holed) === "M165.0,2.0 L180.0,2.0 M300.0,1.0 L315.0,1.0", `the line holds to where the record stops, and starts again (got ${plain(holed)})`);
check([170, 179, 180, 240, 299, 300, 310].map(t => stepValueAt(holed, t)).join() === "2,2,,,,1,1", "and nothing is read in between");
check(plain([{ t: 165, v: 2 }, { t: 180, v: null }]) === "M165.0,2.0 L180.0,2.0" && stepValueAt([{ t: 165, v: 2 }, { t: 180, v: null }], 400) === null, "nothing written since: it ends there");
check(plain([{ t: 0, v: null }, { t: 60, v: 3 }, { t: 90, v: 3 }]) === "M60.0,3.0 L90.0,3.0" && stepValueAt([{ t: 0, v: null }, { t: 60, v: 3 }], 30) === null, "nothing written before: it begins there");
check(plain([{ t: 1, v: 2 }, { t: 2, v: null }, { t: 2, v: null }, { t: 5, v: 2 }]) === "M1.0,2.0 L2.0,2.0 M5.0,2.0", "two marks in a row are one gap");
check(inUnit(holed, -.001).map(p => p.v).join() === "-0.002,,-0.001,-0.001" && inUnit(holed, 1) === holed, "in another unit a gap is a gap, not a nought");
// The live end of the lines, and what is kept when the day's record is read again.
const method = name => { const a = card.indexOf(`\n    ${name}(`); return card.slice(a, card.indexOf("\n    }\n", a) + 6); };
const Chart = new Function("inUnit", "CHART_SERIES", `return class { constructor(o) { Object.assign(this, o); }
    ${method("_series")}${method("_renderChart")}${method("_advanceChart")} }`)(inUnit, []);
{
    const asked = [], drawn = [], HALF = 1800e3;
    const specs = [{ id: "solar", key: "pv_power", name: "Solar", color: "a" }, { id: "car", key: "ac_charger_power", name: "Car charger", color: "b" }];
    const chart = new Chart({ _hass: { current: () => chart.fresh }, fresh: true, _chartFactor: () => 1, _homeFromBalance: () => false, _showPowerChart: () => true, _chartStatus() {},
                              _text() {}, _num: id => ({ solar: 2, car: 7 })[id], _id: () => ({ _redraw: () => drawn.push(1) }), _loadHistory: () => asked.push(1) });
    const record = [[{ entity_id: "solar", state: "1", last_changed: new Date(HALF).toISOString() }, { entity_id: "solar", state: "unavailable", last_changed: new Date(2 * HALF).toISOString() }]];
    const RealNow = Date.now; let now = 3 * HALF; Date.now = () => now;
    const line = i => chart._chartLive.series[i].points.map(p => `${p.t / HALF} ${p.v}`).join(", ");
    chart._renderChart(record, specs, 0);
    check(line(0) === "1 1, 2 null" && line(1) === "", "a record that stops is a gap at the end; of the car there is none");
    chart._advanceChart(); now += 30e3; chart._advanceChart();
    check(chart._chartLive.series[1].points.length === 2 && drawn.length === 2 && !asked.length, "readings of now go on at the end of the lines");
    chart.fresh = false; now += 30e3; chart._advanceChart();
    check(chart._chartLive.series[0].points.length === 4 && drawn.length === 2, "a last reading does not: nothing is drawn on while they have stopped");
    chart.fresh = true; now += 5 * 60e3; chart._advanceChart();
    check(chart._chartLive.series[0].points.length === 5 && !asked.length, "after a few minutes without, it goes on");
    now += 11 * 60e3; chart._advanceChart();
    check(asked.length === 1 && chart._chartLive.series[0].points.length === 5, "after more than ten the day's record is read again, and no line is drawn over the time between");
    chart._renderChart(record, specs, 0);
    const car = chart._chartLive.series[1].points;
    check(car.length === 4 && car.at(-1).v === null && car[0].v === 7 && chart._chartLive.series[0].points.length === 2, "what was seen of the car is kept, with a gap after it");
    chart._renderChart(record, specs, 86400e3);
    check(chart._chartLive.series[1].points.length === 0, "and is not carried into the next day");
    Date.now = RealNow;
}
done("flow chart steps");
