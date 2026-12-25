// Filename:    tests/test_said_in_each_case.mjs
// Description: One case for each small change to the pages' words that no test
//              noticed on 23-12-2026, when two readers broke the new code in
//              263 places and 52 of them went by unseen. The code was right in
//              each; here something says so if it stops being right. Every name
//              and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_said_in_each_case.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { HOUR, MIN, NOW, openControls, radiator, relay, sensor, stamp } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";

const p = await openControls({ devices: [], draw: () => "", scripts: ["energy-calc", "energy-words", "nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view", "doors-view", "whatson-view", "flow-popups"] });
const T = p.win.DashTile, H = p.win.HomeView, D = p.win.DoorsView, FP = p.win.FloorPlanView, V = p.win.WhatsOnView, W = p.win.EnergyWords;
const plug = (id, name, watts, more = {}) => relay(id, name, true, { powerWatts: watts, voltage: 241 }, more), offline = { errorState: "offline" };
const lock = relay(9, "Den Back Lock", true, { lockState: "locked" }, { deviceTypeId: "lock", isLock: true, supportsLock: true, subType: "Lock" });
const saying = (config, f) => { Object.assign(p.win.INDIGO_CONFIG, config); try { return f(); } finally { Object.keys(config).forEach(k => delete p.win.INDIGO_CONFIG[k]); } };
const room = (things, def, name = "Den") => H.rooms(things, { rooms: { [name]: def } }, { nowMs: NOW })[0];
const card = (...a) => room(...a).states.map(s => s.text).join(", ");
const seeing = (id, name, on) => sensor(id, name, on, {}), thermo = sensor(8, "Den Thermometer", null, { temperature: 18, humidity: 50 }, { supportsOnState: false });

console.log("\na room's card on Home");
{
    check("a lock among the plugs is no plug that is on", !/plug/.test(card([lock], { plugs: [9] })), card([lock], { plugs: [9] }));
    checkEq("a garden with nobody in it is not \u201cquiet\u201d", ["Garden", "Garden Room"].map(n => card([relay(1, "Lamp", false), seeing(2, "Motion", false)], { lights: [1], motion: [2] }, n)), ["All off", "Quiet"]);
    const wash = [plug(1, "Den Washing Machine Plug", 900), relay(2, "Den Washing Machine Monitor", true, { cycleState: "running" }), thermo], def = { sensors: [8], appliances: [{ label: "Washing Machine", monitorId: 1, cycleId: 2 }] };
    checkIs("inside a line an appliance has a small letter", H.roomLine(room(wash, def)).text, "18.0\u00b0, washing machine running");
    checkIs("and a TV keeps the capital it has", H.roomLine(room([relay(1, "Den Samsung TV Plug", true, { powerWatts: 90, voltage: 241 }), thermo], { sensors: [8], tv: [1] })).text, "18.0\u00b0, Samsung TV on");
    checkIs("and so does a make\u2019s name that stands second", card([relay(1, "Den Lamp", true), plug(2, "Den Sonos Speaker Plug", 40)], { lights: [1], plugs: [2] }), "1 light on, Sonos speaker on");
    checkIs("somebody asleep is there, though a movement sensor speaks after the one that sees them", card([seeing(1, "Den Presence", true), seeing(2, "Den Motion", true)], { motion: [1, 2] }), "Occupied");
}

console.log("\na fire");
{
    const own = (id, name, on, states = {}) => relay(id, name, on, states);
    checkEq("one known by its own on and off says whether it heats, where it knows", [card([own(1, "Den Fire", true, { heavyLoad: "True" })], { fire: [1] }), card([own(1, "Den Fire", true, { heavyLoad: false })], { fire: [1] })], ["Fire heater on", "Flames on"]);
    const metered = (id, name, states) => relay(id, name, true, { measuredState: "on", ...states });
    checkIs("of two whose plugs are measured the first is told as well", card([metered(1, "Den Fire", { heavyLoad: false, measuredWatts: 40 }), metered(2, "Den Stove", { heavyLoad: true, measuredWatts: 1500 })], { fire: [1, 2] }), "Flames on");
    checkIs("of two the first is told", card([own(1, "Den Fire", true, { heavyLoad: false }), own(2, "Den Stove", true, { heavyLoad: true })], { fire: [1, 2] }), "Flames on");
    checkEq("none is lit: nothing is said of a heater", [FP.summarise({ fire: [1] }, { 1: own(1, "Den Fire", false, { heavyLoad: true }) }, { now: NOW })].map(s => [s.fire, s.fireHeats]), [[false, null]]);
}

