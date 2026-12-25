// Filename:    tests/test_radiator_card.mjs
// Description: A radiator's card (dashboards-controls.js 3.0). It used to show
//              one "Set to", the last figure sent to the valve, which on nine
//              radiators of twelve was not what the room was meant to have
//              (F-127, 22-12-2026), and plus and minus started from it. Held
//              here: what a room is meant to be at and who says so (the
//              timetable, a hand, a Boost, or the valve's own setting), by the
//              house's own clock in both seasons; that minus and plus start from
//              that figure and send whole degrees within the limits; which
//              thermometer is which (F-130); what a card says when a valve is
//              old, silent, flat or gone; and a house in Fahrenheit.
//              Sending, waiting and giving up are test_dash_tile.mjs's and
//              test_control_press.mjs's.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { pageSource } from "./lib/home.mjs";
import { DAY, HOUR, MIN, NOW, openControls, radiator, sensor, stamp, week } from "./lib/controls.mjs";

const D = 24 * HOUR;
// One radiator's card, by itself, with the figures it shows and the lines under them.
const card = async (d, opts = {}, more = {}) => {
    const p = await openControls({ devices: [d], draw: (T, by) => T.radiator(by[d.id], opts), ...more });
    p.draw();
    const figs = () => p.row(d.id).querySelectorAll(".d-figs > span, .d-figs > a").map(e => e.words);
    return Object.assign(p, {
        figs, fig: name => (figs().find(w => w.endsWith(" " + name)) || "").replace(" " + name, ""),
        head: () => p.row(d.id).querySelector(".d-h").words, under: () => p.in(d.id, ".d-then").words,
        foot: () => p.row(d.id).querySelectorAll(".d-foot").map(e => e.words).join(" | "), shows: () => p.in(d.id, "output").words,
        tap: async dir => { await p.press(p.row(d.id).querySelectorAll(".d-ctl button")[dir < 0 ? 0 : 1]); },
    });
};
const HOLD = more => ({ zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 100 * MIN), ...more });

console.log("\nwhat the room is meant to be at (F-127)");
{
    const p = await card(radiator(1, "Bedroom 2", 16.1, 14, HOLD()));
    check("the timetable's figure, not the valve's", p.fig("Meant to be") === "17°" && !p.figs().join().includes("Set to"), p.figs().join(" | "));
    checkIs("the figure between minus and plus is the same one", p.shows(), "17°");
    checkIs("and what comes next", p.under(), "Then 16° at 9:30pm.");
    checkIs("a room within a degree of it whose valve is turned down says so, in one line", p.foot(), "Nearly warm enough, so it has stopped for now.");
    Object.assign(p.by[1].states, { temperatureInput1: 15.4 });
    p.draw();
    checkIs("and a colder one, to what", p.foot(), "Turned down to 14° for now.");
    Object.assign(p.by[1].states, { hvacHeaterIsOn: true, heatDemand: 23, setpointHeat: 14, temperatureInput1: 13.9 });
    p.draw();
    checkEq("and so it does while it still heats, but only as far as that", [p.head(), p.foot()], ["Bedroom 2 Heating, 23%", "Turned down to 14° for now."]);
    Object.assign(p.by[1].states, { hvacHeaterIsOn: false, heatDemand: 0, temperatureInput1: 16.1 });
    p.draw();
    await p.tap(1);
    checkIs("plus starts from what the room is meant to have", p.shows(), "18°");
    await p.pass(2000);
    checkIs("and that is what is sent", p.sent().join(), "setHeatSetpoint 1 18");
}
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 14, HOLD()));
    await p.tap(-1);
    await p.pass(2000);
    checkIs("minus too, though the valve stands lower still", p.sent().join(), "setHeatSetpoint 1 16");
}
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 17.5, {}, {}), {});
    p.by[1].states.timetableData = week([[0, 17.5]]);
    p.draw();
    check("a half degree is shown", p.fig("Meant to be") === "17.5°" && p.under() === "No change planned.", p.figs().join(" | ") + p.under());
    await p.tap(1);
    await p.pass(2000);
    checkIs("and plus goes to the next whole one: a valve takes no halves", p.sent().join(), "setHeatSetpoint 1 18");
}

