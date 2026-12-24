// Filename:    test_chart_render.mjs
// Description: chartRender in dashboards-ui.js lets a refreshed chart ease to
//              its new figures instead of being destroyed and regrown (v3.38.0),
//              and keeps still for somebody who asked for less movement. Until
//              3.112.0 this file, as test_flow_motion.mjs, also held the motion
//              of a power-flow drawing that no page has any more.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                                      "Resources", "static", "pages", "dashboards-ui.js"), "utf8");

console.log("\ncharts change rather than rebuild");
{
    const made = [], destroyed = [];
    function FakeChart(cv, cfg) { this.canvas = cv; this.config = { type: cfg.type }; this.data = cfg.data;
        this.options = cfg.options; this.updates = 0; cv._chart = this; made.push(this); }
    FakeChart.prototype.update = function () { this.updates++; };
    FakeChart.prototype.destroy = function () { destroyed.push(this); this.canvas._chart = null; };
    FakeChart.getChart = cv => cv._chart || null;
    const w = { document: { getElementById: () => null, createElement: () => ({ style: {} }), head: { appendChild() {} }, documentElement: {} },
                getComputedStyle: () => ({ getPropertyValue: () => "" }), matchMedia: () => ({ matches: false }),
                Chart: FakeChart, console };
    w.window = w; w.globalThis = w;
    vm.createContext(w); vm.runInContext(SRC, w);
    const cv = {};
    const cfg = (vals, n = 1) => ({ type: "bar", data: { labels: vals.map((_, i) => "t" + i),
        datasets: Array.from({ length: n }, () => ({ data: vals, backgroundColor: "red" })) }, options: {} });
    const a = w.DashUI.chartRender(cv, cfg([1, 2, 3]));
    check("the first draw makes a chart", made.length === 1 && a === made[0]);
    check("with the one shared motion", a.options.animation && a.options.animation.duration === 650);
    const b = w.DashUI.chartRender(cv, cfg([4, 5, 6]));
    check("new figures update the SAME chart", b === a && made.length === 1 && a.updates === 1);
    check("and it now holds them", JSON.stringify(a.data.datasets[0].data) === "[4,5,6]");
    check("nothing was destroyed", destroyed.length === 0);
    const c = w.DashUI.chartRender(cv, cfg([1, 2], 2));
    check("a different number of series rebuilds", c !== a && destroyed.includes(a) && made.length === 2);
    const w2 = Object.assign({}, w, { matchMedia: () => ({ matches: true }) });
    w2.window = w2; w2.globalThis = w2; vm.createContext(w2); vm.runInContext(SRC, w2);
    check("reduced motion: no animation", w2.DashUI.chartRender({}, cfg([1, 2])).options.animation === false);
}

done();