console.log("\nthe note under the list on Home");
{
    const away = { deviceOnline: false }, note = (list, def, config = {}) => saying(config, () => { const r = room(list, def); return H.things({ nowMs: NOW, devices: list, devicesAt: NOW, quiet: r.quiet }, []).notes.filter(n => /not answering/.test(n)).join(" "); });
    const byDesign = config => saying(config, () => room([relay(1, "Den Pump Plug", true, away)], { plugs: [1] }).quiet.map(q => q.byDesign));
    checkEq("a plug that does not answer may be off with its machine, but not one that must stay on", [byDesign({}), byDesign({ mustStayOn: [1] })], [[true], [false]]);
    const lamp = relay(1, "Den Lamp", false, away), cell = k => sensor(2, "Den Hatch", false, { ...away, [k]: 80 }, { deviceTypeId: "x" });
    checkEq("nothing with a battery is switched off at the wall", ["battery", "trvBattery", "batteryLevel", "batteryLow"].map(k => note([cell(k)], { sensors: [2] })), Array(4).fill("The den hatch is not answering."));
    checkIs("nor is that said of two, when one of them has a battery", note([lamp, cell("batteryLevel")], { lights: [1], sensors: [2] }), "The den lamp and the den hatch are not answering.");
}

console.log("\nlow batteries");
{
    const low = (items, count = items.length) => H.attentionItems({ devices: { lowBatt: count, lowNames: items.map(i => i.name), lowItems: items } })[0].detail;
    checkIs("a level is said without its tenths", low([{ name: "Porch PIR", battery: 14.6, now: 14.6 }]), "At 15%. Change it soon.");
    checkIs("one with a level beside one that only warns", low([{ name: "Porch PIR", battery: 12, now: 12 }, { name: "Gate PIR", battery: null, now: null }]), "Porch PIR 12% and Gate PIR by its own warning.");
    const reply = items => H.things({ nowMs: NOW, devices: [relay(1, "Den Lamp", false)], devicesAt: NOW, battery: { threshold: 20, items } }, []).items.map(i => i.say + ": " + i.detail);
    checkEq("nor from a reply in which one has no figure at all, as an older plugin sent it", [reply([{ name: "Porch PIR", battery: 12, now: 12 }, { name: "Gate PIR", battery: 9, now: 9 }]), reply([{ name: "Porch PIR", battery: 12, now: 12 }, { name: "Gate PIR" }])], [["2 batteries are running low: Porch PIR 12% and Gate PIR 9%."], ["2 batteries are running low: Porch PIR and Gate PIR. 20% or under in the last two days, or the device says so itself."]]);
    checkIs("no level is said when the list is not the one that was counted", low([{ name: "Porch PIR", battery: 12, now: 12 }], 3), "20% or under in the last two days, or the device says so itself.");
}

console.log("\nmoney");
{
    const econ = (imported, sold) => ({ economics: { today_actual: { actual_cost_gbp: imported, import_cost_gbp: imported, export_revenue_gbp: sold, grid_alone_gbp: 4, saved_gbp: 4 - imported + sold } } });
    const labels = [[1, 1.004], [1, 1.02], [1, 0.5], [1, 0]].map(([i, s]) => (H.money(econ(i, s), NOW) || {}).paidLabel);
    check("\u201cEarned\u201d begins at a penny", labels[0] !== "Earned", JSON.stringify(labels));
}

console.log("\nthe voltage on Power flow, and the battery manager's words");
{
    checkEq("words that only hold those of another state are left as they are", [W.reason("waiting - it is outside the flux windows")], ["Waiting: it is outside the flux windows."]);
    check("a share kept back may have a tenth", /keeping 51\.5% in the battery/.test(W.reason("peak window - selling 2 kWh, holding 51.5% back")), W.reason("peak window - selling 2 kWh, holding 51.5% back"));
}

