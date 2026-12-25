// Filename:    test_room_view.mjs
// Description: What a room's page says (room-view.js), over a made-up house
//              (lib/room_house.mjs): which rooms there are, the groups of one
//              room, the sentence at the top and the quiet line under it, what
//              the buttons for several things send, long lists, columns, a
//              device's sheet and a lamp's colour. The shared files the page
//              loads are the real ones.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_room_view.mjs   (exit 0 = pass)

import { openPage } from "./lib/page.mjs";
import { check, checkIs, checkEq, done } from "./lib/check.mjs";
import { NOW, MIN, HOUR, stamp, relay, sensor, dimmer, lamp, colourLamp, radiator, unanswered } from "./lib/controls.mjs";
import * as house from "./lib/room_house.mjs";

const FILES = ["dashboards-icons", "dashboards-ui", "dashboards-action", "dashboards-controls", "capabilities", "energy-calc", "nightcheck-view", "floorplan-view",
               "plan-view", "levoit-view", "weather-view", "home-view", "room-view"];
const p = await openPage("view", { at: NOW, config: house.config,
    html: `<!doctype html><html><head><title>x</title></head><body><main id="box"></main>${FILES.map(f => `<script src="${f}.js"></script>`).join("")}</body></html>` });
const V = p.win.RoomView, T = p.win.DashTile;

const DEV = Object.fromEntries(house.devices.map(d => [d.id, d]));
// The room as it is read, with some devices otherwise than they are and some lists too.
const room = (name, more = {}, def = {}, opts = {}) =>
    V.read(name, { ...house.rooms[name], ...def }, house.devices.map(d => (d.id in more ? { ...d, ...more[d.id], states: { ...d.states, ...(more[d.id] || {}).states } } : d)).concat(opts.extra || []),
           { now: NOW, setup: house.setup, ...opts });
// A room of these devices, by list.
const made = (def, devices, opts = {}) => V.read(opts.name || "Study", def, devices, { now: NOW, ...opts });
const says = r => { const a = V.answer(r); return a.title + (a.line ? " | " + a.line : ""); };
const items = (r, key) => (r.groups.find(g => g.key === key) || { items: [] }).items;
const names = (r, key) => items(r, key).map(x => x.name);

console.log("\nthe rooms");
{
    const all = { rooms: house.rooms }, list = V.names(all);
    checkEq("Home's rooms in Home's order, the living room first", list, p.win.HomeView.rooms(house.devices, all, {}).map(r => r.name));
    check("a folder with nothing in it a room shows is not in the row", !list.includes("Utility Room"));
    check("but the room that is open is, whatever it holds", V.names(all, "Utility Room").includes("Utility Room"));
    checkIs("the room the address asks for", V.pick(all, "Hall").name, "Hall");
    checkIs("the first one where it asks for none", V.pick(all, "").name, "Living Room");
    checkIs("a renamed room is not found, and no other opens in its place (F-114)", V.pick(all, "Halls"), null);
    checkIs("nor is one by a name every object has", V.pick(all, "constructor"), null);
    checkIs("and there is none in an empty file", V.pick({}, ""), null);
    const outside = n => made({ motion: [1] }, [sensor(1, n + " Motion Sensor", true)], { name: n });
    checkIs("a garden is out here, as on Home", V.answer(outside("Herb Garden")).title, "Movement out here.");
    checkIs("and a hall is in here", V.answer(outside("Hall")).title, "Movement in here.");
}

console.log("\na thing's name on its own room's page");
{
    checkIs("without the room", V.label("Kitchen Ceiling Lights", "Kitchen"), "Ceiling Lights");
    checkIs("without the maker's words", V.label("Hall Lamp Shelly Gen 3", "Hall"), "Lamp");
    checkIs("nor an address", V.label("Hall Heater 192.0.2.7", "Hall"), "Heater");
    checkIs("a plug without the word", V.label("Hall Kettle Plug", "Hall", "plug"), "Kettle");
    checkIs("but the plug a lamp stands on keeps it: it is not the lamp", V.label("Hall Shelf Lamp Plug", "Hall", "plug"), "Shelf Lamp Plug");
    checkIs("a window without its sensor", V.label("Hall Left Window Contact Sensor", "Hall", "sensor"), "Left Window");
    checkIs("a name that is only the room's stays", V.label("Hall", "Hall"), "Hall");
    checkIs("and a room's name inside another word is no room", V.label("Hallway Lamp", "Hall"), "Hallway Lamp");
    checkEq("two that would read the same have their whole names",
        names(made({ plugs: [1, 2] }, [relay(1, "Study Lamp Shelly", true), relay(2, "Study Lamp", true)]), "plugs"), ["Study Lamp Shelly", "Study Lamp"]);
    const r = room("Garage");
    checkIs("its sheet has the name the page draws", V.nameOf(r, DEV[304]), "Ceiling Lights");
    checkIs("and a device the page does not draw has its own", V.nameOf(r, DEV[305 + 398]), "Hall Front Door Lock");
}