console.log("\nhow long a change by hand lasts is the owner's to choose");
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 17, HOLD())), z = p.T.zone;
    const step = r => { z.setStatus(r); p.draw(); return p.row(1).querySelector(".d-step .d-s").words; };
    checkIs("nothing said: an hour", step({ ok: true }), "For an hour");
    checkIs("two hours", step({ ok: true, handHoldMinutes: 120 }), "For 2 hours");
    checkIs("not a whole number of hours", step({ ok: true, handHoldMinutes: 90 }), "For 90 minutes");
    checkIs("no time at all: nothing is promised", step({ ok: true, handHoldMinutes: 0 }), "Change");
    checkIs("an odd answer is the usual hour", ["120", -5, 9999, null, NaN].map(v => step({ ok: true, handHoldMinutes: v })).join(), Array(5).fill("For an hour").join());
    step({ ok: true, handHoldMinutes: 120 });
    checkIs("a reply that failed changes nothing", step(null), "For 2 hours");
}

console.log("\nthe timetable, by the house's own clock");
{
    const p = await card(radiator(1, "Hall", 17, 17)), z = p.T.zone, d = p.by[1];
    const at = (ms, day) => { const m = z.meant(day ? { ...d, states: { ...d.states, timetableData: day } } : d, ms); return `${m.temp} ${m.from}` + (m.next ? `, ${m.next.temp} ${p.T.words.until(m.next.atMs, ms)}` : ""); };
    checkIs("noon", at(NOW), "17 plan, 16 9:30pm");
    checkIs("before the first change of the day it is still last night's", at(NOW - 10 * HOUR), "16 plan, 19 3am");
    checkIs("in the evening the next change is tomorrow's", at(NOW + 10 * HOUR), "16 plan, 19 3am tomorrow");
    checkIs("at the very minute of a change", at(NOW - 3 * HOUR), "17 plan, 16 9:30pm");
    const summer = Date.UTC(2026, 6, 14, 8, 30);
    checkIs("in summer the house's 9:30 is not the world's", at(summer), "17 plan, 16 9:30pm");
    checkIs("and 1:59am by the world is 2:59am here", at(Date.UTC(2026, 6, 14, 1, 59)), "16 plan, 19 3am");
    // Monday first: only Friday (4) has a change of its own.
    const uneven = JSON.stringify({ 0: [[420, 18]], 1: [], 2: [], 3: [], 4: [[600, 21], [660, 18]], 5: [], 6: [] });
    checkIs("a change on another day of the week", at(NOW, uneven), "18 plan, 21 10am on Friday");
    checkIs("a week with one figure has no change to come", at(NOW, week([[0, 16], [600, 16]])), "16 plan");
    checkIs("a change to the same figure is not one", at(NOW, week([[0, 16], [900, 16], [960, 20]])), "16 plan, 20 4pm");
    checkIs("a timetable that cannot be read is none: the valve's own setting", at(NOW, "{\"0\": [[12"), "17 set");
    checkIs("so is one with no times in it", at(NOW, "{\"0\": [], \"1\": \"x\", \"2\": [[\"a\", 3], [2000, 4]]}"), "17 set");
}

console.log("\nno timetable");
{
    const p = await card(radiator(1, "Conservatory", 12.3, 12, { timetableData: undefined }));
    check("it says Set to, and plus and minus start from there", p.fig("Set to") === "12°" && p.row(1).words.includes("Change") && !p.row(1).words.includes("for an hour"));
    checkIs("nothing more is promised", p.under(), "");
    await p.tap(1);
    await p.pass(2000);
    checkIs("plus", p.sent().join(), "setHeatSetpoint 1 13");
    await p.pass(20000);
    p.draw();
    check("and it stays Set to, with no word of an hour or a hand", p.fig("Set to") === "13°" && p.under() === "", p.figs().join(" | ") + p.under());
}
{
    const p = await card(radiator(1, "Hall", 17, 17), {}, { config: { heatingControls: false } });
    check("with no heating controller in the house the change is not for an hour", p.fig("Meant to be") === "17°" && !p.row(1).words.includes("for an hour"));
    Object.assign(p.by[1].states, HOLD());
    p.draw();
    check("and an override is somebody's: the valve's figure, and until when", p.fig("Set to") === "17°" && p.under() === "Held until 1:40pm, then 17°.", p.figs().join(" | ") + p.under());
}

