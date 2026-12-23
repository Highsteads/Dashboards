// Filename:    tests/test_heating_view.mjs
// Description: The Heating page's words and sums (heating-view.js): what its
//              sentence says of the radiators, the house's average, a Boost and
//              the summer shut-off; the order of the cards; the changes the
//              timetable makes in the next twelve hours; and a radiator's own
//              page. They are asked of the module as the page loads it, after
//              the shared controls, in a made-up house at noon on a Tuesday.
//
//              What is said once is a rule: "heating" is the shared controls'
//              word (DashTile.zone.calling), what a room is meant to be at is
//              theirs too (DashTile.zone.meant), and no answer may say more
//              than has been read.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { DAY, HOUR, MIN, NOW, openControls, radiator, stamp, week } from "./lib/controls.mjs";

const p = await openControls({ devices: [], draw: () => "", scripts: ["home-view", "heating-view"] });
const V = p.win.HeatingView, Z = p.win.DashTile.zone;
const HOT = { hvacHeaterIsOn: true, heatDemand: 60 }, SILENT = { trvStatus: "silent" };
const words = line => line.map(x => x.t).join("");
const list = (devices, rooms, floors) => V.zones(devices, rooms && { rooms }, floors);
const status = more => ({ ok: true, serverNow: NOW / 1000, boostExpiry: null, boostHours: null, boostRooms: [], handHolds: [], summerExpiry: null, ...more });
// The page's order: the controller's reply to the shared controls, then the words.
const answer = (l, o = {}) => {
    const reply = o.reply || null, t = V.timers(reply, NOW, NOW);
    Z.setStatus(reply);
    const a = V.answer({ list: l, now: NOW, status: t, boosted: t.boost && V.boostRooms(reply, l, NOW), summer: V.summer(l, NOW, true), rooms: o.rooms || [], outside: o.outside || "" });
    return { ...a, says: words(a.line) };
};
const hall = (more, set = 17, reads = 17.4) => radiator(1, "Hall Radiator", reads, set, more), kitchen = (more, set = 17, reads = 19) => radiator(2, "Kitchen Radiator", reads, set, more),
    study = (more, set = 17, reads = 16.2) => radiator(3, "Study Radiator", reads, set, more), loft = (more, set = 17, reads = 18) => radiator(4, "Loft Radiator", reads, set, more);
const HOUSE = { Hall: { radiators: [1] }, Kitchen: { radiators: [2] }, Study: { radiators: [3] }, Loft: { radiators: [4] } };

console.log("\nwhich radiators there are");
{
    const devices = [radiator(10, "Bedroom 10 Radiator", 17, 17), radiator(12, "Bedroom 2 Radiator", 17, 17), hall(), kitchen(), radiator(9, "Shed Thermostat", 5, 5)];
    devices[3].enabled = false;
    const all = list(devices, { Up: { radiators: [10, 12] }, Hall: { radiators: [1, 77] }, Loft: { radiators: [12] } }, ["1"]);
    checkEq("the ones the rooms name, by name and number, without the word every one of them ends in", all.map(z => z.name), ["Bedroom 2", "Bedroom 10", "Hall"]);
    checkEq("each in its room, and only a floor is marked as one", all.map(z => [z.room, z.floor]), [["Up", false], ["Up", false], ["Hall", true]]);
    checkEq("with no list of rooms, every device that measures and can be set, a disabled one too", list(devices).map(z => z.name), ["Bedroom 2", "Bedroom 10", "Hall", "Kitchen", "Shed"]);
    checkEq("nothing at all", [V.zones(null, null, null), V.zones([], { rooms: {} })], [[], []]);
}
{
    const heats = hall(HOT), rests = kitchen(), old = study({ temperatureSeenEpoch: (NOW - 5 * HOUR) / 1000 }), gone = loft(SILENT), off = radiator(5, "Attic Radiator", 17, 17, {}, { enabled: false });
    const mute = radiator(6, "Porch Thermostat", 17, 17); delete mute.states.heatDemand; delete mute.states.hvacHeaterIsOn;
    const l = list([heats, rests, old, gone, off, mute]);
    checkEq("how each stands", Object.fromEntries(l.map(z => [z.name, V.standing(z.d, NOW)])),
        { Attic: "off", Hall: "heating", Kitchen: "resting", Loft: "silent", Porch: "mute", Study: "silent" });
    checkEq("those that heat first, then those that cannot be read, then by name, the disabled last", V.order(l, NOW).map(z => z.name), ["Hall", "Loft", "Study", "Kitchen", "Porch", "Attic"]);
    checkEq("while a finger is at work every card stays where it is, and a new one comes last", V.order(l, NOW, [2, 1, 4, 5, 6]).map(z => z.name), ["Kitchen", "Hall", "Loft", "Attic", "Porch", "Study"]);
}