console.log("\nthe groups of a room");
{
    const r = room("Kitchen");
    checkEq("in their order, each under its own name", r.groups.map(g => g.title),
        ["Lights and fan", "Heating", "Windows and doors", "TV and sound", "Appliances", "Plugs and switches", "Sensors", "Cameras", "Air"]);
    const drawn = r.groups.flatMap(g => g.items).filter(x => x.d).map(x => x.d.id);
    checkEq("each device once", drawn.filter((id, i) => drawn.indexOf(id) !== i), []);
    check("one switched off in Indigo has no row (F-123)", !drawn.includes(156));
    checkEq("a group with nothing in it is left out", room("Bedroom 1").groups.map(g => g.title), ["Sensors"]);
    checkEq("and a room with nothing has none", room("Utility Room").groups, []);
    checkEq("a device listed twice is drawn where it stands first",
        made({ lights: [1], plugs: [1, 2] }, [relay(1, "Study Lamp", true), relay(2, "Study Radio Plug", true)]).groups.map(g => [g.title, g.items.length]), [["Lights", 1], ["Plugs", 1]]);
    checkEq("a lock is a lock, whichever list it is in (F-141)", items(room("Hall"), "openings").map(x => x.draw), ["lock"]);
    checkEq("a radio fire among the lights is drawn as the fire", names(room("Living Room"), "fire"), ["Fire"]);
    checkEq("one switch alone is Switches, one fan alone Fan",
        [made({ switches: [1] }, [relay(1, "Study Pump", true)]), made({ lights: [1] }, [relay(1, "Study Fan", true)])].map(x => x.groups[0].title), ["Switches", "Fan"]);
    // A TV on a plug that measures it is a TV, whichever list its plug is in: the room said "Everything is off" while it was watched (3.110.1).
    const telly = (w, on = true, more = [], def = {}) => made({ plugs: [1, 2], ...def }, [relay(1, "Study Samsung TV Plug", on, w == null ? {} : { curEnergyLevel: w }), relay(2, "Study Radio Plug", false, { curEnergyLevel: 0 }), ...more]);
    checkEq("a plug called a TV that measures it stands under TV", telly(64).groups.map(g => [g.title, g.items.map(x => x.name).join()]), [["TV", "Samsung TV"], ["Plugs", "Radio"]]);
    checkEq("at work, on standby, and switched off", [telly(64), telly(12), telly(0, false)].map(r => V.answer(r).title), ["The TV is on.", "The TV is on standby.", "The TV is off."]);
    checkEq("one that measures nothing stays a plug", telly(null).groups.map(g => [g.title, g.items.map(x => x.name).join()]), [["Plugs", "Samsung TV,Radio"]]);
    checkEq("a set-top box is no TV", made({ plugs: [1] }, [relay(1, "Study TV Box Plug", true, { curEnergyLevel: 8 })]).groups.map(g => g.title), ["Plugs"]);
    checkEq("with the sound beside it, the button is for both", (V.sound(telly(64, true, [relay(3, "Study Soundbar Plug", true)], { tv: [3] })) || { send: [] }).send.sort(), [1, 3]);
    checkEq("a speaker with no TV is Sound", made({ tv: [1] }, [relay(1, "Study Bose Speaker Plug", true)]).groups[0].title, "Sound");
    check("a contact sensor in the movement list is a window or a door",
        items(made({ motion: [1] }, [sensor(1, "Study Window Contact Sensor", false, {}, { deviceTypeId: "z2mContactSensor" })]), "openings").length === 1);
    checkEq("the same camera twice is one picture", names(made({ cameras: [{ host: "a", name: "Yard" }, { host: "a", name: "Yard" }, { host: "b" }] }, []), "cameras"), ["Yard", "Camera"]);
}