console.log("\nset by hand, a Boost, and what lasts");
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 19, HOLD())), z = p.T.zone, say = r => { z.setStatus(r); p.draw(); return `${p.figs().pop()}. ${p.under()}`; };
    checkIs("by hand: until when, and then what", say({ ok: true, handHolds: [{ id: 1, until: (NOW + HOUR) / 1000 }] }), "19° Set by hand. Held until 1pm, then 17°.");
    checkIs("with no end", say({ ok: true, handHolds: [{ id: 1, until: null }] }), "19° Set by hand. Held until it is changed.");
    checkIs("what cannot be read in the list is passed over, and the rest of it holds", say({ ok: true, handHolds: [null, { id: "x", until: 5 }, { id: 1, until: null }, { id: 1, until: "soon" }] }), "19° Set by hand. Held until it is changed.");
    checkIs("another room's hold is not this one's", say({ ok: true, handHolds: [{ id: 2, until: null }] }), "17° Meant to be. Then 16° at 9:30pm.");
    say({ ok: true, handHolds: [{ id: 1, until: null }] });
    checkIs("a list with nothing in it clears the hold", say({ ok: true, handHolds: [] }), "17° Meant to be. Then 16° at 9:30pm.");
    say({ ok: true, handHolds: [{ id: 1, until: null }] });
    checkIs("and so does an answer with no list", say({ ok: true }), "17° Meant to be. Then 16° at 9:30pm.");
    checkIs("one that is over is over", say({ ok: true, handHolds: [{ id: 1, until: (NOW - MIN) / 1000 }] }), "17° Meant to be. Then 16° at 9:30pm.");
    const boost = (room, ends = NOW + 40 * MIN) => ({ ok: true, boostExpiry: ends / 1000, boostRooms: [{ id: 1, ...room }] });
    p.by[1].states.setpointHeat = 22;
    checkIs("a Boost that the valve shows", say(boost({ requested: 22 })), "22° Boosted to. Until 12:40pm, then 17°.");
    p.by[1].states.setpointHeat = 14;
    checkIs("one it does not show yet is not called set", say(boost({ requested: 22 })), "14° Set to. Boost to 22° asked for, not confirmed yet.");
    checkIs("a room the Boost leaves out says why", say(boost({ requested: null, held: "a window is open" })), "14° Set to. Not boosted because a window is open.");
    checkIs("one that is over", say(boost({ requested: 22 }, NOW - MIN)), "17° Meant to be. Then 16° at 9:30pm.");
    checkIs("no answer from the controller clears it all", say(null), "17° Meant to be. Then 16° at 9:30pm.");
    Object.assign(p.by[1].states, { zoneMode: "permanent override", zoneOverrideUntil: "", setpointHeat: 8 });
    checkIs("held for the summer: the valve's own figure, not the timetable's", say(null), "8° Set to. Held until it is changed.");
    Object.assign(p.by[1].states, { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 5 * D), setpointHeat: 12 });
    checkIs("and for days", say(null), "12° Set to. Held until noon on Sunday, then 17°.");
    Object.assign(p.by[1].states, HOLD());
    checkIs("the controller renews its own figures every hour or two: that is its way of keeping to the plan", say(null), "17° Meant to be. Then 16° at 9:30pm.");
}

console.log("\nwhat a page of many radiators asks the card for");
{
    const p = await card(radiator(1, "Bedroom 2", 16.1, 17, { hvacHeaterIsOn: true, heatDemand: 62 })), z = p.T.zone, d = p.by[1];
    checkIs("by itself the card says how much heat is asked for", p.head(), "Bedroom 2 Heating, 62%");
    const plain = await card(radiator(1, "Bedroom 2", 16.1, 17, { hvacHeaterIsOn: true, heatDemand: 62 }), { demand: false });
    checkIs("a page that shows a dozen may leave the figure to the radiator's own page", plain.head(), "Bedroom 2 Heating");
    const steps = [];
    for (let at = NOW, c; steps.length < 4 && (c = z.after(d, at)); at = c.atMs) steps.push(`${c.temp} ${p.T.words.until(c.atMs, NOW)}`);
    checkIs("the timetable can be walked from one change to the next", steps.join(", "), "16 9:30pm, 19 3am tomorrow, 17 9am tomorrow, 16 9:30pm tomorrow");
    checkIs("and read whole: seven days, Monday first", JSON.stringify(z.week(d)[6]) + z.week(d).length, JSON.stringify(DAY) + "7");
    const none = radiator(2, "Hall", 17, 17, { timetableData: undefined });
    check("a radiator with no timetable has neither", z.after(none, NOW) === null && z.week(none) === null);
    const wall = radiator(3, "Hall", 19, 20, { timetableData: undefined, trvStatus: undefined, trvBattery: undefined, heatDemand: undefined });
    check("and a page can tell a radiator's valve from a thermostat on the wall", z.valve(none) === true && z.valve(wall) === false && z.valve({ ...wall, name: "Hall radiator" }) === true);
}

