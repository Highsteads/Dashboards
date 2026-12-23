// Filename:    test_sigen_flow_bridge.mjs
// Description: Node contract test for SigenFlowBridge (sigen-flow-bridge.js),
//              the stand-in `hass` that runs the vendored Sigenergy Flow Card
//              on the Flow page (3.66.0). The status fixture is shaped as
//              SigenEnergyManager's /api/status returns it (measured
//              29-10-2026); slots as /api/history; daily as /api/daily.
// Author:      CliveS & Claude Opus 5.5
// Date:        29-10-2026
// Version:     1.0
//
// Run: node tests/test_sigen_flow_bridge.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ctx = { window: {}, console, Intl, Date, Math, JSON };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "sigen-flow-bridge.js"), "utf8"), ctx);
const B = ctx.window.SigenFlowBridge;
const T = B._t;
const E = B.E;
const CARD = fs.readFileSync(path.join(PAGES, "sigenergy-flow-card.js"), "utf8");

const STATUS = {
    battery: { soc_pct: 57.2, power_w: -388, capacity_kwh: 35.04 },
    solar: { power_w: 388, lifetime_kwh: 8847.36, strings: [
        { n: 1, label: "West", v: 194.5, a: 0.46, w: 89 },
        { n: 2, label: "East", v: 265.8, a: 1.03, w: 274 },
    ] },
    grid: { power_w: 4 },
    home: { load_w: 780 },
    today_summary: { pv_kwh: 0.29, import_kwh: 16.91, export_kwh: 0.01,
                     battery_charge_kwh: 14.22, battery_discharge_kwh: 4.32 },
    hourly_forecast: { "08:00": 0.5, "09:00": 2.11, "23:00": 0.0 },
};
const NOW = new Date(2026, 9, 29, 9, 0, 0).getTime();
const stamp = (h, m) => `2026-10-29T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:12`;

// ── every entity the bridge writes is one his card actually reads ─────────
for (const [key, id] of Object.entries(E)) {
    if (key === "sun") continue;
    check(CARD.includes(`'${id}'`), `card reads ${id} (${key})`);
}
check(CARD.includes("sensor.sigen_inverter_pv${n}_${key}"), "card's PV string pattern is still sensor.sigen_inverter_pv<n>_<key>");

// ── states ────────────────────────────────────────────────────────────────
{
    const s = T.buildStates({ status: STATUS, nowMs: NOW });
    checkEq(s[E.pv].state, "388", "solar watts");
    checkEq(s[E.battery].state, "-388", "battery negative while discharging, as the card wants");
    checkEq(s[E.gridImport].state, "4", "grid import from a positive grid reading");
    checkEq(s[E.gridExport].state, "0", "no export while importing");
    checkEq(s[E.home].state, "780", "house load");
    checkEq(s[E.capacity].state, "35.04", "battery capacity in kWh");
    checkEq(s[E.dayCharge].state, "14.22", "today's battery charge");
    checkEq(s["sensor.sigen_inverter_pv2_power"].state, "274", "second string power");
    checkEq(s["sensor.sigen_inverter_pv1_daily_energy"].state, "unavailable", "no string energy given: unavailable, never 0");
    check(!s[E.acPower], "no Zappi: no AC charger on the picture");
    check(!s[E.weather], "no weather.json: no weather");
    const exp = T.buildStates({ status: { ...STATUS, grid: { power_w: -2500 } }, nowMs: NOW });
    checkEq(exp[E.gridExport].state, "2500", "export from a negative grid reading");
    checkEq(exp[E.gridImport].state, "0", "no import while exporting");
    const blank = T.buildStates({ status: {}, nowMs: NOW });
    checkEq(blank[E.pv].state, "unavailable", "a missing reading is unavailable, never 0");
}