console.log("\nthe sentence at the top");
{
    const warm = "The temperature is the average of three presence sensors.";
    checkIs("the temperature, then what is wrong", says(room("Living Room")), "17.5° in here. Two things are not answering. | 54% humidity, both windows shut and nobody seen. " + warm);
    const well = { 201: { errorState: "" }, 210: { states: { trvStatus: "answering", temperatureSeenEpoch: (NOW - MIN) / 1000 } } };
    checkIs("then what is on", says(room("Living Room", { ...well, 202: { onState: true }, 203: { onState: true } })), "17.5° in here. Two lights are on. | 54% humidity, both windows shut and nobody seen. " + warm);
    checkIs("with nothing on, what is off", V.answer(room("Living Room", well)).title, "17.5° in here. The lights, TV and sound are off.");
    checkIs("one light is named", V.answer(room("Living Room", { ...well, 202: { onState: true } })).title, "17.5° in here. The Stars are on.");
    checkIs("a fire counts by what its plug was measured to do", V.answer(room("Living Room", { ...well, 205: { onState: true, states: { measuredState: "on" } } })).title, "17.5° in here. The fire is on.");
    checkIs("and one that was only sent word is not called on", V.answer(room("Living Room", { ...well, 205: { onState: true, states: { measuredState: "" } } })).title, "17.5° in here. The lights, TV and sound are off.");
    checkIs("more than four are counted", V.answer(room("Living Room", { ...well, 202: { onState: true }, 205: { states: { measuredState: "on" } }, 230: { onState: true, states: { curEnergyLevel: 84 } }, 231: { onState: true } })).title,
        "17.5° in here. The Stars, the fire, the TV and sound are on.");

    // As many as there are: one of several by its name, more than one as a number.
    const both = (list, a, b, on, off, name = "Study") => made(list, [relay(1, `${name} ${a}`, on), relay(2, `${name} ${b}`, off)]);
    for (const [list, a, b, two, one, none] of [
        [{ lights: [1, 2] }, "Lamp", "Stars", "Two lights are on.", "The lamp is on.", "The lights are off."],
        [{ lights: [1, 2] }, "Left Fan", "Right Fan", "Two fans are on.", "The left fan is on.", "The fans are off."],
        [{ tv: [1, 2] }, "TV", "Wall TV", "Two TVs are on.", "The TV is on.", "The TVs are off."],
        [{ tv: [1, 2] }, "Speaker", "Soundbar", "The sound is on.", "The sound is on.", "The sound is off."],
        [{ tv: [1, 2] }, "Apple TV", "TV", "The TV and the Apple TV are on.", "The Apple TV is on.", "The TV is off."],
        [{ tv: [1, 2] }, "TV Stick", "TV Box", "The TV Stick and the TV Box are on.", "The TV Stick is on.", "The TV Stick and the TV Box are off."],
        [{ tv: [1, 2] }, "Projector", "Soundbar", "The Projector and sound are on.", "The Projector is on.", "The sound is off."],
        [{ fire: [1, 2] }, "Fire", "Stove Fire", "Two fires are on.", "The fire is on.", "The fires are off."]]) {
        checkEq(`two of a kind: ${a} and ${b}`, [[true, true], [true, false], [false, false]].map(s => V.answer(both(list, a, b, ...s)).title), [two, one, none]);
    }
    checkEq("one of a kind", [{ lights: [1] }, { tv: [1] }, { fire: [1] }].map((list, i) => [true, false].map(on => V.answer(made(list, [relay(1, "Study " + ["Fan", "TV", "Fire"][i], on)])).title)),
        [["The fan is on.", "The fan is off."], ["The TV is on.", "The TV is off."], ["The fire is on.", "The fire is off."]]);
    checkEq("a projector by itself", [true, false].map(on => V.answer(made({ tv: [1] }, [relay(1, "Study Projector", on)])).title), ["The Projector is on.", "The Projector is off."]);
    checkIs("and with a box beside it that cannot be read, neither is said to be off", V.answer(made({ tv: [1, 2] }, [relay(1, "Study Projector", false), unanswered(relay(2, "Study Game Box", false))])).title, "Nothing to report in here.");
    checkIs("a fire that nobody can read is not said to be off", V.answer(made({ lights: [1], openLoop: [1] }, [relay(1, "Study Fire", false)])).title, "Nothing to report in here.");
    checkIs("an open window comes first, with how warm it is", V.answer(room("Dining Room")).title, "A window is open in here and it is 12.4°.");
    checkIs("two windows", V.answer(room("Living Room", { ...well, 220: { onState: true }, 221: { onState: true } })).title, "Two windows are open in here and it is 17.5°.");
    checkIs("a door has its name", V.answer(room("Kitchen", { 120: { onState: false }, 122: { onState: true } })).title, "The back door is open and it is 19.3° in here.");
    checkIs("a window and a door", V.answer(room("Kitchen", { 122: { onState: true } })).title, "A window and the back door are open, and it is 19.3° in here.");
    checkIs("three of them are a number", V.answer(room("Kitchen", { 121: { onState: true }, 122: { onState: true }, 123: { onState: true } })).title, "Four things are open in here and it is 19.3°.");
    check("and which they are stands under it", V.answer(room("Kitchen", { 122: { onState: true } })).line.startsWith("Open: the left window and the back door."));
    checkIs("a door inside the house, that Night check does not count, is no news", V.answer(room("Kitchen", { 120: { onState: false }, 152: { onState: true }, 142: { states: { health: "ok" } } })).title,
        "19.3° in here. Three lights, the fan, the TV and the floor heating are on, and the dishwasher is running.");
    check("but it is named in the quiet line", V.answer(room("Kitchen")).line.includes("the larder door open"));
    check("without that choice every one counts", V.answer(room("Kitchen", {}, {}, { setup: null })).title.startsWith("A window and the larder door are open"));
    checkIs("the garage door, by its own word", V.answer(room("Garage")).title, "The garage door is open.");
    checkIs("one that is stuck", V.answer(room("Garage", { 301: { states: { doorState: "stuck" } } })).title, "The garage door is stuck part way.");
    checkIs("one on its way", V.answer(room("Garage", { 301: { states: { doorState: "closing" } } })).title, "The garage door is closing.");
    checkIs("a lock", says(room("Hall")), "The front door is unlocked.");
    checkIs("and one that is locked, in a room with nothing else to say", V.answer(room("Hall", { 703: { onState: true, states: { lockState: "locked" } } })).title, "The front door is locked.");
    checkIs("water comes before everything", says(room("En Suite")), "Water found. | The leak sensor is wet. The light is on.");

    checkIs("what must stay on and is off", V.answer(room("Kitchen", { 120: { onState: false } })).title, "19.3° in here. The router is off and must stay on.");
    checkIs("a fridge that is in trouble", V.answer(room("Kitchen", { 120: { onState: false }, 152: { onState: true } })).title, "19.3° in here. The fridge needs a look.");
    checkIs("one light that reports a fault", V.answer(room("Living Room", { ...well, 201: { errorState: "unreachable" } })).title, "17.5° in here. The corner lamp is not answering.");
    // Heating's rule and its words: one that answers and has sent no temperature for hours is not "not answering".
    const cold = { temperatureSeenEpoch: (NOW - 7 * HOUR) / 1000, lastSeen: stamp(NOW - 5 * MIN) };
    checkIs("a radiator that answers and has sent no temperature for hours", V.answer(room("Living Room", { 201: { errorState: "" }, 210: { states: { ...cold, trvStatus: "answering" } } })).title,
        "17.5° in here. The wall radiator has sent no temperature for hours.");
    checkIs("two of them", V.answer(room("Living Room", { 201: { errorState: "" }, 210: { states: { ...cold, trvStatus: "answering" } }, 211: { states: cold } })).title,
        "17.5° in here. Two radiators have sent no temperature for hours.");
    checkIs("one of them and a lamp that does not answer", V.answer(room("Living Room", { 210: { states: { ...cold, trvStatus: "answering" } } })).title, "17.5° in here. Two things need a look.");
    checkIs("one that is silent altogether is not answering", V.answer(room("Living Room", { 201: { errorState: "" } })).title, "17.5° in here. The wall radiator is not answering.");
    checkIs("nor is one its own plugin calls silent, however lately it was heard", V.answer(room("Living Room", { 201: { errorState: "" }, 210: { states: { ...cold, trvStatus: "silent" } } })).title,
        "17.5° in here. The wall radiator is not answering.");
    checkIs("nor is one that was last heard as long ago", V.answer(room("Living Room", { 201: { errorState: "" }, 210: { states: { ...cold, trvStatus: "answering", lastSeen: stamp(NOW - 7 * HOUR) } } })).title,
        "17.5° in here. The wall radiator is not answering.");
    checkIs("one that is only silent is said in the quiet line, and the title goes on", says(room("Living Room", { ...well, 201: { errorState: "", states: { availability: "offline" } } })),
        "17.5° in here. The lights that answer, TV and sound are off. | The corner lamp is not answering. 54% humidity, both windows shut and nobody seen. " + warm);
    check("a plug that is off with its machine is not news", !V.answer(room("Kitchen")).line.includes("slow cooker"));
    checkIs("a window nobody can read", V.answer(room("Dining Room", { 501: { errorState: "no ack" } })).title, "12.4° in here. Cannot tell if the window is shut.");
    checkIs("nor a lock", V.answer(room("Hall", { 703: { errorState: "no ack" } })).title, "Cannot tell if the front door is locked.");
    checkIs("a window whose sensor is only silent is said too, never shut",
        says(room("Dining Room", { 501: { states: { availability: "offline" } } })).includes("Cannot tell if the window is shut."), true);
    checkIs("of two windows, one that cannot be read: the other is not said to be all of them", says(room("Living Room", { ...well, 220: { onState: null } })),
        "17.5° in here. Cannot tell if the front window is shut. | 54% humidity and nobody seen. " + warm);
    checkIs("a TV that is switched off at the wall is not said to be off", V.answer(room("Living Room", { ...well, 230: { states: { availability: "offline" } } })).title, "17.5° in here. The lights and sound are off.");
    checkIs("one with no reading at all is not shut", V.answer(room("Dining Room", { 501: { onState: null } })).title, "12.4° in here. Cannot tell if the window is shut.");

    checkIs("a room with one sensor", says(room("Bedroom 1")), "Nobody seen in here.");
    checkIs("and with somebody there", says(room("Bedroom 1", { 401: { onState: true } })), "Somebody is in here.");
    // A presence sensor sees two people asleep, so its room has somebody in it; one for movement sees them walk by (3.110.1).
    const who = (more, states = [false, false], o = {}) => made({ motion: [1, 2], ...o.def }, [sensor(1, "Study Desk Presence Sensor", states[0], more), sensor(2, "Study Door Motion Sensor", states[1])].concat(o.extra || []), o);
    checkEq("with both kinds the one that is on speaks, presence first", [[true, false], [true, true], [false, true], [false, false]].map(s => says(who({}, s))),
        ["Somebody is in here.", "Somebody is in here.", "Movement in here.", "Nobody seen in here."]);
    checkEq("one that cannot be read says nothing for the other", [[null, false], [null, true], [false, null], [true, null]].map(s => V.answer(who({}, s)).line),
        ["No movement is seen.", "There is movement.", "Nobody is seen.", "Somebody is in the room."]);
    checkIs("outside it is out here", says(who({}, [true, false], { name: "Herb Garden" })), "Somebody is out here.");
    const lit = { def: { lights: [3] }, extra: [relay(3, "Study Lamp", true)] }, damp = { temperature: 18, humidity: 50, tempAndHumiditySampling: true, lastSeen: new Date(NOW - 6 * MIN).toISOString() };
    checkEq("in the quiet line, where the title has something else to say", [[true, false], [false, true], [false, false]].map(s => V.answer(who({}, s, lit)).line),
        ["Somebody is in the room.", "There is movement.", "Nobody is seen."]);
    checkEq("and beside the humidity", [[true, false], [false, true], [false, false]].map(s => V.answer(who(damp, s, lit)).line.split(". ")[0]),
        ["50% humidity and somebody in the room", "50% humidity and movement now", "50% humidity and nobody seen"]);
    checkIs("and in the garden", V.answer(who({}, [true, false], { ...lit, name: "Herb Garden" })).line, "Somebody is out here.");
    checkIs("a room with nothing to say", says(room("Utility Room")), "Nothing to report in here.");
    checkIs("a room with one plug", says(made({ plugs: [1] }, [relay(1, "Study Router Plug", true, { curEnergyLevel: 4 })])), "The router is on. | It is using 4 W.");
    checkIs("and with two", says(made({ plugs: [1, 2] }, [relay(1, "Study Router Plug", true, { curEnergyLevel: 4 }), relay(2, "Study Radio Plug", true, { curEnergyLevel: 6 })])), "Two plugs are on. | Together they are using 10 W.");
    checkIs("a room with cameras only", says(made({ cameras: [{ host: "a", name: "Yard" }] }, [])), "One camera in here.");
    checkIs("machines that are all still", says(made({ appliances: [{ label: "Washer", cycleId: 1 }] }, [relay(1, "Study Washer", false, { cycleState: "idle" })])), "Nothing is running.");
    check("and one that cannot be read is not called still", !says(made({ appliances: [{ label: "Washer", cycleId: 1 }] }, [relay(1, "Study Washer", null, {}, { errorState: "no ack" })])).includes("Nothing is running"));
}
{
    // Where the temperature comes from.
    const valves = made({ radiators: [1, 2] }, [radiator(1, "Study Door Radiator", 18.5, 18), radiator(2, "Study Window Radiator", 20, 18)]);
    checkIs("two valves are never averaged", says(valves), "Nothing to report in here. | 18.5° at the door radiator and 20.0° at the window radiator. A valve often reads a degree or so low.");
    const old = made({ motion: [1] }, [sensor(1, "Study Presence Sensor", false, { temperature: 20, humidity: 50, tempAndHumiditySampling: true, lastSeen: new Date(NOW - 5 * HOUR).toISOString() })]);
    checkIs("a reading hours old is no temperature, and the page says so", says(old), "Nothing to report in here. | The temperature cannot be read.");
    checkIs("nor is one of a sensor that has stopped answering", says(made({ motion: [1] }, [sensor(1, "Study Presence Sensor", false, { temperature: 20, humidity: 50, tempAndHumiditySampling: true, availability: "offline" })])),
        "The presence sensor is not answering. | The temperature cannot be read.");
    check("a sensor among several that is hours old is left out, and the page says that", V.answer(made({ sensors: [1, 2] }, [sensor(1, "Study Temperature Sensor", null, { temperature: 20, humidity: 50, lastSeen: new Date(NOW - 5 * HOUR).toISOString() }, { supportsOnState: false }),
        sensor(2, "Study Shelf Temperature Sensor", null, { temperature: 18, humidity: 50, lastSeen: new Date(NOW - MIN).toISOString() }, { supportsOnState: false })])).line.includes("A temperature sensor here has not been heard from for over 3 hours, so it is left out."));
    check("a very long quiet line leaves out where the temperature comes from", !V.answer(room("Kitchen")).line.includes("The temperature is") && V.answer(room("Living Room")).line.includes("The temperature is"));
}

