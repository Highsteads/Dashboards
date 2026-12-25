// Filename:    test_energy_view.mjs
// Description: The words and sums of Now and Battery plan (energy-view.js), on a
//              made-up house whose sums were worked out by hand: the sentence at
//              each hour of the day, the tariff, tonight's charge, the steps, the
//              money, where the power came from, sunrise, what needs a person,
//              the doors, and the houses that are not like this one.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { house, load, sourceOf, at, stamp, HOUR, FILES } from "./lib/energy-house.mjs";

const NOON = "2026-12-10 12:40", MIN = 60000;
const iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const status = o => s => { for (const [k, v] of Object.entries(o)) Object.assign(s.status[k], v); };
const ask = (name, o, ...more) => { const h = house(o); return h.E[name](h.src, h.now, ...more); };
const first = o => { const h = ask("head", o); return h && [h.say, h.line]; };
const plain = v => JSON.parse(JSON.stringify(v));
/* What a person reads of an answer: its words, without the names that only the code uses. */
const words = v => typeof v === "string" ? v + " | " : Array.isArray(v) ? v.map(words).join("") : v && typeof v === "object" ? Object.entries(v).filter(([k]) => !/^(key|kind|href|tone|state|from|to|action)$/.test(k)).map(([, x]) => words(x)).join("") : "";

console.log("The sentence through a day, and the line under it");
for (const [now, say, line] of [
    ["2026-12-10 09:48", "The battery is running the house until about 10am, then the sun runs the house.",
     "It is at 70% and should be about the same by then. It sells at the peak from 4pm to 5:30pm. Its lowest is about 20%, at 2am tomorrow, when it charges at the cheap rate until 5am."],
    [NOON, "The sun is running the house and filling the battery until about 2pm, then the sun runs the house.",
     "The battery is at 74% and should be about 78% by then. It sells at the peak from 4pm to 5:30pm. Its lowest is about 20%, at 2am tomorrow, when it charges at the cheap rate until 5am."],
    ["2026-12-10 15:55", "The battery is running the house until 4pm, then it sells at the peak.",
     "It is at 78% and should be about the same by then. Its lowest is about 20%, at 2am, when it charges at the cheap rate until 5am."],
    ["2026-12-10 16:05", "The battery is selling to the grid until 5:30pm, then it runs the house.",
     "It is at 78% and should be about 45% by then. Its lowest is about 20%, at 2am, when it charges at the cheap rate until 5am."],
    ["2026-12-10 17:00", "The battery is selling to the grid until 5:30pm, then it runs the house.",
     "It is at 53% and should be about 45% by then. Its lowest is about 20%, at 2am, when it charges at the cheap rate until 5am."],
    ["2026-12-10 19:05", "The battery is running the house until 2am, then it charges at the cheap rate.",
     "It is at 39% and should be about 20% by then, its lowest. It charges to about 80% by 5am, and sells at the peak from 4pm to 5:30pm tomorrow."],
    ["2026-12-10 23:00", "The battery is running the house until 2am, then it charges at the cheap rate.",
     "It is at 25% and should be about 20% by then, its lowest. It charges to about 80% by 5am, and sells at the peak from 4pm to 5:30pm tomorrow."],
    ["2026-12-11 00:00", "The battery is running the house until 2am, then it charges at the cheap rate.",
     "It is at 23% and should be about 20% by then, its lowest. It charges to about 80% by 5am, and sells at the peak from 4pm to 5:30pm."],
]) checkEq(now, first({ now }), [say, line]);
checkIs("3am, charging", first({ now: "2026-12-11 03:00" })[0], "The battery is charging at the cheap rate until 5am, then it runs the house.");
{
    const h = ask("head", { now: "2026-12-10 09:48" });
    checkEq("over it the tariff, beside it the time", [h.over, h.stamp, h.state], ["Octopus Flux. Day rate 25p until 4pm, then peak 35p. Selling pays 10p.", "Live, 9:47am", "live"]);
    const june = (now, level) => first({ now: "2026-06-20 " + now, sun: 14 / 2.4, level });
    checkEq("a day in June, before the sun, while it fills and once it is full", [june("07:40", 30), june("09:10", 30), june("13:10", 60)].map(([say, line]) => say + " " + line.split(". ")[0]),
        ["The battery is running the house until about 9am, then the sun fills it. It is at 75% and should be about 71% by then", "The sun is running the house and filling the battery until about 11:30am, then the sun runs the house and what is over is sold. The battery is at 71% and should be full by then",
         "The sun is running the house and what is over is sold until 4pm, then the battery sells at the peak. The battery is full and stays so"]);
}

console.log("The tariff");
for (const [tariff, over] of [["go", "Octopus Go. 28p now."], ["agile", "Octopus Agile. 17.2p now. Selling pays 12p."], ["tracker", "Octopus Tracker. 22.4p today, 23.1p tomorrow."], ["flexible", "Flexible Octopus. 26.1p a kWh."], ["none", ""]])
    checkIs(tariff, ask("head", { now: "2026-12-10 11:00", tariff }).over, over);
checkIs("just before the cheap rate", ask("tariff", { now: "2026-12-11 00:00" }).text, "Octopus Flux. Day rate 25p until 2am, then cheap rate 15p. Selling pays 10p.");

{
    const old = mins => (s, o) => { s.statusAtMs = o.at - mins * MIN; };
    checkEq("prices are the day's: yesterday's one price is not today's, and nor are the bands of a status that stopped yesterday",
        [["tracker", 2], ["flux", 2], ["flux", 40]].map(([tariff, mins]) => ask("tariff", { now: "2026-12-11 00:01", tariff, edit: old(mins) }).text !== ""), [false, true, false]);
    checkEq("while today's bands hold for the day, and one price that changes by the half hour does not", [["flux", 200], ["tracker", 200], ["agile", 200]].map(([tariff, mins]) => ask("tariff", { now: "2026-12-10 11:00", tariff, edit: old(mins) }).text),
        ["Octopus Flux. Day rate 25p until 4pm, then peak 35p. Selling pays 10p.", "Octopus Tracker. 22.4p today, 23.1p tomorrow.", ""]);
}

{
    const tar = (x, tariff = "flux", more) => { const v = ask("tariff", { now: NOON, tariff, edit: s => { Object.assign(s.status.tariff, x); if (more) more(s); } }); return [v.text, v.cheap && [v.cheap.now, v.cheap.p, v.cheap.atMs, v.cheap.endMs]]; };
    const side = (...bands) => ({ name: "Some Import", tiers: bands.map(([label, p, ...w]) => ({ label, p, windows: w.map(([start, end]) => ({ start, end })) })) }), day = h => at("2026-12-1" + h, "Europe/London");
    const usual = "Octopus Flux. Day rate 25p until 4pm, then peak 35p. Selling pays 10p.", cheap = [false, 15, day("1 02:00"), day("1 05:00")];
    checkEq("a name that nobody knows is the import side's", tar({ name: "Unknown" }), [usual, cheap]);
    checkEq("one price in every band is one price, and no cheap rate", [tar({ import_side: side(["Off-peak", 20, ["02:00", "05:00"]], ["Day", 20, ["05:00", "02:00"]]) }), tar({ import_side: side(["Standard", 24.5, ["00:00", "00:00"]]) })],
        [["Octopus Flux. 20p all day. Selling pays 10p.", null], ["Octopus Flux. 24.5p all day. Selling pays 10p.", null]]);
    checkEq("of two cheap times the next", tar({ import_side: side(["Off-peak", 10, ["02:00", "05:00"], ["13:00", "15:00"]], ["Day", 25, ["05:00", "13:00"], ["15:00", "02:00"]]) }), ["Octopus Flux. Day rate 25p until 1pm, then cheap rate 10p. Selling pays 10p.", [false, 10, day("0 13:00"), day("0 15:00")]]);
    checkEq("by its code where it has no name, and no price for tomorrow yet", [tar({ name: "", product_code: "AGILE-24-10-01", import_side: null, today_p: 17.2 })[0], tar({ name: "", product_code: "SILVER-24-10-01", import_side: null, today_p: 22.4 })[0], tar({ tomorrow_p: null }, "tracker")[0]],
        ["17.2p now. Selling pays 10p.", "22.4p today. Selling pays 10p.", "Octopus Tracker. 22.4p today."]);
    checkEq("what selling pays, from the sun's own figure, or nothing", [15, 0].map(p => tar({ export_side: null }, "flux", s => { s.status.solar.export_rate_p = p; })[0]), [usual.replace("pays 10p", "pays 15p"), usual.replace(" Selling pays 10p.", "")]);
}

