// Filename:    tests/test_what_a_thing_is.mjs
// Description: The rules that say what a thing is and how it is told, which
//              every page shares (3.110.1): which plug is the TV's, when 0 watts
//              is no measurement, whether a fire heats, which place is outside,
//              and which of the cameras' sensors is the bell. Each case is one
//              that two readers of the pages found told wrongly on 23-12-2026.
//              Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_what_a_thing_is.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { HOUR, NOW, openControls, relay, sensor, stamp } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";

const p = await openControls({ devices: [], draw: () => "", scripts: ["nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view", "doors-view"] });
const T = p.win.DashTile, H = p.win.HomeView, D = p.win.DoorsView, FP = p.win.FloorPlanView, W = T.words;
const plug = (id, name, watts, more = {}) => relay(id, name, true, watts == null ? {} : { powerWatts: watts, voltage: 241 }, more);
const saying = (config, f) => { Object.assign(p.win.INDIGO_CONFIG, config); try { return f(); } finally { Object.keys(config).forEach(k => delete p.win.INDIGO_CONFIG[k]); } };
const card = (things, def, name = "Den") => H.rooms(things, { rooms: { [name]: def } }, { nowMs: NOW })[0].states.map(s => s.text).join(", ");

console.log("\nwhich plug is the TV's");
{
    const tv = names => names.filter(n => T.isTv(n));
    const are = ["Samsung TV", "Television", "Den Telly", "Den TV Plug", "Den TV Smart Plug 2", "Den TV Gen4", "Den TV Plug 192.0.2.9", "Den TV (Plug)", "TV 2", "TV Room TV Plug", "Den TV Power Meter",
        "Den TV Outlet", "Den TV Smart Switch", "Den TV Wall Plug", "Den TV Mains Plug", "Den TV Energy Monitor", "Den TV Plug S", "Den TV Shelly Plus 1PM", "Den TV Plug (Tasmota)", "LG OLED TV C2", "Samsung TV 55\"", "Samsung TV 55 inch"];
    checkEq("its name ends in the word, but for a plug's own words, a number, a model or a size", are.filter(n => !tv(are).includes(n)), []);
    checkEq("or the kind of thing comes first, and then only the room", tv(["TV Living Room", "TV - Den", "TV Bedroom 2", "TV Living Room Plug", "TV Room", "TV Room Plug", "TV Room 2", "TV Den Lamp"]), ["TV Living Room", "TV - Den", "TV Bedroom 2", "TV Living Room Plug"]);
    checkEq("what stands in a TV room, or beside the TV, is not one", tv(["TV Room Heater", "TV Room Fish Tank Plug", "TV Recorder", "TV Lamp", "TV Lamp Plug S", "TV Wall", "TV Backlight", "TV PS5", "TV LED2", "TV (Recorder)", "Apple TV", "Fire TV Plug", "TV Box", "TV Stick", "TV Soundbar"]), []);
    const def = { lights: [1], plugs: [2, 3], tv: [4] };
    const r = await openRoom(def, [relay(1, "Den Lamp", true), plug(2, "TV Room Heater Plug", 900), plug(3, "TV Room Fish Tank Plug", 40), plug(4, "Den TV Plug", 80)], {});
    await r.pass(300);
    checkEq("so in a room called TV Room no button for its TVs puts out the heater and the fish tank", [r.all("#groups h2").map(h => h.words), r.all("#groups .d-bulk").length], [["Lights", "TV", "Plugs"], 0]);
}

