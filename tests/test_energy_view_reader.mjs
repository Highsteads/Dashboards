// Filename:    test_energy_view_reader.mjs
// Description: What later readers found in energy-view.js and its figures.
//              A manager that stands aside, an answer that has not come yet, one failure with
//              one reason, a day's sun that keeps to its forecast, a power cut's
//              hold, the level of the past alone, sun that fills and sells, and
//              shares that never pass the whole. And of the three that looked
//              over the finished pages: a sentence that keeps still, figures of
//              the sun that add up, and words that are true at odd minutes.
//              (What waits has its own test, test_plan_waits.mjs.)
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.1

import { checkEq, checkIs, done } from "./lib/check.mjs";
import { house, DAY } from "./lib/energy-house.mjs";

const NOON = "2026-12-10 13:40";
const ask = (name, o, ...more) => { const h = house(o); return h.E[name](h.src, h.now, ...more); };
const selling = o => (r => [r.text, r.note])(ask("battery", { now: NOON, ...o }).mains.find(r => r.key === "selling"));

console.log("The manager stands aside");
{
    const aside = who => ({ now: NOON, edit: s => { s.plan = { ...s.plan, standingAside: who }; } }), WARNING = "a storm warning (yellow)";
    // The battery runs the house, so the plan's sale stands in the sentence and in the line under it.
    const said = who => (h => h.say + " " + h.line)(ask("head", { ...aside(who), now: "2026-12-10 07:40" }));
    checkEq("with nothing in its way the sale is told", /sells at the peak/.test(said("")), true);
    checkEq("no sale is promised while a warning has the inverter", /sells at the peak/.test(said(WARNING)), false);
    checkEq("and it is said, with the time of the cheap rate", said(WARNING).replace(/^.*?\. .*?\. /, ""), "The plan waits: a storm warning (yellow). The cheap rate starts at 2am tomorrow.");
    checkEq("over the steps, for a warning, a flood and a pause", [WARNING, "flood prevention is holding a discharge floor", "the manager is paused"].map(w => (p => [p.note.includes(w), p.tone])(ask("planState", aside(w)))), [[true, "later"], [true, "later"], [true, "later"]]);
    checkEq("what ends by the clock is in the plan already", ["", "solar overflow is running", "a Happy Hour free import", "a power-cut lockout is in force until 3pm"].map(w => ask("planState", aside(w)).note), ["", "", "", ""]);
    checkIs("Battery health does not call selling allowed", selling(aside(WARNING))[0], "Held back");
    const storm = held => ({ now: NOON, edit: s => { s.plan = { ...s.plan, standingAside: WARNING }; s.status.storm = { ...s.status.storm, level: "yellow", export_suppressed: held }; } });
    checkEq("and says which selling: a battery that is full enough lets the spare sun go", [true, false].map(held => selling(storm(held))[1]), ["The storm watch keeps the battery charged.",
        "The sale at the peak waits for the storm warning. Sun that the battery has no room for is still sold."]);
}

console.log("Not come yet, and failed");
{
    const none = more => ({ now: NOON, edit: s => { s.status = null; s.statusAtMs = null; Object.assign(s, more); } });
    checkEq("nothing is blamed before the first answer", [ask("source", none()).state, ask("solar", none()).state, (m => [m.line, m.why])(ask("money", none()))], ["waiting", "waiting", ["", ""]]);
    const failed = none({ statusErr: { status: 401 } }), money = ask("money", failed);
    checkEq("one failure, one reason", [money.line, money.why], [ask("source", failed).say, ask("source", failed).say]);
}

console.log("After a power cut");
{
    const cut = { power_cut: { export_suppressed: true, lockout_soc_floor: 85, events: [] } }, held = { ...cut.power_cut, export_suppressed: false };
    checkEq("no level is said to be kept", selling({ edit: s => { s.status.power_cut = { ...s.status.power_cut, ...cut.power_cut }; } }), ["Held back", "Selling waits for a while after a power cut, in case there is another."]);
    checkEq("held back while Energy says so, however full the battery is", selling({ edit: s => { s.status.power_cut = { ...s.status.power_cut, ...held }; s.plan = { ...s.plan, noSaleUntil: "2026-12-10T15:00:00Z" }; } })[0], "Held back until 3pm");
    checkEq("but with a warning as well there is no time to give, for the warning may outlast the hold", ["", "a storm warning (yellow)"].map(who => selling({ edit: s => { s.status.power_cut = { ...s.status.power_cut, ...held }; s.status.storm = { ...s.status.storm, level: "yellow" }; s.plan = { ...s.plan, standingAside: who, noSaleUntil: "2026-12-10T15:00:00Z" }; } })),
        Array(2).fill(["Held back", "It waits for four hours after the power cut, and then for as long as the storm warning stands."]));
    checkEq("a cut at midnight and one at noon", ask("battery", { now: NOON, edit: s => { s.status.power_cut = { ...s.status.power_cut, events: ["2026-12-06 00:00 UTC \u2014 grid RESTORED", "2026-12-07 12:00 UTC \u2014 grid RESTORED"] }; } }).cuts.map(c => c.when), ["Mon 7 Dec, noon", "Sun 6 Dec, midnight"]);
}