// ── the Zappi ───────────────────────────────────────────────────────────
{
    const zappi = (states, top = {}) => [Object.assign({ id: 9, name: "Zappi", enabled: true, errorState: "",
        pluginId: "com.clives.indigoplugin.zappi", deviceTypeId: "zappi",
        states: Object.assign({ online: "True", lastReport: "2026-10-29 08:59:00", plugState: "unplugged",
                                chargeState: "paused", chargePowerW: 0 }, states) }, top)];
    checkEq(T.chargerReading(zappi({}), NOW).words, "No car", "unplugged reads No car");
    const ch = T.chargerReading(zappi({ plugState: "connected", chargeState: "charging", chargePowerW: 7000 }), NOW);
    checkEq(ch.watts, 7000, "charging power");
    checkEq(ch.words, "Charging", "charging words");
    check(!/-/.test(ch.words), "no hyphen: the card shows only the part before one");
    checkEq(T.chargerReading(zappi({ online: "False" }), NOW).watts, null, "string False is offline, not truthy");
    checkEq(T.chargerReading(zappi({ lastReport: "2026-10-29 08:40:00" }), NOW).words, "Not reachable", "a report 20 minutes old is held back");
    const s = T.buildStates({ status: STATUS, charger: ch, nowMs: NOW });
    checkEq(s[E.home].state, "0", "the car's draw comes off the house load (clamped at 0)");
    checkEq(s[E.acPower].state, "7000", "charger power on the picture");
    checkEq(T.chargerReading([], NOW), null, "no Zappi device: null");
}

// ── HOME breakdown ─────────────────────────────────────────────────────
{
    const loads = T.homeLoads([
        { id: 1, name: "Kettle Plug", states: { powerWatts: "1800" } },
        { id: 2, name: "Garage Mains Meter", states: { powerWatts: "300" } },
        { id: 3, name: "Sigen Inverter", pluginId: "com.clives.indigoplugin.sigenergy-energy-manager", states: { power: 5 } },
        { id: 4, name: "Lamp", states: { onOffState: true } },
        { id: 5, name: "Fridge", enabled: false, states: { powerWatts: 90 } },
        { id: 6, name: "Freezer", states: { curEnergyLevel: -0.5 } },
    ]);
    checkEq(loads.map(l => l.name).join(","), "Freezer,Kettle Plug", "metered loads only; mains, Sigen, unmetered and disabled left out");
    checkEq(loads[0].watts, 0, "a negative reading is clamped to 0");
    const s = T.buildStates({ status: STATUS, loads, nowMs: NOW });
    checkEq(s["sensor.indigo_1_power"].state, "1800", "a load becomes an entity the card can list");
}

// ── weather ────────────────────────────────────────────────────────────
{
    checkEq(T.condition("01d"), "sunny", "clear day");
    checkEq(T.condition("01n"), "clear-night", "clear night");
    checkEq(T.condition("10n"), "rainy", "rain");
    checkEq(T.condition("50d"), "fog", "mist");
    checkEq(T.condition("zz"), null, "unknown icon: null");
    const rise = new Date(2026, 9, 29, 7, 6).getTime() / 1000, set = new Date(2026, 9, 29, 16, 37).getTime() / 1000;
    const s = T.buildStates({ status: STATUS, weather: { now_icon: "03d", sunrise: String(rise), sunset: String(set) },
                              outdoorC: 8.53, nowMs: NOW });
    checkEq(s[E.weather].state, "cloudy", "weather condition");
    checkEq(s[E.weather].attributes.temperature, 8.5, "temperature to one place");
    checkEq(s[E.sun].state, "above_horizon", "between sunrise and sunset");
    const night = T.buildStates({ status: STATUS, weather: { now_icon: "03n", sunrise: String(rise), sunset: String(set) }, nowMs: NOW + 9 * 3600e3 });
    checkEq(night[E.sun].state, "below_horizon", "after sunset");
    const f = T.outdoorC([{ name: "Indoor", states: { temperature: 70, humidity: 40, dewPoint: 50, temperatureUnit: "F" } },
                          { name: "Outdoor", states: { temperature: 50, humidity: 80, dewPoint: 45, temperatureUnit: "F" } }],
                         { tempC: (v, st) => /f/i.test(st.temperatureUnit) ? (v - 32) / 1.8 : v });
    checkEq(Math.round(f), 10, "the outdoor sensor, converted from F");
}