console.log("\n0 watts from what cannot measure");
{
    const at = (states, on = true) => T.watts(relay(1, "Hall Light", on, states));
    checkEq("a relay with no meter has the states of one, made as 0 and never written to", [at({ powerWatts: 0, voltage: 0 }), at({ powerWatts: "0.0", voltage: "0.0" }), at({ power: 0, curEnergyLevel: 0, accumEnergyTotal: 0 })], [null, null, null]);
    checkEq("a meter at rest has a voltage, or has counted something, or has neither state", [at({ powerWatts: 0, voltage: 241 }), at({ curEnergyLevel: 0, accumEnergyTotal: 3.2 }), at({ power: 0, voltage: 0, accumEnergyTotal: 3.2 }), at({ power: 0, voltage: 246, accumEnergyTotal: 0 }), at({ powerWatts: 0 })], [0, 0, 0, 0, 0]);
    checkEq("any other figure is a measurement", [at({ powerWatts: 7, voltage: 0 }), at({ powerWatts: -310, voltage: 0 })], [7, -310]);
    const bare = relay(1, "Den Pump Relay Plug", true, { powerWatts: 0, voltage: 0 });
    checkIs("so the card says that it is on, not that all is quiet", card([bare], { plugs: [1] }), "1 plug on");
    checkIs("and its row says On, not that it uses nothing", /d-state[^>]*>([^<]*)</.exec(T.row(bare, { now: NOW }))[1], "On");
}

console.log("\na plug named for a lamp, and one that feeds power in");
{
    checkEq("a lamp counts from a watt, anything else from ten", [["Den Reading Lamp Plug", 4], ["Den Reading Lamp Plug", 0.9], ["Den Clock Plug", 4], ["Den Clock Plug", 10]].map(([n, w]) => card([plug(1, n, w)], { plugs: [1] })), ["Reading lamp on", "Quiet", "Quiet", "Clock on"]);
    checkEq("a minus figure is at work, and is not called a use", [card([plug(1, "Den Balcony Panel Plug", -310)], { plugs: [1] }), card([plug(1, "Den Balcony Panel Plug", -310), plug(2, "Den Kettle Plug", 2000)], { plugs: [1, 2] }), card([plug(1, "Den Balcony Panel Plug", -4)], { plugs: [1] })], ["1 plug on", "2 plugs on", "Quiet"]);
    checkEq("a minus figure is written with its sign, and next to nothing is nothing", [W.watts(-310), W.watts(-1500), W.watts(-1), W.watts(-0.4)], ["\u2212310 W", "\u22121.50 kW", "\u22121 W", "nothing"]);
    const named = n => card([plug(1, n, 60)], { plugs: [1] });
    checkEq("a name that says only that it is a plug", ["Den Smart Plug 3", "Den Multi Plug", "Den Power Extension", "Den Extension Socket A", "Den Plug B", "Den Plug No 3"].map(named), Array(6).fill("1 plug on"));
    checkEq("one that says where it is, or whose", ["Den Front Left Plug", "Den Window Plug", "Den Door Plug", "Den Desk Plug", "Den Right-hand Plug", "Den Garden Plug", "Alex's Plug", "Den iMac Plug"].map(named), ["Front left plug on", "Window plug on", "Door plug on", "Desk plug on", "Right-hand plug on", "Garden plug on", "Alex's plug on", "iMac on"]);
}

console.log("\na freezer's plug that does not answer");
{
    const gone = (name, more) => T.quiet(relay(1, name, false, { deviceOnline: false }, more), NOW);
    checkEq("is not said to be off with its machine, whether or not it is marked as one that must stay on", ["Den Freezer Plug", "Den Fridge-Freezer Plug", "Den Kettle Plug"].map(n => T.withMachine(gone(n), false, n)), [false, false, true]);
    checkEq("the card says that it does not answer, on the plan and here", [card([relay(1, "Den Freezer Plug", false, { deviceOnline: false })], { plugs: [1] }), card([relay(1, "Den Kettle Plug", false, { deviceOnline: false })], { plugs: [1] })], ["A plug is not answering", "All off"]);
}

