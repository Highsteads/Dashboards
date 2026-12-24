// Filename:    test_energy_view_days.mjs
// Description: The words and sums of Battery health, Solar and Energy history
//              (energy-view.js), on a made-up house whose sums were worked out by
//              hand: which half hour a record belongs to, on the nights when the
//              clocks change too, a record that holds a stop, a silent inverter,
//              what is missing, the weeks, and the inverter against Octopus.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { house, at, stamp, HOUR, DAY } from "./lib/energy-house.mjs";

const NOON = "2026-12-10 13:40", LONDON = "Europe/London";
const ask = (name, o, ...more) => { const h = house(o); return h.E[name](h.src, h.now, ...more); };
const status = o => s => { for (const [k, v] of Object.entries(o)) s.status[k] = { ...s.status[k], ...v }; };
const add = (list, k) => Math.round(list.reduce((t, x) => t + (x[k] || 0), 0) * 100) / 100;

console.log("Battery health");
{
    const b = ask("battery", { now: NOON }), of = (list, key) => (list.find(r => r.key === key) || {}).text;
    checkEq("the answer", [b.say, b.tone], ["The battery is in good health and 77% full.", ""]);
    checkEq("each figure with its word", [["soh", "temp", "modules", "holds"].map(k => of(b.health, k)), ["link", "alarm", "pcs"].map(k => of(b.inverter, k)), ["mains", "volts", "hertz", "selling"].map(k => of(b.mains, k))],
        [["99%, as good as new", "18.0°, normal", "2, evenly warm", "20.0 kWh"], ["Yes, 1:39pm", "None", "35.0°, normal"], ["On", "240.0 V, normal", "50.00 Hz, normal", "Allowed"]]);
    check("in the closed part each figure has its meaning", b.technical.length === 4 && b.technical.every(r => r.note.length > 20), JSON.stringify(b.technical.map(r => r.name + ": " + r.note)));
    checkIs("the insulation has no verdict, and says why", /The maker gives no limit, so there is no verdict here\./.test(b.technical.find(r => r.key === "insulation").note), true);
    checkEq("the last 24 hours", [b.day.say, b.day.moved], ["In the last 24 hours between 20%, at 2am, and 80%, at 5am.", "Took in 13.6 kWh today and gave out 2.7."]);
    const line = o => { const h = house(o), l = h.E.level(h.src, h.now, h.now - DAY), day = h.E.battery(h.src, h.now).day, v = l.past.filter(p => p.v != null), s = t => stamp(t, LONDON).slice(5, 16);
        return [s(l.from), s(v[0].at), s(v[v.length - 1].at), [Math.min, Math.max].map(f => f(...v.map(p => p.v))).join() === [day.low.pct, day.high.pct].join(), l.bands.filter(b => b.to <= h.now).map(b => b.kind + " " + s(b.from).slice(0, 8) + " to " + s(b.to).slice(0, 8))]; };
    checkEq("its line for the last 24 hours: level() from a day ago, with the ends that the sentence names", ["2026-12-10 12:40", "2027-03-28 12:40"].map(now => line({ now })), [
        ["12-09T12:40", "12-09T13:00", "12-10T12:40", true, ["peak 12-09T16 to 12-09T19", "cheap 12-10T02 to 12-10T05"]], ["03-27T11:40", "03-27T12:00", "03-28T12:40", true, ["peak 03-27T16 to 03-27T19", "cheap 03-28T02 to 03-28T05"]]]);
    const say = edit => { const x = ask("battery", { now: NOON, edit: status(edit) }); return [x.say, x.tone]; };
    checkEq("worn, a little and more", [say({ battery: { soh_pct: 88 } }), say({ battery: { soh_pct: 68 } })], [["The battery is a little worn and 77% full.", ""], ["The battery holds 68% of what it did when it was new.", "later"]]);
    checkEq("an alarm needs a person", say({ inverter_health: { alarm: "RAISED", alarm_names: ["Grid overvoltage"] } }), ["The inverter has raised an alarm: Grid overvoltage.", "bad"]);
    checkEq("the voltage: normal, close, up to 3 V over, more, and too low", [245, 251, 256, 257, 215].map(v => { const x = ask("battery", { now: NOON, edit: status({ grid_quality: { voltage_v: v } }) }), r = x.mains.find(y => y.key === "volts"); return [r.text, r.tone, x.tone]; }),
        [["245.0 V, normal", "", ""], ["251.0 V, close to the 253 V limit", "later", ""], ["256.0 V, a little over the 253 V limit", "later", ""], ["257.0 V, well over the 253 V limit, so selling may stop", "bad", "bad"], ["215.0 V, under the 216 V limit", "bad", "bad"]]);
    const cut = status({ power_cut: { events: ["2026-10-24 23:30 UTC \u2014 grid LOST", "2026-10-25 02:10 UTC \u2014 grid RESTORED (duration 9600 s)", "2026-12-09 12:31 UTC \u2014 grid LOST", "2026-12-09 12:44 UTC \u2014 grid RESTORED (duration 780 s)"] } });
    const cuts = ask("battery", { now: NOON, edit: cut });
    checkEq("power cuts, the newest first, by the house's clock", cuts.cuts.map(c => c.when + ": " + c.say), ["Wed 9 Dec, 12:31pm: Back after about 13 minutes", "Sun 25 Oct, 12:30am: Back after about 2 hours 40 minutes"]);
    checkIs("and since when the mains is on", of(cuts.mains, "mains"), "On since 12:44pm yesterday");
    // Every word it can say, each figure on both sides of its limit.
    const at1240 = edit => ask("battery", { now: "2026-12-10 12:40", edit: status(edit) }), row = (list, k) => { const r = list.find(y => y.key === k); return r && [r.text, r.tone]; };
    checkEq("its condition", [98, 97, 90, 89, 80, 79].map(v => row(at1240({ battery: { soh_pct: v } }).health, "soh")), [["98%, as good as new", ""], ["97%, good", ""], ["90%, good", ""], ["89%, a little worn", "later"], ["80%, a little worn", "later"], ["79%, worn", "later"]]);
    checkEq("its temperature", [-3, 2, 9, 10, 35, 36, 45, 46].map(v => row(at1240({ battery: { temp_c: v } }).health, "temp")),
        [["-3.0°, cold", "later"], ["2.0°, cool", ""], ["9.0°, cool", ""], ["10.0°, normal", ""], ["35.0°, normal", ""], ["36.0°, warm", ""], ["45.0°, warm", ""], ["46.0°, hot", "later"]]);
    checkEq("cold or hot is the answer", [1.9, 46].map(v => at1240({ battery: { temp_c: v } }).say), ["The battery is cold, at 1.9°, so it charges slowly.", "The battery is hot, at 46.0°."]);
    checkEq("the inverter's own", [79, 80].map(v => row(at1240({ inverter_health: { pcs_temp_c: v } }).inverter, "pcs")), [["79.0°, normal", ""], ["80.0°, hot", "later"]]);
    checkEq("an alarm without a name", (b => [b.say, row(b.inverter, "alarm")])(at1240({ inverter_health: { alarm: "x", alarm_names: [] } })), ["The inverter has raised an alarm.", ["Raised", "bad"]]);
    checkEq("the frequency", [50, 49.7, 49.4, 51].map(v => row(at1240({ grid_quality: { frequency_hz: v } }).mains, "hertz")), [["50.00 Hz, normal", ""], ["49.70 Hz, a little off", "later"], ["49.40 Hz, well off", "bad"], ["51.00 Hz, well off", "bad"]]);
    const packs = (balance, count) => { const b = at1240({ battery: { pack_count: count, pack_balance: balance } }); return [b.say, row(b.health, "modules")]; }, well = "The battery is in good health and 74% full.";
    checkEq("the modules: one warmer, one colder, only counted, only compared", [packs({ packs: 4, verdict: "one_hot", hot_gap_c: 7 }, null), packs({ packs: 4, verdict: "one_cold", cold_gap_c: 6.5 }, null), packs(null, 3), packs({ verdict: "even" }, null)],
        [["One module is 7.0° warmer than the others.", ["4, one 7.0° warmer than the others", "later"]], ["One module is 6.5° colder than the others.", ["4, one 6.5° colder than the others", "later"]], [well, ["3", ""]], [well, ["Evenly warm", ""]]]);
    checkEq("a grid event and a storm", [{ vpp: { state: "idle" }, storm: { level: "none" } }, { vpp: { api_status: "HTTP 500" } }, { vpp: { api_status: "HTTP 500", active: true, state: "active", event_str: "16:00-17:00" } }, { vpp: { active: true, state: "active", event_str: "16:00-17:00" } }, { vpp: { state: "pre_charging", event_str: "16:00-17:00" } }, { vpp: { state: "cooling_down" } }, { storm: { level: "amber" } }].map(x => at1240(x).events), [
        "No grid event is planned and no storm is watched.", "Axle's feed of grid events could not be read when it was last tried, so a new event could come without a word here.", "A grid event is on, 4pm to 5pm. Axle's feed of grid events could not be read when it was last tried, so a new event could come without a word here.", "A grid event is on, 4pm to 5pm.", "A grid event is about to start, 4pm to 5pm.", "A grid event is cooling down.", "Storm watch, amber: more is kept in the battery until morning."]);
    checkEq("a manager that knows nothing of either", [["vpp"], ["vpp", "storm"]].map(gone => ask("battery", { now: NOON, edit: s => gone.forEach(k => { s.status[k] = null; }) }).events), ["No storm is watched.", ""]);
    checkEq("selling, held back after a cut and in a storm", [{ power_cut: { export_suppressed: true, lockout_soc_floor: 50 } }, { storm: { export_suppressed: true, level: "amber" } }].map(x => (r => [r.text, r.note, r.tone])(at1240(x).mains.find(r => r.key === "selling"))),
        [["Held back", "Selling waits for a while after a power cut, in case there is another.", "later"], ["Held back", "The storm watch keeps the battery charged.", "later"]]);
    const mains = o => ask("battery", { now: NOON, ...o }).mains.map(r => r.name + ": " + r.text);
    checkEq("the mains off, not read, and a house that sells nothing", [mains({ edit: status({ power_cut: { ongoing: true } }) }), mains({ edit: s => { s.status.grid_quality = {}; } }), mains({ tariff: "none" })],
        [["The mains: Off"], ["The mains: On", "Selling: Allowed"], ["The mains: On", "Voltage: 240.0 V, normal", "Frequency: 50.00 Hz, normal"]]);
    const meters = (sun, g, h, w, pct) => ask("battery", { now: NOON, edit: s => { Object.assign(s.device.states, { pvPowerWatts: sun, gridPowerWatts: g, homePowerWatts: h, batteryPowerWatts: w, batterySoc: pct }); s.status.battery.soc_pct = pct; } });
    checkEq("the quiet line: what is stored and what it does", [[0, 0, 500, -500, 60], [2000, 0, 500, 1500, 60], [0, 3000, 500, 2500, 60], [0, -3000, 500, -3500, 60], [600, -3000, 500, -2900, 60], [0, 500, 500, 0, 15]].map(a => meters(...a).line),
        ["12.0 kWh stored. Giving the house 500 W.", "12.0 kWh stored. Taking in 1.50 kW from the sun.", "12.0 kWh stored. Taking in 2.50 kW from the grid.", "12.0 kWh stored. Giving 3.50 kW, to the grid and the house.", "12.0 kWh stored. Giving 2.90 kW, to the grid.", "3.0 kWh stored. At rest."]);
    checkEq("a flat at night uses less than a battery at rest may give", [[0, 25, 70, -45, 60], [0, 45, 70, -25, 60]].map(a => meters(...a).line), ["12.0 kWh stored. Giving the house 45 W.", "12.0 kWh stored. At rest."]);
    checkIs("a full one", meters(500, 0, 500, 0, 99.6).say, "The battery is in good health and full.");
    checkEq("what went through it today, and nothing", [{ battery_charge_kwh: 3.2, battery_discharge_kwh: 0 }, { battery_charge_kwh: 0, battery_discharge_kwh: 2.7 }, { battery_charge_kwh: 0.02, battery_discharge_kwh: 0.02 }].map(x => at1240({ today_summary: x }).day.moved),
        ["Took in 3.2 kWh today and gave out nothing.", "Took in nothing today and gave out 2.7 kWh.", ""]);
    const none = ask("battery", { now: NOON, battery: 0 });
    checkEq("a house without one", [none.say, none.line, none.tone, none.health, none.day.say, none.backup], ["There is no battery here. The inverter is answering.", "", "", [], "", ""]);
    const off = ask("battery", { now: NOON, edit: s => { s.status.power_cut.ongoing = true; s.statusAtMs -= HOUR / 6; s.statusErr = { status: 502 }; s.device.lastChanged = "2026-12-10 13:30:00"; } });
    checkEq("the mains off when the readings stopped comes before the silence", [off.say, off.tone, off.old], ["The mains was off at 1:30pm.", "bad", "The readings below are from 1:29pm."]);
    const quiet = ask("battery", { now: NOON, edit: s => { status({ flags: { modbus_connected: false } })(s); s.device.lastChanged = "2026-12-10 11:25:00"; } });
    checkEq("a silent inverter: the time of its last reading, and nothing called live", [quiet.say, quiet.tone, quiet.old], ["The inverter has not answered since 11:25am.", "bad", "The readings below are from 11:25am."]);
}