console.log("\nthe answer, with nothing running but the timetable");
{
    const cool = [hall(), kitchen(), study(), loft()], at = (...hot) => list(cool.map(d => hot.includes(d.id) ? { ...d, states: { ...d.states, ...HOT } } : d), HOUSE);
    checkEq("who asks for heat, and where", [[], [3], [1, 3], [1, 2, 3], [1, 2, 3, 4]].map(ids => answer(at(...ids)).title),
        ["No radiators are heating.", "One radiator is heating, in the Study.", "Two radiators are heating, in the Hall and the Study.",
            "Three radiators are heating, in the Hall, Kitchen and Study.", "Every radiator is heating."]);
    const more = [1, 2, 3, 4, 5, 6].map(n => radiator(n, "Bedroom " + n + " Radiator", 17, 17, n < 5 ? HOT : {}));
    checkIs("more than three rooms are counted, not named", answer(list(more, Object.fromEntries(more.map((d, i) => ["Bedroom " + (i + 1), { radiators: [d.id] }])))).title, "Four of six radiators are heating.");
    checkIs("two in one room", answer(list(more.map((d, i) => ({ ...d, states: { ...d.states, ...(i < 2 ? HOT : { hvacHeaterIsOn: false, heatDemand: 0 }) } })), { Lounge: { radiators: [1, 2] }, Hall: { radiators: [3, 4, 5, 6] } })).title,
        "Two radiators are heating, both in the Lounge.");
    checkIs("three rooms have one 'the' between them, unless one of them takes none", answer(list([hall(HOT), kitchen(HOT), { ...study(HOT), name: "Bedroom 1 Radiator" }, loft()], { ...HOUSE, Study: undefined, "Bedroom 1": { radiators: [3] } })).title,
        "Three radiators are heating, in Bedroom 1, the Hall and the Kitchen.");
    checkIs("a room with a number or a name of its own has no 'the'", answer(list(more.slice(3, 5), { "Bedroom 4": { radiators: [4] }, "Alex's room": { radiators: [5] } })).title, "One radiator is heating, in Bedroom 4.");
    checkIs("three in one room", answer(list(more.map((d, i) => ({ ...d, states: { ...d.states, ...(i < 3 ? HOT : { hvacHeaterIsOn: false, heatDemand: 0 }) } })), { Lounge: { radiators: [1, 2, 3] }, Hall: { radiators: [4, 5, 6] } })).title, "Three radiators are heating, all in the Lounge.");
    checkIs("without the rooms, and more than three", answer(list(more)).title, "Four of six radiators are heating.");
    checkIs("without the rooms, by their own names", answer(list(cool.map(d => d.id < 3 ? { ...d, states: { ...d.states, ...HOT } } : d))).title, "Two radiators are heating: Hall and Kitchen.");
}
{
    const l = list([hall(), kitchen(), study()], HOUSE), room = (temp, more) => ({ name: "R", temp, ...more });
    const says = (rooms, outside) => answer(l, { rooms, outside }).says;
    checkIs("the average is of the rooms that measure their own air", says([room(18), room(20), room(17.2), room(30, { marked: true }), room(2, { outside: true }), room(9, { unheated: true }), room(null)], "2.6°"),
        "The house averages 18.4° and it is 2.6° outside.");
    checkIs("a house that measures it in one room only says which", says([{ name: "Lounge", temp: 19.5 }], ""), "It is 19.5° in the Lounge.");
    checkIs("and outside", says([{ name: "Lounge", temp: 19.5 }], "2.6°"), "It is 19.5° in the Lounge and 2.6° outside.");
    checkIs("none does: it is made from the radiators, and says so", says([], "-1.2°"), "The house averages 17.5° at its radiators and it is -1.2° outside.");
    checkEq("its figures are the parts in bold", answer(l, { rooms: [], outside: "3°" }).line.filter(x => x.b).map(x => x.t), ["17.5°", "3°"]);
}
{
    const l = (...d) => list(d, HOUSE), cannot = "Cannot tell if any radiator is heating.";
    checkEq("one that is silent is not counted as cold, and is named", [answer(l(hall(HOT), kitchen(), study(SILENT))).title, answer(l(hall(HOT), kitchen(), study(SILENT))).says],
        ["One radiator is heating, in the Hall.", "The house averages 18.2° at its radiators. The Study radiator is not answering."]);
    checkIs("three or more are counted", answer(l(hall(), kitchen(SILENT), study(SILENT), loft(SILENT))).says, "It is 17.4° at the radiator. Three radiators are not answering.");
    // A valve can answer for days while its temperature stands still: it is not silent, and its figure is not now.
    const late = { temperatureSeenEpoch: (NOW - 10 * HOUR) / 1000, lastSeen: stamp(NOW - MIN) };
    checkIs("one that answers and sends no temperature", answer(l(hall(), kitchen(), study(late))).says, "The house averages 18.2° at its radiators. The Study radiator has sent no temperature for hours.");
    checkIs("beside one that does not answer", answer(l(hall(), kitchen(), study(late), loft(SILENT))).says, "The house averages 18.2° at its radiators. The Loft radiator is not answering. The Study radiator has sent no temperature for hours.");
    checkEq("none can be read: that is the answer, and why", [answer(l(hall(SILENT), kitchen(SILENT), study(SILENT))).title, answer(l(hall(SILENT), kitchen(SILENT), study(SILENT))).says], [cannot, "No radiator is answering."]);
    checkEq("a house with no radiators is not told that none heats, but where they are chosen", [answer([]).title, answer([]).says], ["There is no heating to show.", "Radiators and thermostats are chosen on the Settings page, under Rooms."]);
    const off = l(hall(), kitchen()).map(z => ({ ...z, d: { ...z.d, enabled: false } }));
    checkEq("disabled in Indigo", [answer(off).title, answer(off.slice(0, 1)).title], ["Every radiator is disabled in Indigo.", "The Hall radiator is disabled in Indigo."]);
}