console.log("\nwhich thermometer is which (F-130)");
{
    const p = await card(radiator(1, "Bedroom 2", 17.24, 17), { inRoom: 16.9 });
    checkIs("the room's own and the valve's, each by its name", p.figs().join(" | "), "16.9° In the room | 17.2° At radiator | 17° Meant to be");
    const show = (o, d = {}) => { Object.assign(p.by[1].states, d); const h = p.T.radiator(p.by[1], o); p.one("#box").innerHTML = h; return p.figs().join(" | "); };
    checkIs("a room without a sensor", show({ inRoom: null }), "17.2° At radiator | 17° Meant to be");
    checkIs("one whose sensor gives nothing just now", show({ inRoom: false }), "No reading In the room | 17.2° At radiator | 17° Meant to be");
    checkIs("a page that does not ask", show({}), "17.2° At radiator | 17° Meant to be");
    checkIs("a radiator that was ticked as measuring no room", show({ notRoom: true }), "17.2° At radiator | 17° Meant to be");
    check("says that it is not counted", /(^|\| )Not counted in the room figures\./.test(p.foot()), p.foot());
    const was = p.by[1].name;
    p.by[1].name = "Bedroom 2 Floor Heating";
    checkIs("a floor", show({ notRoom: true }), "17.2° At the floor | 17° Meant to be");
    check("whose reading is no room's, and it says so", p.foot().includes("Floor temperature, not counted in the room figures."), p.foot());
    p.by[1].name = was;
    checkIs("a thermostat on a wall", show({}, { trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined }), "17.2° At thermostat | 17° Set to");
    checkIs("a valve that has never measured does not read nought", show({}, { temperatureSeenEpoch: 0, temperatureInput1: 0 }), "No reading At thermostat | 17° Set to");
}
{
    const air = (id, t, more) => sensor(id, "Air " + id, undefined, { temperature: t, lastSeen: stamp(NOW - MIN) }, more), p = await openControls({ devices: [], draw: () => "" });
    const by = Object.fromEntries([air(5, 19.4), air(6, 21), radiator(1, "Hall", 17, 17), air(7, "?"), sensor(8, "Hall presence", true, { temperature: 0, tempAndHumiditySampling: "Off" })].map(d => [d.id, d])), T = p.T;
    checkIs("the room's figure is the Floor plan's", T.inRoom({ sensors: [5], radiators: [1] }, by, NOW), 19.4);
    checkIs("a room with only its radiator has no sensor of its own", T.inRoom({ sensors: [], radiators: [1] }, by, NOW), null);
    checkIs("a sensor that gives nothing is not no sensor", T.inRoom({ sensors: [7], radiators: [1] }, by, NOW), false);
    checkIs("a presence sensor counts only where it measures the air", T.inRoom({ motion: [8], radiators: [1] }, by, NOW), null);
}