console.log("\nNight check");
{
    const json = { rooms: { Hall: { lights: [1, 2] }, Study: { lights: [2, 3] } } }, lamp = (id, name, on, more = {}) => relay(id, name, on, {}, more), when = { at: () => null };
    const none = l => D.noLights(l, json, NOW, false, false), call = l => D.lightsOn(l, json, null, NOW).map(x => x.name);
    checkIs("a light that is disabled in Indigo is not one that does not answer", none([lamp(1, "Hall Lamp", false), lamp(2, "Porch Light", true, { ...offline, enabled: false })]), "No lights are on.");
    checkIs("one that two rooms list is one", none([lamp(1, "Hall Lamp", false), lamp(2, "Porch Light", true, offline), lamp(3, "Study Lamp", false)]), "No lights are on, but the porch light is not answering.");
    checkEq("a lamp's plug is not called by the name of another lamp", [call([lamp(1, "Hall Lamp Plug", true), lamp(3, "Study Lamp", true)]), call([lamp(1, "Hall Lamp Plug", true), lamp(3, "Hall Lamp", false)])], [["Hall Lamp", "Study Lamp"], ["Hall Lamp Plug"]]);
    checkEq("two lamps\u2019 plugs that would read the same keep their whole names", call([lamp(1, "Hall Lamp Plug", true), lamp(2, "Hall Lamp Socket", true)]), ["Hall Lamp Plug", "Hall Lamp Socket"]);
    checkEq("a lamp known only by what was last sent to it is not on the list, however its number is written", [1, "1"].map(id => D.lightsOn([lamp(1, "Hall Lamp", true), lamp(2, "Porch Light", true)], { rooms: { Hall: { lights: [1, 2], openLoop: [id] } } }, null, NOW).map(x => x.name)), [["Porch Light"], ["Porch Light"]]);
    const cam = (name, t) => ({ id: 1, name, enabled: true, deviceTypeId: "dahuaDetection", address: "192.0.2.7", states: { lastDetection: t } });
    checkEq("a time that has not come is no sighting", [D.lastSeen([cam("Drive Person", stamp(NOW + 13 * HOUR))], NOW, {}).length, D.lastSeen([cam("Drive Person", stamp(NOW - HOUR))], NOW, {}).length], [0, 1]);
    checkEq("somebody seen at the doorbell has not pressed it", D.lastSeen([cam("Doorbell Person", stamp(NOW - HOUR))], NOW, {}).map(x => x.name), ["Doorbell: somebody"]);
    const def = { rooms: { Hall: { motion: [5] }, Study: { motion: [6] } } }, say = (a, b) => { const list = [a, b], byId = { 5: a, 6: b }, rooms = H.rooms(list, def, { nowMs: NOW }); return D.roomsAnswer({ kind: "site", title: "Home", line: [] }, D.house(rooms, def, byId, when, NOW), rooms).title; };
    const longAgo = on => { const d = sensor(5, "Hall Presence", on, { lastSeen: NOW - 5 * HOUR }); return [D.movement({ motion: [5] }, { 5: d }, when, NOW), card([d], { motion: [5] })]; };
    checkEq("a sensor that has said nothing for hours still says that somebody is there, as on Home, and no longer that nobody is", [longAgo(true)[0], longAgo(true)[1], longAgo(false)[0]], [{ now: true, there: true }, "Occupied", null]);
    checkEq("every room is quiet only when every sensor can be read", [say(seeing(5, "Hall Motion", false), seeing(6, "Study Motion", false)), say(seeing(5, "Hall Motion", false), sensor(6, "Study Motion", false, {}, offline))], ["Every room is quiet.", "Two rooms."]);
}

console.log("\nWhat\u2019s on");
{
    const read = (list, json = null) => V.read(list, json, NOW), groups = l => read(l).map(t => V.groupOf(t));
    checkEq("a plug that its own setting holds on is known by the word as well", [true, "True", "true", "False", undefined].map(v => T.lockedOn(relay(1, "Den Plug", true, { meteringOnlyMode: v }))), [true, true, true, false, false]);
    checkIs("the total does not \u201calso count the lights\u201d when they draw nothing", V.alsoCounts(V.place(read([plug(1, "Den Reading Lamp", 0), plug(2, "Den Kettle Plug", 40)], { rooms: { Den: { lights: [1], plugs: [2] } } }))), "");
    checkEq("what must stay on and does not answer is not said to be off", saying({ mustStayOn: [1] }, () => [groups([relay(1, "Den Freezer Plug", false, {}, offline)]), groups([relay(1, "Den Freezer Plug", false)])]), [["silent"], ["down"]]);
    checkEq("a plug that names itself is there still", saying({ poweredBy: { 2: 2 } }, () => read([plug(2, "Den Kettle Plug", 40)]).map(t => t.name)), ["Den Kettle Plug"]);
}

console.log("\na room's own page");
{
    const warm = sensor(1, "Den Motion Thermometer", null, { temperature: 19 }, { supportsOnState: false });
    const r = await openRoom({ motion: [1], lights: [2] }, [warm, relay(2, "Den Lamp", false)], { name: "Den" });
    await r.pass(300);
    check("a thermometer sees nobody, whatever its name", !/nobody|movement|quiet/i.test(r.text("#ans-title")), r.text("#ans-title"));
    // A presence sensor in the list for its temperature sees nobody, so the folded line does not say that it does.
    const many = await openRoom({ sensors: [1], motion: [2, 3, 4, 5, 6, 7, 8] }, [sensor(1, "Den Presence Temperature", null, { temperature: 19, humidity: 50 }, { supportsOnState: false })].concat([2, 3, 4, 5, 6, 7, 8].map(id => seeing(id, "Den Motion " + id, false))), { name: "Den" });
    await many.pass(300);
    check("nor is it one of those that see nobody", /No movement at /.test(many.text("#groups")) && !/Nobody seen/.test(many.text("#groups")), many.text("#groups").slice(0, 300));
    const t = await openRoom({ plugs: [1, 2] }, [plug(1, "Den TV Plug", 80), plug(2, "Den Kettle Plug", 40)], { name: "Den" });
    await t.pass(300);
    check("a TV among the plugs is called by its name, without \u201cPlug\u201d", /TV Den TV On, using 80 W|TV TV On, using 80 W/.test(t.text("#groups")), t.text("#groups").slice(0, 160));
}

await done("said in each case");