console.log("Solar");
{
    const s = ask("solar", { now: NOON });
    checkEq("the answer and the card", [s.say, s.card], ["3.5 kWh so far, and about 4.6 expected: a bright day.", "3.5 kWh of the 4.6 expected"]);
    const day = s.hours.map(h => [stamp(h.at, LONDON).slice(11, 13), h.made, h.forecast, h.state]);
    checkEq("from the hour before the first sun to the hour after the last", day.map(h => h[0]).join(" "), "08 09 10 11 12 13 14 15 16");
    checkEq("what was made in each hour, and nothing yet for those to come", day.map(h => h[1]), [0, 0.2, 0.6, 1, 1.2, 0.5, null, null, null]);
    checkEq("the hour that is on", day.filter(h => h[3] === "now").map(h => h[0]), ["13"]);
    checkIs("the bars add up to the card", Math.round(day.reduce((t, h) => t + (h[1] || 0), 0) * 10) / 10, 3.5);
    checkIs("tomorrow", s.tomorrow.say + " " + s.tomorrow.likely, "About 4.8 kWh. Between 3.8 and 5.8 kWh is likely.");
    const forecast = (kwh, late) => x => { x.status.first_forecast = { date: "2026-12-10", seen: late ? "11:20" : "00:45", kwh, hours: { "09:00": 0.2, "10:00": 0.5, "11:00": 0.8, "12:00": 1.2, "13:00": 0.8, "14:00": 0.4, "15:00": 0.1 }, late }; };
    const over = ask("solar", { now: "2026-12-10 21:30", edit: forecast(4, false) }), noon = ask("against", { now: "2026-12-10 12:10", edit: forecast(4, false) });
    checkEq("against the morning's forecast, when the day is over", [over.say, over.against.say, over.against.score], ["4.8 kWh today, 0.8 more than expected.", "0.8 kWh ahead of the morning\u2019s forecast, which is within its usual error.", "Level with or above it in 7 of 7 daylight hours."]);
    checkEq("and at ten past noon", [noon.morning, noon.say, noon.score], [true, "On the morning\u2019s forecast so far.", "Level with or above it in 3 of 3 daylight hours so far."]);
    checkEq("the line of what was made ends now", [noon.made[noon.made.length - 1].at, noon.made.every(p => p.at <= at("2026-12-10 12:10", LONDON))], [at("2026-12-10 12:10", LONDON), true]);
    for (const [name, edit] of [["first seen late in the day", forecast(4, true)], ["yesterday's", x => { forecast(4, false)(x); x.status.first_forecast.date = "2026-12-09"; }], ["none kept", x => { x.status.first_forecast = null; }], ["an older plugin", () => {}]])
        checkEq(`${name}: not called the morning's`, (a => [a.morning, /morning/.test(a.say), a.score])(ask("against", { now: NOON, edit })), [false, false, ""]);
    checkEq("a dull day, and one with next to no sun", [ask("solar", { now: "2026-12-10 12:40", sun: 0.15 }).say, ask("solar", { now: "2026-12-10 12:40", sun: 0.0001 }).say], ["0.4 kWh so far, and about 0.7 expected: a dull day.", "Hardly any sun is expected today."]);
    const hours = Array(24).fill(null); [[9, 0.15, 0.05], [10, 0.4, 0.2], [11, 0.7, 0.3], [12, 0.8, 0.4], [13, 0.25, 0.25]].forEach(([h, a, b]) => { hours[h] = [a, b, 0, 0]; });   // the plugin always sends four
    const sets = ask("solar", { now: NOON, edit: x => { x.stringHours = { date: "2026-12-10", hours, site: hours.map(p => p && p[0] + p[1]) }; } });
    checkEq("each set of panels: its size, what it made, and that for its size", sets.sets.map(x => [x.name, x.size, x.kwhText, x.each]), [["Front", "2.5 kW", "2.3 kWh today", "0.92 kWh for each kW"], ["Back", "2.5 kW", "1.2 kWh today", "0.48 kWh for each kW"]]);
    checkEq("hour by hour beside the day's bars, and together they are the bars", sets.hours.map((h, i) => [h.made, sets.sets.reduce((t, x) => t + (x.byHour[i] ? x.byHour[i] : 0), 0)]).filter(([a, b]) => Math.abs((a || 0) - b) > 0.011), []);
    checkEq("yesterday's hours are not shown as today's", ask("solar", { now: NOON, edit: x => { x.stringHours = { date: "2026-12-09", hours, site: null }; } }).sets.map(x => x.kwhText), ["", ""]);
    checkEq("a set that gives nothing while the others do", ask("solar", { now: NOON, edit: x => { x.status.solar.strings[1].w = 0; } }).sets.map(x => [x.note, x.tone]), [["", ""], ["Gives nothing while the others do.", "later"]]);
    // Every word it can say, each figure on both sides of its limit.
    // What is left is counted from the forecast's own hours, so they are brought level with what the manager sends as left.
    const left = (hours, min, kwh) => { const part = k => Math.max(0, Math.min(1, (Number(k.slice(0, 2)) * 60 + 60 - min) / 60)), sum = Object.keys(hours).reduce((t, k) => t + hours[k] * part(k), 0); for (const k in hours) if (part(k)) hours[k] *= kwh / sum; };
    const at1240 = (sun, more) => ask("solar", { now: "2026-12-10 12:40", edit: s => { Object.assign(s.status.solar, sun); if (sun.remaining_kwh != null) left(s.status.hourly_forecast, 760, sun.remaining_kwh); if (more) more(s); } });
    checkEq("a day by its panels and its hours of light: 5 kW and 7 hours 35 minutes", [1.79, 1.82, 3.89, 3.93].map(t => at1240({ actual_today_kwh: 1, remaining_kwh: t - 1 }).say.split(": ")[1]), ["a dull day.", "some sun.", "some sun.", "a bright day."]);
    const early = ask("solar", { now: "2026-12-10 05:00" });
    checkEq("before the first sun", [early.say, early.line, early.card, early.against.say], ["About 4.8 kWh of sun expected today, a bright day.", "Tomorrow about 4.8 kWh.", "About 4.8 kWh expected", ""]);
    checkIs("a tenth of a kWh is no difference", ask("against", { now: "2026-12-10 09:20" }).state, "on");
    checkEq("next to nothing expected", (x => [x.say, x.card])(at1240({ actual_today_kwh: 0.01, remaining_kwh: 0.02 })), ["Hardly any sun is expected today.", "Hardly any expected"]);
    const no = (now, sky) => { const x = ask("solar", { now, edit: s => { s.status.hourly_forecast = {}; Object.assign(s.status.solar, { remaining_kwh: 0, today_kwh: 0, tomorrow_kwh: 0 }); if (!sky) s.forecast = null; } }); return [x.say, x.line, x.card, x.tomorrow]; };
    checkEq("without a forecast the day is over at sunset, and at 10pm where that is not known", [no("2026-12-10 15:40", true), no("2026-12-10 16:00", true), no("2026-12-10 21:50"), no("2026-12-10 22:00")], [
        ["4.7 kWh so far today.", "200 W now. There is no forecast at the moment.", "4.7 kWh so far", null], ["4.8 kWh today.", "There is no forecast at the moment.", "4.8 kWh in all", null],
        ["4.8 kWh so far today.", "0 W now. There is no forecast at the moment.", "4.8 kWh so far", null], ["4.8 kWh today.", "There is no forecast at the moment.", "4.8 kWh in all", null]]);
    const times = f => ask("solar", { now: NOON, edit: s => { s.status.solar.actual_today_kwh = Math.round(s.status.solar.actual_today_kwh * f * 100) / 100; s.slots.forEach(x => { x.pv_kwh *= f; }); } }).against;
    checkEq("against the present forecast: far behind, a little, level, ahead", [0.3, 0.93, 1, 1.6].map(f => [times(f).state, times(f).say]), [
        ["behind", "2.6 kWh behind the present forecast, more than its usual error. That one is made anew through the day."], ["behind", "0.4 kWh behind the present forecast, which is within its usual error. That one is made anew through the day."],
        ["on", "On the present forecast so far. That one is made anew through the day, so it is never far out."], ["ahead", "1.9 kWh ahead of the present forecast, more than its usual error. That one is made anew through the day."]]);
    checkEq("how good the forecast has been", [[1, 12, 1, 0], [7, 18, 7, 0], [7, 18, 4, 0], [7, 18, 4, 3], [7, 18, 0, 7], [7, 18, 0, 2], [1, 9, 0, 1], [0]].map(([days, mape_pct, over_count, under_count]) => at1240({}, s => { s.status.forecast_accuracy = { days, mape_pct, over_count, under_count }; }).accuracy), [
        "Over the last day it was 12% out, too high.", "Over the last 7 days it was 18% out on an average day, too high every time.", "Over the last 7 days it was 18% out on an average day, too high on 4.",
        "Over the last 7 days it was 18% out on an average day, too high on 4 and too low on 3.", "Over the last 7 days it was 18% out on an average day, too low every time.", "Over the last 7 days it was 18% out on an average day, too low on 2.",
        "Over the last day it was 9% out, too low.", "There is no record yet of how good the forecast is."]);
    // 0.207 kg for a kWh, 21 kg for a tree in a year, 3.5 miles for a kWh.
    checkEq("since they were put in", [40, 100, 4830, 9170, 0].map(lifetime_kwh => { const x = at1240({ lifetime_kwh }).since; return x && [x.text, x.air, x.miles]; }), [
        ["40 kWh", "That kept about 8 kg of carbon dioxide out of the air.", "It would drive an electric car about 140 miles."],
        ["100 kWh", "That kept about 21 kg of carbon dioxide out of the air, as much as one grown tree takes up in a year.", "It would drive an electric car about 350 miles."],
        ["4,830 kWh", "That kept about 1.0 tonnes of carbon dioxide out of the air, as much as 48 grown trees take up in a year.", "It would drive an electric car about 16,900 miles."],
        ["9,170 kWh", "That kept about 1.9 tonnes of carbon dioxide out of the air, as much as 90 grown trees take up in a year.", "It would drive an electric car about 32,100 miles."], null]);
    checkEq("how the forecast is made", [[1.004, "The forecast is used as it comes, because the last weeks made what it said."], [0.92, "The house turns the forecast down by 8%, because the last weeks made less than it said."], [1.12, "The house turns the forecast up by 12%, because the last weeks made more than it said."]]
        .map(([bias_factor, words]) => at1240({ bias_factor }).made[0] === words), [true, true, true]);
    checkEq("and by what panels", at1240({}).made.slice(1), ["The panels come to 5 kW in 2 sets, and have made 0.48 kWh for each kW today.", "The roofs face different ways and catch different shade, so one that makes less is not a fault."]);
    checkEq("tomorrow: hardly any, a little, and a good day with some to sell", [{ tomorrow_kwh: 0.02 }, { tomorrow_kwh: 0.4, tomorrow_surplus_kwh: 0.4 }, { tomorrow_kwh: 24, tomorrow_surplus_kwh: 11.2, tomorrow_revenue_gbp: 1.12 }].map(x => { const t = at1240(x).tomorrow; return [t.say, t.likely, t.spare]; }), [
        ["Hardly any sun is expected.", "", ""], ["About 0.4 kWh.", "", ""], ["About 24 kWh.", "Between 19 and 29 kWh is likely.", "About 11 kWh of it should be spare to sell, worth £1.12."]]);
    const roofs = list => at1240({ strings: list.map(([w, kwp], i) => ({ n: i + 1, w, kwp, label: i ? "Roof " + i : "" })) }).sets.map(x => [x.name, x.size, x.text, x.share, x.tone]);
    checkEq("each set of panels now: one gives nothing while the others do, two of three, none, one not read, sizes not known", [[[0, 3], [900, 3], [800, 2]], [[0, 3], [0, 3], [800, 2]], [[0, 3], [0, 3]], [[null, 3], [900, 3]], [[0, null], [120, null]]].map(roofs), [
        [["Set 1", "3 kW", "0 W", 0, "later"], ["Roof 1", "3 kW", "900 W", 30, ""], ["Roof 2", "2 kW", "800 W", 40, ""]], [["Set 1", "3 kW", "0 W", 0, ""], ["Roof 1", "3 kW", "0 W", 0, ""], ["Roof 2", "2 kW", "800 W", 40, ""]],
        [["Set 1", "3 kW", "0 W", 0, ""], ["Roof 1", "3 kW", "0 W", 0, ""]], [["Set 1", "3 kW", "No reading", null, ""], ["Roof 1", "3 kW", "900 W", 30, ""]], [["Set 1", "", "0 W", null, "later"], ["Roof 1", "", "120 W", null, ""]]]);
    checkIs("the most", at1240({}).most, "The most so far today was 1.20 kW, at 12:10pm.");
    const dumb = ask("solar", { now: NOON, edit: s => { s.status.flags.modbus_connected = false; s.device.lastChanged = "2026-12-10 11:25:00"; } });
    checkEq("a silent inverter: why, and the time of the figures", [dumb.state, dumb.old, dumb.line], ["old", "The figures below are from 11:25am.", "The inverter is not answering. The last reading of its power was 1.00 kW, at 11:25am. Tomorrow about 4.8 kWh."]);
    checkIs("no panels: no page", ask("solar", { now: NOON, sun: 0 }), null);
    const old = ask("solar", { now: NOON, edit: x => { x.statusAtMs -= 2 * HOUR; } });
    check("a status from this morning is told with its time", old.state === "old" && /11:39am/.test(old.old + old.say), old.state + " " + old.old + " " + old.say);
}