// ── location from sun times reproduces those times ───────────────────────
{
    const rise = Date.UTC(2026, 9, 29, 7, 3, 58), set = Date.UTC(2026, 9, 29, 16, 37, 50);
    const loc = T.locate(rise, set);
    check(loc && loc.latitude > 50 && loc.latitude < 60, "latitude in the north of England");
    check(loc && Math.abs(loc.longitude + 1.8) < 0.3, "longitude near 1.8 W");
    const s = T.solarDay((rise + set) / 2);
    const half = T.halfDayDeg(loc.latitude, s.dec) * 8;   // minutes of daylight
    check(Math.abs(half - (set - rise) / 60000) < 2, "the found latitude gives the same day length");
    checkEq(T.locate(0, 0), null, "no times: no location");
    const south = T.locate(Date.UTC(2026, 9, 29, 19, 0), Date.UTC(2026, 9, 30, 8, 30));
    check(south && south.latitude < 0, "a long day in October is the southern hemisphere");
}

// ── history and statistics ───────────────────────────────────────────────
const SLOTS = [
    { t: stamp(0, 33), soc_end: 50, pv_kwh: 0, import_kwh: 3.0, export_kwh: 0, home_kwh: 0.5 },
    { t: stamp(1, 3), soc_end: 55, pv_kwh: 0, import_kwh: 0.2, export_kwh: 0, home_kwh: 0.4 },
    { t: "nonsense" },
];
{
    const figs = T.slotFigures(SLOTS);
    checkEq(figs.length, 2, "an unreadable slot is dropped");
    checkEq(figs[0].charge, 2.5, "battery charge is the balance");
    checkEq(figs[1].discharge, 0.2, "battery discharge is the balance");
    checkEq(figs[0].end - figs[0].start, 1800000, "slot t is its end, half an hour after its start");

    const from = new Date(2026, 9, 29).toISOString();
    const q = `history/period/${encodeURIComponent(from)}?filter_entity_id=${encodeURIComponent([E.pv, E.battery, E.soc, "sensor.unknown"].join(","))}&minimal_response&no_attributes`;
    const h = T.historyPeriod(q, figs, null, null);
    checkEq(h.length, 3, "one list per known entity, unknown ones left out");
    checkEq(h[1][0].state, "5000", "2.5 kWh in half an hour is 5 kW of charging");
    checkEq(h[1][0].entity_id, E.battery, "each row names its entity");
    checkEq(h[2][1].state, "55", "SOC at the slot end");

    const hours = Array(24).fill(null); hours[9] = [0.1, 0.2, 0.3, 0.4];
    const hp = T.historyPeriod(`history/period/${encodeURIComponent(from)}?filter_entity_id=${encodeURIComponent("sensor.sigen_inverter_pv3_power")}`, figs, { hours }, null);
    checkEq(hp[0].length, 1, "string power only for hours that have it");
    checkEq(hp[0][0].state, "300", "0.3 kWh in an hour is 300 W");

    const day = new Date(2026, 9, 29);
    const st = T.statistics({ start_time: day.toISOString(), end_time: new Date(day.getTime() + 86400e3).toISOString(),
                              statistic_ids: [E.statImport, E.statCharge, "sensor.x"], period: "5minute", types: ["change"] }, figs, null);
    checkEq(st[E.statImport].map(r => r.change).join(","), "3,0.2", "a day's import per slot");
    checkEq(st[E.statCharge][0].change, 2.5, "a day's charge per slot");
    check(!st["sensor.x"], "an unknown statistic is left out");

    const DAILY = [{ date: "2026-10-27", pv_kwh: 5, grid_import_kwh: 10 }, { date: "2026-10-28", pv_kwh: 6, grid_import_kwh: 11 },
                   { date: "2026-09-01", pv_kwh: 40 }];
    const wk = T.statistics({ start_time: new Date(2026, 9, 26).toISOString(), end_time: new Date(2026, 10, 2).toISOString(),
                              statistic_ids: [E.statPv], period: "hour", types: ["change"] }, [], DAILY);
    checkEq(wk[E.statPv].map(r => r.change).join(","), "5,6", "a week from the daily records, outside days left out");

    // F-050: days with no battery record are written down as nought. A record
    // as SigenEnergyManager sends it, its level going from 94.5% to 70.5%.
    const levels = [[0, 0, 94.5, 70.5], [0, 0.02, 90, 60], [null, null, 80, 40], [0, 0, 50, 50], [0, 0, 52, 49], [0, 0, null, null], [9.3, 0, 97, 77.6], [12, 11, 100, 15]];
    const recs = levels.map(([c, d, hi, lo], i) => ({ date: `2026-10-${10 + i}`, pv_kwh: 1, battery_charge_kwh: c, battery_discharge_kwh: d, peak_soc: hi, min_soc: lo }));
    const told = T.statistics({ start_time: new Date(2026, 9, 10).toISOString(), end_time: new Date(2026, 9, 18).toISOString(), period: "day", types: ["change"], statistic_ids: [E.statPv, E.statCharge, E.statDischarge] }, [], recs);
    const days = id => told[id].map(r => new Date(r.start).getDate() + (r.missed ? "!" : "") + " " + r.change).join(", ");
    checkEq(days(E.statCharge), "10! 0, 11! 0, 12! 0, 13 0, 14 0, 15 0, 16 9.3, 17 12", "a day whose level moved with nothing written against it is marked, and no other");
    checkEq(days(E.statDischarge), "10! 0, 11! 0.02, 12! 0, 13 0, 14 0, 15 0, 16 0, 17 11", "with what little it did record left as it was");
    checkEq(days(E.statPv), "10 1, 11 1, 12 1, 13 1, 14 1, 15 1, 16 1, 17 1", "and the day's other figures are not");
    checkEq(Object.keys(T.statistics({ start_time: day.toISOString(), end_time: new Date(day.getTime() + 86400e3).toISOString(),
                                      statistic_ids: [E.pv], period: "5minute", types: ["mean"] }, figs, null)).length,
            0, "5-minute means refused, so the card asks by the hour");
    const mean = T.statistics({ start_time: day.toISOString(), end_time: new Date(day.getTime() + 86400e3).toISOString(),
                                statistic_ids: [E.home], period: "hour", types: ["mean"] }, figs, null);
    checkEq(mean[E.home].length, 1, "hourly means: both slots start in the midnight hour");
    checkEq(mean[E.home][0].mean, 900, "the hour's mean of 1 kW and 0.8 kW");
}