console.log("A house unlike this one");
checkEq("no battery", first({ now: "2026-12-10 11:00", battery: 0 }), ["The sun is running the house and what is over is sold.", "The cheap rate starts at 2am tomorrow."]);
checkIs("neither battery nor panels", first({ now: "2026-12-10 11:00", battery: 0, sun: 0 })[0], "The house is running on the grid.");
checkIs("no panels", first({ now: "2026-12-10 11:00", sun: 0 })[0], "The battery is running the house until 4pm, then it sells at the peak.");
{
    const h = house({ now: "2026-12-10 11:00", battery: 0 }), { E, src, now } = h, all = words(["head", "power", "coming", "money", "own", "source", "solar", "history", "doors"].map(k => E[k](src, now, 24)));
    checkEq("without a battery nothing is said of one", [["charge", "level", "dawn", "backup"].map(k => E[k](src, now)), E.planState(src, now).state, E.doors(src, now).map(d => d.key), (/.{20}[Bb]atter(?:y|ies).{20}/.exec(all) || [""])[0]],
        [[null, null, null, null], "none", ["solar", "history", "flow"], ""]);
    // Its device has the states of a battery all the same, at nought: the status decides, as it does on Power flow.
    const empty = house({ now: "2026-12-10 11:00", battery: 0, edit: s => { Object.assign(s.device.states, { batterySoc: 0, batteryPowerWatts: 0 }); } }), said0 = k => JSON.stringify(empty.E[k](empty.src, empty.now));
    checkEq("nor by the noughts of its device", ["head", "power", "charge", "level", "dawn", "backup", "planState", "doors", "battery"].filter(k => said0(k) !== JSON.stringify(E[k](src, now))), []);
    checkEq("the page of the inverter and the mains still has its answer", [E.battery(src, now).say, E.battery(src, now).health], ["There is no battery here. The inverter is answering.", []]);
    const n = house({ now: "2026-12-10 11:00", sun: 0 }), said = words(["head", "power", "coming", "money", "source", "steps", "planTotals", "history", "doors"].map(k => n.E[k](n.src, n.now, 24)));
    check("the words were looked at", said.length > 1500 && all.length > 1000, said.length + " " + all.length);
    checkEq("without panels nothing is said of the sun", [n.E.solar(n.src, n.now), n.E.own(n.src, n.now), (/.{20}(?:\bsun\b|[Ss]olar).{20}/.exec(said) || [""])[0]], [null, null, ""]);
}

console.log("Nothing to go by");
const none = o => s => Object.assign(s, { status: null, statusAtMs: 0, plan: null, slots: null, days: null, device: null, devices: [] }, o);
checkIs("the first moment", ask("head", { now: NOON, edit: none() }).state, "waiting");
checkEq("nothing yet, and why: slow, stopped, a status with nothing in it", [{ statusErr: { status: 503, body: { reason: "sigen_pending", pending: true } } }, { statusErr: { status: 502, message: "" } }, { status: {}, statusAtMs: Date.now() * 2 }].map(o => ask("head", { now: NOON, edit: none(o) })).map(h => [h.state, h.tone, h.say, h.line]),
    ["The figures are still being fetched.", "SigenEnergyManager is not answering.", "SigenEnergyManager has sent no readings yet."].map(why => ["none", "later", "Nothing to show yet.", why + " This page keeps asking."]));
checkEq("no SigenEnergyManager, or a guest", [ask("head", { now: NOON, edit: none({ available: false }) }), ask("doors", { now: NOON, edit: none({ guest: true }) }), ask("notices", { now: NOON, edit: none({ guest: true }) })], [null, [], []]);
{
    const stopped = s => { s.statusAtMs -= HOUR; s.statusErr = { status: 502, message: "" }; s.device.lastChanged = "2026-12-10 11:39:00"; };
    const old = ask("head", { now: NOON, edit: stopped });
    checkEq("stopped an hour ago: what was then, with its time, and red", [old.state, old.tone, old.stamp, old.say, old.line],
        ["old", "bad", "Last reading at 11:39am", "The sun was running the house and filling the battery at 11:39am.", "The battery was at 74%. SigenEnergyManager is not answering. This page keeps asking."]);
    // The ask that failed knows better than the silence what is wrong, and the parts of the page that failed with it give the same reason.
    const reason = (e, more) => ask("head", { now: NOON, edit: s => { stopped(s); s.statusErr = e; if (more) more(s); } }).line.replace("The battery was at 74%. ", "").replace(" This page keeps asking.", "");
    checkEq("why, by the ask that failed", [{ status: 500, body: { error: "x" } }, { status: 503, body: { pending: true, reason: "sigen_pending" } }, { status: 401 }, { status: 503, message: "HTTP 503" }, null].map(e => reason(e)),
        ["The Dashboards plugin met a fault, and its log says what.", "The figures are still being fetched.", "The house refused this device's key.", "SigenEnergyManager is not answering.", "SigenEnergyManager is not answering."]);
    // "The house is not answering" is not so while the list of devices still comes, whichever ask it was that failed.
    const bareErr = { status: 0, message: "Failed to fetch" }, causes = edit => { const h = house({ now: NOON, edit: s => { Object.assign(s, { statusErr: bareErr, planErr: bareErr, slots: null, slotsErr: bareErr }); if (edit) edit(s); } });
        return [h.E.cause(bareErr, h.src, h.now), h.E.causeSentence(bareErr, h.src, h.now), h.E.planState(h.src, h.now).note, h.E.history(h.src, h.now, 24).line]; };
    const each = who => [who, `${who[0].toUpperCase()}${who.slice(1)}.`, `It could not be asked for again: ${who}.`, `${who[0].toUpperCase()}${who.slice(1)}. This page keeps asking.`];
    checkEq("a failure that says nothing: by whether anything else still comes", [causes(), causes(s => { s.readAtMs = 0; }), causes(s => { s.readAtMs -= 10 * MIN; })], [each("SigenEnergyManager is not answering"), each("the house is not answering"), each("the house is not answering")]);
    checkEq("nor for a plan that has never come", [{}, { readAtMs: 0 }].map(o => { const h = house({ now: NOON, edit: s => Object.assign(s, { plan: null, planErr: bareErr }, o) }); return h.E.planState(h.src, h.now).note; }),
        ["SigenEnergyManager is not answering. Trying again shortly.", "The house is not answering. Trying again shortly."]);
    checkIs("nor on a page that has nothing yet but the list", ask("head", { now: NOON, edit: none({ statusErr: bareErr }) }).line, "SigenEnergyManager is not answering. This page keeps asking.");
    const fault = s => { stopped(s); s.statusErr = { status: 500, body: { error: "x" } }; }, FAULT = "The Dashboards plugin met a fault, and its log says what.";
    checkEq("and the same on every card that needs the same reading", [ask("source", { now: NOON, edit: fault }).say, ask("solar", { now: NOON, edit: s => { fault(s); s.device = null; s.status = null; } }).line.startsWith(FAULT), ask("battery", { now: NOON, edit: fault }).say, ask("power", { now: NOON, edit: fault }).notes],
        [FAULT, true, FAULT, ["Not live: the Dashboards plugin met a fault, and its log says what. Last change at 11:39am."]]);
    // A device that does not say when it last changed: the time of the status then, and of a silent inverter no time is known.
    const timeless = f => { const x = ask("head", { now: NOON, edit: s => { f(s); delete s.device.lastChanged; } }); return [x.tone, x.stamp]; };
    checkEq("by the time of the status, or by none, and then not red", [timeless(stopped), timeless(status({ flags: { modbus_connected: false } }))], [["bad", "Last reading at 11:39am"], ["later", ""]]);
    checkIs("but not where the device itself says what is wrong", reason({ status: 502 }, s => { s.device.enabled = false; }), "The Sigen device is disabled in Indigo.");
    checkEq("nothing that is not known now is said as if it were", ["notices", "backup", "dawn"].map(k => ask(k, { now: NOON, edit: stopped })).map(x => (Array.isArray(x) ? x.length : x)), [0, null, null]);
    // Three silences: the manager, the inverter, and a page that hears nothing from the house at all.
    const since = (kind, minutes) => { const o = { now: NOON, edit: (s, x) => {
        const then = x.at - minutes * 60000;
        if (kind === "inverter") status({ flags: { modbus_connected: false } })(s);
        if (kind === "manager") { s.statusAtMs = then; s.statusErr = { status: 502, message: "" }; }
        if (kind === "house") { s.statusAtMs = s.readAtMs = then; s.statusErr = { status: 0, message: "Failed to fetch" }; }
        s.device.lastChanged = stamp(then, "Europe/London").replace("T", " ");
    } }, b = ask("battery", o); return [ask("head", o).tone, b.tone, b.say, b.inverter[0].text]; };
    checkEq("amber for a quarter of an hour, then red, and the same on Battery health", [["inverter", 14], ["inverter", 15], ["manager", 14], ["manager", 15], ["house", 14], ["house", 60]].map(a => since(...a)), [
        ["later", "later", "The inverter has not answered since 12:26pm.", "No, not since 12:26pm"], ["bad", "bad", "The inverter has not answered since 12:25pm.", "No, not since 12:25pm"],
        ["later", "later", "SigenEnergyManager has not answered since 12:26pm.", "Not known since 12:26pm"], ["bad", "bad", "SigenEnergyManager has not answered since 12:25pm.", "Not known since 12:25pm"],
        ["later", "later", "Nothing has come from the house since 12:26pm.", "Not known since 12:26pm"], ["later", "later", "Nothing has come from the house since 11:40am.", "Not known since 11:40am"]]);
    const quiet = ask("head", { now: NOON, edit: status({ flags: { modbus_connected: false } }) });
    checkEq("a silent inverter: what was, and that it is asked again", [quiet.say.startsWith("The sun was running the house and filling the battery at "), quiet.line], [true, "The battery was at 74%. The inverter is not answering. This page keeps asking."]);
    const h = house({ now: NOON, edit: s => { status({ flags: { modbus_connected: false } })(s); s.device.lastChanged = "2026-12-10 11:25:00"; } });
    check("with the time of the inverter's last reading, not of the reply", h.E.head(h.src, h.now).say.endsWith("at 11:25am."), h.E.head(h.src, h.now).say);
}