console.log("\nwhether a fire heats");
{
    const fire = (states, name = "Den Fire") => relay(1, name, true, { measuredState: "on", ...states }), says = (...a) => /d-state[^>]*>([^<]*)</.exec(T.row(fire(...a), { now: NOW }))[1];
    checkEq("by its own word, or by what it draws where nobody has said where the heater begins", [{ heavyLoad: "True" }, { heavyLoad: "False", measuredWatts: 1480 }, { heavyLoad: false, measuredWatts: 500 }, { heavyLoad: false, measuredWatts: 499 }, { heavyLoad: "False" }, { measuredWatts: 37 }, { heavyLoad: "" }, {}].map(s => T.fireHeats(fire(s))), [true, true, true, false, false, null, null, null]);
    checkEq("its row", [says({ heavyLoad: false, measuredWatts: 1480 }), says({ heavyLoad: false, measuredWatts: 37 }), says({ measuredWatts: 37 })], ["Heater on, using 1,480 W", "Flame only, using 37 W", "On, using 37 W"]);
    checkEq("a lamp of the same plugin has no flames", [says({ heavyLoad: false, measuredWatts: 12 }, "Den Corner Lamp"), says({ heavyLoad: "True", measuredWatts: 700 }, "Den Corner Lamp")], ["On, using 12 W", "On, using 700 W"]);
    checkIs("the card, with the plug it is on among the room's: the fire is told once", saying({ poweredBy: { 1: 2 } }, () => card([fire({ heavyLoad: false, measuredWatts: 1480 }), plug(2, "Den Fire Plug", 1480)], { fire: [1], plugs: [2] })), "Fire heater on");
    checkIs("also where nothing says which plug it is on, but the plug has its name", card([fire({ heavyLoad: false, measuredWatts: 37 }), plug(2, "Den Fire Plug", 37)], { fire: [1], plugs: [2] }), "Flames on");
    checkEq("one known only by what was last sent to it is not told, and then its plug is", [card([relay(1, "Den Fire", true), plug(2, "Den Fire Plug", 1480)], { fire: [1], plugs: [2], openLoop: [1] }), saying({ poweredBy: { 1: 2 } }, () => card([relay(1, "Den Stars", true), plug(2, "Den Stars Plug", 40)], { lights: [1], plugs: [2], openLoop: ["1"] })),
        card([fire({ measuredState: "unknown" }), plug(2, "Den Fire Plug", 1480)], { fire: [1], plugs: [2], openLoop: [1] })], ["Fire on", "Stars on", "Fire on"]);
    checkIs("while the fire is off its plug has a word of its own", saying({ poweredBy: { 1: 2 } }, () => card([fire({ measuredState: "off" }), plug(2, "Den Stove Plug", 40)], { fire: [1], plugs: [2] })), "Stove on");
    checkEq("a plug keeps its word where its lamp is not here, does not answer or is off", [[], [relay(3, "Den Lamp", true, { deviceOnline: false })], [relay(3, "Den Lamp", false)]].map(l => saying({ poweredBy: { 3: 2 } }, () => card([...l, plug(2, "Den Shelf Plug", 12)], { lights: [3], plugs: [2] }))), ["Shelf plug on", "Shelf plug on, a device is not answering", "Shelf plug on"]);
    checkIs("a lamp that is on, and its plug", saying({ poweredBy: { 3: 2 } }, () => card([relay(3, "Den Lamp", true), plug(2, "Den Shelf Plug", 12)], { lights: [3], plugs: [2] })), "1 light on");
    checkEq("Home's line tells of a heater by the same rule", [{ heavyLoad: false, measuredWatts: 1480 }, { heavyLoad: false, measuredWatts: 37 }].map(s => (H.fireHeaterChip([fire(s)], null) || {}).text), ["Fire heater on \u00b7 1,480 W", undefined]);
}

console.log("\nwhich place is outside");
{
    const out = names => names.filter(n => T.outdoor(n));
    const yes = ["Garden", "Back Garden", "Gardens", "Backyard", "Back Yard", "Courtyard", "Farmyard", "Decking", "Bedroom Balcony", "Outside Kitchen", "Kitchen Garden", "Garage Exterior", "Outdoor Room", "Driveway", "Room Drive",
        "Patio Kitchen", "Garden Kitchen", "Garden, Kitchen side", "Garden (House side)", "Garden House Side", "Drive House Side", "Garden by the House"];
    checkEq("the last of the words that say where decides, and outside is outside", yes.filter(n => !out(yes).includes(n)), []);
    checkEq("a room by the garden is a room", out(["Garden Room", "Garden Suite", "Garden Bedroom", "Patio Lounge", "Porch Office", "Yard House", "Garden House", "Summer House", "Kitchen", "House", "Drive Cabin", "Garden Studio Flat", "Hall", "Deckard's Study", "", null]), []);
    const yard = { rooms: { Garden: { lights: [1, 2] }, Hall: { lights: [1] } } }, lit = [relay(1, "Porch Lamp", true), relay(2, "Garden Lamp", true)];
    checkEq("a lamp that a room indoors lists too is a light indoors, on Night check as on every page", D.lightsOn(lit, yard, null, NOW).map(x => [x.name, x.outside]), [["Porch Lamp", false], ["Garden Lamp", true]]);
}

