// Filename:    test_flow_popups.mjs
// Description: Node contract test for FlowPopups (flow-popups.js), the Flow
//              page's battery and grid windows (3.67.0). The status fixture
//              is shaped as SigenEnergyManager's /api/status returned it on
//              29-10-2026. Every sentence is checked against the estate's
//              plain-English rules: full stops, no "key: value" pipes or
//              equals signs, times as a person says them.
// Author:      CliveS & Claude Opus 5.5
// Date:        29-10-2026
// Version:     1.4 (24-12-2026, the head's sentence, old readings, 50 W, the names and the ways of the new pages);
//              1.3 (22-12-2026, the packs, a grid event and a storm in the Energy page's words); 1.2 (Octopus bookings by the shared rule)
//
// Run: node tests/test_flow_popups.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ctx = { window: {}, console, Date, Math, JSON };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "flow-popups.js"), "utf8"), ctx);
// And as the page loads it, with the shared sums and words there first.
const page = { window: {}, console, Date, Math, JSON };
vm.createContext(page);
for (const f of ["energy-calc.js", "energy-words.js", "flow-popups.js"]) vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), page);
const Q = page.window.FlowPopups;
const P = ctx.window.FlowPopups;
const T = P._t;
const PAGE = fs.readFileSync(path.join(PAGES, "flow.html"), "utf8");

const NOW = new Date(2026, 9, 29, 9, 30).getTime();
const tier = (label, p, wins) => ({ label, p, current: wins.some(w => w.current), windows: wins });
const STATUS = {
    battery: { soc_pct: 61, power_w: 1600, capacity_kwh: 35.04, soh_pct: 100, temp_min_c: 14.3, temp_max_c: 18.9,
               pack_count: 4, pack_balance: { verdict: "even" } },
    decision: { action: "self_consumption", dawn_viable: true, soc_at_dawn_kwh: 15.9 },
    home: { load_w: 763 },
    grid: { power_w: 4 },
    today_summary: { battery_charge_kwh: 16.02, battery_discharge_kwh: 4.4, import_kwh: 16.91, export_kwh: 0.01 },
    economics: { today: { import_cost_gbp: 2.64, export_revenue_gbp: 0 } },
    grid_quality: { voltage_v: 250.73, frequency_hz: 50.12, statutory_min_v: 216.2, statutory_max_v: 253 },
    tariff: { name: "Octopus Flux",
        import_side: { tiers: [tier("Off-peak", 15.473, [{ start: "02:00", end: "05:00" }]),
                               tier("Day", 25.6271, [{ start: "05:00", end: "16:00", current: true }, { start: "19:00", end: "02:00" }]),
                               tier("Peak", 35.7813, [{ start: "16:00", end: "19:00" }])] },
        export_side: { tiers: [tier("Off-peak", 4.5162, [{ start: "02:00", end: "05:00" }]),
                               tier("Day", 10.6377, [{ start: "05:00", end: "16:00", current: true }]),
                               tier("Peak", 29.0119, [{ start: "16:00", end: "19:00" }])] } },
    power_cut: { ongoing: false, lockout_active: false, lockout_soc_floor: 85,
                 events: ["2026-10-25 12:53 UTC — grid LOST (Off-grid (auto))",
                          "2026-10-25 12:55 UTC — grid RESTORED (duration 80s)",
                          "2026-10-25 18:58 UTC — grid LOST (Off-grid (auto))",
                          "2026-10-25 21:13 UTC — grid RESTORED (duration 2.3 h)"] },
    vpp: { active: false }, storm: { level: "none" },
    octopus_sessions: { upcoming: [] },
};
const text = v => v.lines.map(l => l.text);

function prose(v, label) {
    for (const t of text(v)) {
        check(/[.]$/.test(t), `${label}: ends with a full stop: ${t}`);
        check(!/[|=]/.test(t), `${label}: no pipes or equals: ${t}`);
        check(!/\b\d{2}:\d{2}\b/.test(t), `${label}: no 24-hour clock: ${t}`);
        check(!/\b[A-Z]{4,}\b/.test(t.replace(/\b(VPP|UTC)\b/g, "")), `${label}: no shouting: ${t}`);
        check(!/undefined|NaN|null/.test(t), `${label}: no missing values: ${t}`);
    }
}