console.log("The mains off");
{
    const o = { now: NOON, edit: status({ power_cut: { ongoing: true } }) };
    checkEq("the answer", first(o), ["The mains is off. The sun and the battery are running the house.", "The battery is at 74%, enough for about 28 hours without the sun, at what the house uses now."]);
    checkEq("the plan's promises are withdrawn", [ask("dawn", o).lasts, ask("dawn", o).say, ask("planState", o).note, ask("doors", o)[0].say],
        ["unknown", "Whether the battery lasts until sunrise is not known while the mains is off, because the plan counts on it.", "The mains is off, and this plan counts on it.", "It counts on the mains"]);
    const grid = ask("power", o).marks.filter(m => m.key === "grid")[0], ahead = ask("coming", o).map(c => c.kind);
    checkIs("the grid is off, not idle", grid.word, "Off");
    check("and nothing the plan does with the mains is promised", ahead.length > 0 && !ahead.includes("plan") && ask("coming", { now: NOON }).some(c => /sells|charges/.test(c.say)) && !ask("coming", o).some(c => /sells|charges/.test(c.say)), ahead);
    // Mains is part of Plugs since 3.113.0: that it is off is the page's own first sentence, and there is no second place for it.
    checkEq("and no door leads to a page of the mains", ask("doors", o).filter(d => /mains/i.test(d.name + d.href)), []);
}

console.log("Events");
const session = (from, to, x) => s => { Object.assign(s.status.octopus_sessions, { upcoming: [{ id: 7, start: iso(from), end: iso(to), points: 72, direction: "TURN_DOWN", joined: true, capacity: "AVAILABLE", ...x }] }); };
{
    const five = "2026-12-10 17:30", t = at(five, "Europe/London"), sells = s => { Object.assign(s.device.states, { gridPowerWatts: -4000, batteryPowerWatts: -4500, homePowerWatts: 500, pvPowerWatts: 0 }); };
    const event = status({ vpp: { state: "active", active: true, event_str: "17:00-18:00", next_event: { start_utc: iso(t - HOUR / 2), end_utc: iso(t + HOUR / 2) } } }), on = { now: five, edit: s => { event(s); sells(s); } };
    checkIs("a grid event that is on", first(on)[0], "The battery is selling to the grid for a grid event until 6pm, then it runs the house.");
    checkEq("has a line of its own", ask("notices", on).map(n => [n.key, n.say, n.href]), [["grid", "Grid event on now: Axle has the battery until 6pm.", "sessions.html"]]);
    const soon = { now: NOON, edit: status({ vpp: { state: "announced", active: false, next_event: { start_utc: iso(t - HOUR / 2), end_utc: iso(t + HOUR / 2) } } }) };
    checkEq("one that is coming leads to Paid on top, from here as from Home", ask("coming", soon).filter(c => /^A grid event/.test(c.say)).map(c => c.href), ["sessions.html"]);
    checkIs("and one the battery takes no part in", first({ now: five, edit: event })[0], "A grid event is on until 6pm, and the battery is running the house.");
    const down = { now: five, edit: (s, o) => { session(t - HOUR / 2, t + HOUR / 2)(s, o); s.status.decision.action = "saving_session"; sells(s); } };
    checkIs("a session that is on", first(down)[0], "The battery is selling for a Saving Session until 6pm, then it runs the house.");
    const watts = (g, h, b) => s => { Object.assign(s.device.states, { pvPowerWatts: 0, gridPowerWatts: g, homePowerWatts: h, batteryPowerWatts: b }); }, does = (...f) => first({ now: five, edit: (s, o) => f.forEach(g => g(s, o)) })[0];
    checkEq("a grid event with the battery at rest, charging, or silent", [does(event, watts(500, 500, 0)), does(event, watts(3500, 500, 3000)), does(event, watts(500, 500, null), s => { s.status.battery.power_w = null; })],
        ["at rest", "charging", "not answering"].map(x => `A grid event is on until 6pm, and the battery is ${x}.`));
    const session1 = x => session(t - HOUR / 2, t + HOUR / 2, x), acts = a => s => { s.status.decision.action = a; };
    checkEq("a session: joined and selling, told by SigenEnergyManager alone, joined and not selling, not joined and selling by the plan",
        [does(session1(), sells), does(session1({ joined: false }), sells, acts("saving_session")), does(session1(), watts(0, 500, -500)), does(session1({ joined: false }), sells)],
        ["The battery is selling for a Saving Session until 6pm, then it runs the house.", "The battery is selling for a Saving Session until 6pm, then it runs the house.", "The battery is running the house until 2am, then it charges at the cheap rate.", "The battery is running the house and selling to the grid."]);
    const hour = (g, b, pct) => first({ now: "2026-12-10 08:20", free: ["2026-12-10 08:00"], edit: s => { watts(g, 500, b)(s); s.device.states.batterySoc = s.status.battery.soc_pct = pct; } });
    checkEq("a free hour, charging and full", [hour(5000, 4500, 60)[0], hour(500, 0, 100)[0]], ["The battery is charging in a free hour until 9am, then it runs the house.", "The house is running on free electricity until 9am, then the battery takes over."]);
    checkEq("a sale of its own, and a charge at the day rate", [first({ now: NOON, edit: (s, o) => { watts(3000, 500, 2500)(s); acts("start_import")(s, o); } })[0], first({ now: "2026-12-10 09:48", edit: (s, o) => { watts(-2000, 500, -2500)(s); acts("start_export")(s, o); } })[0]],
        ["The battery is charging from the grid.", "The battery is running the house and selling to the grid."]);
    checkIs("a charge that the plan itself has in a free hour", first({ now: "2026-12-10 10:40", free: ["2026-12-10 11:00"], levelNow: 40 })[0], "The sun is running the house until 11am, then the battery charges in a free hour.");
    const noon = at(NOON, "Europe/London"), ahead = { now: NOON, edit: session(noon + 4 * HOUR, noon + 5 * HOUR, { joined: false }) };
    checkEq("one that nobody has joined needs a person", ask("notices", ahead).map(n => [n.key, n.tone, n.href]), [["session", "later", "sessions.html"]]);
    const joinable = x => ask("notices", { now: NOON, edit: session(noon + 4 * HOUR, noon + 5 * HOUR, { joined: false, ...x }) }).map(n => n.say);
    checkEq("what it pays, by its points", [72, 6, 0].map(points => joinable({ points })[0]), [", 9p a kWh extra.", ", 0.8p a kWh extra.", "."].map(pays => "Saving Session 4:40pm to 5:40pm, not joined" + pays));
    checkEq("one that is full, or has begun, can no longer be joined, so it needs nobody", [joinable({ capacity: "FULL" }), ask("notices", { now: NOON, edit: session(noon - HOUR / 2, noon + HOUR / 2, { joined: false }) }), ask("doors", { now: NOON, edit: session(noon + 4 * HOUR, noon + 5 * HOUR, { joined: false, capacity: "FULL" }) }).find(d => d.key === "sessions").say],
        [[], [], "What is booked, and what it paid"]);
    checkIs("the door says it too", ask("doors", ahead).find(d => d.key === "sessions").say, "A Saving Session is not joined");
    checkEq("one that is joined does not", ask("notices", { now: NOON, edit: session(noon + 4 * HOUR, noon + 5 * HOUR) }), []);
    checkIs("a storm", ask("notices", { now: NOON, edit: status({ storm: { level: "amber", export_suppressed: true } }) })[0].say, "Storm watch, amber: more is kept in the battery until morning.");
    const owed = s => { s.status.octopus_sessions.free_hour_credits = [{ date: "2026-12-06", state: "late", owed_p: 62 }, { date: "2026-12-07", state: "short", owed_p: 5 }, { date: "2026-12-09", state: "due", owed_p: 40 }]; };
    checkEq("a credit owed, and not one that is only on its way", ask("notices", { now: NOON, edit: owed }).map(x => x.say), ["Octopus still owes 67p for free hours."]);
    checkEq("a guest's device is told of none of it, nor of the money", ["notices", "money", "source", "charge", "level", "dawn", "history", "weeks", "sync"].map(k => ask(k, { now: NOON, days: 40, edit: s => { owed(s); s.guest = true; } }, 24)), [[], null, null, null, null, null, null, null, null]);
    checkIs("a free hour that is on", first({ now: "2026-12-10 08:20", free: ["2026-12-10 08:00", "2026-12-10 09:00"], levelNow: 72 })[0], "The battery is charging in a free hour until 10am, then the sun runs the house and what is over is sold.");
    checkEq("nothing to say, and nothing said", ask("notices", { now: NOON }), []);
}