console.log("Sums that keep still");
{
    const hours = { 9: 1, 10: 2, 11: 3, 12: 3, 13: 3, 14: 2, 15: 1 }, made = min => Object.entries(hours).reduce((t, [h, v]) => t + v * Math.max(0, Math.min(1, (min - h * 60) / 60)), 0);
    const said = [720, 735, 749, 751, 765, 779].map(min => ask("solar", { now: "2026-12-10 " + Math.floor(min / 60) + ":" + String(min % 60).padStart(2, "0"), edit: s => {
        Object.assign(s.status.solar, { actual_today_kwh: made(min), remaining_kwh: 15 - made(Math.floor((min - 20) / 30) * 30 + 20), today_kwh: 15 });
        s.status.hourly_forecast = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i).padStart(2, "0") + ":00", hours[i] || 0]));
    } }).card.replace(/^.* of the /, ""));
    checkEq("a day that keeps to its forecast has one total, whenever the forecast was fetched", said, said.map(() => "15 expected"));
    checkIs("after dark with no morning's forecast nothing is compared", / than expected|what was expected/.test(ask("solar", { now: "2026-12-10 20:00", edit: s => { delete s.status.solar.morning; delete s.status.solar.first_forecast; s.status.solar.today_kwh = s.status.solar.actual_today_kwh; s.first = null; } }).say), false);
    checkEq("the parts are never more than the whole", ["00:31", "00:45", "09:10"].map(t => ask("source", { now: "2026-12-10 " + t })).filter(x => x.parts.reduce((a, p) => a + p.share, 0) > 100.001).length, 0);
    const past = (h => h.E.level({ ...h.src, plan: null }, h.now, h.now - DAY))(house({ now: NOON }));
    checkEq("asked without the plan, the last 24 hours end now and say no word of it", [past.to, past.ahead.length, past.low, past.high, /plan/.test(past.say), past.bands.every(b => b.to <= past.to)], [house({ now: NOON }).now, 0, null, null, false, true]);
}

console.log("Sun that fills and sells");
{
    const h = house({ now: NOON }), go = grid => ask("head", { now: NOON, edit: s => { Object.assign(s.device.states, { pvPowerWatts: 8000, solarPowerWatts: 8000, homePowerWatts: 500, batteryPowerWatts: 2000, gridPowerWatts: grid }); } }).say;
    checkEq("both are said", [/what is over is sold/.test(go(-5500)), /what is over is sold/.test(go(0))], [true, false]);
}

console.log("The sentence keeps still");
{
    // sun, house, battery, grid in watts: a battery that only runs the house, as real meters gave it within eight minutes.
    const say = list => [...new Set(list.map(([pvPowerWatts, homePowerWatts, batteryPowerWatts, gridPowerWatts]) => ask("head", { now: "2026-12-10 13:52", edit: s => { Object.assign(s.device.states, { pvPowerWatts, homePowerWatts, batteryPowerWatts, gridPowerWatts }); } }).say))];
    checkEq("55 W and 150 W of straying name neither a sale nor the grid", say([[415, 557, -197, -55], [487, 644, -146, 11], [484, 571, -120, 33], [0, 500, -555, -55], [0, 700, -550, 150]]).map(x => /selling|grid/.test(x)), [false, false]);
    const at = w => [say([[0, 900, -900 - w, -w]]), say([[0, 900, w - 900, w]])].map(x => /selling|the grid/.test(x[0]));
    checkEq("a sale and a second source are named from 200 W", [at(199), at(200)], [[false, false], [true, true]]);
    checkEq("who gives most is named however little it is", say([[0, 90, -90, 0], [0, 60, 0, 60]]), ["The battery is running the house.", "The grid is running the house."]);
    checkIs("and the figures have no such bar", ask("power", { now: NOON, edit: s => { Object.assign(s.device.states, { gridPowerWatts: 60, batteryPowerWatts: 0 }); } }).marks.find(m => m.key === "grid").word, "Buying");
    checkEq("a house that uses nothing is run by nobody", say([[0, 0, -150, -150]]), ["The house is using no power."]);
}