console.log("\na list kept from before");
{
    const kept = (name, more = {}) => V.read(name, house.rooms[name], house.devices.map(d => (/Window|Door|Skylight|Lock/.test(d.name) && !/Radiator|Opener/.test(d.name) ? unanswered(d) : d)).map(d => ({ ...d, ...more[d.id] })), { now: NOW, setup: house.setup });
    for (const n of ["Kitchen", "Dining Room", "Garage", "Hall"]) {
        const text = says(kept(n));
        check(n + ": the doors and windows are being checked, and nothing is said of how they stand", text.includes("Checking the doors and windows.") && !/\b(open|shut|locked|unlocked)\b/.test(text), text);
        check(n + ": and none is red", items(kept(n), "openings").every(x => !x.fault));
    }
    const some = room("Kitchen", { 122: { checking: true, onState: null } });
    check("nor of a window that has been read, while a door is still being asked for", says(some).includes("Checking the doors and windows.") && !/\b(open|shut)\b/.test(says(some)), says(some));
    checkIs("a long list says it is checking", V.fold(kept("Kitchen").groups.find(g => g.key === "openings")).words, "Checking.");
}

console.log("\nthe two buttons for several things");
{
    const b = V.lights(room("Living Room", {}, { mainLight: [204] }));
    checkEq("the lights and the fire among them, not the room's main light, whether they answer or not", b.send, [201, 202, 203, 205]);
    checkIs("and it says so", b.off, "All lamps and fire off");
    checkEq("what is known only by the last thing sent decides nothing (F-112)", b.openLoop, [205]);
    checkIs("without a fire", V.lights(room("Garage")).off, "All lights off");
    // "All on" started the ceiling fan in winter: Night check sends a fan nothing, and neither does this (3.110.1).
    checkEq("a fan among them is neither sent anything nor in the words", [V.lights(room("Kitchen")).send, V.lights(room("Kitchen")).off, V.lights(room("Kitchen")).look.some(d => d.id === 107)],
        [[101, 102, 103, 104, 105, 106], "All lights off", false]);
    checkIs("one light and a fan have their own switches and no button", V.lights(made({ lights: [1, 2] }, [relay(1, "Study Lamp", true), relay(2, "Study Fan", true)])), null);
    const held = relay(3, "Study Shelf Lamp Plug", true, { meteringOnlyMode: true });
    checkEq("nor is one that its own setting keeps on", [V.lights(made({ lights: [1, 2, 3] }, [relay(1, "Study Lamp", true), relay(2, "Study Light", true), held])).send, V.lights(made({ lights: [1, 3] }, [relay(1, "Study Lamp", true), held]))], [[1, 2], null]);
    check("a disabled light is not sent to", !V.lights(room("Kitchen", { 105: { enabled: false } })).send.includes(105));
    checkIs("one light has its own switch and no button", V.lights(room("Dining Room")), null);
    checkIs("nor has a room without lights", V.lights(room("Bedroom 1")), null);
    checkEq("the TV and the speakers", V.sound(room("Living Room")).send, [230, 231, 232, 233, 234]);
    checkIs("a TV and a speaker that is kept on by its own setting: one switch, and no button",
        V.sound(made({ tv: [1, 2] }, [relay(1, "Study TV", true), relay(2, "Study Speaker Plug", true, { meteringOnlyMode: true })])), null);
    checkIs("a TV by itself has none", V.sound(made({ tv: [1] }, [relay(1, "Study TV", true)])), null);
    const lock = made({ lights: [1, 2, 3] }, [relay(1, "Study Lamp", true), relay(2, "Study Light", true), { ...DEV[703], id: 3, name: "Study Door Lock" }]);
    checkEq("a lock is never among them", V.lights(lock).send, [1, 2]);
}