// ── each record is divided by its own length ─────────────────────────────
{
    const rec = (from, to, extra) => Object.assign({ start: from && stamp(...from), t: stamp(...to), home_kwh: 0.2 }, extra);
    const day = new Date(2026, 9, 29), next = new Date(2026, 9, 30);
    const power = slots => {
        const h = T.historyPeriod(`history/period/${encodeURIComponent(day.toISOString())}?filter_entity_id=${encodeURIComponent(E.home)}`,
                                  T.slotFigures(slots), null, null);
        return h[0].map(p => Number(p.state));
    };
    const [short] = power([rec([19, 35], [19, 45])]);
    checkEq(short, 1200, "0.2 kWh in ten minutes is 1.2 kW");
    const h = T.historyPeriod(`history/period/${encodeURIComponent(day.toISOString())}?filter_entity_id=${encodeURIComponent(E.home)}`,
                              T.slotFigures([rec([19, 35], [19, 45])]), null, null);
    checkEq(h[0][0].last_changed, new Date(2026, 9, 29, 19, 40, 12).toISOString(), "drawn at the middle of its own time");
    checkEq(power([rec(null, [19, 45])])[0], 400, "no start: half an hour, as before");
    checkEq(power([rec([19, 45], [19, 45])])[0], 400, "under a minute: half an hour");
    checkEq(power([rec([9, 0], [19, 45])])[0], 400, "over three hours is a gap, not one long record");
    const figs = T.slotFigures([rec([12, 0], [12, 10]), rec([12, 10], [12, 30])]);
    const span = { start_time: day.toISOString(), end_time: next.toISOString(), statistic_ids: [E.home], period: "hour", types: ["mean"] };
    checkEq(T.statistics(span, figs, null)[E.home][0].mean, 800, "the hour's mean is its energy over its time");
    // A record that starts before midnight and mostly falls after it.
    const over = T.slotFigures([{ start: "2026-10-28 23:59:00", t: stamp(0, 29), import_kwh: 1 }]);
    checkEq(T.statistics({ ...span, types: ["change"], statistic_ids: [E.statImport] }, over, null)[E.statImport].length, 1,
            "a record belongs to the day its middle is in");
    // F-039: what was not written down, as the Energy page finds it.
    const holed = T.slotFigures([rec([6, 0], [6, 30]), rec([6, 30], [7, 0]), rec([7, 9], [7, 30]), rec([8, 30], [9, 0]), rec([11, 0], [11, 30])]);
    checkEq(JSON.stringify(T.gapsIn(holed, day.getTime(), next.getTime())), JSON.stringify([{ after: stamp(7, 30), minutes: 60 }, { after: stamp(9, 0), minutes: 120 }]),
            "a gap is more than ten minutes between one record and the next, and is named by the record before it");
    checkEq(T.gapsIn(holed, next.getTime(), next.getTime() + 86400e3).length, 0, "a day has only its own");
    checkEq(T.statistics({ ...span, period: "5minute", types: ["change"], statistic_ids: [E.statImport] }, holed, null).gaps.length, 2, "a day's figures come with them");
    check(!("gaps" in T.statistics({ start_time: new Date(2026, 9, 1).toISOString(), end_time: next.toISOString(), period: "day", types: ["change"], statistic_ids: [E.statImport] }, [], [])),
          "a longer time, answered by daily records, does not");
    // ── and the battery's own figures are used when both are sent ──
    const both = T.slotFigures([{ t: stamp(1, 0), pv_kwh: 0, import_kwh: 4, home_kwh: 0.5, export_kwh: 0,
                                  charge_kwh: 4.0, discharge_kwh: 0.5 }])[0];
    checkEq([both.charge, both.discharge].join(), "4,0.5", "charge and discharge as recorded");
    const half = T.slotFigures([{ t: stamp(1, 0), import_kwh: 4, home_kwh: 0.5, charge_kwh: null, discharge_kwh: 0.5 }])[0];
    checkEq([half.charge, half.discharge].join(), "3.5,0", "one missing: the balance, as before");
    check(/'5minute': 'half-hour'/.test(CARD) && !/'5-minute'/.test(CARD), "the line under the chart says half-hour data");
}