console.log("The day's sun");
{
    // remaining_kwh is as old as the forecast: here it was worked out half an hour ago.
    const day = (min, more) => house({ now: "2026-12-10 " + Math.floor(min / 60) + ":" + String(min % 60).padStart(2, "0"), sun: 0.43, ...more, edit: s => { s.status.solar.remaining_kwh = r2(s.status.solar.remaining_kwh + 0.3); if (more && more.edit) more.edit(s); } });
    const r2 = v => Math.round(v * 100) / 100, n = t => Number(/([\d.]+)(?= kWh of sun still|$)/.exec(t)[1]);
    const three = h => { const card = h.E.solar(h.src, h.now).card, [, made, whole] = /^([\d.]+) kWh of the ([\d.]+) expected$/.exec(card) || []; const line = h.E.coming(h.src, h.now).map(c => c.say).find(x => /still to come/.test(x));
        const tile = h.ctx.HomeView.power(h.src.status, h.src.device, h.now, { statusAtMs: h.src.statusAtMs, readAtMs: h.src.readAtMs }).today; return [Number(made), line ? n(line) : 0, Number(whole), tile.forecastText]; };
    const all = []; for (let m = 610; m < 950; m += 7) all.push(three(day(m)));
    checkEq("made and still to come make what is expected, on Now and on Home, whenever the forecast was fetched", all.filter(([a, b, c, t]) => Math.abs(a + b - c) > 1e-6 || t !== c.toFixed(1) + " kWh forecast"), []);
    checkIs("a house with no hours goes by the manager's own figure", house({ now: NOON }).ctx.DashCalc.sunToday({ solar: { actual_today_kwh: 1, remaining_kwh: 2.4 } }, 600).toCome, 2.4);
    checkEq("before sunrise the line and the card have one forecast", (h => [/([\d.]+) kWh of sun forecast/.exec(h.E.coming(h.src, h.now).map(c => c.say).join())[1], /About ([\d.]+) kWh expected/.exec(h.E.solar(h.src, h.now).card)[1]])(house({ now: "2026-12-10 07:00", edit: s => { s.status.solar.today_kwh = 5.3; } })), ["4.8", "4.8"]);

    const near = first => ask("against", { now: "2026-12-10 12:00", sun: 0.5, edit: s => { s.status.first_forecast = { date: "2026-12-10", seen: "00:45", kwh: 2, late: false, hours: { "09:00": 0.1 * first, "10:00": 0.3 * first, "11:00": 0.5 * first, "12:00": 0.6 } }; } });
    checkEq("a dull day a sixth above or below its forecast is not on it, and one within a tenth is", [0.83, 0.95, 1, 1.06, 1.2].map(f => near(f).state), ["ahead", "on", "on", "on", "behind"]);

    // A day's figures a hundredth at a time: no part is told as more than the whole that is shown beside it.
    const over = [], shown = v => Math.round(v * 10) / 10;
    for (let k = 0; k < 160; k++) {
        const h = house({ now: "2026-12-10 10:40", edit: s => { const t = s.status.today_summary, up = k / 100, out = (k * 7 % 40) / 100; t.pv_kwh = s.status.solar.actual_today_kwh = r2(0.3 + up); t.battery_discharge_kwh = r2(t.battery_discharge_kwh + out); t.home_kwh = r2(t.home_kwh + up + out); } });
        const src = h.E.source(h.src, h.now), t = h.src.status.today_summary, part = key => (src.parts.find(p => p.key === key) || { kwh: 0 }).kwh;
        if (part("sun") > shown(t.pv_kwh) + 1e-9 || part("battery") > shown(t.battery_discharge_kwh) + 1e-9 || part("grid") > shown(t.import_kwh) + 1e-9) over.push([k, src.say]);
    }
    checkEq("no part of the house's power is shown as more than what it came from", over, []);
    const P = house({ now: NOON }).ctx.PlanView;
    checkEq("the spare tenth goes to the next largest that has room, and to none where there is none", [P.addUp([0.33, 0.34, 0.34], 1, 1), P.addUp([0.33, 0.34, 0.34], 1, 1, [null, 0.34, 0.34]), P.addUp([0.34, 0.34], 0.7, 1, [0.34, 0.34])].map(x => x.join(" ")), ["0.3 0.4 0.3", "0.4 0.3 0.3", "0.3 0.3"]);
}