// ── helpers ──────────────────────────────────────────────────────────────
checkEq(T.clock(16 * 60), "4pm", "4pm");
checkEq(T.clock(18 * 60 + 58), "6:58pm", "6:58pm");
checkEq(T.clock(2 * 60), "2am", "2am");
checkEq(T.clock(0), "midnight", "midnight");
checkEq(T.clock(12 * 60), "noon", "noon");
checkEq(T.clock(12 * 60 + 30), "12:30pm", "half past noon");
checkEq(T.power(763), "763 W", "watts");
checkEq(T.power(1600), "1.6 kW", "kilowatts");
checkEq(T.kwh(16.02), "16.0 kWh", "one place above ten");
checkEq(T.kwh(4.4), "4.4 kWh", "one place below ten");
checkEq(T.kwh(6), "6.0 kWh", "one place even when it is a nought");
checkEq(T.durationWords("80s"), "about a minute", "80 seconds");
checkEq(T.durationWords("2.3 h"), "about 2.3 hours", "hours");
checkEq(T.durationWords("12m"), "about 12 minutes", "minutes");
checkEq(T.hoursWords(26.4), "about 26 hours", "hours of backup");
checkEq(T.hoursWords(60), "about 3 days", "days of backup");
checkEq(T.hoursWords(0.3), "about 20 minutes", "minutes of backup");