console.log("The line under it, for plans of other shapes");
{
    const t = x => iso(at(x, "Europe/London")), sum = x => s => Object.assign(s.plan.summary, x), EVE = "2026-12-10 19:05";
    const line = (now, edit, o) => ask("head", { now, ...o, edit }).line, near = (now, edit) => ask("head", { now, edit }).near;
    checkIs("a plan that ends lower than where it turns: that is told, and not the turn", line(NOON, sum({ fallingAtEnd: true, endPct: 12 })),
        "The battery is at 74% and should be about 78% by then. It sells at the peak from 4pm to 5:30pm, and charges at the cheap rate to about 80% by 5am tomorrow. It should be about 12% at 12:40pm tomorrow, where the plan stops.");
    checkIs("with a level by the next turn as well", line(EVE, sum({ fallingAtEnd: true, endPct: 12 })), "It is at 39% and should be about 20% by then. It charges to about 80% by 5am, and sells at the peak from 4pm to 5:30pm tomorrow. It should be about 12% at 7:05pm tomorrow, where the plan stops.");
    checkEq("one that ends higher, or as low, has its lowest where it turns", [40, 19.8].map(endPct => /about 20% by then, its lowest\./.test(line(EVE, sum({ fallingAtEnd: true, endPct })))), [true, true]);
    checkIs("one that only falls has no turn", line(NOON, sum({ lowestAt: null, lowestPct: 18, endPct: 18, fallingAtEnd: true })).split(". ").pop(), "It should be about 18% at 12:40pm tomorrow, where the plan stops.");
    checkEq("near its reserve, or not", [17.6, 18, 18.6].map(v => near("2026-12-10 09:48", sum({ minPct: v, lowestPct: v }))), [true, true, false]);
    checkEq("a battery the night's charge fills, on its way down to its reserve and at it", [EVE, "2026-12-10 22:10"].map(now => first({ now, battery: 10, fill: 100, level: 40 })),
        [["The battery is running the house until about 9pm, then the grid runs the house.", "It is at 29% and should be about 15% by then, its lowest. It charges at the cheap rate to be full by 4:30am, and sells at the peak from 4pm to 5pm tomorrow."],
         ["The battery is down to its reserve, so the grid is running the house until 2am, then it charges at the cheap rate.", "It is at 15% and should be about the same by then. It charges to be full by 4:30am, and sells at the peak from 4pm to 5pm tomorrow."]]);
    checkEq("nothing sold after a power cut, while that lasts", ["18:00", "11:00"].map(h => line(NOON, s => { s.plan.noSaleUntil = t("2026-12-10 " + h); }).split(". ")[1]), ["Nothing is sold until 6pm, after the power cut", "It sells at the peak from 4pm to 5:30pm"]);
    checkEq("no plan, an old one, and none asked for yet", [line(NOON, s => { s.plan = { available: false, stopped: "x", slots: [] }; }), line("2026-12-10 03:00", (s, o) => { s.plan.madeAt = iso(o.at - 2 * HOUR); }), line(NOON, s => { s.plan = null; })],
        ["The battery is at 74%. There is no battery plan at the moment. The cheap rate starts at 2am tomorrow.", "It is at 40%. The battery plan is out of date. The cheap rate lasts until 5am.", "The battery is at 74%. The cheap rate starts at 2am tomorrow."]);
    // A house where the Flux strategy was never switched on is never sent a plan: that is how it was set up, and no fault (the words are SigenEnergyManager 5.154's own).
    const unplanned = (why, o) => { const h = house({ now: NOON, ...o, edit: s => { s.plan = { version: 1, available: false, stopped: why, headline: "No plan: " + why + ".", slots: [], runs: [], summary: null }; s.status.decision.soc_at_dawn_basis = null; } }), p = h.E.planState(h.src, h.now);
        return [h.E.head(h.src, h.now).line, p.note, p.tone, h.E.doors(h.src, h.now).find(d => d.key === "plan").say]; };
    checkEq("where no plan is made it is said once, on its own page, and calmly", [unplanned("the Flux strategy is switched off", { tariff: "agile" }), unplanned("the Flux strategy has not been commissioned"), unplanned("the inverter has not been read yet")], [
        ["The battery is at 20%.", "There is no plan: the Flux strategy is switched off.", "", "What the battery is doing, and why"],
        ["The battery is at 74%. The cheap rate starts at 2am tomorrow.", "There is no plan: the Flux strategy has not been commissioned.", "", "What the battery is doing, and why"],
        ["The battery is at 74%. There is no battery plan at the moment. The cheap rate starts at 2am tomorrow.", "There is no plan at the moment: the inverter has not been read yet.", "later", "What the battery will do next, and why"]]);
    const cloud = (...starts) => ask("head", { now: NOON, edit: s => { s.plan.slots.filter(y => starts.some(h => y.start === t("2026-12-10 " + h))).forEach(x => { x.batteryKwh = -0.1; x.pvKwh = 0.2; }); } }).say;
    checkEq("half an hour of cloud is no news, an hour is", [cloud("13:00"), cloud("13:00", "13:30")], ["The sun is running the house and filling the battery until about 2pm, then the sun runs the house.", "The sun is running the house and filling the battery until about 1pm, then the battery takes over."]);
    const guest = pct => { const h = ask("head", { now: NOON, edit: s => { s.guest = true; s.status = s.plan = null; s.device.states.batterySoc = pct; } }); return [h.over, h.say, h.line, h.near]; };
    checkEq("a guest's device", [guest(74), guest(100)], [["", "The sun is running the house and filling the battery.", "The battery is at 74%.", false], ["", "The sun is running the house and filling the battery.", "The battery is full.", false]]);
    const small = { now: "2026-12-10 23:00", battery: 5, use: 0.12, sun: 0 };
    checkEq("a flat that uses less than a battery at rest gives", [first({ ...small })[0], ask("steps", small).length > 2], ["The battery is running the house until 2am, then it charges at the cheap rate.", true]);
}

console.log("What goes on is what the meters show");
{
    const cut = s => { s.status.power_cut.ongoing = true; }, old = s => { s.statusAtMs -= HOUR; s.readAtMs -= HOUR; s.device.lastChanged = s.device.lastChanged.replace(" 12:", " 11:"); };
    // sun, grid, house, battery (watts) and level; what was planned is the same at each time.
    const meters = (now, sun, grid, home, bat, pct, more, o) => ask("head", { now, ...o, edit: (s, x) => { Object.assign(s.device.states, { pvPowerWatts: sun, gridPowerWatts: grid, homePowerWatts: home, batteryPowerWatts: bat, batterySoc: pct }); if (s.status) Object.assign(s.status.battery, { soc_pct: pct, power_w: bat }); if (more) more(s, x); } });
    const says = list => list.map(a => meters(...a).say), flux = mode => s => { s.status.flux = { owns: true, mode }; };
    checkEq("until when is told only where the plan shows the same: a cloud, the last hour before the sun is enough, a kettle and an oven", says([[NOON, 400, 0, 600, -200, 60], ["2026-12-10 09:48", 1500, 0, 500, 1000, 60], ["2026-12-10 11:30", 1500, 0, 500, 1000, 60], [NOON, 0, 3000, 8000, -5000, 60]]),
        ["The sun and the battery are running the house.", "The sun is running the house and filling the battery.", "The sun is running the house and filling the battery until about 2pm, then the sun runs the house.", "The battery and the grid are running the house."]);
    checkEq("a battery that rests: who runs the house then", says([[NOON, 0, 600, 600, 0, 60], [NOON, 300, 300, 600, 0, 60], [NOON, 600, 0, 600, 0, 60], [NOON, 3000, -2400, 600, 0, 60], [NOON, 500, 0, 580, -80, 60], [NOON, 0, 0, 80, -80, 60], [NOON, 0, 0, 0, 0, 60], [NOON, 0, 0, null, 0, 60, s => { s.status.home.load_w = null; }]]),
        ["The grid is running the house.", "The sun and the grid are running the house.", "The sun is running the house.", "The sun is running the house and what is over is sold.", "The sun is running the house.", "The battery is running the house.", "The house is using no power.", "The battery is at rest."]);
    checkEq("at its reserve", says([["2026-12-10 22:00", 0, 600, 600, 0, 15.4]]), ["The battery is down to its reserve, so the grid is running the house."]);
    checkEq("a sale beside a house the sun runs, and beside one it does not", says([[NOON, 600, -2000, 500, -1900, 60], [NOON, 0, -2000, 500, -2500, 60]]), ["The battery is selling to the grid.", "The battery is running the house and selling to the grid."]);
    checkEq("a step that SigenEnergyManager is at, and that the battery is not: a charge that has reached its level, one that was full, a sale that has stopped",
        says([["2026-12-10 03:00", 0, 500, 500, 0, 80, flux("charge")], ["2026-12-10 03:00", 0, 500, 500, 0, 100, flux("charge")], ["2026-12-10 16:30", 0, 0, 500, -500, 60, flux("export")]]),
        ["The grid is running the house at the cheap rate until 5am, then the battery takes over.", "The battery is full, and the grid is running the house at the cheap rate until 5am, then the battery takes over.", "The battery is running the house."]);
    checkEq("the mains off in a house that has no battery", first({ now: NOON, battery: 0, edit: s => { s.status.power_cut.ongoing = true; } }), ["The mains is off.", ""]);
    checkIs("never more than three sentences, and the nearest first", first({ now: NOON, edit: (s, o) => { s.plan.noSaleUntil = iso(o.at + 140 * MIN); } })[1], "The battery is at 74% and should be about 78% by then. Nothing is sold until 3pm, after the power cut. It sells at the peak from 4pm to 5:30pm.");
    checkEq("a charge out of the cheap hours, and a sale without a plan", says([[NOON, 0, 4500, 300, 4200, 45, flux("charge")], ["2026-12-10 16:30", 0, -4000, 500, -4500, 60, flux("export"), { plan: false }]]), ["The battery is charging from the grid.", "The battery is selling to the grid."]);
    const has = (battery, states) => ask("readings", { now: NOON, edit: s => { s.status.battery = battery; const d = s.device.states; delete d.batterySoc; delete d.batteryPowerWatts; Object.assign(d, states); if (!battery) delete s.status.battery; } }).battery;
    checkEq("known by its level, by its power or by its size, and by the device only where the status has no word of it", [{ soc_pct: 40 }, { power_w: 0 }, { capacity_kwh: 0.5 }, { soc_pct: null, power_w: null, capacity_kwh: 0 }].map(b => has(b, { batterySoc: 0, batteryPowerWatts: 0 }))
        .concat([{ batterySoc: 0 }, { batteryPowerWatts: 0 }, {}].map(d => has(null, d))), [true, true, true, false, true, true, false]);
    checkEq("a battery known by its size, or by the device alone, is still one", [s => { s.status.battery = { capacity_kwh: 20 }; delete s.device.states.batterySoc; }, s => { delete s.status.battery; s.device.states.batterySoc = null; }].map(f => first({ now: NOON, edit: s => { f(s); delete s.device.states.batteryPowerWatts; } })[0]), ["There is no reading from the battery.", "There is no reading from the battery."]);
    checkEq("a charge the plan has begun, and a status that does not know of it yet", says([["2026-12-10 02:00", 0, 4500, 300, 4200, 45, s => { s.status.flux = { owns: true, mode: "supply_house" }; }]]), ["The battery is charging at the cheap rate until 5am, then it runs the house."]);
    checkEq("no reading of the battery, of its power, or of anything", says([[NOON, 900, 0, 600, null, null], [NOON, 900, 0, 600, null, 60]]), ["There is no reading from the battery.", "There is no reading of what the battery is doing."]);
    checkEq("a big battery's words in a house without one", [[0, 600, 600], [300, 300, 600], [900, -300, 600]].map(([s, g, h]) => meters(NOON, s, g, h, null, null, x => { x.status.battery = {}; delete x.device.states.batteryPowerWatts; delete x.device.states.batterySoc; }, { battery: 0 }).say),
        ["The house is running on the grid.", "The sun and the grid are running the house.", "The sun is running the house and what is over is sold."]);
    checkEq("the same of an hour ago", [[600, 0, 600, 0, 60], [0, 0, 600, -600, 99.8], [0, 3000, 600, 2400, 40], [0, -3000, 600, -3600, 40], [300, 300, 600, 0, 60]].map(a => meters(NOON, ...a, old)).map(x => x.say + " " + x.line.split(". ")[0]),
        ["The sun was running the house at 11:39am. The battery was at 60%", "The battery was running the house at 11:39am. It was full", "The battery was charging from the grid at 11:39am. It was at 40%", "The battery was running the house and selling to the grid at 11:39am. It was at 40%", "The sun and the grid were running the house at 11:39am. The battery was at 60%"]);
    const out = meters(NOON, 0, 0, 600, -600, 40, (s, x) => { cut(s); old(s, x); });
    checkEq("the readings stopped in a power cut: that is what is known, and it is red", [out.state, out.tone, out.say, out.line], ["old", "bad", "The mains was off at 11:39am.", "The battery was at 40%. Nothing has come from the house since. This page keeps asking."]);
    const less = (a, more) => meters("2026-12-10 03:00", 0, 0, ...a, cut).line;
    checkEq("in a cut: full, low, and with no reading of its level", [less([500, -500, 100]), less([900, -900, 12]), meters("2026-12-10 03:00", 0, 0, 500, -500, null, s => { cut(s); s.status.battery.soc_pct = null; }).line],
        ["It is full, enough for about 38 hours at what the house uses now.", "It is at 12%, enough for about an hour and a half at what the house uses now.", "No reading of how full the battery is."]);
}