{
    const l = list([hall(HOT), kitchen()], HOUSE), a = V.answer({ list: l, now: NOW, stopped: NOW + 5 * MIN, status: V.timers(null, 0, NOW), rooms: [] });
    checkEq("the readings have stopped: nothing is said of now, but when the last came", [a.title, words(a.line)], ["Cannot tell: the readings have stopped.", "What is below was read at noon."]);
}

console.log("\na house with one thermostat, and one with a floor");
{
    const stat = (more, name = "Hall Thermostat") => { const d = radiator(1, name, 19.4, 20, { hvacHeaterIsOn: false, ...more }); ["trvStatus", "trvBattery", "timetableData", "gatewayStatus", "heatDemand"].forEach(k => delete d.states[k]); return d; };
    const one = d => answer(list([d], { Hall: { radiators: [1] } }));
    checkEq("the heating runs or it does not, and there is no average", [one(stat({ hvacHeaterIsOn: true })).title, one(stat()).title, one(stat()).says], ["The heating is running.", "The heating is not running.", "It is 19.4° inside."]);
    const mute = stat(); delete mute.states.hvacHeaterIsOn;
    checkEq("one that never says whether it heats: how warm it is, and no more", [one(mute).title, one(mute).says], ["It is 19.4° inside.", ""]);
    checkIs("its heading", V.heading(V.radiators(list([stat()]))), "Thermostat");
    const gone = stat(); gone.states.gatewayStatus = "offline";
    checkEq("one that cannot be read", [one(gone).title, one(gone).says], ["Cannot tell if the heating is running.", "The Hall thermostat is not answering."]);
    const five = [1, 2, 3, 4, 5].map(n => ({ ...stat({ hvacHeaterIsOn: n < 5 }, "Bedroom " + n + " Thermostat"), id: n })), rooms = Object.fromEntries(five.map(d => ["Bedroom " + d.id, { radiators: [d.id] }]));
    checkEq("five thermostats and no radiator: where it runs, or in how many rooms", [answer(list(five.slice(2), rooms)).title, answer(list(five, rooms)).title], ["The heating is running, in Bedroom 3 and Bedroom 4.", "The heating is running in four of five rooms."]);
    const floor = radiator(9, "Bathroom Floor Heating", 7.5, 14, HOT), l = list([hall(), kitchen(), floor], { ...HOUSE, Bathroom: { radiators: [9] } }, [9]);
    checkEq("a floor's own thermostat is no radiator: not in the count, the average or the heading", [V.radiators(l).length, V.heading(V.radiators(l)), answer(l).title], [2, "Radiators", "No radiators are heating."]);
    const two = list([hall(), floor, { ...floor, id: 10, name: "Hall Floor Heating" }], { ...HOUSE, Bathroom: { radiators: [9, 10] } }, [9, 10]);
    check("two of them", / The Bathroom Floor Heating and the Hall Floor Heating are on\.$/.test(answer(two).says), answer(two).says);
    check("one that is on is said", / The Bathroom Floor Heating is on\.$/.test(answer(l).says), answer(l).says);
    checkIs("a house with nothing but a floor is about that floor", answer(list([floor], { Bathroom: { radiators: [9] } }, [9])).title, "The heating is running.");
}

console.log("\nthe controller's timers");
{
    const t = (more, at = NOW, now = NOW, asking) => V.timers(status(more), at, now, asking), in48 = NOW / 1000 + 48 * 60;
    checkEq("nothing runs", [t().known, t().boost, t().bypass, t().holdMin], [true, null, null, 60]);
    checkEq("a Boost that runs: when it ends, how long is left and how long it was asked for", t({ boostExpiry: in48, boostHours: 1 }).boost, { endsMs: in48 * 1000, leftMs: 48 * MIN, hours: 1 });
    checkIs("counted on from the last answer", t({ boostExpiry: in48 }, NOW, NOW + 30000).boost.leftMs, 48 * MIN - 30000);
    checkEq("one that is over is none", [t({ boostExpiry: NOW / 1000 - 1 }).boost, t({ summerExpiry: NOW / 1000 }).bypass], [null, null]);
    // The phone's own clock is an hour slow; the answer came just now.
    checkIs("a phone whose clock is wrong counts right", t({ boostExpiry: in48 }, NOW - HOUR, NOW - HOUR).boost.leftMs, 48 * MIN);
    checkEq("an answer older than 40 seconds is not believed, unless one is being asked for", [t({}, NOW, NOW + 41000).known, t({}, NOW, NOW + 41000, true).known, V.timers(null, 0, NOW).known, V.timers({ ok: false }, NOW, NOW).known, V.timers({ ok: true }, NOW, NOW).known],
        [false, true, false, false, false]);
    checkIs("an hour and one minute", V.lasts(61 * MIN), "1 hour 1 minute");
    checkEq("time left as a person says it", [20000, 60000, 61000, 48 * MIN, 60 * MIN, 80 * MIN, 120 * MIN, 23 * HOUR + 59 * MIN].map(V.lasts),
        ["less than a minute", "less than a minute", "2 minutes", "48 minutes", "1 hour", "1 hour 20 minutes", "2 hours", "23 hours 59 minutes"]);
    const rule = "Stops only for an open window or outside door, or if you are away.", where = " The rooms are chosen in EvoHomeControl.";
    checkEq("what stops a Boost, and the one room with a rule of its own", [["Hall"], ["Hall", "Conservatory"]].map(l => V.boostRule(l.map(name => ({ name })))),
        [rule + where, rule + " The Conservatory is left out while its sliding door is shut." + where]);
    checkEq("how long a change made by hand holds, and nothing is promised where the owner chose none", [60, 120, 90, 0].map(V.holdWords),
        ["A change holds for an hour", "A change holds for 2 hours", "A change holds for 90 minutes", ""]);
}

