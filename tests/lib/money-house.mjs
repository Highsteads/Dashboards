// Filename:    money-house.mjs
// Description: A made-up house for the tests of Money and The whole bill: the
//              status of energy-house.mjs, the savings report that the plugin
//              itself made (tests/fixtures/money_report.json, written by
//              tests/money_made.py), a month of bills with gas in them, and
//              the bills Octopus has closed. Every figure is made up.
//
//                const h = moneyHouse({ now: "2026-12-24 17:00", edit(src) { ... } });
//                h.M.head(h.src, h.now)      MoneyView
//                h.B.days(h.src, h.now)      BillView
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import fs from "node:fs";
import { load, sourceOf, FILES } from "./energy-house.mjs";

const REPORT = JSON.parse(fs.readFileSync(new URL("../fixtures/money_report.json", import.meta.url), "utf8")).savings_report;
const DAY = 86400000, r2 = v => Math.round(v * 100) / 100, before = (ymd, n) => new Date(Date.parse(ymd) - n * DAY).toISOString().slice(0, 10);
export const copy = v => JSON.parse(JSON.stringify(v));
export const report = () => copy(REPORT);

/* One day of the whole bill. `more` changes or takes away any part before it is added up. */
export function card(more = {}) {
    const c = { import_kwh: 20, export_kwh: 8, gas_kwh: 30, electric_unit_gbp: 3.4, electric_standing_gbp: 0.6, gas_unit_gbp: 1.95, gas_standing_gbp: 0.3, export_gbp: 1.6,
                provisional: false, gas_estimated: false, gas_estimated_factor: true, ...more };
    const parts = [c.electric_unit_gbp, c.electric_standing_gbp, c.gas_unit_gbp, c.gas_standing_gbp];
    return { ...c, electric_gbp: r2(parts[0] + parts[1]), gas_gbp: r2(parts[2] + parts[3]), bill_gbp: r2(parts.reduce((t, v) => t + v, 0)),
             net_gbp: r2(c.export_gbp + (c.free_gbp || 0) - parts.reduce((t, v) => t + v, 0)), covered: false, ...more };
}
/* The whole_house block as SigenEnergyManager sends it on `ymd`: gas at £2.25 a day beside the report's own electricity. */
export function wholeHouse(ymd, rep = REPORT, { gas = 2.25 } = {}) {
    const month = rep.money.months[rep.money.months.length - 1], bill = r2(month.bill / 100 + gas * month.days);
    const out = { today: card({ provisional: true, gas_estimated: true, electric_unit_gbp: 1.94, import_kwh: 12.9, export_gbp: 1.35, export_kwh: 4.5 }), yesterday: card(), yesterday_date: before(ymd, 1),
                  day_before: card({ export_gbp: 2.5, export_kwh: 9, free_gbp: 1.2 }), day_before_date: before(ymd, 2),
                  month: { bill_gbp: bill, export_gbp: r2(month.sold / 100), days: month.days, gas_kwh: 30 * month.days, import_kwh: 460, export_kwh: 184 },
                  self_funded: { covered_days: 0, settled_days: month.days }, balance_gbp: 52.4,
                  series30: Array.from({ length: 30 }, (_, i) => ({ date: before(ymd, 30 - i), bill: 6.25, export: i % 2 ? 1.6 : 2 })) };
    if (month.free) out.month.free_gbp = r2(month.free / 100);
    out.month.net_gbp = r2(out.month.export_gbp + (out.month.free_gbp || 0) - bill);
    out.month.in_credit = out.month.net_gbp >= 0;
    out.series30[12].free = 3.04;
    return out;
}
const kind = (gbp, kwh, ours, missing = 0) => ({ gbp, kwh, units_gbp: null, standing_gbp: null, ours: { gbp: missing ? null : ours, days: 30 - missing, missing } });
/* /api/bills, read an hour before `now`: the newest bill first. */
export const bills = now => ({ read_at: Math.floor(now / 1000) - 3600, failing_since: null, bills: [
    { from: "2026-11-15", to: "2026-12-14", whole: true, waiting: [], lines: { bought: kind(160.2, 900, 159.8), sold: kind(60.1, 240, 60.3), gas: kind(70.4, 1000, 70.5) }, credits_gbp: 3.04 },
    { from: "2026-10-15", to: "2026-11-14", whole: true, waiting: [], lines: { bought: kind(120, 700, 120.25), sold: kind(80, 400, 80.05), gas: kind(30, 400, 30) }, credits_gbp: 0 },
    { from: "2026-09-15", to: "2026-10-14", whole: true, waiting: [], lines: { bought: kind(50, 300, 50), sold: kind(90, 600, 90), gas: kind(10, 100, 10) }, credits_gbp: null } ] });

/* What the two pages read. `edit` may change or take away anything of it. */
export function moneySource({ edit, gas = 2.25, ...options } = {}) {
    const { src, now, o } = sourceOf({ now: "2026-12-24 17:00", days: 2, ...options }), rep = report(), ymd = new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/London" });      // its own day, in summer too
    rep.rates.fetched = now / 1000 - 7200; rep.at = Math.floor(now / 1000) - 60;
    src.status.economics.whole_house = wholeHouse(ymd, rep, { gas });
    if (!gas) for (const k of ["today", "yesterday", "day_before"]) {
        const { electric_gbp, gas_gbp, bill_gbp, net_gbp, covered, ...parts } = src.status.economics.whole_house[k];
        src.status.economics.whole_house[k] = card({ ...parts, gas_unit_gbp: 0, gas_standing_gbp: 0, gas_kwh: 0, gas_estimated: false, gas_estimated_factor: false });
    }
    if (!gas) src.status.economics.whole_house.month.gas_kwh = 0;
    Object.assign(src, { statusErr: null, report: rep, reportAt: now - 60000, reportErr: null, bills: bills(now) });
    if (edit) edit(src, now);
    return { src, now, o };
}
export function moneyHouse(options = {}) {
    const { src, now, o } = moneySource(options), ctx = load(now, o.zone, o.config, [...FILES, "money-view.js", "bill-view.js"]);
    return { src, now, o, ctx, M: ctx.MoneyView, B: ctx.BillView };
}
/* A report with no price to compare with, as the plugin sends one. */
export function noPrice(rep, why) {
    const strip = t => { if (t) { t.std = t.better = t.steps = null; } return t; };
    const m = rep.money;
    [...m.days, ...m.months, m.seven, m.sevenBefore, m.sevenYearAgo, ...Object.values(m.periods)].forEach(strip);
    Object.assign(m, { compared: false, why, standard: null, year: null, payback: null });
    return Object.assign(rep, { empty: true, reason: why, periods: {} });
}