console.log("Energy history: the usual day");
{
    const h = ask("history", { now: "2026-12-10 09:48" }, 24);
    checkEq("the answer and the trade", [h.say, h.line, h.gaps], ["The house used 12 kWh in the last 24 hours, and 33% of it was its own sun.", "13 kWh bought, 5.6 sold.", ""]);
    checkEq("the bars add up to what is said beside them", ["sun", "bought", "given"].map(k => add(h.bars, k).toFixed(1) + " kWh"), h.from.map(p => p.text));
    checkEq("on both sides", [["house", "taken", "sold"].map(k => add(h.bars, k).toFixed(1) + " kWh"), h.from.reduce((t, p) => t + p.kwh, 0).toFixed(1)], [h.to.map(p => p.text), h.to.reduce((t, p) => t + p.kwh, 0).toFixed(1)]);
    // The bars are rounded so that they add up, and the sentences say what the bars say.
    const told = o => { const x = ask("history", { now: "2026-12-10 12:40", ...o }, 24); return [x.say, x.line, x.balance]; }, each = f => ({ edit: s => s.slots.forEach(f) });
    checkEq("a house without a battery, without sun, without either", [{ battery: 0 }, { sun: 0 }, { sun: 0, battery: 0 }].map(told), [
        ["The house used 12 kWh in the last 24 hours, and 24% of it was its own sun.", "9.2 kWh bought, 1.9 sold.", "4.8 kWh came from the sun and 9.2 was bought. 12.1 kWh went to the house and 1.9 was sold."],
        ["The house used 12 kWh in the last 24 hours.", "13 kWh bought, 0.8 sold.", "12.9 kWh was bought and 12.0 came out of the battery. 12.1 kWh went to the house, 12.0 into the battery and 0.8 was sold."],
        ["The house used 12 kWh in the last 24 hours.", "12 kWh was bought, and nothing was sold.", "12.1 kWh was bought. 12.1 kWh went to the house."]]);
    checkEq("what the meters cannot account for, on either side", [each(x => { x.import_kwh *= 0.5; }), each(x => { x.export_kwh = 0; }), each(x => { x.import_kwh = 0; }), each(x => { x.import_kwh = x.export_kwh = 0; })].map(o => told(o).slice(1)), [
        ["6.4 kWh bought, 5.6 sold.", "4.8 kWh came from the sun, 6.4 was bought, 13.9 came out of the battery and 6.5 is not accounted for. 12.1 kWh went to the house, 13.9 into the battery and 5.6 was sold."],
        ["13 kWh was bought, and nothing was sold.", "4.8 kWh came from the sun, 12.9 was bought and 13.9 came out of the battery. 12.1 kWh went to the house, 13.9 into the battery and 5.6 was lost on the way."],
        ["Nothing was bought, and 5.6 kWh was sold.", "4.8 kWh came from the sun, 13.9 came out of the battery and 12.9 is not accounted for. 12.1 kWh went to the house, 13.9 into the battery and 5.6 was sold."],
        ["Nothing was bought or sold.", "4.8 kWh came from the sun, 13.9 came out of the battery and 7.3 is not accounted for. 12.1 kWh went to the house and 13.9 into the battery."]]);
    checkEq("records from before the battery had meters of its own", told(each(x => { delete x.charge_kwh; delete x.discharge_kwh; })), told({}));
    check("noughts from the battery's own meters are noughts, not what is left between the others", !/battery/.test(told(each(x => { x.charge_kwh = x.discharge_kwh = 0; }))[2]), told(each(x => { x.charge_kwh = x.discharge_kwh = 0; }))[2]);
    const without = to => told({ edit: s => { s.slots = s.slots.filter(x => !(x.t.slice(11, 16) > "09:00" && x.t.slice(11, 16) <= to && x.t.startsWith("2026-12-10"))); } })[1];
    checkEq("how much is missing", ["09:30", "10:00", "10:30", "11:00"].map(without), ["30 minutes are", "1 hour is", "1 hour 30 minutes is", "2 hours are"].map(x => `13 kWh bought, 5.6 sold. ${x} missing.`));
    const week = hours => ask("history", { now: "2026-12-10 12:40", hours, days: 12 }, 168).say;
    checkEq("a week: what the battery held before the first record makes the share less sure", [week(264), week(168)], ["33%", "between 32% and 41%"].map(x => `The house used 85 kWh in the last 7 days, and ${x} of it was its own sun.`));
    const small = ask("history", { now: "2026-12-10 12:40", hours: 168, use: 0.12 }, 168);
    checkEq("a small house and a big battery: the share is told of the days for which it is known", [small.say, small.line], ["The house used 20 kWh in the last 7 days.", "Over the last 6 days between 45% and 50% of what the house used was its own sun. 58 kWh bought, 66 sold."]);
    checkEq("every bar is a half hour by the clock", [h.bars.length, h.bars.every(b => b.to - b.at === HOUR / 2 && /:[03]0:00$/.test(stamp(b.at, LONDON)))], [48, true]);
    checkEq("nobody has chosen a time: the last 24 hours", ask("history", { now: "2026-12-10 09:48" }), ask("history", { now: "2026-12-10 09:48" }, 24));
    checkEq("48 hours and 7 days, and wider bars on a phone, with a part of one at each end", [[48], [168], [48, 60], [168, 180]].map(a => ask("history", { now: "2026-12-10 09:48", hours: 168 }, ...a).bars.length), [96, 169, 49, 57]);
}