// ── sunrise and sunset are the weather file's own ────────────────────────
{
    const sec = (d, h, m, s = 0) => new Date(2026, 9, d, h, m, s).getTime() / 1000;
    const b = new B.Bridge({ message: () => Promise.resolve({}), wx: null });
    b.weather = { sunrise: String(sec(29, 8, 30, 5)), sunset: String(sec(29, 15, 41, 5)) };
    checkEq(JSON.stringify(b.hass().config.sun_times),
            JSON.stringify({ rise: sec(29, 8, 30, 5) * 1000, set: sec(29, 15, 41, 5) * 1000 }), "the file's times go to the card");
    b.weather = null;
    checkEq(b.hass().config.sun_times, undefined, "no weather file: none");

    const at = new Date(2026, 9, 29, 12, 0).getTime();
    const show = config => {
        const out = {};
        const c = { Intl, Math, Number, Object, Map, console, out, at, config };
        vm.createContext(c);
        const cut = (from, to) => CARD.slice(CARD.indexOf(from), CARD.indexOf(to));
        const method = cut("    _updateSunTimes() {", "    _wireStatistics() {");
        vm.runInContext(`const RealDate = Date;
            Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };
            ${cut("const zoneFormats", "// Instant of a wall-clock")}
            ${cut("const zoneDate", "return new Date(t);\n};") + "return new Date(t);\n};"}
            ${cut("const sayTime", "const WEEKDAYS")}
            ({ _hass: { config }, _zone: undefined, _text(k, v) { out[k] = v; }, ${method} })._updateSunTimes();`, c);
        return out;
    };
    const times = d => ({ rise: sec(d, 8, 30, 5) * 1000, set: sec(d, 15, 41, 5) * 1000 });
    const today = show({ latitude: 54, longitude: -2, sun_times: times(29) });
    checkEq([today.sunrise, today.sunset].join("|"), "Sunrise 8:30am|Sunset 3:41pm", "today's times are written as given, as a person says them");
    const calc = show({ latitude: 54, longitude: -2 });
    checkEq(show({ latitude: 54, longitude: -2, sun_times: times(28) }).sunrise, calc.sunrise, "yesterday's times are not used");
    check(/^Sunrise \d{1,2}(:\d\d)?[ap]m$/.test(calc.sunrise) && calc.sunrise !== today.sunrise, "with none, the old calculation");
    checkEq(show({}).sunrise, "Sunrise —", "no location and no times: a dash");
}