console.log("Power now");
{
    const p = ask("power", { now: "2026-12-10 09:48" });
    checkIs("in words", p.say, "The sun gives 200 W, nothing is bought or sold, the house uses 500 W and the battery gives 300 W.");
    checkEq("four marks, each with its word", p.marks.map(m => [m.name, m.word]), [["Sun", "Giving"], ["Grid", "Idle"], ["House", "Using"], ["Battery", "Giving"]]);
    checkEq("under 50 W is idle, from 50 it is not", [-49, 50, -50].map(w => ask("power", { now: NOON, edit: s => { s.device.states.gridPowerWatts = w; } }).marks[1].word), ["Idle", "Buying", "Selling"]);
    const watts = (sun, g, h, b, pct, more) => ({ now: NOON, edit: s => { Object.assign(s.device.states, { pvPowerWatts: sun, gridPowerWatts: g, homePowerWatts: h, batteryPowerWatts: b, batterySoc: pct }); s.status.battery.soc_pct = pct; if (more) more(s); } });
    checkEq("and where each part goes", [[2000, -1200, 500, 300], [0, 3000, 500, 2500], [100, -2000, 600, -2500], [0, 0, 0, 0]].map(a => ask("power", watts(...a, 60))).map(x => [x.say, x.flows.map(f => `${f.from}>${f.to} ${f.w}`).join(", ")]), [
        ["The sun gives 2.00 kW, 1.20 kW is sold, the house uses 500 W and the battery takes in 300 W.", "sun>house 500, sun>battery 300, sun>grid 1200"],
        ["The sun gives nothing, 3.00 kW is bought, the house uses 500 W and the battery takes in 2.50 kW.", "grid>house 500, grid>battery 2500"],
        ["The sun gives 100 W, 2.00 kW is sold, the house uses 600 W and the battery gives 2.50 kW.", "sun>house 100, battery>house 500, battery>grid 2000"],
        ["The sun gives nothing, nothing is bought or sold, the house uses next to nothing and the battery is at rest.", ""]]);
    checkIs("one that is silent", ask("power", watts(null, 400, 400, 0, 60, s => { s.status.solar.power_w = null; })).say, "There is no reading of the sun, 400 W is bought, the house uses 400 W and the battery is at rest.");
    const old = ask("power", { now: NOON, edit: s => { s.statusAtMs -= HOUR; s.statusErr = { status: 502 }; s.device.lastChanged = "2026-12-10 11:39:00"; } });
    checkEq("what was, with its time, and why it is not live", [old.live, old.say, old.notes], [false, "At 11:39am the sun gave 1.20 kW, nothing was bought or sold, the house used 500 W and the battery took in 700 W.", ["Not live: SigenEnergyManager is not answering. Last change at 11:39am."]]);
    // 20 kWh, of which the last 5% stay in it: (percent - 5) / 100 x 20 kWh / kW.
    checkEq("how long a battery lasts, in words, and when that is little", [[100, 60], [100, 200], [80, 900], [74, 6000], [40, 6000], [30, 6000], [20, 6000], [5, 6000]].map(([pct, h]) => { const b = ask("backup", watts(0, 0, h, -h, pct)); return b && [b.words, b.low]; }),
        [["more than 10 days", false], ["about 4 days", false], ["about 17 hours", false], ["about 2 hours", false], ["about an hour", true], ["about 50 minutes", true], ["about 30 minutes", true], null]);
    checkIs("how long it would last without the mains", ask("backup", { now: "2026-12-10 09:48" }).say, "In a power cut the battery would run the house for about 26 hours, at what it uses now.");
}

console.log("Tonight's charge");
{
    const c = ask("charge", { now: "2026-12-10 09:48" });
    checkIs("how much, when and what for", c.say, "Buys about 13 kWh from 2am to 5am tomorrow, for the house and a sale of about 6 kWh at the peak.");
    checkEq("the sum, line by line", c.rows.map(r => [r.label, r.text, r.total]), [["For the house and what is promised", "5.5 kWh", false], ["To sell at the peak", "5.5 kWh", false], ["Kept back, in case more is used", "1.0 kWh", false],
        ["Into the battery", "12.0 kWh", true], ["Used by the house meanwhile", "0.9 kWh", false], ["Bought from the grid", "12.9 kWh", true], ["Price", "15p a kWh", false], ["What it costs", "about £1.94", true]]);
    const h = house({ now: "2026-12-10 09:48" }), run = h.src.plan.runs.find(r => r.action === "charge"), step = h.E.steps(h.src, h.now).find(s => s.action === "charge"), said = h.E.coming(h.src, h.now);
    checkEq("one figure everywhere: the plan's own", [Number(c.rows[5].text.replace(" kWh", "")), step.say, h.E.head(h.src, h.now).line.includes("charges at the cheap rate until 5am")], [Math.round(run.importKwh * 10) / 10, "Buys about 13 kWh at 15p", true]);
    check("Home's line names the same hour", said.some(x => x.when === "2am" || /2am/.test(x.when)), JSON.stringify(said));
    checkIs("at a price that is only today's it says so", ask("charge", { now: "2026-12-10 09:48", edit: (s, o) => { s.plan.pricesAssumedFrom = iso(at("2026-12-11 00:00", o.zone)); } }).rows.find(r => r.key === "price").text, "15p a kWh, as today");
    checkEq("without a plan it is not known", [ask("charge", { now: NOON, plan: false }).say, ask("charge", { now: NOON, edit: s => { s.plan = null; s.planErr = { status: 503, body: { reason: "sem_older" } }; } }).say,
        ask("charge", { now: NOON, edit: (s, o) => { s.plan.madeAt = iso(o.at - 2 * HOUR); } }).say].map(x => x.replace("What will be bought tonight is not known: ", "")), ["the plan has not come yet.", "there is no plan to go by.", "the plan is out of date."]);
}