console.log("The nights when the clocks change");
for (const [name, now, bars] of [["spring, 3:30am", "2027-03-28 03:30", 48], ["spring, 6pm", "2027-03-28 18:00", 48], ["autumn, 3:30am", "2027-10-31 03:30", 48], ["autumn, 6pm", "2027-10-31 18:00", 48], ["autumn, in the hour that comes twice", "2027-10-31 01:20", 48]]) {
    const h = ask("history", { now }, 24);
    checkEq(`${name}: every half hour has its own bar, and none is empty`, [h.gaps, h.bars.filter(b => b.house === null).length, Math.abs(h.bars.length - bars) <= 1, h.bars.every((b, i) => !i || b.at === h.bars[i - 1].to)], ["", 0, true, true]);
    checkIs(`${name}: no bar holds two`, Math.max(...h.bars.map(b => b.house)) <= 0.41, true);
}

for (const [name, now, hours] of [["spring", "2027-03-29 09:10", 2], ["autumn", "2027-11-01 09:10", 4]]) {
    const b = ask("history", { now, hours: 168 }, 168, 180).bars, night = b.filter(x => x.to - x.at !== 3 * HOUR);
    checkEq(`${name}, in bars of three hours: the one with the change is of ${hours}, and none runs into the next`, [night.map(x => (x.to - x.at) / HOUR), b.every((x, i) => !i || x.at === b[i - 1].to), b.every(x => Number(stamp(x.at, LONDON).slice(11, 13)) % 3 === 0)], [[hours], true, true]);
}

