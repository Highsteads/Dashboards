// The Flow page's power chart draws steps, not sloped lines (06-Dec-2026): half-hour averages joined by straight
// lines showed grid import for 15 minutes after the import had stopped. Runs the card's own helpers.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const card = fs.readFileSync(path.join(here, "..", "Dashboards.indigoPlugin/Contents/Resources/static/pages/sigenergy-flow-card.js"), "utf8");
const m = card.match(/\/\/ BEGIN STEP CHART\n([\s\S]*?)\/\/ END STEP CHART/);
check(!!m, "the card carries its step-chart helpers between markers");
const { stepPath, stepValueAt } = new Function(`${m ? m[1] : ""}; return { stepPath, stepValueAt };`)();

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
done("flow chart steps");