console.log("Step by step");
{
    const s = ask("steps", { now: "2026-12-10 09:48" });
    checkEq("when, what and the level", s.map(x => [x.when, x.say, x.level, x.now]), [
        ["9:48am to 4pm", "Runs the house, with about 5 kWh of sun", "70% to 78%", true], ["4pm to 5:30pm", "Sells about 6 kWh at 30p", "78% to 45%", false], ["5:30pm to 2am tomorrow", "Runs the house", "45% to 20%", false],
        ["2am to 5am tomorrow", "Buys about 13 kWh at 15p", "20% to 80%", false], ["5am to 9:48am tomorrow", "Runs the house", "80% to 70%", false]]);
    checkIs("a reason with the step's own figures", s[3].why, "Buys about 13 kWh: 12.0 goes into the battery and 0.9 runs the house meanwhile. Of the 12.0, 5.5 is for the house and what is promised, 5.5 is to sell at the peak and 1.0 is kept back in case more is used. What is sold gains 10p a kWh after losses and wear.");
    checkIs("the totals", ask("planTotals", { now: "2026-12-10 09:48" }), "In these 24 hours: 5 kWh of sun, 12 used in the house, 13 bought, 6 sold.");
    for (const now of ["2026-12-10 15:55", "2026-12-10 15:58", "2026-12-10 16:00", "2026-12-10 16:05", "2026-12-11 03:00"]) checkIs(`one step is on at ${now.slice(11)}`, ask("steps", { now }).filter(x => x.now).length, 1);
    checkIs("a plan that ends in the middle of a step says so", ask("steps", { now: "2026-12-10 17:00" }).pop().why, "The plan stops there, so this is only the start of it.");
    checkEq("a plan 20 minutes old, 70 minutes old, and held back", [20, 70].map(m => ask("planState", { now: NOON, edit: (x, o) => { x.plan.madeAt = iso(o.at - m * MIN); } })).map(p => [p.state, p.note]).concat([[ask("planState", { now: NOON, edit: (x, o) => { Object.assign(x.plan, { heldBecause: "the prices could not be read", madeAt: iso(o.at - 25 * MIN) }); } }).note]]),
        [["ok", "This plan was made 20 minutes ago. SigenEnergyManager usually makes a new one every five minutes, so it may have stopped planning."], ["old", ask("planState", { now: NOON, edit: (x, o) => { x.plan.madeAt = iso(o.at - 70 * MIN); } }).note],
         ["This is the last good plan, made 25 minutes ago: a new one could not be made because the prices could not be read."]]);
    check("an old plan steers nothing", !/until|by then/.test(first({ now: NOON, edit: (x, o) => { x.plan.madeAt = iso(o.at - 70 * MIN); } }).join(" ").replace("until 5am", "")), first({ now: NOON, edit: (x, o) => { x.plan.madeAt = iso(o.at - 70 * MIN); } }).join(" "));
    checkIs("a manager too old for a plan", ask("planState", { now: NOON, edit: x => { x.plan = null; x.planErr = { status: 503, body: { reason: "sem_older" } }; } }).note, "The battery plan needs SigenEnergyManager 5.152.0 or later.");
    checkIs("one that is slow", ask("planState", { now: NOON, edit: x => { x.plan = null; x.planErr = { status: 503, body: { pending: true, reason: "sigen_pending" } }; } }).note, "Still asking SigenEnergyManager for its plan.");
}

checkEq("on the way down and up again", ask("steps", { now: "2026-12-10 01:30" }).map(s => s.level), ["21% to 20%", "20% to 80%", "80%, down to 70%, then 78%", "78% to 45%", "45% to 21%"]);
checkEq("in sums", [ask("planTotals", { now: "2026-12-10 09:48" }), ask("planTotals", { now: "2026-06-20 09:10", sun: 14 / 2.4 })], ["In these 24 hours: 5 kWh of sun, 12 used in the house, 13 bought, 6 sold.", "In these 24 hours: 28 kWh of sun, 12 used in the house, 12 bought, 28 sold."]);
checkEq("no word of a plan where there is no manager, nor to a guest", [s => { s.available = false; }, s => { s.guest = true; }].map(edit => ask("planState", { now: NOON, edit })), [null, null]);
checkEq("whether the plan can be gone by, and in which tone", [null, s => { s.planErr = { status: 502 }; }, (s, o) => { s.plan.madeAt = iso(o.at - 2 * HOUR); }].map(edit => ask("planState", { now: NOON, edit })).map(p => [p.state, p.tone, p.note.split(".")[0]]),
    [["ok", "", ""], ["ok", "later", "It could not be asked for again: SigenEnergyManager is not answering"], ["old", "later", "This plan was made 2 hours ago"]]);

console.log("The level");
{
    checkEq("so far today, and what the plan makes of it: by day, while it charges, before midnight and after it", ["2026-12-10 12:40", "2026-12-10 03:00", "2026-12-10 23:50", "2026-12-10 00:20"].map(now => ask("level", { now }).say), [
        "The battery has been between 20% and 80% so far today. The plan goes down to about 20%, at 2am tomorrow, and up to about 80%, at 5am tomorrow.", "The battery has been between 20% and 40% so far today. The plan goes down to about 20%, at 2am tomorrow, and up to about 80%, at 5am.",
        "The battery has been between 20% and 80% so far today. The plan goes down to about 21%, at 2am, and up to about 80%, at 5am.", "The plan goes down to about 21%, at 2am, and up to about 80%, at 5am."]);
    const l = ask("level", { now: "2026-12-10 09:48" });
    // The drawing's own end is no time of a highest: at 3:50pm of a day that fills until later the level is still climbing.
    const ends = ask("level", { now: "2026-12-10 03:00", edit: s => { s.plan.slots = s.plan.slots.filter(x => Date.parse(x.end) <= at("2026-12-10 04:30", "Europe/London")); } });
    checkEq("a level still on its way where the drawing stops has no time", [/ at /.test(ends.high.word), / up to about \d+%[.,](?! at)/.test(ends.say)], [false, true]);
    checkIs("in words", l.say, "The battery has been between 20% and 80% so far today. The plan goes down to about 20%, at 2am tomorrow, and up to about 80%, at 5am tomorrow.");
    checkEq("the bands by name and price", l.bands.map(b => b.word), ["Cheap 15p", "Peak 35p", "Cheap 15p"]);
    checkEq("it starts at midnight, and what is over meets what is to come", [l.from, l.past[l.past.length - 1].at <= l.ahead[0].at, Math.abs(l.past[l.past.length - 1].v - l.ahead[0].v) < 0.1], [at("2026-12-10 00:00", "Europe/London"), true, true]);
    const gap = ask("level", { now: "2026-12-10 09:48", drop: [["2026-12-10 05:00", "2026-12-10 07:00"]] }).past;
    check("an empty stretch is empty, not a line drawn across", gap.some(p => p.v === null && p.at > at("2026-12-10 05:00", "Europe/London") && p.at < at("2026-12-10 07:00", "Europe/London")));
    checkEq("which is said: nothing, two hours of today, a night with its day, and from the last record on", [{}, { drop: [["2026-12-10 05:00", "2026-12-10 07:00"]] }, { drop: [["2026-12-09 20:00", "2026-12-10 02:00"]] }, { drop: [["2026-12-10 08:30", "2026-12-10 10:00"]] }]
        .map(o => ask("level", { now: "2026-12-10 09:48", ...o }, at("2026-12-09 09:48", "Europe/London")).gaps), ["", "Nothing was recorded for 2 hours after 5am. The line is broken there.",
        "Nothing was recorded for 6 hours after 8pm on 9 Dec. The line is broken there.", "Nothing was recorded for 1 hour 18 minutes after 8:30am. The line is broken there."]);
    checkEq("by what is drawn: of a night that began yesterday, only its end", ask("level", { now: "2026-12-10 09:48", drop: [["2026-12-09 20:00", "2026-12-10 02:00"]] }).gaps, "Nothing was recorded for 2 hours after midnight. The line is broken there.");
    checkEq("a record that is late breaks neither the line nor the words, and one that is lost breaks both", [36, 41].map(late => {
        const l = ask("level", { now: Date.UTC(2026, 11, 10, 9, late), drop: [["2026-12-10 09:00", "2026-12-10 10:00"]] });
        return [l.past.some(p => p.v === null), l.gaps !== ""];
    }), [[false, false], [true, true]]);
    const lost = ask("level", { now: "2026-12-10 09:48", edit: s => { s.slots.forEach(x => { if (/T05:(00|30)/.test(x.t)) x.soc_end = null; }); } });
    checkEq("a level that was not read is an open place, and never the lowest", [lost.past.filter(p => p.v === null).length, lost.past.some(p => p.v === 0), /between 20% and/.test(lost.say)], [2, false, true]);
    const late = ask("level", { now: NOON, edit: (s, o) => { s.plan.madeAt = iso(o.at - 2 * HOUR); } });
    checkEq("an old plan is not joined to the level now, and promises nothing", [late.old, late.ahead[0].at > at(NOON, "Europe/London"), /plan/.test(late.say)], [true, true, false]);
    checkEq("within three points of the reserve it is amber", [18, 25].map(low => ask("level", { now: "2026-12-10 09:48", edit: s => { s.plan.slots.forEach(x => { if (x.socEndPct < 26) x.socEndPct = /T02:00/.test(x.end) ? low : 26; }); } }).low).map(x => [x.word, x.tone]), [["18% at 2am tomorrow", "later"], ["25% at 2am tomorrow", ""]]);
}