console.log("A record that holds more than its half hour");
{
    const flat = ask("history", { now: NOON }, 24), stopped = ask("history", { now: NOON, off: [["2026-12-10 10:00", "2026-12-10 12:30"]] }, 24);
    const bar = (h, t) => h.bars.find(b => b.at === at("2026-12-10 " + t, LONDON));
    checkEq("a stop of two and a half hours: shared out evenly", ["10:00", "11:30", "12:30"].map(t => [bar(stopped, t).house, bar(stopped, t).sun]), [[0.25, 0.47], [0.25, 0.47], [0.25, 0.47]]);
    checkEq("the hours beside it are left alone", ["09:30", "13:00"].map(t => bar(stopped, t)), ["09:30", "13:00"].map(t => bar(flat, t)));
    checkEq("and the sums are the same", [add(stopped.bars, "house"), stopped.say, stopped.line], [add(flat.bars, "house"), flat.say, flat.line]);
    checkIs("it is said under the chart", stopped.gaps, "One reading covers the time from 10am to 1pm, so what was used then is spread evenly over it.");
    const silent = ask("history", { now: NOON, silent: [["2026-12-10 10:00", "2026-12-10 12:00"]] }, 24);
    checkEq("a silent inverter writes noughts, then all of it at once: shared out as well", ["10:00", "11:30", "12:00"].map(t => bar(silent, t).house).concat(silent.gaps), [0.25, 0.25, 0.25, "One reading covers the time from 10am to 12:30pm, so what was used then is spread evenly over it."]);
    const still = ask("history", { now: NOON, silent: [["2026-12-10 11:00", "2026-12-10 13:30"]] }, 24);
    checkEq("while it is still silent the noughts are no record", [["sun", "bought", "sold", "house", "given", "taken"].map(k => bar(still, "11:30")[k]), still.gaps], [Array(6).fill(null), "Nothing was recorded for 2 hours 40 minutes after 11am. The chart is empty there, and what was used then is in none of its bars."]);
    const most = use => ask("doors", { now: NOON, off: [["2026-12-10 10:00", "2026-12-10 12:30"]], use: h => (h >= 10 && h < 13 ? use : h === 8 ? 1.5 : 0.3) }).find(d => d.key === "flow").say;
    checkEq("when the house used the most, and not known where that is inside such a record", [most(0.6), most(2.5)], ["The house used most around 8am", "Where the power is going, live"]);
}