console.log("Odd minutes");
{
    const at3 = ["2026-12-11 03:00", { level: 90, levelNow: 90 }], cut = ask("charge", { now: at3[0], ...at3[1] }), head = ask("head", { now: at3[0], ...at3[1] }).line, step = ask("steps", { now: at3[0], ...at3[1] }).pop();
    checkEq("a charge that the plan stops inside: when it begins, and no size, price or end", [cut.say, cut.rows, cut.kwh, cut.cost], ["The next charge begins at 2am tomorrow. How much it buys is not worked out yet.", [], null, undefined]);
    checkEq("nor in the line, as in the list", [/when it charges at the cheap rate\.|charges at the cheap rate from 2am tomorrow/.test(head), /3am tomorrow/.test(head), step.why], [true, false, "The plan stops there, so this is only the start of it."]);
    const whole = ask("charge", { now: "2026-12-11 05:00", level: 80 });
    checkEq("one that fills its whole window is told whole, though the plan stops with it", [whole.state, whole.rows.length > 0], ["ahead", true]);
    const low = ask("steps", { now: "2026-12-11 01:15", level: 15, levelNow: 15 })[0].why;
    checkIs("down to what is kept back, the grid runs the house in the step too", low.replace(/^.*? here\. /, ""), "The battery is down to the 15% it keeps back, so the grid runs the house.");
    checkEq("a sunrise that is tomorrow's says so, and this morning's does not", ["2026-12-10 12:00", "2026-12-11 01:00"].map(now => / until sunrise at 8:15am( tomorrow)?/.exec(ask("dawn", { now, level: 60 }).say)[1] || ""), [" tomorrow", ""]);
    checkIs("the sun is not named twice", /until about 11am, then (.*)\.$/.exec(ask("head", { now: "2027-01-01 10:00", level: 70 }).say)[1], "it fills the battery too");
    const event = ask("head", { now: "2026-12-10 17:15", edit: s => { Object.assign(s.status.vpp, { active: true, state: "active", next_event: { end_utc: "2026-12-10T18:00:00Z" } }); Object.assign(s.device.states, { gridPowerWatts: 0, batteryPowerWatts: -800 }); } }).line;
    checkEq("a sale that has begun is not said to begin", [/The plan sells until 6pm\./.test(event), /from 5:/.test(event)], [true, false]);
    checkIs("a minute into the day it is too early to say, not nothing", ask("source", { now: "2026-12-11 00:01" }).say, "Too little used yet today to say.");
}

console.log("A house without a battery");
{
    // The inverter's device has a battery's states in every house, at nought where there is none.
    for (const left of [0, 100]) {
        const b = ask("battery", { now: NOON, battery: 0, edit: s => { Object.assign(s.device.states, { batterySoh: left, batteryTempC: 0, batteryMinTempC: 0, batteryMaxTempC: 0, batteryCellVoltage: 0, batterySoc: 0, batteryPowerWatts: 0 }); } });
        checkEq("left-over states of " + left + " are no battery", [b.say, b.health, b.tone], ["There is no battery here. The inverter is answering.", [], ""]);
    }
}

console.log("Words");
{
    const sets = ask("solar", { now: "2026-12-10 09:20", sun: 0.5, edit: s => { s.stringHours = { date: "2026-12-10", hours: [[0.04, 0.12]] }; s.status.solar.strings.push({ n: 2, label: "Back", w: 100, kwp: 2 }); } }).sets;
    checkEq("under 0.1 kWh nothing is said for each kW", sets.map(s => [s.kwhText, s.each !== ""]).slice(0, 2), [["0.0 kWh today", false], ["0.1 kWh today", true]]);
    const left = house({ now: NOON }).E.leftOut({ notInPlan: ["the daytime manager's own moves outside the 2am and 4pm windows, such as exporting ahead of a sunny afternoon or a top-up at the day rate", "tomorrow's prices where they differ from today's"] });
    checkEq("what the plan leaves out, for who has never heard of a daytime manager", left, ["Anything the manager decides by day, such as selling before a sunny afternoon.", "Tomorrow\u2019s prices where they differ from today\u2019s."]);
    const money = ask("money", { now: NOON, edit: s => { Object.assign(s.status.economics.today, { solar_benefit_gbp: 0.63, import_cost_gbp: 0.42, export_revenue_gbp: 0, no_solar_cost_gbp: 1.05 }); } });
    checkEq("under a pound is pence, in the figures as in the sentences", [money.figure, money.paidText, money.gridAloneText, money.line], ["63p", "42p", "\u00a31.05", "Paid 42p. The grid alone would have cost \u00a31.05."]);
    // Every word of a day and a night, with the manager's own words in it.
    const straight = [], walk = (v, path) => { if (typeof v === "string") { if (v.includes("'")) straight.push(path + ": " + v); } else if (v && typeof v === "object") for (const k of Object.keys(v)) walk(v[k], path + "." + k); };
    for (const now of ["2026-12-10 03:00", NOON]) for (const plan of [s => { s.plan.standingAside = "a storm warning (yellow)"; s.plan.runs[0].reason = "it holds the day's need"; s.plan.sentences = ["It's the plan."]; }, s => { s.plan = { available: false, stopped: "tomorrow's prices have not come", slots: [] }; }]) {
        const h = house({ now, edit: plan });
        for (const k of ["head", "money", "coming", "source", "planState", "steps", "charge", "dawn", "why", "solar", "battery", "doors", "level"]) walk(h.E[k](h.src, h.now), k);
    }
    checkEq("every apostrophe is a curly one", straight, []);
}

done("energy-view.js: what the readers after the first found");