// ── today is added to week, month, year and lifetime ─────────────────────
{
    const RealDate = Date, at = new RealDate(2026, 9, 29, 9, 0, 0).getTime();
    class Clock extends RealDate {
        constructor(...a) { super(...(a.length ? a : [at])); }
        static now() { return at; }
    }
    const records = [{ date: "2026-10-27", grid_import_kwh: 10 }, { date: "2026-10-28", grid_import_kwh: 11 }];
    const ask = async (recs, devices, status) => {
        ctx.Date = Clock;
        const b = new B.Bridge({ message: () => Promise.resolve({ records: recs }), wx: null });
        b.status = status === undefined ? STATUS : status;
        b.devices = devices || [];
        const st = await b.hass().callWS({ type: "recorder/statistics_during_period", period: "day", types: ["change"],
            start_time: new RealDate(2026, 9, 26).toISOString(), end_time: new RealDate(2026, 10, 2).toISOString(),
            statistic_ids: [E.statImport] });
        ctx.Date = RealDate;
        return st[E.statImport].map(r => r.change).join(",");
    };
    const inverter = day => [{ pluginId: "com.example.sigenergy-energy-manager", states: { dailyFiguresDate: day } }];
    checkEq(await ask(records), "10,11,16.91", "a week includes today so far");
    checkEq(await ask(records, inverter("2026-10-29")), "10,11,16.91", "the inverter says the totals are today's");
    checkEq(await ask(records, inverter("2026-10-28")), "10,11", "yesterday's totals are not counted as today");
    checkEq(await ask([...records, { date: "2026-10-29", grid_import_kwh: 5 }]), "10,11,5", "a day already recorded is not added twice");
    checkEq(await ask(records, [], { today_summary: { ...STATUS.today_summary, battery_charge_kwh: null } }), "10,11",
            "one missing total: today is left out");
    checkEq(await ask(records, [], null), "10,11", "no status: the records as they are");
    const old = new RealDate(2026, 9, 29, 0, 0, 5).getTime();
    checkEq(T.todayRow({ ...STATUS, snapshot_age_s: 30 }, [], old).date, "2026-10-28",
            "a reading taken before midnight belongs to the day before");
    checkEq(T.todayRow(STATUS, [], at, () => "2027-01-01").date, "2027-01-01", "the house's date is used when given");
    check(/const STAT_PERIODS = \{ Day: '5minute', Week: 'day', Month: 'day', Year: 'day', Lifetime: 'day' \};/.test(CARD),
          "week and month say daily data");
    check(/ymdOf: ms => DashUI\.serverNow\(ms\)\.ymd/.test(fs.readFileSync(path.join(PAGES, "flow.html"), "utf8")),
          "the page passes the house's date");
}