console.log("\nhow it stands");
{
    const p = await card(radiator(1, "Bedroom 2", 15, 17)), show = (st, d = {}, o = {}) => { p.T.reading({ now: NOW }); p.one("#box").innerHTML = p.T.radiator({ ...p.by[1], ...d, states: { ...p.by[1].states, ...st } }, o); return p.head(); };
    checkIs("asking for heat, and how much", show({ heatDemand: 67, hvacHeaterIsOn: true }), "Bedroom 2 Heating, 67%");
    check("with a darker line round it", p.row(1).classList.contains("d-heat"));
    checkIs("warm enough", show({ temperatureInput1: 16.6 }), "Bedroom 2 Warm enough");
    check("by the room's own sensor where there is one", show({}, {}, { inRoom: 18 }) === "Bedroom 2 Warm enough" && show({ temperatureInput1: 19 }, {}, { inRoom: 15 }) === "Bedroom 2 Not heating");
    checkIs("cold, and not asking", show({}), "Bedroom 2 Not heating");
    checkIs("a thermostat that cannot say", show({ heatDemand: undefined, hvacHeaterIsOn: undefined }), "Bedroom 2");
    checkIs("off", show({}, { hvacMode: "Off" }), "Bedroom 2 Off");
    checkIs("one that is off and lets heat through is heating, as every page counts it", show({ heatDemand: 18, hvacHeaterIsOn: true }, { hvacMode: "Off" }), "Bedroom 2 Heating, 18%");
    checkIs("an old reading claims nothing", show({ temperatureSeenEpoch: (NOW - 5 * HOUR) / 1000 }), "Bedroom 2");
    check("and says how old, its figure faint", p.foot() === "Last measured at 7am." && p.in(1, ".d-big").classList.contains("d-dim"), p.foot());
    show({ temperatureSeenEpoch: (NOW - 30 * HOUR) / 1000 });
    checkIs("since yesterday", p.foot(), "Last measured at 6am yesterday.");
    show({ trvStatus: "silent", temperatureSeenEpoch: 0, temperatureInput1: 0 });
    checkIs("a valve that has gone silent", p.foot(), "The valve has gone silent.");
    show({ trvBattery: 12 });
    checkIs("a battery that is nearly flat", p.foot(), "Valve battery at 12%. Change it soon.");
    show({ trvBattery: 0 });
    checkIs("nought is not a reading", p.foot(), "");
    const none = () => !p.row(1).querySelector(".d-step") && p.fig("At radiator") === "No reading";
    check("one that does not answer: since when, no figure of its own, and nothing to press", show({ deviceOnline: false }, { lastChanged: stamp(NOW - 2 * HOUR) }) === "Bedroom 2 Not answering" && p.under() === "No answer since 10am." && none());
    check("one in error", show({}, { errorState: "timeout" }) === "Bedroom 2 Reports an error" && none());
    check("one out of service, not in red", show({}, { enabled: false }) === "Bedroom 2 Disabled in Indigo" && none() && !p.in(1, ".d-h").querySelector(".d-bad"));
    check("its gateway has gone: it says so, and the press explains itself", show({ gatewayStatus: "offline", heatDemand: 67 }) === "Bedroom 2 Gateway offline" && !!p.row(1).querySelector(".d-step") && !p.row(1).classList.contains("d-heat"));
    show({}, {}, { history: true, info: true });
    check("its name and its valve's figure lead to its day, and nothing between them and plus does (F-128)", p.row(1).querySelectorAll("a").map(a => a.getAttribute("href")).join() === "heating.html?zone=1,heating.html?zone=1"
        && !p.row(1).querySelectorAll("a").some(a => a.querySelector("button") || a.closest(".d-step")));
    check("its details", p.in(1, ".d-i").getAttribute("data-details-id") === "1");
    // The arrow went to a line of its own under "Dining Room", where the state left it no room.
    const head = name => { p.draw(); p.one("#box").innerHTML = p.T.radiator({ ...p.by[1], name }, { history: true }); return p.one("#box .d-h a"); };
    const whole = a => { const s = a.querySelector(".d-nowrap"); return [a.words, s && s.words, !!(s || a).querySelector("svg")]; };
    checkEq("the arrow is one piece with the name's last word", [whole(head("Dining Room")), whole(head("Hall"))], [["Dining Room", "Room", true], ["Hall", "Hall", true]]);
    checkEq("but not with a word so long that it has to turn", whole(head("Conservatory_Radiator_Valve")), ["Conservatory_Radiator_Valve", null, true]);
    check("and with no room for both on a line the state goes under the name", /\.d-rad \.d-h\{[^}]*flex-wrap:wrap/.test(pageSource("dashboards-blocks.css")));
    p.draw();
    checkIs("no card for a radiator that is not there", p.T.radiator(null), "");
}

console.log("\nits limits");
{
    const p = await card(radiator(1, "Hall", 17, 28, { timetableData: undefined })), buttons = () => p.row(1).querySelectorAll(".d-ctl button").map(b => b.getAttribute("aria-disabled")).join();
    check("at the top plus is faint, and says so to a screen reader; it is not taken away, or a keyboard would lose its place", buttons() === "," + "true" || buttons() === "null,true" || p.row(1).querySelectorAll(".d-ctl button")[1].getAttribute("aria-disabled") === "true");
    await p.tap(1);
    await p.pass(3000);
    checkIs("and does nothing", p.sent().length, 0);
    p.by[1].states.setpointHeat = 8;
    p.draw();
    await p.tap(-1);
    await p.pass(3000);
    check("nor does minus at the bottom", p.sent().length === 0 && p.row(1).querySelectorAll(".d-ctl button")[0].getAttribute("aria-disabled") === "true");
    checkIs("each button says what it does", p.row(1).querySelectorAll(".d-ctl button").map(b => b.getAttribute("aria-label")).join(" | "), "Hall, one degree cooler | Hall, one degree warmer");
}