console.log("\na long list");
{
    const f = (name, key, more, def) => V.fold(room(name, more, def).groups.find(g => g.key === key));
    const doors = f("Kitchen", "openings"), sees = f("Kitchen", "sensors");
    checkEq("what needs a look is shown: the open window, the low battery", doors.shown.map(x => x.name), ["Left Window", "Cellar Door"]);
    checkIs("the rest are one line", doors.words, "Open: larder door.");
    checkIs("all shut", f("Kitchen", "openings", { 125: { onState: false } }).words, "The other six are shut.");
    checkIs("with none to show first", f("Kitchen", "openings", { 120: { onState: false }, 125: { onState: false }, 126: { states: { battery: 90 } } }).words, "All eight are shut.");
    checkIs("movement", sees.words, "Movement at one of the other seven: doorway motion.");
    checkIs("with none to show first", f("Kitchen", "sensors", { 164: { states: { battery: 90 } } }).words, "Movement at one of the eight: doorway motion.");
    checkIs("none", f("Kitchen", "sensors", { 162: { onState: false } }).words, "Nobody seen by the other seven.");
    checkIs("somebody, by a presence sensor", f("Kitchen", "sensors", { 162: { onState: false }, 160: { onState: true } }).words, "Somebody seen by one of the other seven: island presence.");
    checkIs("and by both kinds", f("Kitchen", "sensors", { 160: { onState: true } }).words, "Somebody or movement seen by two of the other seven: island presence and doorway motion.");
    const walkers = made({ motion: [1, 2, 3, 4, 5, 6, 7] }, [1, 2, 3, 4, 5, 6, 7].map(i => sensor(i, `Study Motion ${i}`, false)));
    checkIs("none of a kind that sees only movement", V.fold(walkers.groups[0]).words, "No movement at any of the seven.");
    checkIs("the rest of them, for somebody who listens", sees.of, "seven sensors");
    checkEq("six are few enough", f("Kitchen", "sensors", {}, { motion: [160, 161, 162, 163, 164, 165] }).hidden, []);
    checkEq("lights are never folded", f("Kitchen", "lights").hidden, []);
    checkEq("and nothing is lost in it", [...doors.shown, ...doors.hidden].length, 8);
}