console.log("\na Boost: what is really set, and who says so");
{
    const room = (id, name, more) => ({ id, room: name, target: 22, requested: 22, held: null, byHand: false, until: null, at: NOW / 1000 - 60, ...more });
    const on = (rooms, more) => status({ boostExpiry: NOW / 1000 + 45 * 60, boostHours: 1, boostRooms: rooms, ...more });
    const say = (devices, rooms, now = NOW) => { const r = V.boostRooms(on(rooms), list(devices, HOUSE), now); return { ...r, words: r.lines.map(x => x.name + ": " + x.words) }; };
    const four = set => [hall({}, set), kitchen({}, set), study({}, set), loft({}, set)], names = ["Hall", "Kitchen", "Study", "Loft"].map((n, i) => room(i + 1, n));

    let a = answer(list(four(22), HOUSE), { reply: on(names) });
    checkEq("every room shows 22: so does the answer", [a.title, a.says], ["Every room is on boost until 12:45pm.", "The house averages 17.7° at its radiators."]);
    checkEq("a Boost that covers some of the rooms is not every room", [[1], [1, 2]].map(ids => answer(list(four(22), HOUSE), { reply: on(names.filter(r => ids.includes(r.id))) }).title),
        ["The Hall is on boost until 12:45pm.", "Two radiators are on boost until 12:45pm."]);
    const held = names.map(r => (r.id === 3 ? { ...r, held: "a window is open", requested: 12 } : r)), some = [hall({}, 22), kitchen({}, 22), study({}, 12), loft({}, 22)];
    checkIs("one it holds back is named", answer(list(some, HOUSE), { reply: on(held) }).title, "Three radiators are on boost until 12:45pm, but not the Study.");
    checkIs("two", answer(list([hall({}, 22), kitchen({}, 22), study({}, 12), loft({}, 12)], HOUSE), { reply: on(held.map(r => (r.id === 4 ? { ...r, held: "a window is open", requested: 12 } : r))) }).title,
        "Two radiators are on boost until 12:45pm, but not the Study or the Loft.");
    checkIs("none", answer(list(four(12), HOUSE), { reply: on(names.map(r => ({ ...r, held: "nobody is at home", requested: 12 }))) }).title, "Boost is on until 12:45pm, but no room is boosted.");
    a = answer(list([hall({}, 22), kitchen(), study(), loft()], HOUSE), { reply: on(names) });
    checkEq("some do not show it yet: nothing is claimed for them", [a.title, a.says], ["Boost is on until 12:45pm.", "One of four radiators shows 22° so far. The house averages 17.7° at its radiators."]);
    checkIs("two of them", answer(list([hall({}, 22), kitchen({}, 22), study(), loft()], HOUSE), { reply: on(names) }).says, "Two of four radiators show 22° so far. The house averages 17.7° at its radiators.");
    checkIs("a boost of one room", answer(list(four(17), HOUSE), { reply: on(names.slice(0, 1)) }).says, "Its radiator does not show 22° yet. The house averages 17.7° at its radiators.");
    checkIs("more than two that it holds back are counted", answer(list([hall({}, 22), kitchen({}, 12), study({}, 12), loft({}, 12)], HOUSE), { reply: on(names.map(r => (r.id > 1 ? { ...r, held: "a window is open", requested: 12 } : r))) }).title,
        "The Hall is on boost until 12:45pm, and three are not.");
    checkIs("none does yet", answer(list(four(17), HOUSE), { reply: on(names) }).says, "None of four radiators shows 22° yet. The house averages 17.7° at its radiators.");
    checkIs("before the controller has said a word of the rooms", answer(list(four(17), HOUSE), { reply: on([]) }).title, "Boost is on until 12:45pm.");
    a = answer(list([hall({}, 22), kitchen(SILENT, 22), study(), loft()], HOUSE), { reply: on(names) });
    check("a silent radiator is no proof, though its last setting reads 22, and nobody waits for it", a.title === "Boost is on until 12:45pm." && a.says.startsWith("One of three radiators shows 22° so far."), a.title + " " + a.says);
    a = answer(list([hall({}, 22), kitchen(SILENT, 22), study({}, 22), loft({}, 22)], HOUSE), { reply: on(names) });
    checkEq("the others are counted, and it is named", [a.title, a.says.replace(/.*radiators\. /, "")], ["Three radiators are on boost until 12:45pm.", "The Kitchen radiator is not answering."]);
    checkIs("not one of them answers", answer(list([hall(SILENT, 22), kitchen(SILENT, 22)], HOUSE), { reply: on(names.slice(0, 2)) }).title, "Boost is on until 12:45pm, but none of its radiators is answering.");

    let r = say(some, held);
    checkEq("the rooms it could not boost, and why", [r.on, r.without, r.words], [["Hall", "Kitchen", "Loft"], ["Study"], ["Study: not boosted, because a window is open. It is set to 12°"]]);
    r = say([hall({}, 19), kitchen({}, 17)], [room(1, "Hall", { byHand: true, requested: null, until: NOW / 1000 + 40 * 60 }), room(2, "Kitchen", { byHand: true, requested: null, holdEnded: true })]);
    checkEq("one set by hand keeps its own", [r.without, r.words], [["Hall", "Kitchen"], ["Hall: set by hand to 19° until 12:40pm, so the boost leaves it alone", "Kitchen: set by hand to 17°. That is over, so the next heating check takes it back"]]);
    checkEq("one set by hand that cannot be heard: what the controller has of it, if it has anything", [19, null].map(v => say([hall(SILENT, 17)], [room(1, "Hall", { byHand: true, requested: v })]).words[0]),
        ["Hall: set by hand to 19° until it is changed, so the boost leaves it alone", "Hall: set by hand until it is changed, so the boost leaves it alone"]);
    r = say([hall({}, 17), kitchen({}, 17), study(SILENT, 22)], [room(1, "Hall"), room(2, "Kitchen", { requested: null }), room(3, "Study")]);
    checkEq("the ones that have not taken it", [r.waiting, r.silent, r.words], [2, 1, ["Hall: 22° was sent, not confirmed yet", "Kitchen: waits for the next heating check", "Study: 22° was sent, but it does not answer"]]);
    r = say([study({ temperatureSeenEpoch: (NOW - 10 * HOUR) / 1000, lastSeen: stamp(NOW - MIN) }, 22)], [room(3, "Study")]);
    checkEq("one that answers, and sends no temperature, is believed about its setting", [r.on, r.words], [["Study"], []]);
    r = say(four(17), names);
    checkEq("just after it starts, one line for them all", r.words, ["Hall, Kitchen, Study and Loft: 22° was sent, not confirmed yet"]);
    const both = more => say([hall({}, 19), kitchen({}, 19), study(SILENT), loft(SILENT)], names.map(x => ({ ...x, ...(x.id < 3 ? more : { requested: null }) }))).words;
    checkEq("two or more of which the same is true are spoken of as several", [both({ byHand: true, requested: null })[0], both({ byHand: true, requested: null, holdEnded: true })[0], both({ held: "a window is open", requested: 19 })[0], both({ requested: null })],
        ["Hall and Kitchen: set by hand to 19° until they are changed, so the boost leaves them alone", "Hall and Kitchen: set by hand to 19°. That is over, so the next heating check takes them back",
            "Hall and Kitchen: not boosted, because a window is open. They are set to 19°", ["Hall and Kitchen: wait for the next heating check", "Study and Loft: they do not answer"]]);
    const many = Array.from({ length: 13 }, (_, i) => radiator(i + 20, "Room " + (i + 1) + " Radiator", 17, 17));
    checkIs("more than nine are counted", V.boostRooms(on(many.map(d => room(d.id, d.name))), list(many), NOW).lines[0].name, "13 radiators");
    checkEq("the controller has not looked for a while: that is said", [say(four(22), names).checked, say(four(22), names, NOW + 12 * MIN).checked], ["", "The heating was last checked at 11:59am, so this may have changed."]);
    checkEq("a room this page does not know has the controller's own name", say([], [room(77, "Cellar", { held: "a window is open.", requested: null })]).words, ["Cellar: not boosted, because a window is open"]);
    checkEq("no word of the rooms", [V.boostRooms(on([]), [], NOW).count, V.boostRooms(null, [], NOW).count, V.boostRooms({ boostRooms: [null] }, [], NOW).count], [0, 0, 0]);
}

