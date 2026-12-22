/* Contract tests for the figures on the Cost page: pennies, free-hour credits,
 * the month card, the gas label and the calendar's years.
 *
 * Runs the SHIPPED scripts of cost.html with energy-calc.js in a small stand-in
 * for the browser. All days and amounts are made up.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import vm from "node:vm";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                        "Resources", "static", "pages");
const html = fs.readFileSync(path.join(PAGES, "cost.html"), "utf8");

let pass = 0, fail = 0;
const ok = (name, cond) => {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name); }
};

function el(id) {
  const classes = new Set();
  return { id, innerHTML: "", textContent: "", className: "", hidden: false, style: {},
           classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c),
                        toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
                        contains: (c) => classes.has(c) },
           querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
}

function page() {
  const els = new Map();
  const get = (id) => { if (!els.has(id)) els.set(id, el(id)); return els.get(id); };
  const ctx = {
    console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date,
    document: { getElementById: get, querySelectorAll: () => [], querySelector: () => null },
  };
  ctx.window = ctx;
  ctx.INDIGO_CONFIG = { apiKey: "test" };
  ctx.DashUI = {
    setText: (id, v) => { get(id).textContent = String(v); },
    esc: (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    cssVar: (_n, d) => d || "#000",
    tweenNumber: (node, v, o) => { node.textContent = o.prefix + v.toFixed(o.decimals); },
    liveness: () => ({ mark() {} }),
    poll() {},
    message: async () => { throw new Error("no server in a test"); },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(PAGES, "energy-calc.js"), "utf8"), ctx);
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    .find((s) => s.includes("function billCol("));
  vm.runInContext(script, ctx);
  return { ctx, get, run: (code) => vm.runInContext(code, ctx) };
}

const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/* ── F-071: a figure that shows as nought carries no sign ── */
console.log("\n== pennies and minus nought ==");
{
  const p = page(), C = p.ctx.DashCalc;
  ok("gbp(-0.001) is £0.00", C.gbp(-0.001) === "£0.00");
  ok("gbp(-0.001, signed) is £0.00", C.gbp(-0.001, { signed: true }) === "£0.00");
  ok("gbp(0.001, signed) has no plus", C.gbp(0.001, { signed: true }) === "£0.00");
  ok("gbp(-0.006) keeps its minus", C.gbp(-0.006) === "−£0.01");
  ok("gbp(0.006, signed) keeps its plus", C.gbp(0.006, { signed: true }) === "+£0.01");
  const cell = p.ctx.moneyCell(-0.001, -0.0001, true);
  ok("period cell has no minus on nought", !cell.includes("−") && cell.includes("£0.00"));
  ok("period cell is not painted as a loss", cell.includes("period-pos"));
  ok("period cell keeps a real minus",
     p.ctx.moneyCell(-1.5, -0.25, true).includes("−£1.50") && p.ctx.moneyCell(-1.5, -0.25, true).includes("−£0.25/day"));
  p.ctx.renderCalendarMonths({ year: 2030, months: [{ month_name: "May", days: 2,
    benefit_total_gbp: -0.001, net_total_gbp: 0.3 - 0.1 - 0.2, no_solar_total_gbp: 1,
    import_total_gbp: 1, export_total_gbp: 1, elec_whole_house_total_gbp: 1 }] });
  const tot = p.get("cal-total-benefit").innerHTML;
  ok("year total has no minus on nought", text(tot) === "£0.00" && tot.includes("period-pos"));
  ok("grid-event money has no minus on nought", p.ctx._vppMoney(-0.001) === "&pound;0.00");
  ok("grid-event money keeps a real minus", p.ctx._vppMoney(-2) === "&#8722;&pound;2.00");
  p.ctx.renderHero({ today: { solar_benefit_gbp: -0.001, net_today_gbp: -0.001 } });
  ok("saved today has no minus on nought",
     p.get("hero-benefit").textContent === "£0.00" && !p.get("hero-benefit").classList.contains("neg"));
  ok("net grid nought is not painted as a loss",
     p.get("hero-net").textContent === "£0.00" && p.get("hero-net").className === "good");

  // Week on week: the net is the difference of the two figures shown.
  const day = { rate_today_p: 100, export_rate_p: 100, elec_standing_p_day: 0,
                grid_import_kwh: 1.004, grid_export_kwh: 2.006 };
  const w = C.winMoney(new Map([["2030-05-10", day]]), Date.parse("2030-05-10") + 43200000, 0);
  ok("week bill and export are whole pennies", w.bill === 1 && w.exp === 2.01);
  ok("week net is export less bill, as shown", Math.abs(w.net - 1.01) < 1e-9);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
