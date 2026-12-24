// Filename:    test_plan_waits.mjs
// Description: While the battery plan waits, every page tells one story.
//              Under a storm warning, a flood hold, a pause or a mains that is
//              off, Now, Battery plan, Battery health and Home promise nothing
//              that waits, hour by hour, and say for what it waits. A warning
//              holds the sale alone.
//              The rule is PlanView.waits.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { house } from "./lib/energy-house.mjs";
import { open } from "./lib/battery-house.mjs";

const YELLOW = "a storm warning (yellow)", DOWN = "the grid is down and the house is running on the battery", CHEAP = h => h >= 2 && h < 5;
/* The manager as it is: it names a warning in its plan but for the cheap hours, when it has the inverter itself. */
const warned = s => { s.status.storm = { level: "yellow", export_suppressed: false }; const h = new Date(s.statusAtMs + 5000).getUTCHours(); s.plan.standingAside = CHEAP(h) ? "" : YELLOW; if (!CHEAP(h)) runs(s); };
/* Whoever holds the plan back has the battery run the house. */
const runs = s => { const d = s.device.states, bat = Math.min(0, (d.pvPowerWatts || 0) - d.homePowerWatts); Object.assign(d, { batteryPowerWatts: bat, gridPowerWatts: d.homePowerWatts + bat - (d.pvPowerWatts || 0) }); s.status.flux = { owns: false, mode: "" }; };
const word = w => s => { s.plan.standingAside = w; if (w) runs(s); }, cut = s => { s.status.power_cut.ongoing = true; };
const home = h => { const { src, now, ctx } = h, o = { statusAtMs: src.statusAtMs, readAtMs: src.readAtMs, device: src.device };
    return { line: ctx.HomeView.battery(src.status, src.plan, now, o).line, coming: ctx.HomeView.coming(src, now).map(x => x.say) }; };
/* All that is said of what the battery will do, but for the steps, which are the plan's own. */
function told(h) {
    const say = (n, ...m) => h.E[n](h.src, h.now, ...m), head = say("head"), mine = home(h), charge = say("charge"), selling = say("battery").mains.find(r => r.key === "selling");
    return { h, head: head.say + " " + head.line, near: head.near, state: say("planState"), steps: say("steps"), charge, dawn: say("dawn"), coming: say("coming").map(c => c.say), home: mine,
             door: say("doors").find(d => d.key === "plan").say, selling: selling && [selling.text, selling.note] };
}
const at = (now, edit, more) => told(house({ now, edit, ...more }));
const HOURS = [["00:30", 45], ["01:58", 25], ["02:10", 30], ["03:00", 40], ["04:55", 78], ["05:10", 80], ["08:40", 72], ["12:00", 73], ["15:55", 76], ["16:30", 65], ["17:20", 53], ["19:10", 45], ["23:00", 25]].map(([t, level]) => ["2026-12-11 " + t, { level }]);
const SELLS = /sells? |selling|for a sale/i, all = t => [t.head, ...t.coming, ...t.home.coming, t.home.line];

console.log("A storm warning, hour by hour");
{
    const plain = HOURS.map(([now, o]) => at(now, null, o)), storm = HOURS.map(([now, o]) => at(now, warned, o));
    check("without one the sale is promised at every hour", plain.every(t => all(t).some(s => SELLS.test(s))));
    checkEq("under it no sentence and no list promises one", storm.flatMap((t, i) => all(t).filter(s => SELLS.test(s.replace("The sale waits", ""))).map(s => HOURS[i][0] + " " + s)), []);
    checkEq("every sale in the list of steps says what it waits for", storm.flatMap(t => t.steps.filter(s => s.action === "sell").map(s => s.why)).filter(w => w !== "This waits: a storm warning (yellow)."), []);
    check("the charge goes ahead: it is in every list, and its step has its own reason", storm.every(t => t.home.coming.some(s => /charges at the cheap rate|Charging ends/.test(s)) && t.steps.some(s => s.action === "charge") && !t.steps.some(s => s.action === "charge" && /waits/.test(s.why))));
    checkEq("Now, Battery plan and Battery health say so in the same words, at every hour", storm.map(t => [/The (plan|sale) waits: a storm warning \(yellow\)\./.test(t.head), t.head.includes(t.state.note), t.state.tone, t.selling[0]]).filter(x => x.join() !== "true,true,later,Held back"), []);
    checkEq("in the cheap hours, which run, it is the sale that waits", storm.map(t => /The sale waits/.test(t.head)), HOURS.map(([now]) => CHEAP(Number(now.slice(11, 13)))));
    checkEq("Home says it by day, and in the cheap hours what goes on", storm.map(t => t.home.line), HOURS.map(([now], i) => (CHEAP(Number(now.slice(11, 13))) ? plain[i].home.line : "The plan waits: a storm warning (yellow).")));
    const three = storm[3], noon = storm[7];
    checkIs("at 3am the charge that is on is told whole, and nothing that comes after the sale", three.head, "The battery is charging at the cheap rate until 5am, then it runs the house. It is at 40% and should be about 80% by then. The sale waits: a storm warning (yellow).");
    checkEq("and the end of that charge is sure, tomorrow's not", [three, noon].map(t => t.coming.filter(s => /Charging ends|about full/.test(s))), [["Charging ends at about 80%."], []]);
    checkEq("it is the step that runs now; by day the plan has none", [three, noon].map(t => t.steps.filter(s => s.now).map(s => s.action)), [["charge"], []]);
    checkEq("Tonight's charge says what becomes of what it buys for the sale", [three, noon].map(t => [t.charge.rows.some(r => r.key === "sell"), t.charge.notes]), [[true, ["What is for the sale stays in the battery while the warning stands."]], [true, ["What is for the sale stays in the battery while the warning stands."]]]);
    check("the lowest of a plan that sells is not told, nor in amber", storm.every(t => !/lowest/.test(t.head) && !t.near) && plain.some(t => /lowest/.test(t.head)));
    checkEq("the plan's sums are the plan's", [plain[7], noon].map(t => /^By the plan, in these 24 hours/.test(t.h.E.planTotals(t.h.src, t.h.now))), [false, true]);
}
{
    const first = at("2026-12-11 12:00", s => { s.status.storm.level = "amber"; });
    checkEq("a warning a few minutes old, which the plan does not know of", [first.home.line, first.state.note], ["The plan waits: a storm warning (amber).", "The plan waits: a storm warning (amber)."]);
    const none = at("2026-12-11 03:00", s => { warned(s); s.plan.runs = s.plan.runs.filter(r => r.action !== "sell"); s.plan.slots.forEach(x => { if (x.action === "sell") x.action = "self"; }); }, { level: 40 });
    checkEq("where the plan has no sale none is said to wait in the cheap hours", [/waits/.test(none.head), none.state.note], [false, ""]);
    const hidden = at("2026-12-11 12:00", s => { s.status.storm.level = "yellow"; s.plan = { available: false, stopped: "the forecast has not come yet", slots: [] }; });
    check("nor does a plan wait that there is not", !/waits/.test(hidden.head + hidden.state.note + hidden.home.line), hidden.head);
}