// ── a day the half hours do not cover ────────────────────────────────────
// They go back a week, to the same time of day. The oldest day was drawn from
// the hours that were there: 0.03 kWh bought on a day that bought 32.
{
    const RealDate = Date, at = new RealDate(2026, 9, 29, 16, 5, 0).getTime();
    class Clock extends RealDate {
        constructor(...a) { super(...(a.length ? a : [at])); }
        static now() { return at; }
    }
    const p2 = n => String(n).padStart(2, "0");
    const local = ms => { const d = new RealDate(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:00`; };
    const slots = [];                                   // half hours of 0.5 kWh bought, from a week ago to now
    for (let t = at - 168 * 3600e3; t <= at; t += 1800e3) slots.push({ start: local(t - 1800e3), t: local(t), import_kwh: 0.5, home_kwh: 0.5 });
    const records = [20, 21, 22, 23].map(d => ({ date: `2026-10-${d}`, grid_import_kwh: 30 + d }));
    // As the card asks: half hours first, and the day's record if there are none.
    const day = async (d, had = slots, status = STATUS, recs = records) => {
        ctx.Date = Clock;
        const b = new B.Bridge({ message: (name, body) => /history/.test(JSON.stringify([name, body])) ? Promise.resolve({ slots: had })
                                 : recs ? Promise.resolve({ records: recs }) : Promise.reject(new Error("no such path")), wx: null });
        b.status = status;
        const ask = period => b.hass().callWS({ type: "recorder/statistics_during_period", period, types: ["change"],
            start_time: new RealDate(2026, 9, d).toISOString(), end_time: new RealDate(2026, 9, d + 1).toISOString(), statistic_ids: [E.statImport] });
        let from = "half hours", st = await ask("5minute");
        if (!(st[E.statImport] || []).length) { from = "record"; st = await ask("day"); }
        ctx.Date = RealDate;
        return from + " " + (st[E.statImport] || []).reduce((a, r) => a + r.change, 0);
    };
    checkEq(await day(23), "half hours 24", "a day the half hours cover from its start is drawn from them");
    checkEq(await day(22), "record 52", "the oldest day, only part there, is its daily record");
    checkEq(await day(20), "record 50", "and so is a day before them all, which used to say nothing was recorded");
    checkEq(await day(29), "half hours 16", "today so far is half hours");
    // A battery plugin put in this morning: half hours from nine, no day behind them.
    const morning = slots.filter(s => s.t > "2026-10-29T09:00:00");
    checkEq(await day(29, morning), "record " + STATUS.today_summary.import_kwh, "with today's running totals to hand, today is those");
    checkEq(await day(29, morning, { today_summary: { ...STATUS.today_summary, battery_charge_kwh: null } }), "half hours 7.5",
            "without them, the half hours there are, never nothing");
    checkEq(await day(29, morning, null, null), "half hours 7.5", "and the same when the plugin has no daily records to ask for");
    checkEq(await day(19, [], STATUS, []), "record 0", "a day before everything has nothing to show");
    let asked = 0;
    ctx.Date = Clock;
    const b = new B.Bridge({ message: (name, body) => { if (/daily/.test(JSON.stringify(body))) asked++; return Promise.resolve({ slots, records }); }, wx: null });
    const mean = await b.hass().callWS({ type: "recorder/statistics_during_period", period: "hour", types: ["mean"],
        start_time: new RealDate(2026, 9, 22).toISOString(), end_time: new RealDate(2026, 9, 29).toISOString(), statistic_ids: [E.home] });
    ctx.Date = RealDate;
    checkEq([mean[E.home].length > 100, asked].join(), "true,0", "the forecast's seven-day average still has the week there is, and asks for no daily records");
    check(/if \(period === '5minute' && !ids\.some\(id => result\[id\]\?\.length\)\) result = await fetchStatistics\(period = 'day'\);/.test(CARD)
          && /day: 'daily' \}\[period\]/.test(CARD), "the card asks for the record, and says it is daily data");
}

// ── solar forecast ───────────────────────────────────────────────────────
{
    const f = T.solarForecast(STATUS.hourly_forecast, NOW).sigenergy_manager.wh_hours;
    checkEq(f[new Date(2026, 9, 29, 9).toISOString()], 2110, "kWh per hour -> Wh at that hour");
    checkEq(Object.keys(T.solarForecast({}, NOW)).length, 0, "no forecast: none offered");
}

// ── the card writes the day's kWh to one place ───────────────────────────
{
    const body = /_energy\(v\) \{([\s\S]*?)\n    \}/.exec(CARD)[1];
    const energy = new Function("v", body);
    checkEq(energy(32.414), "32.4 kWh", "one place on the picture");
    checkEq(energy(null), "—", "unknown is a dash");
}

// ── the page carries the licence and the credit ──────────────────────────
{
    const page = fs.readFileSync(path.join(PAGES, "flow.html"), "utf8");
    check(page.includes("sigenergy-flow-card.LICENSE.txt"), "page links the Apache licence");
    check(/Jean-Yves Avenard/.test(page), "page credits the author");
    const lic = fs.readFileSync(path.join(PAGES, "sigenergy-flow-card.LICENSE.txt"), "utf8");
    check(/Apache License\s+Version 2\.0/.test(lic), "licence file is the Apache 2.0 text");
    check(/Copyright 2025-2026 Jean-Yves Avenard/.test(CARD), "vendored card keeps its copyright header");
    // 3.66.1: a tap on the AC charger opens the Zappi card on the Energy page.
    check(CARD.includes('id="acNode"'), "the card still names its charger reading acNode");
    check(/acNode:\s*\{[^}]*energy\.html#ev-card/.test(page), "the page catches taps on acNode and opens the Zappi card");
    check(/function configure\(\)[\s\S]*markTaps\(\);[\s\S]*return true;/.test(page), "the taps are marked after every setConfig");
    const energy = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");
    check(energy.includes('id="ev-card"') && /#ev-card\{scroll-margin-top:\d+px\}/.test(energy), "the Zappi card exists and clears the top bar");
}

done();