console.log("\nthe readings have stopped");
{
    const now = V.answer(room("Living Room")), then = name => V.answer(room(name), "at 8:45am"), title = "Cannot tell: the readings have stopped.";
    check("while they come, nothing is said of it", !/stopped/.test(now.title + now.line));
    checkEq("the last of them is said, and when it was", then("Living Room"), { title, line: "It was 17.5\u00b0 in here at 8:45am. What is below was read then." });
    checkEq("a room without a temperature", then("Utility Room"), { title, line: "What is below was read at 8:45am." });
}

console.log("\nthe columns");
{
    const g = room("Kitchen").groups, keys = g.map(x => x.key);
    for (const n of [1, 2, 3]) {
        const c = V.columns(g, n), across = V.across(g, n);
        checkIs(`${n}: two cameras stand across the page, but not on a phone`, across, n > 1 ? "cameras" : "");
        checkEq(`${n}: the order of the others is kept, and nothing is lost`, c.flat(), keys.filter(k => k !== across));
        check(`${n}: no more columns than that, and none empty`, c.length <= n && c.every(x => x.length));
    }
    checkIs("one camera stands in a column", V.across(room("Garage").groups, 3), "");
    checkEq("one group is one column", V.columns(room("Bedroom 1").groups, 3), [["sensors"]]);
    // Every room, and one whose lamps are most of what is in it, with all its lamps lit and with none.
    const lit = on => Object.fromEntries(house.devices.filter(d => /Dimmer/.test(d.class)).map(d => [d.id, { onState: on, brightness: on ? 100 : 0 }]));
    const study = on => made({ lights: [1, 2, 3, 4], tv: [5, 6], plugs: [7, 8, 9] }, [1, 2, 3, 4].map(i => dimmer(i, "Study Lamp " + i, on)).concat([5, 6, 7, 8, 9].map(i => relay(i, "Study Thing " + i, true))));
    const stood = (on, n) => Object.keys(house.rooms).map(k => room(k, lit(on))).concat(study(on)).map(r => V.columns(r.groups, n));
    for (const n of [2, 3]) checkEq(`${n}: with every lamp lit or none, each group stands where it stood`, stood(true, n), stood(false, n));
    const now = JSON.stringify(V.columns(room("Living Room").groups, 3));
    checkIs("nothing changes its place when a lamp is lit or falls silent", JSON.stringify(V.columns(room("Living Room", { 201: { errorState: "", onState: true, brightness: 60 }, 202: { onState: true }, 210: { states: { trvStatus: "answering" } } }).groups, 3)), now);
}