console.log("A flood hold, a pause and a mains that is off hold both");
for (const [name, edit, why, sunrise, door] of [["paused", word("the manager is paused"), "the manager is paused", "while the plan waits.", "It waits"], ["a flood hold", word("flood prevention is holding a discharge floor"), "flood prevention is holding a discharge floor", "while the plan waits.", "It waits"],
    ["the mains is off", cut, "the mains is off", "while the mains is off, because the plan counts on it.", "It counts on the mains"], ["the mains is off, and the plan knows", s => { cut(s); word(DOWN)(s); }, "the mains is off", "while the mains is off, because the plan counts on it.", "It counts on the mains"],
    ["the mains is back, and the plan does not know", word(DOWN), "the mains has only just come back", "while the plan waits.", "It waits"]]) {
    for (const [now, o] of [["2026-12-11 03:00", { level: 40 }], ["2026-12-11 12:00", {}], ["2026-12-11 17:00", {}]]) {
        const t = at(now, edit, o), off = name.startsWith("the mains is off"), where = `${name}, ${now.slice(11)}: `;
        checkEq(where + "no charge and no sale is promised", all(t).filter(s => SELLS.test(s) || /charges|charging/i.test(s)), []);
        checkEq(where + "each says what it waits for", [t.home.line, t.charge.say, ...new Set(t.steps.filter(s => /charge|sell/.test(s.action)).map(s => s.why))], [`The plan waits: ${why}.`, `What will be bought tonight is not known: ${why}.`, `This waits: ${why}.`]);
        checkEq(where + "no sum of a charge, and no step that runs now", [t.charge.rows.length, t.charge.cost, t.steps.filter(s => s.now).length], [0, undefined, 0]);
        checkEq(where + "at sunrise, and the door", [t.dawn.lasts, t.dawn.say, t.door], ["unknown", "Whether the battery lasts until sunrise is not known " + sunrise, door]);
        checkIs(where + "over the steps", t.state.note, off ? "The mains is off, and this plan counts on it." : `The plan waits: ${why}.`);
        if (!off) checkEq(where + "Battery health", t.selling, ["Held back", `The plan waits: ${why}.`]);
    }
}
{
    const old = house({ now: "2026-12-11 12:00", edit: s => { word(DOWN)(s); s.statusAtMs -= 600000; s.readAtMs -= 600000; s.status.power_cut.ongoing = true; } });
    checkIs("with no fresh status the plan's own word stands", old.E.charge(old.src, old.now).say, "What will be bought tonight is not known: the mains is off.");
    checkEq("what ends by the clock is in the plan, and nothing waits", ["", "solar overflow is running", "a power-cut lockout is in force until 3pm"].map(w => at("2026-12-11 12:00", word(w)).home.line), Array(3).fill("Selling from 4pm to 5:30pm."));
}

console.log("Battery plan");
{
    const page = (now, edit, level) => open("plan.html", { now, edit, level }), marks = p => p.all("[aria-current=step]").length;
    const calm = await page("2026-12-11 17:00"), off = await page("2026-12-11 17:00", cut), hush = await page("2026-12-11 17:00", s => { s.status.flags.modbus_connected = false; s.device.lastChanged = "2026-12-11 16:35:00"; });
    checkEq("no step is marked Now when the mains is off or the inverter is silent", [calm, off, hush].map(marks), [1, 0, 0]);
    const storm = await page("2026-12-11 03:00", warned, 40), text = p => p.text("#plan");
    checkEq("at 3am under a warning: the charge is marked, and the sale is said to wait once at the top", [marks(storm), storm.note(), /waits/.test(storm.says().join(" ")), text(storm).split("The sale waits").length - 1], [1, "The sale waits: a storm warning (yellow).", false, 1]);
    checkIs("and the figure in bold is the charge's", storm.text("#charge p b"), "9 more kWh");
}

done("what of the plan waits, on every page");