console.log("\nthe summer shut-off, read from what it does");
{
    const end = NOW + 12 * HOUR + 91 * 24 * HOUR, shut = { zoneMode: "temporary override", zoneOverrideUntil: stamp(end) };
    const all = (...more) => list([hall(shut, 8), kitchen(shut, 8), study(shut, 8), ...more], HOUSE);
    let a = answer(all(), { outside: "21.4°" });
    checkEq("the answer", [a.title, a.says], ["The heating is off for the summer.", "Every radiator is held at 8° until 24 March 2027. The house averages 17.5° at its radiators and it is 21.4° outside."]);
    a = answer(all(loft({ zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + HOUR) }, 18)));
    check("one of them out of step, drying a room, is named", a.title === "The heating is off for the summer." && a.says.startsWith("The radiators are held at 8° until 24 March 2027, all but the Loft."), a.title + a.says);
    const two = { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 2 * HOUR) };
    checkIs("away for the day: the same setting, for two hours at a time", answer(list([hall(two, 8), kitchen(two, 8), study(two, 8)], HOUSE)).title, "No radiators are heating.");
    checkIs("one valve turned down for good is no shut-off", answer(list([hall(shut, 8), kitchen(), study()], HOUSE)).title, "No radiators are heating.");
    checkIs("nor is it said where there is no controller", V.summer(all(), NOW, false), null);
    checkIs("one held until another midnight is not the rule", V.summer(list([hall({ ...shut, zoneOverrideUntil: stamp(NOW + 36 * HOUR) }, 8), kitchen(shut, 8), study(shut, 8), loft(shut, 8)], HOUSE), NOW, true).others.join(), "Hall");
    const till = { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 6 * HOUR + 30 * MIN) };
    checkIs("nor a hold that ends at another time than midnight, however long", V.summer(list([hall(till, 8), kitchen(till, 8), study(till, 8)], HOUSE), NOW, true), null);
    // The bypass is on: the controller gives the radiators back to their timetable.
    checkIs("bypassed, the rooms have their timetable again", answer(list([hall(HOT), kitchen(), study()], HOUSE), { reply: status({ summerExpiry: NOW / 1000 + 3600 }) }).title, "One radiator is heating, in the Hall.");
}