console.log("\none thing or several");
checkEq("is", ["Sonos", "Den Sonos 2", "Gas", "Canvas", "Christmas", "Atlas", "TV Series", "News", "Lens", "Bus", "Compass", "Iris", "Lamp 2"].filter(n => T.words.isAre(n) !== "is"), []);
checkEq("are", ["Ceiling Lights", "Ceiling Lights 2", "Cameras", "Radios", "Blinds", "Taps"].filter(n => T.words.isAre(n) !== "are"), []);

console.log("\na button for several");
{
    const both = [relay(1, "Den Lamp", false), relay(2, "Den Repeater Plug", true)];
    const label = want => { const b = T.bulk({ key: "x", send: [1, 2], look: both, ...want }); return /<button[^>]*>(.*?)<\/button>/s.exec(b)[1].replace(/<[^>]+>/g, "").trim(); };
    checkEq("what must stay on does not make it say \u201coff\u201d, for it would switch nothing", [label({}), saying({ mustStayOn: [2] }, () => label({}))], ["All off", "All on"]);
}

console.log("\na sensor placed on the plan");
{
    const says = d => /<title>([^<]*)</.exec(FP.svg({ width: 100, height: 100, rooms: [{ room: "Den", points: [[0, 0], [90, 0], [90, 90], [0, 90]] }], marks: [{ id: d.id, at: [50, 50], kind: "motion" }] }, {}, { scale: 1, now: NOW, byId: { [d.id]: d } }).html)[1];
    const door = on => sensor(1, "Den Door Contact Sensor", on, {}, { deviceTypeId: "z2mContactSensor" }), leak = on => sensor(1, "Den Leak Sensor", on, {});
    checkEq("has the words of its kind: a leak sensor sees no movement", [door(true), door(false), leak(true), leak(false), sensor(1, "Den Motion", true, {}), sensor(1, "Den Presence", false, {}), leak(null)].map(says),
        ["Den Door Contact Sensor: open", "Den Door Contact Sensor: shut", "Den Leak Sensor: wet", "Den Leak Sensor: dry", "Den Motion: movement", "Den Presence: nobody seen", "Den Leak Sensor: not answering"]);
}

console.log("\nwhat the cameras' own sensors tell of");
{
    const cam = (name, address = "192.0.2.7") => ({ id: 1, name, enabled: true, deviceTypeId: "dahuaDetection", address, states: { lastDetection: stamp(NOW - HOUR) } });
    const tells = (list, names) => { const f = H.sighting(list, names); return list.map(d => { const x = f(d); return [x.kind || (x.bell ? "bell" : ""), x.camera]; }); };
    checkEq("a tripwire at the doorbell is no press, and a bell may have another name", tells([cam("Doorbell Pressed"), cam("Doorbell Tripwire"), cam("Doorbell Intrusion"), cam("Front Door Pressed"), cam("Porch Doorbell"), cam("Yard Tripwire")]).map(x => x[0]), ["bell", "", "", "bell", "bell", ""]);
    checkEq("one address with one camera goes by the name it has here", tells([cam("Drive Person"), cam("Drive Vehicle"), cam("Doorbell Pressed")], { "192.0.2.7": "Front gate camera" }).map(x => x[1]), ["Front gate", "Front gate", "Front gate"]);
    checkEq("a recorder has one address for several, and there each has its sensor's name", tells([cam("Back Garden Person"), cam("Side Gate Person"), cam("Porch Vehicle", "192.0.2.8")], { "192.0.2.7": "Front Door", "192.0.2.8": "Porch cam" }).map(x => x[1]), ["Back Garden", "Side Gate", "Porch cam"]);
    const seen = D.lastSeen([cam("Front Door Pressed"), cam("Doorbell Tripwire", "192.0.2.8")], NOW, {}).map(x => x.name);
    checkEq("Night check says so", seen.sort(), ["Doorbell Tripwire", "Front Door: pressed"]);
}