// ── SigenStor ────────────────────────────────────────────────────────────
{
    const v = P.batteryView(STATUS, NOW);
    prose(v, "battery");
    checkEq(v.title, "Battery 61%", "battery title");
    checkEq(v.sub, "21.4 of 35.0 kWh stored", "stored energy");
    checkEq(text(v)[0], "Running the house on its own, and the solar is charging it at 1.6 kW.", "what it is doing");
    check(text(v).includes("It should last until the sun comes up, with about 15.9 kWh (45%) left at dawn, not counting any charge still to come."), "dawn");
    check(text(v).some(t => /^In a power cut it would run the house for about 26 hours at the 763 W it is using now\.$/.test(t)), "backup time");
    check(text(v).includes("Health 100%, as good as new; cells between 14 and 19 degrees, all four modules evenly warm."), "health");
    check(text(v).includes("Today it has taken in 16.0 kWh and given out 4.4 kWh."), "today");
    check(!text(v).some(t => /power cut:|VPP|Storm/.test(t)), "nothing unusual: no alert lines");

    const short = P.batteryView({ ...STATUS, decision: { action: "start_import", dawn_viable: false, soc_at_dawn_kwh: 2 },
                                  battery: { ...STATUS.battery, soc_pct: 8, power_w: -900, pack_balance: { verdict: "uneven" } },
                                  home: { load_w: 2000 } }, NOW);
    prose(short, "battery short");
    check(text(short)[0] === "Charging from the grid, supplying 900 W.", "another mode, discharging");
    checkEq(short.lines.find(l => l.key === "dawn").tone, "warn", "running low before dawn is a warning");
    checkEq(short.lines.find(l => l.key === "backup").tone, "warn", "under two hours of backup is a warning");
    check(text(short).some(t => /modules "uneven"/.test(t)), "an unknown verdict on the modules is quoted, not dropped");
    // One module warmer than the rest: the rule and the words of Battery health (DashCalc.packBalanceText), amber only from 6 degrees.
    const modules = gap => Q.batteryView({ ...STATUS, battery: { ...STATUS.battery, pack_balance: { verdict: "one_hot", hot_gap_c: gap } } }, NOW)
        .lines.find(l => l.key === "health");
    const warm = modules(3.2), hot = modules(7.5);
    check(warm.text.endsWith("cells between 14 and 19 degrees, one module 3.2 degrees warmer than the others.") && warm.tone === "", "one module a little warmer is said, and is no warning");
    checkEq([hot.tone, /one module 7\.5 degrees warmer/.test(hot.text)].join(), "warn,true", "from 6 degrees it is one");
    checkEq(modules(null).text, "Health 100%, as good as new; cells between 14 and 19 degrees.", "with no figure nothing is said of the modules, and never the code");
    const cold = Q.batteryView({ ...STATUS, battery: { ...STATUS.battery, soh_pct: 93, pack_balance: { verdict: "one_cold", cold_gap_c: 6.2 } } }, NOW).lines.find(l => l.key === "health");
    checkEq([cold.text, cold.tone].join(), "Health 93%, good; cells between 14 and 19 degrees, one module 6.2 degrees colder than the others.,warn", "a cold one too, and its health in Battery health's word");
    check(!/\bpacks?\b/.test([warm, hot, cold].map(l => l.text).join() + text(short).join() + text(v).join()), "they are called modules, as on Battery health");

    const odd = P.batteryView({ ...STATUS, decision: { action: "brand_new_mode" } }, NOW);
    check(text(odd)[0].startsWith('The manager says "brand_new_mode"'), "an unknown mode is shown in quotes");

    const alerts = Q.batteryView({ ...STATUS, power_cut: { ...STATUS.power_cut, lockout_active: true },
                                   vpp: { active: true, event_str: "19:00-20:00" },
                                   storm: { level: "amber", export_suppressed: true, export_release_pct: 85 } }, NOW);
    prose(alerts, "battery alerts");
    check(text(alerts).some(t => /selling is held off for a while as a precaution, until the battery reaches 85% or the day's solar can refill it/.test(t)), "lockout names both release rules");
    // With a plan it is the sentence at the page's head, which knows the hour (EnergyView.head); without one, or once that hour is past, the level again.
    const after = (plan, cut = {}) => (Q.batteryView({ ...STATUS, power_cut: { ...STATUS.power_cut, lockout_active: true, export_suppressed: true, ...cut } }, NOW, "", plan).lines.find(l => l.key === "lockout") || {}).text;
    const until = ms => ({ noSaleUntil: new Date(NOW + ms).toISOString() }), HOUR = 3600000;
    checkEq(after(until(3 * HOUR)), "Nothing is sold until 12:30pm, after the power cut.", "the plan knows when the hold ends");
    check([null, {}, { noSaleUntil: null }, until(-HOUR)].every(p => /until the battery reaches 85%/.test(after(p))), "a house whose plan does not say has the level");
    checkEq(after(null, { export_suppressed: false }), undefined, "and once selling is allowed again nothing holds it");
    checkEq(after(until(HOUR), { ongoing: true }), undefined, "while the mains is off only that is said");
    check(text(alerts).includes("A grid event is on, and Axle has the battery, 7pm to 8pm."), "a grid event, in the Energy page's words");
    check(text(alerts).includes("Storm watch, amber: charge is being kept back in case the power goes, and nothing is sold below 85%."), "a storm, likewise");
    const cut = P.batteryView({ ...STATUS, power_cut: { ongoing: true } }, NOW);
    checkEq(cut.lines.find(l => l.key === "cut").tone, "bad", "a power cut now is bad news");

    const empty = P.batteryView({}, NOW);
    prose(empty, "battery empty");
    checkEq(empty.title, "Battery", "no readings: plain title");
}

// ── GRID ─────────────────────────────────────────────────────────────────
{
    const v = P.gridView(STATUS, NOW);
    prose(v, "grid");
    checkEq(v.title, "Barely using the grid", "a few watts reads as barely");
    checkEq(text(v)[0], "Day rate now: 25.6p a unit to buy and 10.6p to sell, until 4pm.", "price now and when it ends");
    checkEq(text(v)[1], "Then peak: 35.8p to buy and 29p to sell.", "the next band");
    check(text(v).includes("Today the house has bought 16.9 kWh for £2.64 and sold nothing."), "today, money and energy");
    check(text(v).includes("The supply is at 251 volts, inside the legal 216 to 253, at 50.12 hertz."), "supply");
    // No DashUI in this context, so the device's own clock stands (the fallback);
    // the exact house-time wording is pinned in the "House time" block below.
    check(text(v).some(t => /^The last power cut was 2[56] October at \d{1,2}(:\d\d)?[ap]m and lasted about 2\.3 hours\.$/.test(t)), "last cut, the later of two");
    checkEq(v.lines.find(l => l.key === "price").tone, "", "day rate is not a warning");

    const peak = P.gridView({ ...STATUS, grid: { power_w: 2500 },
        tariff: { ...STATUS.tariff, import_side: { tiers: [tier("Peak", 35.78, [{ start: "16:00", end: "19:00", current: true }]),
                                                           tier("Day", 25.6, [{ start: "19:00", end: "02:00" }])] } },
        grid_quality: { voltage_v: 258, frequency_hz: 49.2, statutory_min_v: 216.2, statutory_max_v: 253 } }, NOW);
    prose(peak, "grid peak");
    checkEq(peak.title, "Buying 2.5 kW", "importing title");
    checkEq(peak.lines.find(l => l.key === "price").tone, "warn", "peak rate is a warning");
    check(text(peak)[0].endsWith("until 7pm."), "peak ends at 7pm");
    checkEq(peak.lines.find(l => l.key === "supply").tone, "bad", "voltage over the limit is bad");
    check(/outside the legal 216 to 253/.test(text(peak).join(" ")), "says the voltage is outside the limit");
    check(/outside the normal 49\.5 to 50\.5/.test(text(peak).join(" ")), "says the frequency is outside normal");
    // A volt or two over is amber here too, by Energy's rule, and stays red with the frequency out.
    const supply = q => { const l = Q.gridView({ ...STATUS, grid_quality: { statutory_min_v: 216.2, statutory_max_v: 253, ...q } }, NOW).lines.find(x => x.key === "supply"); return [l.tone, l.text]; };
    checkEq(supply({ voltage_v: 254, frequency_hz: 50.12 }), ["warn", "The supply is at 254 volts, a little over the legal limit of 253, at 50.12 hertz."], "a little over");
    checkEq(supply({ voltage_v: 251.2, frequency_hz: 50 }), ["", "The supply is at 251 volts, inside the legal 216 to 253, at 50 hertz."], "close to it is inside");
    checkEq(supply({ voltage_v: 253.04, frequency_hz: 50 }), ["", "The supply is at 253 volts, inside the legal 216 to 253, at 50 hertz."], "a few hundredths over is 253 as it is shown, and inside");
    checkEq(supply({ voltage_v: 253.4, frequency_hz: 50 }), ["warn", "The supply is at 253.4 volts, a little over the legal limit of 253, at 50 hertz."], "with its tenths, so that 253 is not called over 253");
    checkEq([supply({ voltage_v: 257, frequency_hz: 50 })[0], supply({ voltage_v: 210, frequency_hz: 50 })[0], supply({ voltage_v: 254, frequency_hz: 49.2 })[0], supply({ voltage_v: 240, frequency_hz: 50 })[0]],
            ["bad", "bad", "bad", ""], "well over, under and a frequency that is out are red, and inside has no colour");

    const sell = P.gridView({ ...STATUS, grid: { power_w: -3200 }, today_summary: { ...STATUS.today_summary, export_kwh: 6 },
                              economics: { today: { import_cost_gbp: 1, export_revenue_gbp: 1.74 } } }, NOW);
    checkEq(sell.title, "Selling 3.2 kW", "exporting title");
    check(text(sell).some(t => /and sold 6.0 kWh for £1\.74\./.test(t)), "export money");

    const tomorrow = new Date(2026, 9, 30, 18, 0).toISOString(), end = new Date(2026, 9, 30, 19, 0).toISOString();
    /* Octopus events: the rule Home and Energy use (DashCalc.savingSessions). The
       pop-up had its own, and said every free hour on offer was booked, by its
       code word, while leaving out the later one that was. */
    const one = (h, over) => ({ start: new Date(2026, 9, 31, h, 0).toISOString(), end: new Date(2026, 9, 31, h + 1, 0).toISOString(),
                                direction: "WEEKEND_HAPPY_HOUR", joined: false, points: 0, ...over });
    const events = (upcoming, now) => {
        const v = P.gridView({ ...STATUS, octopus_sessions: { upcoming } }, now || NOW);
        prose(v, "grid session");
        return v.lines.filter(l => l.key === "session").map(l => l.text);
    };
    const turn = { start: tomorrow, end, direction: "TURN_DOWN" };
    checkEq(events([{ ...turn, joined: true }]), [], "without the shared rule: nothing, not a guess");
    vm.runInContext(fs.readFileSync(path.join(PAGES, "energy-calc.js"), "utf8"), ctx);
    checkEq(events([{ ...turn, joined: true }]), ["Saving Session (use less) tomorrow, 6pm to 7pm, joined."], "one that is joined, by the name the page Paid on top has for it");
    checkEq(events([turn]), ["Saving Session (use less) tomorrow, 6pm to 7pm, not joined."], "one that nobody has joined says so");
    checkEq(events([one(8, { joined: true }), one(9), one(10), one(11), one(15, { joined: true })]),
            ["Free hour 31 October, 8am to 9am, booked.", "Free hour 31 October, 3pm to 4pm, booked."],
            "only the booked free hours, both of them, by a name a person knows");
    checkEq(events([one(13, { joined: true }), one(14, { joined: true }), one(15)]), ["Free hours 31 October, 1pm to 3pm, booked."], "two in a row are one line");
    checkEq(events([one(9), one(10)]), [], "free hours on offer and none booked: no line");
    checkEq(events([one(8, { joined: true })], new Date(2026, 9, 31, 8, 20).getTime()), ["Free hour running until 9am, booked."], "one under way");
    checkEq(events([one(8, { joined: true, direction: "BRAND_NEW" })]).map(t => t.replace(/BRAND_NEW/, "x")), ['"x" 31 October, 8am to 9am, joined.'],
            "a kind nobody has met is shown in quotes, not dropped");
    check(PAGE.indexOf('src="energy-calc.js"') > 0 && PAGE.indexOf('src="energy-calc.js"') < PAGE.indexOf('src="flow-popups.js"'),
          "the page loads the shared rule before the pop-ups");

    const down = P.gridView({ ...STATUS, power_cut: { ongoing: true } }, NOW);
    checkEq(down.title, "Power cut", "power cut title");
    check(!text(down).some(t => /last power cut/.test(t)), "no 'last cut' line during one");

    const empty = P.gridView({}, NOW);
    prose(empty, "grid empty");
    checkEq(empty.lines.length, 0, "no data: no lines, nothing made up");
}

// ── the page wires them up ─────────────────────────────────────────────
{
    const page = fs.readFileSync(path.join(PAGES, "flow.html"), "utf8");
    check(page.includes('<script src="flow-popups.js"></script>'), "the page loads flow-popups.js");
    check(/FlowPopups\.batteryView/.test(page) && /FlowPopups\.gridView/.test(page), "the page uses both views");
    const card = fs.readFileSync(path.join(PAGES, "sigenergy-flow-card.js"), "utf8");
    check(card.includes('<strong id="battery">') && card.includes('<strong id="grid">'), "his card still names the readings battery and grid");
}

// ── the names of the other pages, and the ways to them (24-12-2026) ─────
{
    const at = (label, p, next) => text(P.gridView({ ...STATUS, tariff: { import_side: { tiers: [tier(label, p, [{ start: "05:00", end: "16:00", current: true }]), tier(next, 30, [{ start: "16:00", end: "19:00" }])] } } }, NOW)).slice(0, 2);
    checkEq(at("Off-peak", 12.5, "Day"), ["Cheap rate now: 12.5p a unit to buy, until 4pm.", "Then day rate: 30p to buy."], "the hours of the tariff by the pages' own names");
    checkEq(at("Peak", 32.5, "Off-peak"), ["Peak now: 32.5p a unit to buy, until 4pm.", "Then cheap rate: 30p to buy."], "the peak too");
    checkEq(at("Night", 9, "Night 2"), ["Night rate now: 9p a unit to buy, until 4pm.", "Then night 2 rate: 30p to buy."], "one nobody has met keeps its own");
    const ways = v => v.links.map(l => l.href + " " + l.text);
    checkEq(ways(P.batteryView(STATUS, NOW)), ["plan.html Battery plan", "battery.html Battery health"], "from the battery");
    checkEq(ways(Q.gridView({ ...STATUS, octopus_sessions: { upcoming: [], token_balance: 4 } }, NOW)), ["money.html Money", "battery.html Battery health", "sessions.html Paid on top"], "from the grid");
    // SigenEnergyManager sends the block of Octopus's sessions to every house, empty where there is nothing.
    const cases = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "paid_on_top_cases.json"), "utf8"));
    checkEq(cases.map(({ there, ...some }) => ways(Q.gridView({ ...STATUS, ...some }, NOW)).includes("sessions.html Paid on top")), cases.map(c => c.there), "Paid on top only where there is any, by the plugin's own rule (test_paid_on_top_flag.py)");
    checkEq(ways(Q.gridView({ ...STATUS, octopus_sessions: undefined }, NOW)), ["money.html Money", "battery.html Battery health"], "a house without Octopus is not sent to its sessions");
}