console.log("\nchanges ahead: the timetable's, as the cards have them");
{
    const says = (devices, reply, now = NOW, rooms = HOUSE) => { Z.setStatus(reply || null); return V.ahead(list(devices, rooms), now, V.timers(reply, now, now).boost).map(r => r.time + " " + r.says.join("; ")); };
    checkEq("rooms that go to the same figure at the same minute are one line", says([hall(), kitchen(), study({ timetableData: week([[0, 16], [1020, 20], [1290, 15]]) })]),
        ["5pm Study to 20°", "9:30pm Hall and Kitchen to 16°; Study to 15°"]);
    checkEq("all of them", says([hall(), kitchen(), study()]), ["9:30pm Every radiator to 16°"]);
    checkEq("a minute has one name, here and on the cards: a hold that ends at 12:29 and some seconds", says([hall({ timetableData: week([[0, 16], [1290, 15]]) }, 21)], status({ handHolds: [{ id: 1, room: "Hall", until: NOW / 1000 + 29 * 60 + 40 }] })), ["12:29pm Hall to 16°", "9:30pm Hall to 15°"]);
    const many = Array.from({ length: 13 }, (_, i) => radiator(i + 20, "Room " + (i + 1) + " Radiator", 17, 17));
    checkEq("more than nine rooms at one minute are counted", says(many.concat(study({ timetableData: "" })), null, NOW, null), ["9:30pm 13 radiators to 16°"]);
    checkEq("twelve hours and no more: midnight is the first minute left out", says([hall({ timetableData: week([[0, 16], [721, 19], [1439, 17]]) })]), ["12:01pm Hall to 19°", "11:59pm Hall to 17°"]);
    checkEq("a room of two radiators by the room's name, one of them by its own", [says([radiator(1, "Lounge Left Radiator", 17, 17), radiator(2, "Lounge Right Radiator", 17, 17), study({ timetableData: week([[0, 17]]) })], null, NOW, { Lounge: { radiators: [1, 2] }, Study: { radiators: [3] } }),
        says([radiator(1, "Lounge Left Radiator", 17, 17), radiator(2, "Lounge Right Radiator", 17, 17, { timetableData: week([[0, 17]]) })], null, NOW, { Lounge: { radiators: [1, 2] } })], [["9:30pm Lounge to 16°"], ["9:30pm Lounge Left to 16°"]]);
    const byHand = status({ handHolds: [{ id: 1, room: "Hall", until: NOW / 1000 + 45 * 60 }] });
    checkEq("a hold comes to its end, and the change that falls within it is not said", says([hall({ timetableData: week([[0, 16], [740, 19], [1290, 15]]) }, 21)], byHand), ["12:45pm Hall to 19°", "9:30pm Hall to 15°"]);
    checkEq("one that ends on the figure it held changes nothing", says([hall({}, 17)], byHand), ["9:30pm Hall to 16°"]);
    const boost = status({ boostExpiry: NOW / 1000 + 45 * 60, boostHours: 1, boostRooms: [{ id: 1, room: "Hall", target: 22, requested: 22, held: null, byHand: false, until: null, at: NOW / 1000 - 60 }] });
    checkEq("a Boost's end is one line, a change under it does not come, and a room it leaves alone keeps to its timetable",
        says([hall({ timetableData: week([[0, 16], [740, 19], [1290, 15]]) }, 22), kitchen({ timetableData: week([[0, 16], [740, 19]]) }, 16)], boost),
        ["12:20pm Kitchen to 19°", "12:45pm The boost ends, and its rooms go back to their timetable", "9:30pm Hall to 15°"]);
    checkEq("no timetable, no answer, disabled: nothing to say", [says([hall({ timetableData: "" })]), says([hall({ gatewayStatus: "offline" })]), says([{ ...hall(), enabled: false }]), says([])], [[], [], [], []]);
    const summer = { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 36 * HOUR) };
    checkEq("held for longer than that: nothing changes", says([hall(summer, 8)], status()), []);
}