console.log("\none device's sheet");
{
    const sheet = (d, more) => Object.fromEntries(V.details({ ...d, ...more }, NOW).now);
    const of = id => sheet(DEV[id]);
    checkIs("a window is open", of(120).Now, "Open");
    checkIs("or shut, never closed", of(121).Now, "Shut");
    checkIs("a leak sensor is dry", of(163).Now, "Dry");
    checkIs("a lock is unlocked", of(703).Now, "Unlocked");
    checkIs("the garage door", of(301).Now, "Open");
    checkIs("a lamp", of(101).Now + ", " + of(101).Brightness, "On, 60%");
    checkIs("a presence sensor's figures", [of(160).Temperature, of(160).Humidity, of(160).Battery].join(", "), "19.1°, 54%, 100%");
    const door = more => sheet(sensor(1, "Side Door", false, { temperature: 0, humidity: 0, illuminance: 0, battery: 70, ...more }, { deviceTypeId: "contactSensor" }));
    checkEq("a door's sensor that measures no air and no light says none", Object.keys(door()).filter(k => /Temp|Humid|Light/.test(k)), []);
    checkEq("one that does says them", [door({ temperature: 3.24, humidity: 81, illuminance: 6 })].map(o => [o.Temperature, o.Humidity, o["Light level"]])[0], ["3.2\u00b0", "81%", "6 lux"]);
    const seen = more => sheet(sensor(2, "Hall Presence", false, { illuminance: 0, ...more }));
    checkIs("dark is a reading of a sensor that looks at the room", seen()["Light level"], "0 lux");
    checkEq("a temperature kept from before its measuring was switched off is none", Object.keys(seen({ temperature: 21, humidity: 40, tempAndHumiditySampling: "Off" })).filter(k => /Temp|Humid/.test(k)), []);
    checkIs("one with damp alone says it", seen({ humidity: 61 }).Humidity, "61%");
    checkIs("a battery that is low", of(126).Battery, "12%. Change it soon");
    checkIs("a sensor's battery is sent in thousandths of a volt", door({ voltage: 2800 }).Voltage, "2.8 V");
    checkEq("a plug's voltage, and one with words of its own, stay what they are",
        [sheet(relay(3, "Kettle", true, { voltage: 246.5 })), sheet(relay(4, "Pump", true, { voltage: 1100 })), sheet(sensor(306, "Car battery", null, { voltage: 12.61, "voltage.ui": "12.61 V", battery: 90 }))].map(o => o.Voltage),
        ["246.5 V", "1,100 V", "12.61 V"]);
    checkIs("a thermostat", [of(110).Temperature, of(110)["Valve set to"], of(110)["Asks for heat"]].join(", "), "19.4°, 19°, 40%");
    check("one that does not answer says so, and what it said last", /^No answer since/.test(of(106).Now) && of(106)["Last said"] === "Off", JSON.stringify(of(106)));
    checkIs("one being checked", sheet(unanswered(DEV[120])).Now, "Checking");
    check("no reading, no line", !("Humidity" in of(101)) && !("Battery" in of(101)));
    const about = Object.fromEntries(V.details(DEV[101], NOW).about);
    checkIs("and what it is", about["Name in Indigo"] + ", " + about["Device ID"], "Kitchen Ceiling Lights, 101");
    const all = V.readings(p.win.DashUI.recordText(relay(1, "Lamp", true, { linkQuality: 120, lastSeen: "2026-12-22", colorTemp: 370, "colorTemp.ui": "370 mired", wifiPassword: "hidden-word", onOffState: true })));
    checkEq("all its readings, by name", all.filter(x => /^(Color|Link|On)/.test(x[0])), [["Color temp", "370 mired"], ["Link quality", "120"], ["On off state", "Yes"]]);
    check("a password among them is never shown", !JSON.stringify(all).includes("hidden-word"));
    checkEq("a record that cannot be read has none", V.readings("not a record"), []);
}