console.log("At sunrise");
for (const [name, o, say] of [
    ["it lasts", { now: "2026-12-10 21:30" }, "The battery lasts until sunrise at 8:15am, with about 14.5 kWh (72%) left, after the 2am charge."],
    ["it does not", { now: "2026-12-10 06:30", levelNow: 25, use: 2.4 }, "The battery does not last until sunrise at 8:15am: it should be down to about 3.0 kWh (15%) by then."],
    ["where no plan is made it is what the manager's own sum says, which has no charge in it", { now: "2026-12-10 21:30", tariff: "agile", battery: 40, level: 90, sun: 6 }, "The battery lasts until sunrise at 8:15am, with about 31.6 kWh (79%) left, not counting any charge still to come."],
    ["and it never says there that it does not last", { now: "2026-12-10 21:30", tariff: "agile" }, "The battery may not last until sunrise at 8:15am: it would be down to about 3.0 kWh (15%) by then, not counting any charge still to come."],
    ["it is low before the charge", { now: "2026-12-10 21:30", use: 1.4 }, null],
]) { const d = ask("dawn", o); if (say) checkIs(name, d.say, say); else check(name, d.lasts === "no" && /^The battery runs low before the 2am charge\. At sunrise, 8:15am, it should have about /.test(d.say), d.say); }

{
    const said = (now, dec) => { const d = ask("dawn", { now, edit: s => { Object.assign(s.status.decision, dec); } }); return [d.lasts, d.short, d.say]; };
    checkEq("a figure that leaves out tonight's charge is no 'does not last'", said("2026-12-10 09:48", { soc_at_dawn_basis: "no-charge", dawn_viable: false, soc_at_dawn_kwh: 2.1, soc_at_dawn_pct: 10.5, soc_at_dawn_after_charge: false }),
        ["unknown", "", "Whether the battery lasts until sunrise is not known yet: without tonight\u2019s charge it would be down to 2.1 kWh (11%)."]);
    const low = { soc_at_dawn_basis: "plan", dawn_viable: false, soc_at_dawn_kwh: 14.4, soc_at_dawn_pct: 72, soc_at_dawn_after_charge: true };
    checkEq("low before the charge, and no longer once it is on", [said("2026-12-10 21:30", low).slice(0, 2), said("2026-12-10 03:00", low).slice(0, 2)], [["no", "Runs low before the 2am charge"], ["yes", "Lasts until sunrise, with 72% left"]]);
}

{
    const at2130 = dec => { const d = ask("dawn", { now: "2026-12-10 21:30", edit: s => { if (typeof dec === "function") dec(s); else Object.assign(s.status.decision, dec); } }); return d && [d.value, d.when, d.tone]; };
    checkEq("within three points of what is kept back it is amber, though it lasts", [at2130({ soc_at_dawn_pct: 17, soc_at_dawn_kwh: 3.4 }), at2130({ soc_at_dawn_pct: 19, soc_at_dawn_kwh: 3.8 })], [["3.4 kWh, 17%", "at 8:15am, after the 2am charge", "later"], ["3.8 kWh, 19%", "at 8:15am, after the 2am charge", ""]]);
    checkEq("the share worked out where only kWh are sent, an older manager, one with no answer", [at2130({ soc_at_dawn_pct: null }), at2130(s => { ["soc_at_dawn_basis", "soc_at_dawn_pct", "soc_at_dawn_after_charge"].forEach(k => delete s.status.decision[k]); }), at2130({ soc_at_dawn_basis: null })],
        [["14.5 kWh, 73%", "at 8:15am, after the 2am charge", ""], ["14.5 kWh, 73%", "at 8:15am, not counting any charge still to come", ""], null]);
    const told = o => { const d = ask("dawn", { now: "2026-12-10 21:30", ...o }); return [d.lasts, d.short, d.say, d.value, d.when, d.tone, d.pct]; }, none = { soc_at_dawn_kwh: null, soc_at_dawn_pct: null };
    checkEq("a figure where no plan is made: not amber, because many a house is down to its reserve by morning", told({ tariff: "agile" }).filter((x, i) => i !== 2),
        ["unknown", "May not last until sunrise", "3.0 kWh, 15%", "at 8:15am, not counting any charge still to come", "", 15]);
    checkIs("low before the charge is over once the charge is on", told({ now: "2026-12-10 03:00", edit: s => { s.status.decision.dawn_viable = false; } })[2], "The battery lasts until sunrise at 8:15am, with about 14.5 kWh (72%) left, after this charge.");
    checkEq("a verdict without a figure, a figure without a verdict, and neither", [{ ...none, dawn_viable: true }, { ...none, dawn_viable: false }, { dawn_viable: null }, { ...none, dawn_viable: null }].map(x => told({ edit: s => { Object.assign(s.status.decision, x); } }).slice(0, 3)), [
        ["yes", "Lasts until sunrise", "The battery lasts until sunrise at 8:15am."], ["no", "Does not last until sunrise", "The battery does not last until sunrise at 8:15am."],
        ["unknown", "", "The battery should have about 14.5 kWh (72%) in it at sunrise, 8:15am, after the 2am charge."], ["unknown", "", "The battery at sunrise is not known yet."]]);
}

console.log("The money");
{
    const m = ask("money", { now: "2026-12-10 09:48" });
    checkEq("under the figures", [m.trade, m.battery, m.small], ["Bought 12.9 kWh for £1.94, and sold nothing.", "Held in the battery, worth £1.51: 9.5 kWh more than at midnight.", "Average paid today 15p. The standing charge, 60p a day, is in both."]);
    const night = x => ask("money", { now: "2026-12-10 21:30", edit: s => { Object.assign(s.status.economics.today, x); Object.assign(s.status.today_summary, x); } });
    checkEq("pence below a pound, pounds from there, a minus where using it was paid, and nothing", [{}, { import_cost_gbp: 0.42 }, { import_cost_gbp: 0.995 }, { import_cost_gbp: -0.38 }, { import_kwh: 0.02, import_cost_gbp: 0.004 }].map(x => night(x).trade),
        ["Bought 12.9 kWh for £1.94 and sold 5.6 kWh for £1.68.", "Bought 12.9 kWh for 42p and sold 5.6 kWh for £1.68.", "Bought 12.9 kWh for £1.00 and sold 5.6 kWh for £1.68.", "Bought 12.9 kWh for \u221238p and sold 5.6 kWh for £1.68.", "Bought nothing, and sold 5.6 kWh for £1.68."]);
    const h = house({ now: "2026-12-10 09:48" }), home = h.ctx.HomeView.money(h.src.status, h.src.statusAtMs, h.now);
    checkEq("the figures themselves are Home's", ["title", "figure", "line", "why"].map(k => m[k]), ["title", "figure", "line", "why"].map(k => home[k]));
}

console.log("Where the power came from");
{
    const s = ask("source", { now: "2026-12-10 09:48" });
    checkEq("in words", [s.say, s.also, s.own], ["The house has used 3.6 kWh today: 2.6 from the battery, 0.9 straight from the grid and 0.1 straight from the sun.", "The battery took in 12.0 kWh from the grid.",
        "8% of what the house used today came from its own panels, straight away or through the battery."]);
    checkIs("the parts make the whole", s.parts.reduce((t, p) => t + p.kwh, 0).toFixed(1) + " kWh", s.usedText);
    checkIs("five past midnight", ask("source", { now: "2026-12-11 00:00" }).say, "Too little used yet today to say.");
    // By hand: 1 of the 4 kWh straight from the sun, then half of the 2 kWh that a battery of 3 kWh of sun and 3 bought gives out.
    const pool = h => h.E.ownPool([{ soc_start: 0, soc_end: 30, pv_kwh: 4, home_kwh: 1, import_kwh: 0, export_kwh: 0 }, { soc_start: 30, soc_end: 60, pv_kwh: 0, home_kwh: 1, import_kwh: 4, export_kwh: 0 }, { soc_start: 60, soc_end: 40, pv_kwh: 0, home_kwh: 2, import_kwh: 0, export_kwh: 0 }], 10, () => true);
    checkEq("what leaves the battery has the mix that it holds", plain(pool(house({ now: NOON }))), { house: 4, low: 2, high: 2, mix: [0.5, 0.5] });
    const mix = (list, cap) => plain(house({ now: NOON }).E.ownPool(list.map(([a, b, pv, use]) => ({ soc_start: a, soc_end: b, pv_kwh: pv, home_kwh: use, import_kwh: 0, export_kwh: 0 })), cap, () => true));
    checkEq("what was in it before the record begins may be all sun or none", [mix([[50, 30, 0, 2]], 10), mix([[50, 100, 5, 0], [100, 60, 0, 4]], 10)], [{ house: 2, low: 0, high: 2, mix: [0, 1] }, { house: 4, low: 2, high: 4, mix: [0.5, 1] }]);
    const own = (o, hours) => (ask("own", { now: "2026-12-10 21:30", ...o }, hours) || { say: null }).say, tail = " came from its own panels, straight away or through the battery.";
    checkEq("a day, a day and a night, three days that began unknown, a week", [own({ now: "2026-06-20 20:00", sun: 14 / 2.4 }), own({}, 24), own({}, 72), own({ hours: 264, days: 12 }, 168)],
        ["52% of what the house used today", "33% of what the house used in the last 24 hours", "Between 32% and 39% of what the house used in the last 3 days", "33% of what the house used in the last 7 days"].map(x => x + tail));
    checkEq("next to none, and a record too short to tell", [own({ sun: 0.0001 }), own({ hours: 24, asked: 24 })], ["Less than 1% of what the house used today" + tail, null]);
    const june = ask("source", { now: "2026-06-20 20:00", sun: 14 / 2.4 }), bare = ask("source", { now: "2026-06-20 20:00", sun: 14 / 2.4, battery: 0 });
    checkEq("a day that sells", [june.say, june.also, june.parts.map(p => Math.round(p.share))], ["The house has used 9.7 kWh today: 5.3 from the battery, 0.9 straight from the grid and 3.5 straight from the sun.",
        "The battery took in 11.2 kWh from the grid and 5.8 from the sun. 28.0 kWh was sold, 9.3 from the battery and 18.7 from the sun.", [55, 9, 36]]);
    checkEq("without a battery", [bare.say, bare.also, bare.own], ["The house has used 9.7 kWh today: 6.2 straight from the grid and 3.5 straight from the sun.", "24.5 kWh was sold, from the sun.", "36% of what the house used today came from its own panels."]);
    // The day's counters run on to this minute and the half hours stop at the last one: the share goes with the parts it stands beside.
    const sunny = ask("source", { now: "2026-12-10 11:55", edit: x => { const t = x.status.today_summary; t.pv_kwh += 0.5; t.home_kwh += 0.2; t.battery_charge_kwh += 0.3; } });
    checkEq("the sun of the last minutes counts in both", [sunny.parts.map(p => p.kwh), sunny.usedText, sunny.own.slice(0, 3)], [[2.7, 0.9, 1.2], "4.8 kWh", "28%"]);
    checkIs("all from one", ask("source", { now: "2026-12-10 01:00" }).say, "The house has used 0.3 kWh today, all of it from the battery.");
    checkEq("Savings' own sentence", ask("own", { now: "2026-12-10 21:30" }).say.replace(/^\d+%/, "x"), "x of what the house used today came from its own panels, straight away or through the battery.");
    checkIs("the half hours have not come: it waits", ask("source", { now: NOON, edit: x => { x.slots = null; } }).state, "waiting");
    checkIs("the grid's share is what the grid gave, however it came", ask("own", { now: "2026-12-10 21:30", sun: 0.0001 }).pct < 1, true);
}