console.log("What is missing");
{
    const gap = ask("history", { now: "2026-12-10 09:48", hours: 168, drop: [["2026-12-09 14:00", "2026-12-09 17:30"]] }, 24);
    checkEq("a stretch of three and a half hours", [gap.line, gap.gaps, gap.bars.filter(b => b.house === null).length], ["13 kWh was bought, and nothing was sold. 3 hours 30 minutes are missing.", "Nothing was recorded for 3 hours 30 minutes after 2pm on 9 Dec. The chart is empty there, and what was used then is in none of its bars.", 7]);
    const short = ask("history", { now: "2026-12-10 12:40", hours: 6, asked: 168 }, 24);
    checkIs("under half of the time on record", short.say, "There is a record of 6 hours 10 minutes of the last 24 hours. In that time the house used 3.0 kWh.");
    checkEq("the chart still covers the time that was chosen", [short.x.from <= at("2026-12-09 12:40", LONDON), short.x.to >= at("2026-12-10 12:40", LONDON)], [true, true]);
    // and says so there: each half hour that is over has its bar, without a figure, at the end and at the beginning
    const bare = (o, ...a) => { const h = ask("history", o, ...a), no = h.bars.filter(b => b.house === null), t = ms => stamp(ms, LONDON).slice(8, 16); return [h.bars.length, no.length, no.length ? [t(no[0].at), t(no[no.length - 1].to)] : [], t(h.bars[0].at), t(h.bars[h.bars.length - 1].to)]; };
    const stop = { now: "2026-12-10 13:20", hours: 168, drop: [["2026-12-10 10:00", "2026-12-10 14:00"]] };
    checkEq("nothing since 10am, at 1:20pm", [bare(stop, 24), bare(stop, 168), bare(stop, 168, 180)], [
        [48, 6, ["10T10:00", "10T13:00"], "09T13:00", "10T13:00"], [168, 3, ["10T10:00", "10T13:00"], "03T13:00", "10T13:00"], [56, 0, [], "03T12:00", "10T12:00"]]);
    checkEq("records from this morning on, and at the half hour itself", ["12:40", "12:30"].map(t => bare({ now: "2026-12-10 " + t, hours: 6, asked: 168 }, 24)), [
        [47, 35, ["09T13:00", "10T06:30"], "09T13:00", "10T12:30"], [48, 36, ["09T12:30", "10T06:30"], "09T12:30", "10T12:30"]]);
    checkEq("a record that is only a little late leaves nothing", bare({ now: "2026-12-10 13:08", hours: 168, drop: [["2026-12-10 12:30", "2026-12-10 13:00"]] }, 24).slice(0, 2), [47, 0]);
    checkEq("a longer choice waits for its own half hours", [ask("history", { now: NOON, hours: 48 }, 168).state, ask("history", { now: NOON, hours: 48 }, 48).state], ["waiting", "ok"]);
    checkEq("refused, and nothing on record", [ask("history", { now: NOON, edit: s => { s.slots = null; s.slotsErr = { status: 502, message: "" }; } }, 24).state, ask("history", { now: NOON, edit: s => { s.slots = []; } }, 24).say], ["none", "Nothing is on record for the last 24 hours."]);
}