// ── under 50 W nothing is said to flow, as on Home and in the picture ────
{
    const doing = (w, action = "self_consumption") => text(P.batteryView({ ...STATUS, battery: { ...STATUS.battery, power_w: w }, decision: { action } }, NOW))[0];
    checkEq([doing(49), doing(-49)], ["Running the house on its own, resting.", "Running the house on its own, resting."], "49 W is a battery at rest");
    checkEq([doing(50), doing(-50)], ["Running the house on its own, and the solar is charging it at 50 W.", "Running the house on its own, supplying 50 W."], "50 W is not");
    const title = w => P.gridView({ ...STATUS, grid: { power_w: w } }, NOW).title;
    checkEq([title(49), title(-49), title(50), title(-50)], ["Barely using the grid", "Barely using the grid", "Buying 50 W", "Selling 50 W"], "nor is the grid");
}

// ── an old reading says when it was, and nothing on it says now ──────────
{
    const was = "9:12am";
    const old = [P.batteryView(STATUS, NOW, was), P.gridView(STATUS, NOW, was), P.gridView({ ...STATUS, tariff: { import_side: { now_p: 24.5 } } }, NOW, was)];
    old.forEach(v => prose(v, "old"));
    checkEq(old.map(v => text(v)[0]), Array(3).fill("No new reading has come since 9:12am. This is how it stood then."), "the first line says so");
    checkEq(old.map(v => v.lines[0].tone), ["warn", "warn", "warn"], "in amber");
    checkEq(old.flatMap(text).filter(t => /\bnow\b/i.test(t)), [], "no line says now");
    check(text(old[0]).some(t => t.endsWith("at the 763 W it was using then.")), "what the house was using");
    check(text(old[1])[1].startsWith("Day rate at 9:12am: 25.6p"), "the price of that time");
    checkEq(text(old[2])[1], "A unit cost 24.5p to buy at 9:12am.", "and where there is only one");
    checkEq(text(P.batteryView(STATUS, NOW)).filter(t => /No new reading/.test(t)), [], "a live one has no such line");
}