console.log("Coming up, and the doors");
{
    const h = house({ now: NOON }), up = h.E.coming(h.src, h.now), home = h.ctx.HomeView.coming({ status: h.src.status, statusAtMs: h.src.statusAtMs, plan: h.src.plan, forecast: h.src.forecast, roomsJson: h.src.roomsJson, laundry: h.src.laundry }, h.now);
    checkEq("the same lines as on Home", up.map(x => [x.when, x.say]), plain(home).map(x => [x.when, x.say]));
    checkEq("each leads to its page", up.map(x => x.href), ["solar.html", "plan.html", "plan.html", "plan.html"]);
    const { src, now } = sourceOf({ now: NOON }), more = load(now, "Europe/London", {}, ["dashboards-action.js", "dashboards-icons.js", "dashboards-controls.js", "dashboards-ui.js", "energy-calc.js", "energy-words.js", "plan-view.js", "room-view.js", "weather-view.js", "home-view.js", "energy-view.js"]);
    checkEq("with all of Home's scripts as with the short list", plain(more.EnergyView.coming(src, now)), plain(up));
    checkEq("each door has one live line", h.E.doors(h.src, h.now).map(d => [d.name, d.say, d.href]), [["Battery plan", "Lasts until sunrise, with 72% left", "plan.html"], ["Battery health", "As good as new, 18.0°", "battery.html"], ["Solar", "About 4.8 kWh tomorrow", "solar.html"],
        ["Energy history", "Yesterday 20 kWh bought, 5.0 sold", "energy-history.html"], ["Power flow", "The house used most around 6am", "flow.html"]]);
    const health = more => { const d = ask("doors", { now: NOON, edit: s => { for (const k in more) s.status[k] = { ...s.status[k], ...more[k] }; } }).find(x => x.key === "battery"); return [d.say, d.tone]; }, near = { grid_quality: { voltage_v: 250.7 } };
    checkEq("mains close to its limit, or a little over it, is said on the door to Battery health when that has nothing worse (compare 2)", [health(near), health({ grid_quality: { voltage_v: 253.4 } }), health({ grid_quality: { voltage_v: 249.9 } }), health({ ...near, battery: { soh_pct: 68 } }), health({ grid_quality: { voltage_v: 258 } }), health({ ...near, power_cut: { ongoing: true } })[1]], [
        ["The mains is at 250.7\u00a0V, close to the 253\u00a0V limit", "later"], ["The mains is at 253.4\u00a0V, a little over the 253\u00a0V limit", "later"], ["As good as new, 18.0°", ""],
        ["The battery holds 68% of what it did when it was new", "later"], ["The mains is at 258 V, well over the 253 V limit, so selling may stop", "bad"], "bad"]);
    const octopus = (oct, stale) => (ask("doors", { now: NOON, edit: s => { s.status.octopus_sessions = oct; if (stale) { s.statusAtMs -= HOUR; s.statusErr = { status: 502 }; } } }).find(d => d.key === "sessions") || null);
    checkEq("Paid on top: hours left to book at two tokens each, points, money still owed, nothing booked, nothing ever", [{ token_balance: 7 }, { token_balance: 2 }, { token_balance: 1, points_balance: 12450 }, { points_balance: 800, free_hour_credits: [{ state: "late", owed_p: 184 }, { state: "waiting", owed_p: 90 }, { state: "short", owed_p: 16 }] }, { history: [{ id: 1 }] }, {}, null].map(o => octopus(o) && [octopus(o).say, octopus(o).tone]),
        [["3 free hours left to book", ""], ["1 free hour left to book", ""], ["12,450 OctoPoints", ""], ["£2.00 still owed", "later"], ["Nothing is booked", ""], null, null]);
    const axle = (vpp, oct = null) => (ask("doors", { now: NOON, edit: s => { s.status.octopus_sessions = oct; s.status.vpp = vpp; } }).find(d => d.key === "sessions") || {});
    checkEq("a house with Axle and nothing from Octopus has the door too", [axle({ earnings: { available_gbp: 20 } }), axle({ earnings: { available_gbp: null, events_pending: 1 } }), axle({ earnings: { available_gbp: null, lifetime_gbp: 0 } }), axle({ earnings: { available_gbp: null, events_pending: 0 } })].map(d => [d.name, d.say, d.href]),
        [["Paid on top", "£20.00 at Axle", "sessions.html"], ["Paid on top", "Grid events, and what they paid", "sessions.html"], ["Paid on top", "Grid events, and what they paid", "sessions.html"], [undefined, undefined, undefined]]);
    checkIs("Octopus has the first word", axle({ earnings: { available_gbp: 20 } }, { token_balance: 7 }).say, "3 free hours left to book");
    checkIs("what is owed is not told from an old status", octopus({ points_balance: 800, free_hour_credits: [{ state: "late", owed_p: 184 }] }, true).say, "800 OctoPoints");
    const plug = (id, name, w, x = {}) => ({ id, name, enabled: true, errorState: "", class: "indigo.RelayDevice", deviceTypeId: "plug", onState: true, lastChanged: "2026-12-10 12:30:00", states: { onOffState: true, curEnergyLevel: w }, ...x });
    const door = (...list) => (ask("doors", { now: NOON, edit: s => { s.devices.push(...list); } }).find(d => d.key === "plugs") || {}).say;
    checkEq("the plug that takes the most, none much, none heard, none there", [door(plug(41, "Kettle Plug", 2010), plug(42, "Freezer Plug", 60)), door(plug(42, "Freezer Plug", 4)), door(plug(41, "Kettle Plug", 2010, { errorState: "no ack" })), door()],
        ["Kettle takes the most, 2.01 kW", "None takes more than 10 W now", "None is answering", undefined]);
}

console.log("The car charger: a card while there is something to do, else a door");
{
    const zappi = (id, x, age = 1) => ({ id, name: "Car charger", enabled: true, errorState: "", deviceTypeId: "zappi", class: "indigo.Device", pluginId: "com.clives.indigoplugin.zappi", states: { online: true, lastReport: `2026-12-10 12:${40 - age}:00`, plugState: "unplugged", chargeState: "idle", mode: "eco_plus", chargePowerW: 0, sessionKwh: 0, ...x } });
    // charger-card.js has tests of its own: here only what this file asks of it.
    const card = (list, busy) => { const h = house({ now: NOON, edit: s => { s.devices.push(...list); } }), asked = []; h.ctx.ChargerCard = { busy: (d, t) => { asked.push([d === h.src.devices, t]); return busy; }, answer: (d, o) => ({ title: `${d.length} devices at ${o.now === h.now}.` }) }; return [h.E.charger(h.src, h.now), h.E.doors(h.src, h.now).filter(d => d.key === "charger"), asked[0]]; };
    checkEq("none", card([], true).slice(0, 2), [null, []]);
    const idle = card([zappi(31)], false), busy = card([zappi(31)], true), quiet = card([zappi(31, {}, 30)], false);
    checkEq("no car: a door with its words", [idle[0].card, idle[1].map(d => [d.say, d.tone, d.href]), idle[2]], [false, [["2 devices at true", "", "charger.html"]], [true, at(NOON, "Europe/London")]]);
    checkEq("a car: a card, and no door", [busy[0].card, busy[1]], [true, []]);
    checkIs("one that is silent is amber", quiet[1][0].tone, "later");
}

done("energy-view.js: Now and Battery plan");