console.log("\nthe coldest and the warmest");
{
    checkIs("each at its own radiator", V.extremes(list([hall(), kitchen(), study()], HOUSE), NOW), "At the radiators, the coldest is the Study, 16.2°, and the warmest the Kitchen, 19.0°.");
    checkEq("not of one, nor of what cannot be read, nor of a floor", [V.extremes(list([hall()], HOUSE), NOW), V.extremes(list([hall(), kitchen(SILENT)], HOUSE), NOW), V.extremes(list([hall(), kitchen()], HOUSE, [2]), NOW)], ["", "", ""]);
}

console.log("\na radiator's own page");
{
    const one = (d, air, reply) => { Z.setStatus(reply || null); const a = V.oneAnswer(list([d], HOUSE)[0], NOW, air); return [a.title, words(a.line)]; };
    checkEq("it is heating, with the room's own reading", one(hall(HOT, 19), 16.8), ["The Hall radiator is heating.", "It is 16.8° in the room, and it is meant to be 17°."]);
    checkEq("warm enough by the room, not by the radiator", one(hall({}, 17, 14), 18), ["The Hall radiator is not heating: it is warm enough.", "It is 18.0° in the room, and it is meant to be 17°."]);
    checkEq("no sensor in the room: whose reading it is", one(hall({}, 17, 15.1)), ["The Hall radiator is not heating.", "It is 15.1° at the radiator, and it is meant to be 17°."]);
    checkIs("set by hand", one(hall({}, 21), 18, status({ handHolds: [{ id: 1, room: "Hall", until: null }] }))[1], "It is 18.0° in the room, and it is set by hand to 21°.");
    checkEq("silent, disabled, turned off", [one(hall(SILENT))[0], one({ ...hall(), enabled: false })[0], one({ ...hall(), hvacMode: "Off" })[0]],
        ["The Hall radiator is not answering.", "The Hall radiator is disabled in Indigo.", "The Hall radiator is off."]);
    // What is still known of one that cannot be read: what it last read and when, and the room by its own sensor.
    checkEq("a silent or a disabled one: what it last read, and when", [one(hall(SILENT))[1], one({ ...hall(), enabled: false })[1], one(hall(SILENT), 18)[1]],
        ["It last read 17.4° at 11:51am.", "It last read 17.4° at 11:51am.", "It is 18.0° in the room, and the radiator last read 17.4° at 11:51am."]);
    const late = { temperatureSeenEpoch: (NOW - 10 * HOUR) / 1000, lastSeen: stamp(NOW - MIN) };
    checkEq("one that answers and has sent no temperature for hours is not said to be silent (3.73.5)", one(hall(late)), ["The Hall radiator has sent no temperature since 2am.", "It last read 17.4°."]);
    checkEq("nor of the room's own reading, where the radiator never read a thing", one(hall({ ...SILENT, temperatureInput1: 0, temperatureSeenEpoch: 0 }), 18), ["The Hall radiator is not answering.", "It is 18.0° in the room."]);
    const stat = (more, name = "Hall Thermostat") => { const d = radiator(1, name, 19.4, 20, more); ["trvStatus", "trvBattery", "timetableData", "heatDemand", "hvacHeaterIsOn"].forEach(k => { if (!more || more[k] === undefined) delete d.states[k]; }); return d; };
    checkEq("a thermostat is no radiator", [one(stat({ hvacHeaterIsOn: true })), one(stat({ gatewayStatus: "offline" }), 18)[1]],
        [["The Hall thermostat is heating.", "It is 19.4° at the thermostat, and it is set to 20°."], "It is 18.0° in the room, and the thermostat last read 19.4° at 11:51am."]);
    checkIs("one that measures nothing just now, and never says whether it heats", one(stat({ temperatureInput1: null }))[0], "The Hall thermostat gives no reading.");
    const floor = V.oneAnswer(list([{ ...stat({ hvacHeaterIsOn: false }, "Hall Floor Heating") }], HOUSE, [1])[0], NOW);
    checkEq("a floor's", [floor.title, words(floor.line)], ["The Hall Floor Heating is not heating.", "It is 19.4° at the floor, and it is set to 20°."]);
    checkEq("nor is one that never sent any", one(hall({ temperatureInput1: 0, temperatureSeenEpoch: 0 })), ["The Hall radiator is not heating.", "It gives no temperature, and it is meant to be 17°."]);
}
{
    const own = JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, d < 5 ? DAY : [[480, 19], [1410, 16]]])));
    const t = V.timetable(hall({ timetableData: own }), NOW);
    checkEq("the days that are alike together, today's first", t.map(g => [g.days, g.today]), [["Monday to Friday", true], ["Saturday and Sunday", false]]);
    checkEq("its changes, and the one in force now", t[0].times.map(x => [x.at, x.temp, x.now]), [["3am", "19°", false], ["9am", "17°", true], ["9:30pm", "16°", false]]);
    checkEq("at the week's end the other way round", V.timetable(hall({ timetableData: own }), NOW + 4 * 24 * HOUR).map(g => [g.days, g.today, g.times.map(x => x.now)]), [["Saturday and Sunday", true, [true, false]], ["Monday to Friday", false, [false, false, false]]]);
    const has = (d, ...at) => at.map(t => { const p = V.planned(d, t); return p && [p.temp, p.was]; });
    checkEq("what it has at a time, and had a quarter of an hour before", has(hall(), NOW - 10 * HOUR, NOW - 3 * HOUR - MIN, NOW - 3 * HOUR, NOW - 3 * HOUR + 14 * MIN, NOW - 3 * HOUR + 15 * MIN), [[16, 16], [19, 19], [17, 19], [17, 19], [17, 17]]);
    checkEq("a day's own, and the day before's until its first", has(hall({ timetableData: own }), NOW + 4 * 24 * HOUR, NOW + 4 * 24 * HOUR - 12 * HOUR), [[19, 19], [16, 16]]);
    checkEq("without a timetable nothing is said of one", has(hall({ timetableData: undefined }), NOW), [null]);
    checkEq("a change is in force from its own minute on", [NOW - 3 * HOUR - MIN, NOW - 3 * HOUR].map(t => V.timetable(hall(), t)[0].times.map(x => x.now)), [[true, false, false], [false, true, false]]);
    checkEq("before the first of the day none of today's is in force yet", V.timetable(hall(), NOW - 10 * HOUR)[0].times.map(x => x.now), [false, false, false]);
    checkEq("noon and midnight have names", V.timetable(hall({ timetableData: week([[0, 16], [720, 19], [750, 17]]) }), NOW)[0].times.map(x => x.at), ["midnight", "noon", "12:30pm"]);
    checkEq("days in words", [[0, 1, 2, 3, 4, 5, 6], [0, 2], [0, 1, 4, 5, 6], [5]].map(V.dayWords), ["Every day", "Monday and Wednesday", "Monday, Tuesday and Friday to Sunday", "Saturday"]);
    checkEq("none", [V.timetable(hall({ timetableData: "" }), NOW), V.timetableRead(hall(), NOW)], [[], ""]);
    checkIs("when it was read", V.timetableRead(hall({ timetableRead: "2026-12-22 03:15" }), NOW), "Read from the heating's own controller at 3:15am.");
}
{
    Z.setStatus(null);
    const rows = d => V.about(d, NOW).map(r => r.join(": "));
    checkEq("what else it says of itself", rows(hall({ trvBattery: 85, valvePosition: 41.6, humidityInput1: 47.2 }, 14)), ["Temperature measured: 9 minutes ago, at 11:51am", "Valve set to: 14°", "Valve open: 42%", "Humidity: 47%", "Valve battery: 85%"]);
    checkEq("nothing it does not say", rows(hall({ trvBattery: null })), ["Temperature measured: 9 minutes ago, at 11:51am", "Valve set to: 17°"]);
    checkEq("what it is set to is not said where the card says it already, nor of one that is not heard now", [hall({ timetableData: "" }), hall({ gatewayStatus: "offline" })].map(d => rows(d).join().includes("set to")), [false, false]);
    checkEq("a valve that has another name for how far it is open, and was heard from since it measured", rows(hall({ "valve-position": "20", trvBattery: null, lastSeen: stamp(NOW - MIN) })).slice(1), ["Last heard from: A minute ago, at 11:59am", "Valve set to: 17°", "Valve open: 20%"]);
    checkIs("one never read says never", rows(hall({ temperatureSeenEpoch: 0, temperatureSeen: "never", trvBattery: null }))[0], "Temperature measured: Never");
}