console.log("\na lamp's colour");
{
    const lampOf = more => colourLamp(1, "Lamp", 50, more);
    checkEq("white opens at its own warmth", V.colourOf(lampOf({ whiteTemperature: 3400 })), { mode: "white", kelvin: 3400, hex: "#000000" });
    checkEq("to the slider's own step: what stands beside it is what is sent", [2732, 2749.6, 2751].map(k => V.colourOf(lampOf({ states: { colorMode: "color_temp", colorTemp: k } })).kelvin), [2700, 2700, 2800]);
    checkIs("never beyond what the slider has", V.colourOf(lampOf({ whiteTemperature: 9000 })).kelvin, 6500);
    checkEq("pure blue opens blue: nought is a level", V.colourOf(lampOf({ states: { colorMode: "xy" }, redLevel: 0, greenLevel: 0, blueLevel: 100 })), { mode: "colour", kelvin: 3400, hex: "#0000ff" });
    checkIs("a lamp without colours opens at white", V.colourOf(lampOf({ supportsRGB: false, states: { colorMode: "xy" } })).mode, "white");
    checkEq("a colour is sent in Indigo's levels", V.levels({ mode: "colour", hex: "#ff8000" }), { redLevel: 100, greenLevel: 50, blueLevel: 0 });
    checkEq("white as its warmth", V.levels({ mode: "white", kelvin: 2700, hex: "#ff0000" }), { whiteTemperature: 2700 });
    check("and never a brightness", !("brightness" in V.levels({ mode: "white", kelvin: 2700 })));
}

console.log("\nwords that are shared");
{
    p.win.DashTile.reading({ now: NOW });
    const d = DEV[154], row = T.row(d, { byDesign: true, now: NOW });
    const said = items(room("Kitchen"), "appliances").find(x => x.name === "Tumble Dryer").words;
    check("a machine's plug that is off with it reads as the rows say it", row.includes(said), said);
    checkIs("a camera's picture says when it is from once it is old", V.pictureWords(NOW - 2 * HOUR, NOW), "Picture from 10am");
    checkIs("not while it is fresh", V.pictureWords(NOW - MIN, NOW), "");
    checkIs("nor where nobody knows", V.pictureWords(NaN, NOW), "");
    checkIs("a fire says since when", JSON.stringify(items(room("Living Room"), "fire")[0].since), '{"on":false,"at":"10pm yesterday"}');
    checkIs("not where it was last told otherwise", items(room("Living Room", { 205: { states: { lastCommand: "fire_on" } } }), "fire")[0].since, null);
}

done("room view");
