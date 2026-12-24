// money_today as the plugin puts it into the status (savings_model.money_today),
// for a made-up house whose standard price is `unit` pence a kWh. Only so that
// a test of a page has one: the sum itself is test_money_today.py's.
const p = gbp => (typeof gbp === "number" ? Math.round(gbp * 100) : null);
export const NONE = { std: null, bought: null, standing: null, sold: null, cost: null, held: null, better: null, heldKwh: null, unitP: null, missing: [], event: false };

/* From the figures themselves, in pence. */
export function today(o = {}) {
    const t = { date: "2026-12-10", ...NONE, state: "ok", standing: 61, held: 0, heldKwh: 0, unitP: 25, ...o };
    if (t.cost == null && t.bought != null) t.cost = t.bought + t.standing - t.sold;
    if (t.state === "ok" && t.better == null) t.better = t.std - t.cost + t.held;
    return t;
}

/* From the rest of a status, as the plugin does. */
export function moneyToday(status, ymd, unit = 25) {
    const s = status || {}, e = (s.economics || {}).today || {}, count = s.today_summary || {}, whole = ((s.economics || {}).whole_house || {}).today || {};
    const battery = s.battery && s.battery.capacity_kwh > 0, t = { date: ymd, ...NONE, state: "ok", unitP: unit };
    t.bought = p(e.import_cost_gbp); t.sold = p(e.export_revenue_gbp); t.standing = p(whole.electric_standing_gbp) || 60;
    t.held = battery ? p(e.battery_change_gbp) : 0;
    t.heldKwh = battery ? e.battery_change_kwh ?? null : 0;
    if (t.bought != null && t.sold != null) t.cost = t.bought + t.standing - t.sold;
    if (typeof count.home_kwh === "number") t.std = Math.round(count.home_kwh * unit + 60);
    t.missing = [["import", t.bought], ["export", t.sold], ["house", t.std], ["battery", t.held]].filter(x => x[1] == null).map(x => x[0]);
    if (t.missing.length || count.partial) t.state = "partial";
    else t.better = t.std - t.cost + t.held;
    return t;
}