{
    const w = (id, name, more) => ({ id, name, enabled: true, states: { temperature: 2.6, humidity: 80, dewPoint: 0, lastUpdate: stamp(NOW - MIN), ...more } });
    const of = l => { const d = V.outsideSensor(l, NOW); return d ? d.name : null; };
    checkEq("the outside line of its chart is read from the sensor Home reads, and never from one indoors", [of([hall(), w(50, "Indoor Climate"), w(51, "Outdoor Weather")]), of([hall(), w(50, "Indoor Climate")]), of([]), of(null)], ["Outdoor Weather", null, null, null]);
    checkIs("one that has stopped is no reading of outside", of([w(51, "Outdoor Weather", { lastUpdate: stamp(NOW - 5 * HOUR) })]), null);
}

console.log("\na house in Fahrenheit");
{
    const f = (id, name, reads, set, more) => radiator(id, name + " Radiator", reads, set, { "setpointHeat.ui": set + " °F", temperatureUnit: "F", ...more });
    const l = list([f(1, "Hall", 63.3, 62), f(2, "Kitchen", 66.1, 62, HOT)], HOUSE);
    checkIs("its figures stand as they are", answer(l, { outside: "36.5°" }).says, "The house averages 64.7° at its radiators and it is 36.5° outside.");
    checkIs("its lowest setting is 46", V.summer(list([1, 2, 3].map(n => f(n, "R" + n, 70, 46, { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 36 * HOUR) }))), NOW, true).temp, 46);
}

done();