console.log("\nNight check: a freezer, a lock and a sensor that Settings has moved");
{
    const cold = (on, more = {}) => relay(1, "Kitchen Freezer Plug", on, {}, more), other = (on, more) => relay(2, "Loft Repeater", on, {}, more), all = (...l) => saying({ mustStayOn: [1, 2] }, () => D.notRunning(l, NOW)), off = { errorState: "no ack" };
    checkEq("what must stay on and is off, or does not answer, is told of", [all(cold(false), other(true)), all(cold(true, off), other(true)), all(cold(false), other(false)), all(cold(true, off), other(true, off)), all(cold(false), other(true, off)), all(cold(true), other(true)), all(cold(false, { enabled: false }))],
        ["The kitchen freezer is off, and must stay on.", "The kitchen freezer is not answering, and must stay on.", "Two things that must stay on are off.", "Two things that must stay on are not answering.", "The kitchen freezer is off, and must stay on. The loft repeater is not answering, and must stay on.", "", ""]);
    const a = { kind: "shut", title: "Everything is shut and locked.", line: [{ t: "19.0\u00b0", b: true }] }, site = { kind: "site", title: "Home", line: [], verdict: { sub: "No sensors." } };
    checkEq("before the rest of the line, whatever the sentence is", [D.nightAnswer(a, "The freezer is off."), D.nightAnswer({ ...a, line: [] }, "The freezer is off."), D.nightAnswer(site, "The freezer is off.")].map(x => [x.title, x.line.map(s => s.t).join("")]),
        [["Everything is shut and locked.", "The freezer is off. 19.0\u00b0"], ["Everything is shut and locked.", "The freezer is off."], ["There is nothing to check yet.", "The freezer is off. No sensors."]]);
    const lock = relay(3, "Hall Strip Lock", true, { lockState: "locked" }, { deviceTypeId: "lock", isLock: true, supportsLock: true, class: "indigo.RelayDevice", subType: "Lock" }), rooms = { rooms: { Hall: { lights: [4, 3] } } }, lamp = relay(4, "Hall Lamp", true);
    check("the lock is known for one", T.isLock(lock));
    checkEq("a lock among a room's lights is no light, and no button puts it out", [D.lightsOn([lamp, lock], rooms, null, NOW).map(x => x.name), D.noLights([relay(4, "Hall Lamp", false), lock], rooms, NOW)], [["Hall Lamp"], "No lights are on."]);
    const when = { at: () => null }, here = sensor(5, "Study Presence", true, {}), byId = { 5: here, 6: sensor(6, "Study Thermometer", null, { temperature: 19 }, { supportsOnState: false }) };
    const odd = { 7: sensor(7, "Study Smoke Alarm", true, {}), 8: sensor(8, "Study Rain Sensor", false, {}), 9: sensor(9, "Study Motion", false, {}) };
    checkEq("a smoke alarm that goes off is nobody moving about", [[7], [8], [7, 9]].map(ids => (D.movement({ sensors: ids }, odd, when, NOW) || {}).now || false), [false, false, false]);
    checkIs("and with nothing that sees movement, nothing is said of it", D.movement({ sensors: [7, 8] }, odd, when, NOW), null);
    checkEq("a presence sensor among a room's sensors says whether somebody is there, and a thermometer does not", [D.movement({ sensors: [5, 6] }, byId, when, NOW), D.movement({ sensors: [6] }, byId, when, NOW), D.movement({ motion: [5], sensors: [5] }, byId, when, NOW)], [{ now: true, there: true }, null, { now: true, there: true }]);
}

done("what a thing is");
