// Filename:    energy.mjs
// Description: The energy and the money of the made-up house of the guide's
//              pictures. One small model (tests/lib/energy-house.mjs) runs the
//              solar panels, the battery and the meter by the half hour from
//              the day they were fitted until the moment of the picture, and
//              every page's figures are taken from that one run: the day so
//              far, the days on record, the months, the plan. The money is
//              worked out from the same half hours by the plugin's own savings
//              model (money.py). Every figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { at, clockOf, sourceOf, TARIFFS, HOUR, DAY } from "../../tests/lib/energy-house.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ZONE = "Europe/London", FITTED = "2025-03-03", BATTERY_KWH = 16, PANELS_KWP = 6, RESERVE = 10;
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4;
export const ymdOf = ms => clockOf(ms, ZONE).ymd;
export const addDays = (ymd, n) => new Date(Date.parse(ymd + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const iso = ms => new Date(ms).toISOString().replace(".000Z", "+00:00");
/* A made-up number from 0 to 1 that is always the same for the same words. */
export function chance(...words) {
    let h = 2166136261;
    for (const c of words.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
}

/* ── the weather and the household ───────────────────────────────────────── */
const yearDay = ymd => (Date.parse(ymd + "T12:00:00Z") - Date.UTC(2025, 11, 31, 12)) / DAY;
const season = ymd => Math.sin(2 * Math.PI * (yearDay(ymd) - 80) / 365);                  // -1 at midwinter, 1 at midsummer
/* When the sun is up on a day, as moments. */
export function daylight(ymd) {
    const noon = Date.parse(ymd + "T12:08:00Z"), half = (6 + 2.35 * season(ymd)) * HOUR;
    return { rise: noon - half, set: noon + half };
}
const FINE = { "2026-04-18": 0.55, "2026-04-19": 0.9, "2026-04-20": 0.35, "2026-04-21": 0.75, "2026-04-22": 0.8, "2026-04-23": 0.62 };
export const bright = ymd => FINE[ymd] ?? 0.22 + 0.7 * chance("sky", ymd);
/* What the panels make in an hour of the house's clock that begins at `a`, in kW. */
export function sunKw(hour, a) {
    const ymd = ymdOf(a), { rise, set } = daylight(ymd), t = (Math.floor(a / HOUR) * HOUR + HOUR / 2 - rise) / (set - rise);
    if (t <= 0 || t >= 1) return 0;
    const top = PANELS_KWP * (0.44 + 0.2 * season(ymd));
    return top * Math.sin(Math.PI * t) ** 1.35 * bright(ymd) * (0.9 + 0.2 * chance("cloud", ymd, hour));
}
const BY_HOUR = [0.24, 0.22, 0.22, 0.21, 0.21, 0.22, 0.3, 0.62, 0.55, 0.38, 0.36, 0.4, 0.55, 0.42, 0.36, 0.38, 0.55, 0.95, 1.05, 0.72, 0.62, 0.58, 0.46, 0.32];
export const useKw = (hour, a) => a === undefined ? BY_HOUR[hour] : BY_HOUR[hour] * (1.12 - 0.17 * season(ymdOf(a))) * (0.88 + 0.28 * chance("use", ymdOf(a), hour));
/* How full the battery is made between 2am and 5am: less, the longer the day. */
const fillPct = a => Math.round(51 - 34 * season(ymdOf(a)));
export const gasKwh = ymd => r1((19 - 14 * season(ymd)) * (0.8 + 0.4 * chance("gas", ymd)));
const GAS_P = 6.2, GAS_STANDING_P = 31;

/* ── what was paid on top ────────────────────────────────────────────────── */
const EVENTS = [["2025-11-18 17:00", 3.9], ["2025-12-09 17:30", 4.4], ["2026-01-14 17:00", 4.2], ["2026-02-05 17:30", 3.8], ["2026-03-10 18:00", 4.5], ["2026-04-14 17:00", 4.1]];          // Axle's, an hour each, £1 a kWh
const TOP_UPS = [["2025-11", 4.6], ["2025-12", 5.1], ["2026-01", 5.8], ["2026-02", 6.2], ["2026-03", 5.5]];
const FREE = [["2025-09-21 13:00", "2025-09-25", 2.35], ["2025-11-16 13:00", "2025-11-20", 2.7], ["2026-02-15 13:00", "2026-02-19", 2.45], ["2026-03-15 13:00", "2026-03-19", 2.6], ["2026-04-12 13:00", "2026-04-16", 2.55]];
const WAITS = ["2026-04-19 13:00", 2.5], AHEAD = "2026-04-26 13:00";
const hourOf = t => ({ start: iso(at(t, ZONE)), end: iso(at(t, ZONE) + HOUR) });

function priceAt(side, min) {
    for (const t of side.tiers) for (const w of t.windows) {
        const [a, b] = [w.start, w.end].map(x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3)));
        if (a < b ? min >= a && min < b : min >= a || min < b) return t.p;
    }
    return 0;
}

/* energy(ms) the house's energy at that moment:
     src     what the pages read: status, plan, days, half hours (energy-house.mjs)
     report  the savings report, by the plugin's own model
     vpp, bills, sync, patterns   the battery manager's other replies           */
export function energy(now) {
    const today = ymdOf(now), days = Math.round((Date.parse(today) - Date.parse(FITTED)) / DAY), yesterday = addDays(today, -1);
    const { rise, set } = daylight(today), wall = clockOf(now, ZONE);
    const free = [...FREE.map(f => f[0]), WAITS[0]];
    const { src } = sourceOf({ now, zone: ZONE, battery: BATTERY_KWH, level: 45, reserve: RESERVE, sun: sunKw, use: useKw, fill: fillPct, keep: 40, tariff: "flux", days, hours: (days + 1) * 24, asked: 24, free, sets: 2 });
    const st = src.status, T = TARIFFS.flux, nextRise = now < rise ? rise : daylight(addDays(today, 1)).rise;

    // The panels: two sides of a roof, the east one with less of the afternoon.
    const share = Math.max(0.15, Math.min(0.85, 0.5 + 0.09 * (wall.min / 60 - 13))), watts = st.solar.power_w, west = Math.round(watts * share);
    const byHour = st.hourly_forecast, forecast = h => r2(sunKw(h, at(`${today} ${String(h).padStart(2, "0")}:00`, ZONE)) * 1.04);
    Object.keys(byHour).forEach((k, i) => { byHour[k] = forecast(i); });
    const whole = Object.values(byHour).reduce((t, v) => t + v, 0), hoursDone = Array.from({ length: 24 }, (_, h) => [h, sunKw(h, at(`${today} ${String(h).padStart(2, "0")}:00`, ZONE))]).filter(([h]) => h * 60 <= wall.min);
    const top = hoursDone.reduce((m, x) => (x[1] > m[1] ? x : m), [0, 0]);
    const tomorrow = Array.from({ length: 24 }, (_, h) => sunKw(h, at(`${addDays(today, 1)} ${String(h).padStart(2, "0")}:00`, ZONE))).reduce((t, v) => t + v, 0);
    const kwp = [["East roof", 3], ["West roof", 3]];
    Object.assign(st.solar, { from_arrays: true, today_kwh: r1(whole), tomorrow_kwh: r1(tomorrow), total_kwp: PANELS_KWP, peak_w: Math.round(top[1] * 1000), peak_time: `${String(top[0]).padStart(2, "0")}:35`,
        remaining_kwh: r2(Object.keys(byHour).reduce((t, k, h) => t + byHour[k] * Math.max(0, Math.min(1, (h * 60 + 60 - wall.min) / 60)), 0)), lifetime_kwh: Math.round(src.days.reduce((t, d) => t + d.pv_kwh, 0) + st.solar.actual_today_kwh),
        strings: kwp.map(([label, k], i) => { const w = i ? west : watts - west, v = w ? 318 + 6 * i : 0; return { n: i + 1, label, v, a: v ? r1(w / v) : 0, w, kwp: k }; }) });
    Object.assign(st.battery, { temp_c: 19.4, temp_max_c: 20.1, temp_min_c: 18.6, soh_pct: 99.4, cell_v: 3.33, pack_count: 2 });
    Object.assign(st.battery.pack_balance, { spread_c: 1.5, middle_c: 19.4, hot_gap_c: 0.7, cold_gap_c: 0.8 });
    Object.assign(st.inverter_health, { pcs_temp_c: 38.5, insulation_mohm: 2.1 });
    Object.assign(st.grid_quality, { voltage_v: 241.6, current_a: r1(Math.abs(st.grid.power_w) / 241.6) });
    const soc = src.slots.filter(s => s.t.slice(0, 10) === today).map(s => s.soc_end).concat(st.battery.soc_pct || []);
    Object.assign(st.today_summary, { peak_soc: Math.max(...soc), min_soc: Math.min(...soc), self_suff: r1(100 - 100 * Math.min(1, st.today_summary.import_kwh / st.today_summary.home_kwh)) });
    // The level at sunrise, off the same plan as the page draws.
    const dark = src.plan.slots.filter(s => Date.parse(s.end) <= nextRise + 1800000), atRise = dark[dark.length - 1];
    Object.assign(st.decision, { dawn_at: iso(nextRise), soc_at_dawn_pct: atRise.socEndPct, soc_at_dawn_kwh: r1(atRise.socEndPct / 100 * BATTERY_KWH), soc_at_dawn_after_charge: dark.some(s => s.action === "charge" && s.batteryKwh > 0.05),
                                  dawn_viable: Math.min(...dark.map(s => s.socEndPct)) > RESERVE });

    // Paid on top: Axle's events, Octopus's free hours.
    const paid = EVENTS.reduce((t, e) => t + e[1], 0), topUps = TOP_UPS.reduce((t, e) => t + e[1], 0);
    const vpp = { lifetime_gbp: r2(paid + topUps), available_gbp: r2(paid + topUps), withdraw_threshold_gbp: 10, can_withdraw: true, by_kind: { events_gbp: r2(paid), top_ups_gbp: r2(topUps), other_gbp: 0, withdrawals_gbp: 0 },
        rows_total_gbp: r2(paid + topUps), balance_behind_gbp: null, events_total: EVENTS.length, events_settled: EVENTS.length, events_pending: 0, events_opted_out: 0, month_to_date_gbp: EVENTS[EVENTS.length - 1][1], axle_age_days: 0.2, load_error: null,
        next_event: null, state: "idle", active: false, rate_per_kwh: 1,
        events: EVENTS.map(([t, kwh]) => ({ ...hourOf(t), start_local: "", end_local: "", settled: true, paid_gbp: kwh, paid_kwh: kwh, our_kwh: r1(kwh + 0.1), run_kwh: r1(kwh + 0.1), in_window: true, outside_kwh: null, diff_kwh: 0.1, opted_out: false })).reverse() };
    st.vpp = { state: "idle", active: false, event_str: "", next_event: null, api_status: "OK", earnings: { lifetime_gbp: vpp.lifetime_gbp, available_gbp: vpp.available_gbp, month_to_date_gbp: vpp.month_to_date_gbp, events_gbp: r2(paid), events_pending: 0, can_withdraw: true, age_days: 0.2, balance_behind_gbp: null } };
    const claim = (t, state, gbp, on) => ({ date: t.slice(0, 10), state, ...hourOf(t), windows: [hourOf(t)], hours: 1, kwh: r1(gbp * 4), kwh_source: "meter", rate_p: [25], expected_p: gbp * 100, paid_p: on ? gbp * 100 : 0, owed_p: on ? 0 : gbp * 100,
                                              days_waiting: 3, credits: on ? [{ date: on, pence: gbp * 100 }] : [], other_credits: [] });
    const was = (t, gbp) => ({ id: "h " + t, ...hourOf(t), direction: "WEEKEND_HAPPY_HOUR", status: "DONE", results: "SUCCESS", points: 0, pence: gbp * 100, energy_delta_kwh: null, baseline_kwh: null, consumption_kwh: null, energy_used_kwh: r1(gbp * 4), co2_g: null, results_set_at: null });
    st.octopus_sessions = { windows: [], next_start: iso(at(AHEAD, ZONE)), upcoming: [{ id: "f1", ...hourOf(AHEAD), points: 0, direction: "WEEKEND_HAPPY_HOUR", joined: true, capacity: "AVAILABLE" }], token_balance: 2, points_balance: 1600,
        history: [was(WAITS[0], WAITS[1]), ...FREE.slice().reverse().map(f => was(f[0], f[2]))], free_hour_credits: [claim(WAITS[0], "awaiting", WAITS[1]), ...FREE.slice().reverse().map(f => claim(f[0], "paid", f[2], f[1]))] };

    // The sun's own forecast file (weather.json) and the money.
    Object.assign(src.forecast, { sunrise: rise / 1000, sunset: set / 1000 });
    const slotsAll = src.slots.slice();
    const rates = new Map(), rate = (hms, side) => { const m = Number(hms.slice(0, 2)) * 60 + Number(hms.slice(3, 5)); return priceAt(side, m); };
    const ofDay = new Map(); slotsAll.forEach(s => { const d = s.start.slice(0, 10); if (!ofDay.has(d)) ofDay.set(d, []); ofDay.get(d).push(s); });
    const records = src.days.map((d, i) => {
        const l = ofDay.get(d.date) || [], sum = (k, side) => l.reduce((t, s) => t + s[k] * rate(s.start.slice(11), side), 0), bought = sum("import_kwh", T.import_side), sold = sum("export_kwh", T.export_side);
        rates.set(d.date, [bought, sold]);
        return { ...d, month: d.date.slice(0, 7), tariff: "flux", rate_today_p: d.grid_import_kwh ? r4(bought / d.grid_import_kwh) : 0, import_rate_basis: "metered", grid_only_rate_p: 25, export_rate_p: d.grid_export_kwh ? r4(sold / d.grid_export_kwh) : 0, export_rate_basis: "metered",
                 pv_forecast_kwh: r1(d.pv_kwh * (0.86 + 0.3 * chance("forecast", d.date))), elec_standing_p_day: 60, energy_partial: false, away: false, peak_soc: Math.max(...l.map(s => s.soc_end), 0), min_soc: Math.min(...l.map(s => s.soc_end), 100),
                 ...(d.date < yesterday ? { cost_settled: true, elec_unit_cost_gbp: r2(bought / 100), elec_standing_gbp: 0.6, export_revenue_gbp: r2(sold / 100) } : {}) };
    });
    src.days = records;
    const asked = { today, zone: ZONE, capacity: BATTERY_KWH, daily: records, status: st, fetched: Math.floor(now / 1000) - 7200,
        slots: slotsAll.filter(s => s.start.slice(0, 10) < today).map(s => ({ ...s, end: s.t, import_rate_p: rate(s.start.slice(11), T.import_side) })), exportTiers: T.export_side.tiers,
        settings: { systemCost: 14800, installDate: FITTED, quoteAnnualSaving: 1500, quoteAnnualKwh: 4900, quotePaybackYears: 10, exportLimitKw: 5 },
        events: [...EVENTS.map(([t, kwh]) => ({ type: "flex event", ...hourOf(t), pence: Math.round(kwh * 100), kwh: -kwh })), ...TOP_UPS.map(([m, gbp]) => ({ type: "Monthly Top-up", start: m + "-01T00:00:00+00:00", end: m + "-28T23:59:59+00:00", pence: Math.round(gbp * 100), kwh: null }))],
        credits: FREE.map(([t, on, gbp]) => ({ date: on, pence: Math.round(gbp * 100), for: t.slice(0, 10) })), waiting: [WAITS[0].slice(0, 10)] };
    const money = spawnSync("python3", [path.join(HERE, "money.py")], { input: JSON.stringify(asked), encoding: "utf8", maxBuffer: 64e6 });
    if (money.status !== 0) throw new Error("money.py: " + money.stderr);
    const { report, money_today } = JSON.parse(money.stdout);
    report.at = Math.floor(now / 1000) - 60;

    // The whole bill: the report's own electricity, with gas beside it.
    const perDay = Object.fromEntries(report.money.days.map(d => [d.date, d])), gasOf = d => r2(gasKwh(d) * GAS_P / 100);
    const card = (d, parts, more = {}) => { const c = { ...parts, gas_kwh: gasKwh(d), electric_standing_gbp: 0.6, gas_unit_gbp: gasOf(d), gas_standing_gbp: GAS_STANDING_P / 100, provisional: false, gas_estimated: false, gas_estimated_factor: false, covered: false, ...more };
        c.electric_gbp = r2(c.electric_unit_gbp + 0.6); c.gas_gbp = r2(c.gas_unit_gbp + c.gas_standing_gbp); c.bill_gbp = r2(c.electric_gbp + c.gas_gbp); c.net_gbp = r2(c.export_gbp + (c.free_gbp || 0) - c.bill_gbp); c.covered = c.export_gbp >= c.bill_gbp; return c; };
    const past = (d, more) => { const r = records.find(x => x.date === d), p = perDay[d]; return card(d, { import_kwh: r.grid_import_kwh, export_kwh: r.grid_export_kwh, electric_unit_gbp: r2((p.bill - p.standing) / 100), export_gbp: r2(p.sold / 100), ...(p.free ? { free_gbp: r2(p.free / 100) } : {}) }, more); };
    const e = st.economics.today, mth = report.money.months[report.money.months.length - 1], inMonth = records.filter(r => r.date >= mth.from && r.date <= mth.to), gasMonth = inMonth.reduce((t, r) => t + gasOf(r.date) + GAS_STANDING_P / 100, 0);
    const month = { bill_gbp: r2(mth.bill / 100 + gasMonth), export_gbp: r2(mth.sold / 100), days: mth.days, gas_kwh: r1(inMonth.reduce((t, r) => t + gasKwh(r.date), 0)), import_kwh: r1(mth.kwh.bought), export_kwh: r1(mth.kwh.sold), ...(mth.free ? { free_gbp: r2(mth.free / 100) } : {}) };
    month.net_gbp = r2(month.export_gbp + (month.free_gbp || 0) - month.bill_gbp); month.in_credit = month.net_gbp >= 0;
    st.economics.whole_house = { today: card(today, { import_kwh: st.today_summary.import_kwh, export_kwh: st.today_summary.export_kwh, electric_unit_gbp: e.import_cost_gbp, export_gbp: e.export_revenue_gbp }, { provisional: true, gas_estimated: true, gas_kwh: gasKwh(yesterday), gas_unit_gbp: gasOf(yesterday) }),
        yesterday: past(yesterday, { provisional: true }), yesterday_date: yesterday, day_before: past(addDays(today, -2)), day_before_date: addDays(today, -2), month, balance_gbp: 38.6, self_funded: { covered_days: inMonth.filter(r => past(r.date).covered).length, settled_days: inMonth.length },
        series30: report.money.days.map(p => ({ date: p.date, bill: r2(p.bill / 100 + gasOf(p.date) + GAS_STANDING_P / 100), export: r2(p.sold / 100), ...(p.free ? { free: r2(p.free / 100) } : {}) })) };
    st.money_today = money_today;
    const line = (gbp, kwh) => ({ gbp: r2(gbp), kwh: r1(kwh), units_gbp: null, standing_gbp: null, ours: { gbp: r2(gbp), days: 0, missing: 0 } });
    const bill = m => { const l = records.filter(r => r.month === m), n = l.length, t = k => l.reduce((x, r) => x + r[k], 0), lines = { bought: line(t("elec_unit_cost_gbp") + 0.6 * n, t("grid_import_kwh")), sold: line(t("export_revenue_gbp"), t("grid_export_kwh")), gas: line(l.reduce((x, r) => x + gasOf(r.date) + GAS_STANDING_P / 100, 0), l.reduce((x, r) => x + gasKwh(r.date), 0)) };
        Object.values(lines).forEach((v, i) => { v.ours.days = n; v.ours.gbp = r2(v.gbp + [0.04, -0.03, 0.06][i]); });
        return { from: l[0].date, to: l[n - 1].date, whole: true, waiting: [], lines, credits_gbp: r2(FREE.filter(f => f[1].slice(0, 7) === m).reduce((x, f) => x + f[2], 0)) }; };
    const months = [1, 2, 3].map(n => { const [y, m] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); });
    const bills = { read_at: Math.floor(now / 1000) - 9000, failing_since: null, bills: months.map(bill) };
    // What the inverter counted as sold beside what Octopus did, a day at a time.
    const rows = records.slice(-9, -2).map(r => { const diff = r2(-0.06 + 0.12 * chance("sync", r.date)); return { date: r.date, sigen_kwh: r.grid_export_kwh, octopus_kwh: r2(r.grid_export_kwh - diff), diff_kwh: diff, diff_pct: r1(100 * diff / Math.max(r.grid_export_kwh, 1)), slots: 48, status: "ok" }; });
    const worst = rows.reduce((m, x) => (Math.abs(x.diff_pct) > Math.abs(m.diff_pct) ? x : m)), sync = { computed_at: iso(now - 5 * HOUR), window_days: 7, settle_days: 2, tolerance_pct: 3, rows, available: true, reason: "",
        summary: { days_compared: rows.length, days_unsettled: 0, days_partial: 0, avg_diff_pct: r2(rows.reduce((t, x) => t + Math.abs(x.diff_pct), 0) / rows.length), worst: { date: worst.date, diff_pct: worst.diff_pct }, all_within_tolerance: true } };
    const errs = records.slice(-7).map(r => (r.pv_forecast_kwh - r.pv_kwh) / r.pv_kwh);
    st.forecast_accuracy = { days: 7, mape_pct: r1(100 * errs.reduce((t, v) => t + Math.abs(v), 0) / 7), mean_factor: r2(1 - errs.reduce((t, v) => t + v, 0) / 7), over_count: errs.filter(v => v > 0).length, under_count: errs.filter(v => v <= 0).length };
    return { src, report, vpp, bills, sync, patterns: src.patterns, first: { date: today, kwh: r1(whole * 0.97), at: iso(at(today + " 00:50", ZONE)) }, slotsAll };
}