// ── a time with its day ──────────────────────────────────────────────────
{
    const hctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl };
    vm.createContext(hctx);
    for (const f of ["dashboards-ui.js", "flow-popups.js"]) vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), hctx);
    const H = hctx.window.FlowPopups, now = Date.UTC(2026, 9, 29, 9, 30);
    checkEq([[2026, 9, 29, 8, 12], [2026, 9, 28, 20, 0], [2026, 9, 21, 11, 0], [2025, 9, 21, 11, 0]].map(([y, m, d, h, min = 0]) => H.when(Date.UTC(y, m, d, h, min), now)),
            ["8:12am", "8pm yesterday", "noon on 21 October", "noon on 21 October 2025"], "a time with its day, when it is another");
}

// ── House time (3.79.0) ───────────────────────────────────────────────────
// The pop-ups say the house's time, not the reader's. With dashboards-ui.js
// loaded and the plugin saying the house is in London, the 18:58 UTC cut on
// 25 October (after the clocks went back) reads 6:58pm on 25 October whatever
// zone the test machine runs in. Run this file under TZ=Pacific/Kiritimati
// and TZ=Pacific/Honolulu to see it hold: before 3.79.0 Kiritimati read
// "26 October at 8:58am".
{
    const hctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl };
    vm.createContext(hctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8"), hctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "flow-popups.js"), "utf8"), hctx);
    const H = hctx.window.FlowPopups;
    const now = Date.UTC(2026, 9, 29, 9, 30);
    const g = H.gridView(STATUS, now);
    check(text(g).some(t => /^The last power cut was 25 October at 6:58pm and lasted/.test(t)),
          "last cut in house time: 25 October at 6:58pm");
    checkEq(H._t.dayWords(Date.UTC(2026, 9, 28, 23, 30), Date.UTC(2026, 9, 29, 0, 30)), "yesterday",
            "11:30pm the evening before is yesterday in the house");
    checkEq(H._t.dayWords(Date.UTC(2026, 6, 1, 23, 30), Date.UTC(2026, 6, 1, 22, 30)), "tomorrow",
            "00:30 BST on 2 July is tomorrow seen from 11:30pm on 1 July");
}

// The same with the house in Tokyo, so the check fails on a London machine
// too if the pop-ups ever fall back to the device clock (a London-only house
// zone passed with the fix removed when the tests ran in London).
{
    const tctx = { window: { INDIGO_CONFIG: { serverTz: "Asia/Tokyo" } }, console, Date, Math, JSON, Intl };
    vm.createContext(tctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8"), tctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "flow-popups.js"), "utf8"), tctx);
    const g = tctx.window.FlowPopups.gridView(STATUS, Date.UTC(2026, 9, 29, 9, 30));
    check(text(g).some(t => /^The last power cut was 26 October at 3:58am and lasted/.test(t)),
          "a Tokyo house reads the 18:58 UTC cut as 26 October at 3:58am");
}

done();