console.log("Days and weeks");
const days = (count, f = () => 1, last = "2026-12-09") => Array.from({ length: count }, (_, i) => { const back = count - 1 - i, k = f(back); return { date: new Date(Date.parse(last + "T12:00:00Z") - back * DAY).toISOString().slice(0, 10), pv_kwh: 5 * k, home_kwh: 12 + k, grid_import_kwh: 14 - 2 * k, grid_export_kwh: 4 * k, battery_charge_kwh: 10, battery_discharge_kwh: 9, energy_unknown: [] }; });
const over = (list, x = {}) => { const h = house({ now: NOON, days: 0 }); Object.assign(h.src, { days: list, first: list.length ? list[0].date : null, partly: [] }, x); return [h.E.weeks(h.src, h.now), h.E.history(h.src, h.now, 720)]; };
{
    const [w, m] = over(days(40, i => (i < 7 ? 1.4 : 1)));
    checkEq("this week and the last, by figures that can be checked by eye", w.rows.slice(0, 4).map(r => [r.name, r.now, r.before, r.change]), [["The sun made", "49 kWh", "35 kWh", "14 more"], ["The house used", "94 kWh", "91 kWh", "3 more"], ["Bought", "78 kWh", "84 kWh", "6 less"], ["Sold", "39 kWh", "28 kWh", "11 more"]]);
    checkEq("with how much of the hundred that is, by the same figures", w.rows.map(r => r.part), ["40%", "3%", "7%", "39%", "", ""]);
    checkIs("until there is a year", w.note, "The same week a year ago joins them once there is a year on record. The records began on 31 Oct.");
    checkEq("30 days", [m.say, m.line, m.gaps, m.bars.length], ["The house used 393 kWh in the last 30 days.", "354 kWh bought, 131 sold.", "", 30]);
    const [year] = over([...days(400, () => 0.5).slice(29, 36), ...days(14)], { first: "2025-01-02" });
    checkEq("with a year: only the days asked for are needed", [year.names, year.rows[0].year, year.note], [["Last 7 days", "The 7 before", "A year ago"], "18 kWh", "The week a year ago is 364 days back, so that the days of the week are the same."]);
    const [late, month] = over(days(40).slice(0, -2));
    checkEq("two days not written at the end are missing, not left out", [late.names[0], late.rows[1].now, late.rows[1].change, month.line, month.bars.length], ["Last 7 days (5 recorded)", "65 kWh", "", "336 kWh bought, 112 sold. 2 days are missing.", 30]);
    const part = days(40); part[38].home_kwh = null;
    const old = days(40); Object.assign(old[38], { home_kwh: 0, energy_unknown: ["home"] });
    for (const [name, list, x] of [["a figure that was not read", part, { partly: [{ date: part[38].date, unread: ["home_kwh"] }] }], ["the same from an older plugin, a nought with a word beside it", old, { partly: undefined, first: undefined }]]) {
        const [a, b] = over(list, x);
        checkEq(name, [a.rows[1].now, a.rows[1].change, b.gaps, b.bars[28].house, b.bars[28].bought], ["78 kWh in 6 days", "", "One day was read only in part.", null, 12]);
    }
    const dark = days(40); dark[38].pv_kwh = null;
    checkEq("the sun alone was not read", [over(dark)[1].gaps, over(dark)[0].rows.map(r => r.change)[0]], ["One day was read only in part.", ""]);
    const flat = days(40).map((d, i) => (i > 34 ? { ...d, battery_charge_kwh: null, battery_discharge_kwh: null } : d));
    checkEq("a battery that was not read is no bar of nought", over(flat)[1].bars.slice(-1).map(b => [b.given, b.taken]), [[null, null]]);
    checkEq("13 days are too few for two weeks, one day is one day", [over(days(13))[0], over(days(1))[1].say], [null, "The house used 13 kWh in the last day on record."]);
    checkEq("a small sum keeps its figure after the point, no difference is said to be none, and what was never done is no row", (([x]) => x.rows.map(r => [r.key, r.now, r.before, r.change]))(over(days(40).map((d, i) => ({ ...d, grid_export_kwh: 0, pv_kwh: i > 32 ? 1.2 : 1, battery_charge_kwh: 0.004 })))),
        [["sun", "8.4 kWh", "7.0 kWh", "1.4 more"], ["house", "91 kWh", "91 kWh", "the same"], ["bought", "84 kWh", "84 kWh", "the same"], ["given", "63 kWh", "63 kWh", "the same"]]);
    const share = pct => { const h = house({ now: NOON, days: 40 }); h.src.savings = { periods: { "1m": { selfSufficiencyPct: pct } } }; return h.E.history(h.src, h.now, 720).say; };
    checkIs("next to none", share(0.4), "The house used 363 kWh in the last 30 days, and less than 1% of it was its own sun.");
    checkIs("the share of the 30 days is the Savings page's figure", share(27.4), "The house used 363 kWh in the last 30 days, and 27% of it was its own sun.");
}