console.log("\na house in Fahrenheit");
{
    const F = c => c * 1.8 + 32, d = radiator(1, "Hall", F(17), 63, { "setpointHeat.ui": "63.0 °F", timetableData: week(DAY.map(([m, t]) => [m, F(t)])) });
    const p = await card(d);
    check("the figures as they are, with no unit taken for granted", p.figs().join(" | ") === "62.6° At radiator | 62.6° Meant to be", p.figs().join(" | "));
    checkIs("its unit is read from what the thermostat writes", p.T.temp.unit(d), "F");
    await p.tap(1);
    await p.pass(2000);
    checkIs("plus: the next whole degree, not a jump of ten, and never Celsius's limit of 28", p.sent().join(), "setHeatSetpoint 1 63");
    check("its limits", p.T.temp.min(d) === 46 && p.T.temp.max(d) === 82 && p.T.temp.min(radiator(2, "Hall", 17, 17)) === 8 && p.T.temp.max(radiator(2, "Hall", 17, 17)) === 28);
    check("warm and cold are judged alike", p.T.temp.band(F(22), d) === p.T.temp.band(22, radiator(2, "Hall", 17, 17)) && p.T.temp.band(F(12), d) === "cold");
    check("a thermostat that writes no unit, set to 63, is one too", p.T.temp.unit(radiator(3, "Hall", 63, 63, { "setpointHeat.ui": "63.0" })) === "F" && p.T.temp.unit(radiator(3, "Hall", 17, 17, { "setpointHeat.ui": "17.0 degC" })) === "C");
}

console.log("\nred while it is on its way, and what became of it");
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 17, HOLD()), {}, { slowMs: 7000 }), waits = () => p.in(1, "output").classList.contains("d-waiting");
    await p.tap(1);
    check("at the first tap the figure is red and says what was asked", p.shows() === "18°" && waits() && p.under() === "Waiting for 18 degrees to be confirmed.");
    p.draw(p.list());
    check("a page that draws itself again meanwhile keeps both", p.shows() === "18°" && waits() && p.under() === "Waiting for 18 degrees to be confirmed.");
    await p.tap(1);
    await p.pass(5000);
    check("a second tap goes on from the first, and one command goes", p.shows() === "19°" && waits() && p.sent().join() === "setHeatSetpoint 1 19");
    await p.pass(9000);
    p.draw();
    check("the radiator shows it: no longer red, and it says so", !waits() && p.shows() === "19°" && p.under() === "Confirmed at 19 degrees.");
    checkIs("as something set by hand, before the controller's own list has it", p.figs().pop(), "19° Set by hand");
    await p.pass(11000);
    p.draw();
    checkIs("and then what comes next stands there again", p.under(), "Held for now.");
    checkIs("a screen reader was told each thing once, by the radiator's name", p.text(".dsh-act-told"), "Bedroom 2. Confirmed at 19 degrees.");
    check("the page was told that a press had ended", p.after >= 1);
    p.by[1].states.setpointHeat = 14;
    p.draw();
    checkIs("a figure that has moved on since is nobody's hand any more", p.figs().pop(), "17° Meant to be");
}
{
    const p = await card(radiator(1, "Bedroom 2", 17.2, 17, HOLD())), before = p.list();
    const settled = async () => { for (let n = 0; n < 40 && !/^Confirmed/.test(p.under()); n++) await p.pass(500); };
    await p.tap(1);
    await settled();
    p.draw(before);
    checkIs("a list that was read before the radiator took it does not take it back", p.figs().pop(), "18° Set by hand");
    p.T.zone.setStatus({ ok: true, handHolds: [{ id: 1, until: (p.clock.now() + 3600000) / 1000 }] });
    p.draw(before);
    checkIs("nor once the controller's own list has it", p.figs().pop(), "18° Set by hand");
    await p.tap(1);
    await p.pass(1000);
    await settled();
    checkIs("and the next plus goes on from what was just set", p.sent().join(" | "), "setHeatSetpoint 1 18 | setHeatSetpoint 1 19");
    p.T.zone.setStatus({ ok: true, handHolds: [] });
    await p.pass(11000);
    p.draw(before);
    checkIs("ten seconds on, what the house says is believed", p.figs().pop(), "17° Meant to be");
}

done();
