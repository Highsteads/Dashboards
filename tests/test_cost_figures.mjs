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
           setAttribute() {}, removeAttribute() {},
           querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
}

/* The spans whose words depend on the energy manager's version. */
const spans = (kind) => [...html.matchAll(new RegExp(`<span ${kind}( hidden)?>([\\s\\S]*?)</span>`, "g"))]
  .map((m) => ({ hidden: !!m[1], words: m[2] }));

function page() {
  const sems = { "[data-newsem]": spans("data-newsem"), "[data-oldsem]": spans("data-oldsem") };
  const els = new Map();
  const get = (id) => { if (!els.has(id)) els.set(id, el(id)); return els.get(id); };
  const ctx = {
    console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date,
    document: { getElementById: get, querySelectorAll: (q) => sems[q] || [], querySelector: () => null },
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
  vm.runInContext(fs.readFileSync(path.join(PAGES, "energy-words.js"), "utf8"), ctx);
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    .find((s) => s.includes("function billCol("));
  vm.runInContext(script, ctx);
  return { ctx, get, sems, run: (code) => vm.runInContext(code, ctx) };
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
  ok("a year with no free hours credit says nothing of one", p.get("cal-total-label").innerHTML === "Year total");
  const month = (name, free) => ({ month_name: name, days: 2, benefit_total_gbp: 1, net_total_gbp: 1,
    no_solar_total_gbp: 1, import_total_gbp: 1, export_total_gbp: 1, elec_whole_house_total_gbp: 1, free_total_gbp: free });
  p.ctx.renderCalendarMonths({ year: 2030, months: [month("May", 6.14), month("June", null), month("July", 1.1)] });
  ok("the year's total names the credits in it", text(p.get("cal-total-label").innerHTML) === "Year total includes £7.24 free hours credit");
  const rows = p.get("cal-tbody").innerHTML.split("</tr>").map(text);
  ok("and only the months that hold one do", rows[0].startsWith("May includes £6.14 free hours credit")
     && rows[1].startsWith("June 2") && rows[2].startsWith("July includes £1.10 free hours credit"));
  // F-072: the year was printed from two sums, a penny or two apart.
  const foot = (year, days, more) => {
    p.run(`_calServerYear = "2030"; _yearPeriod = ${JSON.stringify({ days, benefit_total_gbp: 9.99, net_total_gbp: 8.88, no_solar_total_gbp: 7.77,
      import_total_gbp: 6.66, export_total_gbp: 5.55, elec_whole_house_total_gbp: 4.44, ...more })}`);
    p.ctx.renderCalendarMonths({ year, months: [month("May"), month("June")] });
    return ["benefit", "net", "nosolar", "import", "export", "elec"].map((k) => text(p.get("cal-total-" + k).innerHTML)).join(" ");
  };
  const own = "£2.00 £2.00 £2.00 £2.00 £2.00 £2.00";
  ok("the same days as Last 365 days: the same sums", foot(2030, 4) === "£9.99 £8.88 £7.77 £6.66 £5.55 £4.44");
  ok("other days, or another year: the months' own", foot(2030, 5) === own && foot(2029, 4) === own);
  ok("nor from a year that is not whole", foot(2030, 4, { incomplete: true }) === own);
  p.run("_yearPeriod = null");
  ok("grid-event money has no minus on nought", p.ctx._vppMoney(-0.001) === "&pound;0.00");
  ok("grid-event money keeps a real minus", p.ctx._vppMoney(-2) === "&#8722;&pound;2.00");
  p.ctx.renderHero({ today: { solar_benefit_gbp: -0.001, net_today_gbp: -0.001 } });
  ok("saved today has no minus on nought",
     p.get("hero-benefit").textContent === "£0.00" && !p.get("hero-benefit").classList.contains("neg"));
  ok("net grid nought is not painted as a loss",
     p.get("hero-net").textContent === "£0.00" && p.get("hero-net").className === "");
  ok("money has a comma in the thousands (F-075)", C.gbp(1805.8) === "£1,805.80" && C.gbp(-26470) === "−£26,470.00"
     && C.gbp(999.99) === "£999.99" && p.ctx.moneyCell(1234567.5, null, false).includes("£1,234,567.50"));

  // Week on week: the net is the difference of the two figures shown.
  const day = { rate_today_p: 100, export_rate_p: 100, elec_standing_p_day: 0,
                grid_import_kwh: 1.004, grid_export_kwh: 2.006 };
  const w = C.winMoney(new Map([["2030-05-10", day]]), Date.parse("2030-05-10") + 43200000, 0);
  ok("week bill and export are whole pennies", w.bill === 1 && w.exp === 2.01);
  ok("week net is export less bill, as shown", Math.abs(w.net - 1.01) < 1e-9);
}

/* ── F-058: free-hour credits are a line of their own and are in the net ── */
console.log("\n== free hours credit ==");
{
  const p = page(), C = p.ctx.DashCalc;
  const card = { provisional: false, bill_gbp: 5, export_gbp: 1, free_gbp: 3, net_gbp: -1, covered: false,
                 electric_gbp: 3, gas_gbp: 2 };
  const h = p.ctx.billCol("Yesterday", card, "2030-05-13"), t = text(h);
  ok("day card has a credit row", t.includes("Free hours credit £3.00"));
  ok("cover counts export and credit", t.includes("Export and free hours cover 80% of the bill £4.00 of £5.00"));
  ok("verdict names both", t.includes("£1.00 to pay after export and free hours"));
  ok("export line is still export only", t.includes("Export earned £1.00"));
  const good = text(p.ctx.billCol("x", { ...card, free_gbp: 5, net_gbp: 1, covered: true }, null));
  ok("a covered day names both", good.includes("Covered: export and free hours beat the bill by £1.00"));
  // F-060: an ordinary winter day is not a debt, and today is not over yet.
  ok("today says so far", text(p.ctx.billCol("Today", { ...card, free_gbp: 0, provisional: true }, null)).includes("£1.00 to pay after export so far"));
  ok("no day is behind, short or owing", !/Behind|Short|owing/.test(t + good) && !/\bbad\b/.test(h));
  const nr = text(p.ctx.billCol("x", { rate_missing: true, export_gbp: 1, free_gbp: 3 }, null));
  ok("a day with no rate still shows its credit", nr.includes("Free hours credit £3.00"));
  for (const [name, c] of [["no field", {}], ["nought", { free_gbp: 0 }], ["null", { free_gbp: null }]]) {
    const o = text(p.ctx.billCol("x", { ...card, free_gbp: undefined, ...c }, null));
    ok("no credit line with " + name, !o.includes("Free hours") && !o.includes("NaN")
       && o.includes("Export covers 20% of the bill £1.00 of £5.00"));
  }

  const month = { days: 10, bill_gbp: 50, export_gbp: 20, free_gbp: 5, net_gbp: -25, in_credit: false };
  p.ctx.renderMonth({ whole_house: { month } });
  ok("month says what the net includes", p.get("m-net-sub").textContent === "to pay after export and £5.00 free hours credit");
  ok("month cover counts the credit", p.get("m-cover-sub").textContent === "with free hours, covers 50% of the bill");
  p.ctx.renderMonth({ whole_house: { month: { ...month, free_gbp: undefined, net_gbp: -30 } } });
  ok("month without credit says nothing of it", p.get("m-net-sub").textContent === "to pay after export"
     && p.get("m-cover-sub").textContent === "covers 40% of the bill");

  let drawn = null;
  p.ctx.Chart = function (_cv, cfg) { drawn = cfg; };
  p.ctx.renderChartCum([{ date: "2030-05-01", export: 1, bill: 5 },
                        { date: "2030-05-02", export: 1, bill: 5, free: 3 }]);
  ok("running net adds the credit", JSON.stringify(drawn.data.datasets[0].data) === "[-4,-5]");

  const day = { rate_today_p: 100, export_rate_p: 100, elec_standing_p_day: 0,
                grid_import_kwh: 5, grid_export_kwh: 1 };
  const rows = new Map([["2030-05-10", { ...day, free_credit_gbp: 3 }], ["2030-05-09", day]]);
  const w = C.winMoney(rows, Date.parse("2030-05-10") + 43200000, 0);
  ok("week net adds the credit", w.net === -5 && w.bill === 10 && w.exp === 2 && w.free === 3);
}

/* ── F-071: week on week at minus nought, and the export tile's colour ── */
console.log("\n== week on week ==");
{
  const p = page();
  const records = Array.from({ length: 14 }, (_, i) => ({ date: `2030-05-${String(i + 1).padStart(2, "0")}` }));
  p.ctx.DashUI.message = async () => ({ records });
  p.ctx.DashCalc.winMoney = () => ({ bill: 1, exp: 1, net: -0.001, found: 7, standingKnown: 7, rateKnown: 7 });
  await p.ctx.refreshWeekCompare();
  const t = p.get("wow-table").innerHTML;
  ok("week table is drawn", t.includes("Electricity, after export") && t.includes("&pound;0.00"));
  ok("week table has no minus on nought", !t.includes("&#8722;"));
  ok("no credit, no line for one", !t.includes("Free hours credit"));

  /* F-195: no answer is told to the poll, which asks again in half a minute. */
  const said = p.ctx.DashUI.message;
  for (const status of [503, undefined]) {
    p.ctx.DashUI.message = async () => { throw Object.assign(new Error("no answer"), { status }); };
    ok((status || "nothing at all") + " is told to the poll", (await p.ctx.refreshWeekCompare()) === false && (await p.ctx.refreshVpp()) === false);
  }
  p.ctx.DashUI.message = async () => { throw Object.assign(new Error("no such path"), { status: 404 }); };
  ok("a battery plugin too old for grid events is not asked twice a minute", (await p.ctx.refreshVpp()) === true);
  p.ctx.DashUI.message = said;

  /* A credit in the net has a line of its own, so each column adds up. */
  const week = { found: 7, standingKnown: 7, rateKnown: 7 };
  const table = async (cur, prev, yr) => {
    p.ctx.DashCalc.winMoney = (map, at, back) => ({ ...week, ...(back === 0 ? cur : back === 7 ? prev : yr) });
    await p.ctx.refreshWeekCompare();
    return p.get("wow-table").innerHTML;
  };
  const plain = { bill: 30, exp: 10, free: 0, net: -20 }, paid = { bill: 42.44, exp: 19.73, free: 6.14, net: -16.57 };
  const none = { found: 0, bill: 0, exp: 0, free: 0, net: 0 };
  const row = (h) => (h.match(/<tr><td>Free hours credit<\/td>.*?<\/tr>/) || [""])[0];
  const before = row(await table(plain, paid, none));
  ok("a credit in the week before is shown", before.includes("<strong>&pound;0.00</strong>") && before.includes("<td>&pound;6.14</td>"));
  ok("with no percentage beside it", !before.includes("wow-delta"));
  ok("and a credit this week", row(await table(paid, plain, none)).includes("<strong>&pound;6.14</strong>"));
  ok("a year ago counts only when its column is drawn",
     row(await table(plain, plain, { ...paid, found: 4 })) === "" && row(await table(plain, plain, paid)).includes("&pound;6.14"));
  p.ctx.renderMonth({ whole_house: { month: { days: 2, bill_gbp: 5, export_gbp: 1, net_gbp: -4 } } });
  p.ctx.renderMonth({ whole_house: { month: null } });
  // Round two of the new look: money is in the text colour on every page,
  // export's too. Blue is kept for the square beside it.
  ok("an empty export tile is a plain figure", p.get("m-export").className === "mt-val");
  ok("no figure of money is painted", html.includes('<div class="mt-val" id="m-export">')
     && !/\.sold\b|\.period-(pos|neg)\{|\.hero-big\.neg/.test(html) && !/<b class="(good|bad|sold)">/.test(html));

  /* F-062: £3.61 more to pay was printed as a fall of 15%. */
  const net = async (cur, prev) => {
    const w = (n) => ({ ...week, bill: 40, exp: 40 + n, free: 0, net: n });
    p.ctx.DashCalc.winMoney = (map, at, back) => (back === 0 ? w(cur) : back === 7 ? w(prev) : none);
    await p.ctx.refreshWeekCompare();
    return text(p.get("wow-table").innerHTML.match(/<tr><td>Electricity, after export<\/td>.*?<\/tr>/)[0]).replace(/&pound;/g, "£").replace(/&#8722;/g, "−");
  };
  ok("a net that got worse says how much more there is to pay", (await net(-26.85, -23.24)).startsWith("Electricity, after export −£26.85 £3.61 more to pay −£23.24"));
  ok("and one that got better how much less", (await net(-20, -23.24)).includes("−£20.00 £3.24 less to pay"));
  ok("earned money goes up and down the ordinary way", (await net(5, 2)).includes("£3.00 more £2.00") && (await net(2, 5)).includes("£3.00 less £5.00"));
  ok("no change is said as none", (await net(-5, -5)).includes("the same"));
  /* F-064: "Net position" named two sums, one with gas in it and one without.
     F-061: "import avoided" was mostly the cheap rate. F-072: a row was out by
     up to £2.86, not a few pence. */
  ok("the two sums after export have two names", !/Net position/i.test(html) && /<div class="mt-lab">Electricity and gas<\/div><div class="mt-val" id="m-net">/.test(html));
  ok("nothing says import was avoided", !/import avoided|import you avoided/i.test(html.replace(/\/\*[\s\S]*?\*\//g, "")));
  ok("the totals say how far out a row can be", html.split("up to about 1% out").length === 3 && !/few pence/.test(html));
  ok("no triangle stands for a word", !/&#96[56]0;|[▲▼]/.test(html));

  /* F-070: a short or estimated week last year says so, like the other two. */
  p.ctx.DashCalc.winMoney = (map, at, back) => (back === 364 ? { ...week, ...plain, found: 5, standingKnown: 0, rateKnown: 5 } : { ...week, ...plain });
  p.ctx.DashCalc.latestStandingP = () => 60.7;
  await p.ctx.refreshWeekCompare();
  ok("last year's week says how many days it holds", p.get("wow-table").innerHTML.includes("A year ago (5 recorded)"));
  p.ctx.DashCalc.winMoney = (map, at, back) => (back === 364 ? { ...week, ...plain, found: 5, standingKnown: 4, rateKnown: 4 } : { ...week, ...plain });
  p.ctx.DashCalc.latestUnitP = () => 22;
  await p.ctx.refreshWeekCompare();
  ok("one day of them is one day", /1 of these days was recorded before the standing charge was, so it uses the latest one/.test(p.get("wow-note").textContent)
     && /1 of these days has no saved unit price and uses the latest one\./.test(p.get("wow-note").textContent), p.get("wow-note").textContent);
  p.ctx.DashCalc.winMoney = (map, at, back) => (back === 364 ? { ...week, ...plain, found: 5, standingKnown: 0, rateKnown: 5 } : { ...week, ...plain });
  await p.ctx.refreshWeekCompare();
  ok("and that its standing charge is the latest one", p.get("wow-note").textContent.includes("5 of these days were recorded before the standing charge was"), p.get("wow-note").textContent);
}

/* ── F-065: a month with nothing settled clears the card, and no early projection ── */
console.log("\n== month card ==");
{
  const p = page();
  const econ = (month, extra) => ({ whole_house: { month, self_funded: month ? { covered_days: 3, settled_days: month.days } : null, ...extra },
    calendar_months: { year: 2030, months: [{ month_key: "2030-01", partial: true }] } });
  const full = { days: 20, bill_gbp: 100, export_gbp: 40, net_gbp: -60, in_credit: false };
  const shown = (id) => p.get(id).textContent;
  p.ctx.renderMonth(econ(full, { balance_gbp: 12 }));
  ok("the count is of days the bill was covered", shown("m-sf-sub") === "days the bill was covered");
  ok("twenty days give a projection", shown("m-proj") === "−£93.00");
  ok("the month is named from the server", shown("month-sub") === "January 2030 · 20 of 31 days settled");
  for (const [name, m] of [["null", null], ["0 days", { ...full, days: 0 }]]) {
    p.ctx.renderMonth(econ(full));
    p.ctx.renderMonth(econ(m, { balance_gbp: 12 }));
    ok("month " + name + " says so", shown("month-sub") === "January 2030: no day settled yet");
    ok("month " + name + " dashes every figure",
       ["m-net", "m-bill", "m-export", "m-proj", "m-sf"].every((id) => shown(id) === "—"));
    ok("month " + name + " clears the subs",
       ["m-net-sub", "m-days", "m-cover-sub", "m-proj-sub", "m-sf-sub"].every((id) => shown(id) === ""));
    ok("month " + name + " empties the bars",
       ["m-cover-bar", "m-days-bar", "m-sf-bar"].every((id) => p.get(id).style.width === "0%"));
    ok("month " + name + " takes off the colours",
       ["m-net", "m-proj", "m-sf"].every((id) => p.get(id).className === "mt-val"));
    ok("month " + name + " keeps the balance", shown("m-bal") === "£12.00");
  }
  for (const n of [1, 6]) {
    p.ctx.renderMonth(econ(full));
    p.ctx.renderMonth(econ({ ...full, days: n }));
    ok(n + " days: no projection", shown("m-proj") === "—" && shown("m-proj-sub") === "after 7 settled days"
       && p.get("m-proj").className === "mt-val" && shown("m-net") === "−£60.00");
  }
  ok("nothing fixed in the page claims the bill was covered",
     !/<div class="mt-sub"[^>]*>[^<]*covered/.test(html));
  p.ctx.renderMonth(econ({ days: 7, bill_gbp: 35, export_gbp: 14, net_gbp: -21, in_credit: false }));
  ok("seven days: a projection", shown("m-proj") === "−£93.00" && shown("m-proj-sub") === "bill £155.00, export £62.00");
  p.ctx.renderMonth(econ({ days: 7, bill_gbp: 35, export_gbp: 14, free_gbp: 7, net_gbp: -14, in_credit: false }));
  ok("free so far is added, not scaled up", shown("m-proj") === "−£86.00");
  ok("the line under it accounts for the credit",
     shown("m-proj-sub") === "bill £155.00, export £62.00, free hours £7.00");
  ok("days covered are a count of days", (p.ctx.renderMonth(econ(full)), shown("m-sf")) === "3 of 20" && p.get("m-sf-tile").hidden === false);
  // F-060: nought of twenty days is an ordinary winter month, not a figure to watch.
  p.ctx.renderMonth({ ...econ(full), whole_house: { ...econ(full).whole_house, self_funded: { covered_days: 0, settled_days: 20 } } });
  ok("and while it is nought it is not shown", p.get("m-sf-tile").hidden === true && /id="m-sf-tile" hidden/.test(html));
}

/* ── F-068: a settled day's gas worked out with the factor says "about" ── */
console.log("\n== gas label ==");
{
  const p = page();
  const card = { bill_gbp: 5, export_gbp: 1, net_gbp: -4, gas_gbp: 2, gas_unit_gbp: 1.5 };
  const label = (c) => text(p.ctx.billCol("x", { ...card, ...c }, null));
  ok("flagged settled day says about", label({ gas_estimated_factor: true }).includes("Gas (about) £2.00"));
  ok("an estimated day says so", label({ provisional: true, gas_estimated: true, gas_estimated_factor: true }).includes("Gas (estimated) £2.00"));
  for (const flag of [undefined, false, null, "true"]) {
    ok("no label for " + JSON.stringify(flag), label({ gas_estimated_factor: flag }).includes("Gas £2.00"));
  }
  for (const unit of [0, null, undefined]) {
    const t = label({ gas_estimated_factor: true, gas_unit_gbp: unit });
    ok("standing charge only is not about, unit " + unit, t.includes("Gas £2.00"));
  }
  ok("the help says why", html.includes("kWh worked out from a figure that changes a little each month"));
}

/* ── F-076: a page left open over New Year ── */
console.log("\n== calendar years ==");
{
  const tick = () => new Promise((r) => setTimeout(r, 5));
  function calendarPage() {
    const p = page();
    const state = { years: ["2025", "2026"], failYears: false, asked: 0 };
    p.ctx.DashUI.message = async (_cmd, o) => {
      if (o.path === "years") {
        state.asked++;
        if (state.failYears) { const e = new Error("no"); e.status = 500; throw e; }
        return { years: state.years };
      }
      return cal(Number(o.query.year));
    };
    const wrap = p.get("cal-year-tabs");
    wrap.querySelectorAll = () => [];
    p.tabs = () => (wrap.innerHTML.match(/data-year="\d+"/g) || []).map((t) => t.slice(11, -1)).join(" ");
    p.shown = () => p.get("cal-year").textContent;
    p.reply = async (y) => { p.ctx.showCalendar(cal(y)); await tick(); };
    p.tap = async (y) => { await p.ctx.switchCalYear(String(y)); await tick(); };
    p.state = state;
    return p;
  }
  const cal = (y) => ({ year: y, months: [{ month_name: "Jan", days: 0 }] });

  let p = calendarPage();
  p.state.years = ["2026"];
  await p.reply(2026);
  ok("first reply: table and tab", p.shown() === "2026" && p.tabs() === "2026");
  ok("one year is no choice, so no chooser", p.get("cal-year-tabs").hidden === true);
  await p.reply(2026);
  ok("same year: the tabs are asked for once", p.state.asked === 1);
  p.state.years = ["2026", "2027"];
  await p.reply(2027);
  ok("New Year: the table follows", p.shown() === "2027");
  ok("New Year: both tabs", p.tabs() === "2026 2027");
  ok("and with a choice of years the chooser shows", p.get("cal-year-tabs").hidden === false);

  p = calendarPage();
  await p.reply(2026);
  await p.tap(2025);
  await p.reply(2026);
  ok("a tapped year stays on screen", p.shown() === "2025");
  p.state.years = ["2025", "2026"];
  await p.reply(2027);
  ok("New Year keeps the tapped table", p.shown() === "2025");
  ok("and adds the server's new year", p.tabs() === "2025 2026 2027");
  await p.tap(2027);
  await p.reply(2028);
  ok("tapping the current year follows the server again", p.shown() === "2028");

  p = calendarPage();
  p.state.failYears = true;
  await p.reply(2026);
  ok("a failed years reply draws no tabs", p.tabs() === "");
  p.state.failYears = false;
  await p.reply(2026);
  ok("and is asked again", p.tabs() === "2025 2026");

  p = calendarPage();
  await p.reply(2026);
  await p.tap(2025);
  p.get("cal-year").textContent = "";
  await p.reply(2025);
  ok("after a tap, a reply for that year still redraws it", p.shown() === "2025");

  p = calendarPage();
  const wait = new Map();
  p.ctx.DashUI.message = (_cmd, o) => new Promise((done) => {
    if (o.path === "years") done({ years: ["2025", "2026"] });
    else wait.set(String(o.query.year), () => done(cal(Number(o.query.year))));
  });
  const first = p.ctx.switchCalYear("2024"), second = p.ctx.switchCalYear("2025");
  await tick();
  wait.get("2025")(); await second;
  wait.get("2024")(); await first;
  ok("a late reply to an earlier tap is dropped", p.shown() === "2025");

  ok("render hands the calendar over", /showCalendar\(econ\.calendar_months\);/.test(html));
}

/* ── F-057: the words are true with the plugin version that is running ── */
console.log("\n== words ==");
{
  const p = page();
  const shown = () => [...p.sems["[data-newsem]"], ...p.sems["[data-oldsem]"]]
    .filter((e) => !e.hidden).map((e) => e.words).join(" | ");
  const newWords = /free hours|Octopus&rsquo;s own half-hour readings/;
  /* What the page says before any reply, outside the version spans. */
  const body = html.slice(html.indexOf("<body"), html.indexOf("<script"))
    .replace(/<span data-newsem hidden>[\s\S]*?<\/span>/g, "")
    .replace(/\sdata-help-free="[^"]*"/g, "");
  ok("nothing fixed on the page claims the newer figures", !newWords.test(body));
  const helps = [...html.matchAll(/data-help="([^"]*)"[^>]*?data-help-free="([^"]*)"/g)]
    .map((m) => ({ help: m[1], helpFree: m[2] }));
  ok("six help texts have a free-hour sentence", helps.length === 6);
  ok("the projection's help mentions the credit",
     /data-help-title="The month at this rate"[^>]*data-help-free="[^"]*free hours credit/.test(html));
  const tip = (h) => (p.ctx.helpBody ? p.ctx.helpBody(h) : h.help);
  const tips = () => helps.map(tip).join(" ");
  const set = (econ) => p.ctx.showPluginWords && p.ctx.showPluginWords(econ);
  const sums = (extra) => ({ days: 1, ...extra });
  const periods = (extra) => ({ periods: { week: sums(extra), month: sums(extra), year: sums(extra) } });

  const older = () => shown().includes("house&rsquo;s own half-hour record")
    && !newWords.test(shown()) && !/free hours/i.test(tips());
  const newer = () => shown().includes("Octopus&rsquo;s own half-hour readings")
    && !shown().includes("record") && shown().includes("plus any free hours credit")
    && helps.every((h) => tip(h) === h.help + " " + h.helpFree);
  ok("before a reply: the older words", older());
  set(periods({ free_total_gbp: null }));
  ok("a reply with the key, null: the newer words", newer());
  set(periods({}));
  ok("a reply without the key: the older words", older());
  set(periods({ free_total_gbp: 2.5 }));
  ok("a reply with a credit: the newer words", newer());
  set({});
  ok("no periods: the older words", older());
  ok("render sets the words", /showPluginWords\(econ\);/.test(html));
  ok("the tip uses them", html.includes("helpBody(el.dataset)"));

  ok("no bill-exact claim", !/bill-exact/i.test(html));
  for (const doc of ["pages/cost.md", "pages/index.md", "index.md"]) {
    ok("no bill-exact claim in docs/" + doc,
       !/bill-exact/i.test(fs.readFileSync(path.join(HERE, "..", "docs", doc), "utf8")));
  }
  ok("the guide names the version",
     fs.readFileSync(path.join(HERE, "..", "docs", "pages", "cost.md"), "utf8").includes("5.155.0"));
}

{
  // The two charts' scales write a loss as the rest of the page does.
  const tick = vm.runInNewContext("(" + /const axisPounds = ([^\n]*);\n/.exec(html)[1] + ")");
  ok("a loss on the scale has its sign before the pound", tick(-50) === "−£50" && tick(-250) === "−£250");
  ok("nought and more have none", tick(0) === "£0" && tick(14) === "£14");
  ok("both charts use it", html.split("callback: axisPounds").length === 3 && !/callback: v => '£'/.test(html));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