console.log("A usual day");
{
    // Made up: a flat day of so much each half hour, with one hour at noon that is twice as busy.
    const kind = (key, label, weekdays, half, own = true) => { const kwh = Array(48).fill(half); kwh[24] = kwh[25] = half * 2; return { key, label, weekdays, own_pattern: own, days_used: own ? 18 : 3, min_days: 6, total_kwh: half * 50, kwh, everyday_kwh: Array(48).fill(half * 50 / 48) }; };
    const patterns = (half = 0.2) => ({ available: true, away: false, window_days: 126, today_weekday: 3, groups: [kind("mon", "Mondays", [0], half), kind("tue-fri", "Tuesdays to Fridays", [1, 2, 3, 4], half), kind("sat", "Saturdays", [5], half, false), kind("sun", "Sundays", [6], half)] });
    const usual = (o = {}, key, p = patterns(o.half)) => { const h = house({ now: "2026-12-10 12:40", ...o }); h.src.patterns = p; return h.E.usual(h.src, h.now, key); };
    const u = usual();
    checkEq("it opens on today's kind, and any other can be chosen", [u.kinds.map(k => [k.key, k.name, k.on]), usual({}, "sat").kinds.map(k => k.on), usual({}, "no such day").kinds.map(k => k.on)],
        [[["mon", "Mondays", false], ["tue-fri", "Tuesdays to Fridays", true], ["sat", "Saturdays", false], ["sun", "Sundays", false]], [false, false, true, false], [false, true, false, false]]);
    checkEq("each day of the week has its kind", ["2026-12-07", "2026-12-08", "2026-12-11", "2026-12-12", "2026-12-13"].map(d => usual({ now: d + " 12:40" }).kinds.find(k => k.on).key), ["mon", "tue-fri", "tue-fri", "sat", "sun"]);
    checkIs("the sentence is energy-calc.js's", u.say, house({ now: NOON }).ctx.DashCalc.dayPatternCaption(patterns().groups[1], patterns()));
    checkEq("the hours of the pattern, and of today those that are over", [u.hours.length, ...[0, 6, 11, 12, 13].map(h => u.hours[h]).map(x => [x.usual, x.everyday, x.today])], [24, [0.4, 0.42, 0.3], [0.4, 0.42, 0.5], [0.4, 0.42, 0.5], [0.8, 0.42, null], [0.4, 0.42, null]]);
    checkEq("a kind of day that goes by the everyday pattern has no second line", [usual({}, "sat").hours.every(x => x.everyday === null), /3 whole Saturdays recorded, 6 needed/.test(usual({}, "sat").say)], [true, true]);
    checkEq("today against the plan, in words", [0.2, 0.25, 0.15].map(half => usual({ half }).line), ["about what is planned for by then.", "1.2 less than is planned for by then.", "1.2 more than is planned for by then."].map(x => "Up to noon today the house used 4.8 kWh, " + x));
    checkEq("another kind of day is not set against today, nor two hours, nor a morning with a gap", [usual({}, "mon").line, usual({ now: "2026-12-10 02:40" }).line, usual({ now: "2026-12-10 03:02" }).line, usual({ edit: s => { s.slots = s.slots.filter(x => x.t.slice(0, 16) !== "2026-12-10T08:30"); } }).line],
        ["", "", "Up to 3am today the house used 0.9 kWh, 0.3 less than is planned for by then.", ""]);
    checkEq("a twentieth either way is about the same, and an hour that is long gone is no 'by now'", [...[0.25, 0.26].map(half => usual({ now: "2026-12-10 23:20", half }).line), usual({ edit: s => { s.slots = s.slots.filter(x => x.t < "2026-12-10T10:10"); } }).line, usual({ edit: s => { s.slots = s.slots.filter(x => x.t < "2026-12-10T11:10"); } }).line],
        ["Up to 11pm today the house used 12 kWh, about what is planned for by then.", "Up to 11pm today the house used 12 kWh, 0.8 less than is planned for by then.", "", "Up to 11am today the house used 4.3 kWh, about what is planned for by then."]);
    const hole = usual({ edit: s => { s.slots = s.slots.filter(x => x.t.slice(0, 16) !== "2026-12-10T08:30"); } });
    checkEq("the hour with half of it missing is empty, its neighbours are not", hole.hours.slice(7, 10).map(x => x.today), [0.5, null, 0.5]);
    checkEq("the days when the clocks change: 23 hours and 25, each hour with its own figure", ["2027-03-28 12:40", "2026-10-25 12:40"].map(now => { const x = usual({ now }); return [x.hours.length, x.hours.slice(0, 4).map(h => stamp(h.at, "Europe/London").slice(11, 16)), x.hours.filter(h => h.today != null).length, x.hours.findIndex(h => h.usual === 0.8)]; }),
        [[23, ["00:00", "02:00", "03:00", "04:00"], 11, 11], [25, ["00:00", "01:00", "01:00", "02:00"], 13, 13]]);
    checkEq("without half hours the pattern stands alone", (x => [x.hours.length, x.hours.filter(h => h.today != null).length, x.line])(usual({ edit: s => { s.slots = null; } })), [24, 0, ""]);
    checkEq("no pattern yet, an older manager, no manager, a guest", [usual({}, null, { available: false, groups: [], reason: "not yet" }), usual({}, null, null), usual({ edit: s => { s.available = false; } }), usual({ edit: s => { s.guest = true; } })], [null, null, null, null]);
}

console.log("The inverter against Octopus");
{
    const row = (date, sigen_kwh, octopus_kwh, diff_pct, st) => ({ date, sigen_kwh, octopus_kwh, diff_kwh: diff_pct == null ? null : sigen_kwh - octopus_kwh, diff_pct, status: st });
    const sync = (rows, summary, x = {}) => { const h = house({ now: NOON }); h.src.sync = { available: true, reason: "", rows, summary, ...x }; return h.E.sync(h.src, h.now); };
    const good = sync([row("2026-12-01", 7.28, 7.25, 0.4, "ok"), row("2026-12-02", 0.06, 0.01, 83.3, "ok")], { days_compared: 2, days_unsettled: 0, days_partial: 0, avg_diff_pct: 0.4, worst: { date: "2026-12-01", diff_pct: 0.4 } });
    checkEq("they agree", [good.say, good.rows.map(r => r.change)], ["The inverter and Octopus agree on both days. On average the inverter counts 0.4% more. The furthest apart was 1 Dec, by 0.4%.", ["+0.03 kWh, +0.4%", "+0.05 kWh"]]);
    const mixed = sync([row("2026-12-01", 9.28, 8.25, 11.1, "drift"), row("2026-12-02", 2, 4.4, -54.5, "partial"), row("2026-12-03", 4.07, null, null, "unsettled"), row("2026-12-04", 4.07, null, null, "fetch_error"), row("2026-12-05", null, 5.1, null, "no_sigen_record")],
        { days_compared: 1, days_unsettled: 1, days_partial: 1, avg_diff_pct: 11.1, worst: null });
    checkEq("every verdict has words", mixed.rows.map(r => r.verdict), ["apart", "part of the day only", "not settled yet", "could not be read", "no record here"]);
    checkIs("and what is left out is said", mixed.say, "On the one day compared the two are further apart than they should be. On average the inverter counts 11.1% more. One more day is not settled yet. One day is left out, because the inverter\u2019s own figure covers only part of it.");
    const all = (sts, avg) => sync(sts.map((s, i) => row("2026-12-0" + (i + 1), 8, 8 + i, i, s)), { days_compared: sts.length, avg_diff_pct: avg }).say;
    checkEq("one of three, two of three, all three, none of three", [["drift", "ok", "ok"], ["drift", "drift", "ok"], ["drift", "drift", "drift"], ["ok", "ok", "ok"]].map((s, i) => all(s, [0.04, -2.4, 3, 0.06][i])), [
        "On one of 3 days the two are further apart than they should be. On average the inverter counts the same.", "On 2 of 3 days the two are further apart than they should be. On average the inverter counts 2.4% less.",
        "On all 3 days the two are further apart than they should be. On average the inverter counts 3.0% more.", "The inverter and Octopus agree on all 3 days. On average the inverter counts 0.1% more."]);
    checkEq("which rows are amber", mixed.rows.map(r => r.tone), ["later", "", "", "later", ""]);
    checkEq("nothing to compare yet, and not compared at all", [sync([row("2026-12-01", 7, null, null, "unsettled")], { days_compared: 0, days_unsettled: 1 }).say, sync([], {}, { available: false, reason: "" }).say], ["No day can be compared yet: Octopus sends its figures a few days late.", "The two are not compared: that is switched off."]);
}

done("energy-view.js: Battery health, Solar and Energy history");
