// Filename:    tests/test_control_rows.mjs
// Description: What the shared controls draw for each kind of thing
//              (dashboards-controls.js 3.0): a light, a lamp, a plug, a fire, a
//              window, a door, a sensor, a lock, a thing that must stay on and
//              one that cannot be read. One renderer for each, so a page cannot
//              say it in words of its own. Held here: the words, who is pale
//              red, and who has no switch: a lock (F-141), a thing that must
//              stay on (F-142), a sensor, and anything that does not answer
//              (F-118). Where a page or the Floor plan has the same rule, the
//              two are held to the same answers. Pressing them is
//              tests/test_control_press.mjs, a radiator test_radiator_card.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import fs from "node:fs";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { PAGES, read } from "./lib/page.mjs";
import { HOUR, MIN, NOW, colourLamp, dimmer, lamp, openControls, radiator, relay, sensor, stamp, unanswered } from "./lib/controls.mjs";

const fault = (p, id) => p.row(id).classList.contains("d-fault") || !!p.row(id).querySelector(".d-fault");
const has = (p, id, sel) => !!p.row(id).querySelector(sel);
const later = (p, id) => p.row(id).classList.contains("d-later");
const icon = (p, id) => p.in(id, ".d-ico").innerHTML;
const list = html => `<ul class="d-card d-list">${html}</ul>`;
// One thing drawn by itself: its words, whether it is pale red, and whether there is anything to press.
const alone = (p, html) => {
    p.one("#box").innerHTML = list(html);
    return p.one("#box .d-state").words + (p.all("#box .d-fault").length ? ", red" : "") + (p.all("#box button").length ? ", with a button" : "");
};

console.log("\na light, a plug, a fan");
{
    const p = await openControls({ devices: [
        relay(1, "Hall lamp", true), relay(2, "Porch light", false), relay(3, "Kettle", true, { powerWatts: 8.4 }), relay(4, "Charger", true, { power: "0" }),
        relay(5, "Oven plug", true, { curEnergyLevel: 1234.4 }), relay(6, "Odd plug", "maybe"), relay(7, "Lamp <b>&\"", true), relay(8, "Clock plug", true, { powerWatts: 0.3 }),
        dimmer(9, "Passage", true, {}, { brightness: 45 }), sensor(10, "Pump meter", undefined, { powerWatts: 42 }), sensor(12, "Rack meter", undefined, { sensorValue: 34, "sensorValue.ui": "34 W" }), { id: 11, name: "Status page", class: "indigo.Device", enabled: true, onState: true, states: {} }],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map(i => T.row(by[i])).join("") + T.row(by[7], { info: true, also: "By the door", end: "Checked", name: undefined })
            + T.row(by[1], { key: "other:1", name: "Lamp", say: "On since noon", icon: "plug" })) });
    p.draw();
    check("one that is on: its name, On, a solid blue mark and a switch that is on", p.in(1, ".d-b").words === "Hall lamp" && p.says(1) === "On"
        && p.row(1).classList.contains("d-on") && p.in(1, ".d-sw").getAttribute("aria-checked") === "true" && p.in(1, ".d-sw").getAttribute("role") === "switch");
    check("one that is off", p.says(2) === "Off" && !p.row(2).classList.contains("d-on") && p.in(2, ".d-sw").getAttribute("aria-checked") === "false");
    checkIs("its switch is named after it", p.in(2, ".d-sw").getAttribute("aria-label"), "Porch light");
    checkIs("what it uses is in the same line", p.says(3), "On, using 8 W");
    checkIs("nothing is said as nothing", p.says(4), "On, using nothing");
    checkIs("a big figure in kW, as What's on has it", p.says(5), "On, using 1.23 kW");
    checkIs("a clock's trickle is not nothing", p.says(8), "On, using almost nothing");
    checkIs("a state nobody can read is not Off", p.says(6), "No reading");
    checkIs("one that dims says how bright", p.says(9), "On at 45%");
    check("a meter says what it uses and has nothing to press", p.says(10) === "Using 42 W" && !has(p, 10, "button"));
    checkIs("one whose single reading is in watts is a meter too", p.says(12), "Using 34 W");
    checkIs("and one that reads anything else is not", ["21.5 \u00b0C", "34 W/m\u00b2", "6 kW", "34", ""].map(ui => p.T.watts({ states: { sensorValue: 21.5, "sensorValue.ui": ui } })).join(), ",,,,");
    check("nor has a plugin's own status device", !has(p, 11, "button"));
    check("a name is shown as it is written, whatever is in it", p.in(7, ".d-b").words === "Lamp <b>&\"" && !has(p, 7, "b"));
    check("details, another line and a word at the right, where they are asked for", p.in(7, ".d-i").getAttribute("aria-label") === "Details for Lamp <b>&\""
        && p.in(7, ".d-i").getAttribute("data-details-id") === "7" && p.row(7).words.includes("By the door") && p.in(7, ".d-end").words === "Checked");
    check("a page may give its own name, words, mark and key", p.in("other:1", ".d-b").words === "Lamp" && p.says("other:1") === "On since noon"
        && icon(p, "other:1") !== icon(p, 1) && p.in("other:1", ".d-sw").getAttribute("data-id") === "1");
    check("each has a line of its own for what went wrong, and it is empty (F-110)", [1, 2, 3, 7].every(i => p.wrong(i) === ""));
    const inside = p.all("button, a").filter(b => b.parentNode.closest && b.parentNode.closest("button, a"));
    checkIs("no button stands in a button (F-120)", inside.length, 0);
    checkIs("no row at all for a device that is not there", p.T.row(null), "");
}

console.log("\nthe fire, in its plugin's own words");
{
    const fire = (id, more) => relay(id, "Fire", true, { measuredState: "on", measuredWatts: 1846.2, heavyLoad: "True", feedbackStatus: "", ...more });
    const p = await openControls({ devices: [fire(1), fire(2, { heavyLoad: "False", measuredWatts: 12 }), fire(3, { feedbackStatus: "Did not turn off" }),
        fire(4, { feedbackStatus: "Waiting for on", measuredState: "off" }), fire(5, { measuredState: "off" }), fire(6, { measuredState: "unknown" })],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6].map(i => T.row(by[i])).join("")) });
    p.draw();
    checkIs("the heater", p.says(1), "Heater on, using 1,846 W");
    checkIs("the flames alone, though heavyLoad is a text", p.says(2), "Flame only, using 12 W");
    check("one that did not do as it was told says so in red", p.says(3) === "Did not respond, still on" && p.in(3, ".d-state").classList.contains("d-bad"));
    check("and one on its way is red, as a press is", p.says(4) === "Turning on" && p.in(4, ".d-sw").classList.contains("d-waiting"));
    checkIs("off", p.says(5), "Off");
    checkIs("and what is only believed is said to be", p.says(6), "On, not confirmed");
}
{
    const fire = (id, on, more) => relay(id, "Fire", on, { measuredState: on ? "on" : "off", measuredWatts: 12, heavyLoad: false, feedbackStatus: "", ...more });
    const since = { 1: { on: false, at: "9:23pm" }, 2: { on: true, at: "3:14pm" }, 3: { on: true, at: "3:14pm" }, 4: { on: false, at: "9:23pm" }, 5: { on: false, at: "9:23pm" } };
    const p = await openControls({ slowMs: 9000, devices: [fire(1, false), fire(2, true), fire(3, false), fire(4, false, { feedbackStatus: "Waiting for on" }), fire(5, false, { feedbackStatus: "Did not turn on" })],
        draw: (T, by) => list([1, 2, 3, 4, 5].map(i => T.row(by[i], { since: since[i] })).join("")) });
    p.draw();
    checkIs("since when it is off, where the page knows", p.says(1), "Off since 9:23pm");
    check("and since when it is on, under its own words", p.says(2) === "Flame only, using 12 W" && p.row(2).words.includes("On since 3:14pm."));
    checkIs("not where that says otherwise than the device does", p.row(3).words.includes("since"), false);
    check("nor while a press is on its way, or has failed", p.says(4) === "Turning on" && p.says(5) === "Did not respond, still off" && !p.row(4).words.includes("since") && !p.row(5).words.includes("since"));
    p.press(p.in(1, ".d-sw"));
    await p.pass(400);
    p.draw();
    checkIs("nor once it has been pressed here", p.row(1).words.includes("since"), false);
}

console.log("\none that cannot be read");
{
    const at = ms => ({ lastChanged: stamp(ms) });
    const gone = (id, name, ms, more = {}) => relay(id, name, true, { deviceOnline: "false", powerWatts: 40 }, { ...at(ms), ...more });
    const p = await openControls({ devices: [
        gone(1, "Pump", NOW - 5 * HOUR), gone(2, "Router plug", NOW - 20 * HOUR), gone(3, "Attic plug", NOW - 4 * 24 * HOUR), gone(4, "Shed plug", NOW - 40 * 24 * HOUR), gone(5, "Cellar plug", NOW, { lastChanged: null }),
        relay(6, "Mixer", true, {}, { errorState: "no ack", ...at(NOW - HOUR) }), relay(7, "Old heater", true, {}, { enabled: false }), gone(8, "Bench plug", NOW - 2 * HOUR, { errorState: "unreachable" }),
        gone(9, "Washing machine plug", NOW - 3 * HOUR), relay(10, "Mill plug", true, {}, { errorState: "no ack" }), colourLamp(11, "Ceiling", 40, { errorState: "no ack" })],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6, 7, 8].map(i => T.row(by[i], { info: i === 6 })).join("") + T.row(by[9], { byDesign: true }) + T.row(by[10], { byDesign: true }) + T.lamp(by[11])
            + T.row(by[8], { byDesign: true, key: "also:8" })) });
    p.draw();
    checkIs("since when, today", p.says(1), "No answer since 7am");
    checkIs("yesterday", p.says(2), "No answer since 4pm yesterday");
    checkIs("this week", p.says(3), "No answer since Friday at noon");
    checkIs("longer ago", p.says(4), "No answer since 12 November");
    checkIs("since nobody knows when", p.says(5), "Not answering");
    checkIs("one in error", p.says(6), "The device reports an error");
    checkIs("one out of service, in words that can be read (F-118)", p.says(7), "Disabled in Indigo");
    check("its last state is claimed nowhere: no On, no watts, no blue mark", [1, 5, 6, 7, 8].every(i => !/\bOn\b|\bW\b/.test(p.row(i).words) && !p.row(i).classList.contains("d-on")));
    check("and none has a switch", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every(i => !has(p, i, ".d-sw")));
    check("a fault is pale red and marked", fault(p, 6) && !later(p, 6) && icon(p, 6) !== icon(p, 1));
    check("one that is only out of reach can wait: amber, with the same mark", later(p, 8) && !fault(p, 8) && icon(p, 8) === icon(p, 6));
    check("one switched off in Indigo is no fault, nor one whose plugin calls it none", [7, 1, 9].every(i => !fault(p, i) && !later(p, i)));
    checkIs("a plug that is off with its machine says that this is normal", p.says(9), "Off since 9am. Normal when the machine is off.");
    checkIs("also where its plugin marks it as out of reach, which is a fault in any other", p.says("also:8"), "Off since 10am. Normal when the machine is off.");
    check("and then it is neither red nor amber", !fault(p, "also:8") && !later(p, "also:8"));
    check("unless it is in error", p.says(10) === "The device reports an error" && fault(p, 10));
    check("a lamp has no slider and no colours either", !has(p, 11, "input") && !has(p, 11, ".d-presets") && p.says(11) === "The device reports an error");
    check("its details can still be opened", has(p, 6, ".d-i"));
}

console.log("\na lamp");
{
    const p = await openControls({ devices: [colourLamp(1, "Ceiling", 30), lamp(2, "Shelf", 100), lamp(3, "Stairs", 0), relay(4, "Porch", true),
        colourLamp(5, "Sofa lamp", 100, { whiteTemperature: 2710 }), colourLamp(6, "Film lamp", 18, { states: { colorMode: "color_rgb" }, redLevel: 100, greenLevel: 33, blueLevel: 9 }), colourLamp(7, "Bed lamp", 0)],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6].map(i => T.lamp(by[i])).join("") + T.lamp(by[7], { colours: false })) });
    p.draw();
    check("its row says how bright, and the slider and its figure stand there too", p.says(1) === "On at 30%" && p.in(1, "input").getAttribute("value") === "30" && p.in(1, "output").words === "30%");
    check("one that is off stands at nought", p.says(3) === "Off" && p.in(3, "input").getAttribute("value") === "0");
    checkIs("the slider is named", p.in(2, "input").getAttribute("aria-label"), "Shelf brightness");
    checkIs("a colour lamp has its colours", p.row(1).querySelectorAll(".d-presets button").map(b => b.words).join(", "), "Warm white, Movie, More colours");
    check("a plain one has none, and nor has one whose page wants none", !has(p, 2, ".d-presets") && !has(p, 7, ".d-presets"));
    const chosen = id => p.row(id).querySelectorAll("[aria-pressed=\"true\"]").map(b => b.words).join();
    check("the colour it stands at is the chosen one", chosen(5) === "Warm white" && chosen(6) === "Movie" && chosen(1) === "");
    check("one that does not dim is a row", !has(p, 4, "input") && p.says(4) === "On");
}

console.log("\na lock (F-141)");
const lock = (id, name, states, more) => relay(id, name, states.lockState ? undefined : true, states, { deviceTypeId: "doorLock", ...more });
{
    const devices = [lock(1, "Side lock", { lockState: "locked" }), lock(2, "Back lock", { lockState: "unlocked" }), lock(3, "Shed lock", { lockState: "locked", jammed: true }), lock(4, "Gate lock", { lockState: "locked", lockAnswering: "False" }),
        lock(5, "Cellar lock", { lockState: "not_fully_locked" }), lock(6, "Attic lock", {}, { onState: true }), lock(7, "Far lock", { lockState: "locked" }, { errorState: "timeout" }), sensor(8, "Side door", false)];
    const p = await openControls({ devices, config: { favourites: [{ type: "door", id: 8, lockId: 1, openAction: 77 }] }, draw: (T, by) => list([1, 2, 3, 4, 5, 7].map(i => T.lock(by[i])).join("") + T.row(by[6])) });
    p.draw();
    checkIs("Locked", p.says(1), "Locked");
    check("Unlocked, in pale red", p.says(2) === "Unlocked" && fault(p, 2) && !fault(p, 1));
    check("jammed, and locked in part, are not Locked", p.says(3) === "Jammed" && fault(p, 3) && p.says(5) === "Did not lock fully" && fault(p, 5));
    check("one whose plugin says it is not answering is not Locked", p.says(4) === "Not answering" && fault(p, 4));
    checkIs("nor one in error", p.says(7), "The device reports an error");
    check("none is a switch, nor is one that a page draws as a plain row", [1, 2, 3, 4, 5, 6, 7].every(i => !has(p, i, "button")) && p.says(6) === "Locked");
    check("where Home has its door, the row leads there", p.in(1, "a").getAttribute("href") === "index.html" && p.in(1, "a").words === "Door button" && !has(p, 2, "a"));
    p.T.reading({ now: NOW, checking: true });
    check("from a list kept from before it is Checking", p.T.lock(p.by[1]).includes(">Checking<") && !p.T.lock(p.by[2]).includes("d-fault"));
    p.T.reading({ now: NOW });
    check("also where the list has marked the device itself, and in a list of switches", [1, 2, 3, 5, 6, 7].every(i => [p.T.lock, p.T.row].every(draw => alone(p, draw(unanswered({ ...p.by[i], errorState: "" }))) === "Checking")));
    check("it is still known for a lock, by those who sort them, and has a lock's mark", [1, 2, 3, 5, 6, 7].every(i => p.T.isLock(unanswered(p.by[i]))) && (alone(p, p.T.row(unanswered(p.by[1]))), p.one("#box .d-ico").innerHTML) === (alone(p, p.T.lock(p.by[1])), p.one("#box .d-ico").innerHTML));
    check("as is a plain relay that is called a lock", alone(p, p.T.row(unanswered(relay(9, "Porch lock", true)))) === "Checking" && alone(p, p.T.row(relay(9, "Porch lock", true))) === "On, with a button");
    const like = [...devices, relay(20, "Block", true, {}, { deviceTypeId: "relayBlock" }), relay(21, "Clock", true, {}, { deviceTypeId: "wallClock" }), relay(22, "Lock", true, {}, { deviceTypeId: "zwLockType" }),
        relay(23, "Smart", undefined, { jammed: false }, { deviceTypeId: "smartlock" }), relay(24, "Door plug", true, {}, { deviceTypeId: "z2mRelay" }), relay(25, "L", true, {}, { deviceTypeId: "lock" }), relay(26, "D", true, {}, { deviceTypeId: "doorlock" })];
    check("what counts as a lock is Night check's own rule", like.every(d => p.T.isLock(d) === (p.win.NightCheckView.candidates([d]).locks.length === 1)),
        like.filter(d => p.T.isLock(d) !== (p.win.NightCheckView.candidates([d]).locks.length === 1)).map(d => d.name).join());
    // lock() has no words of its own: they are nightcheck-view.js's.
    const without = fs.readdirSync(PAGES).filter(f => f.endsWith(".html") && read(f).includes('"dashboards-controls.js"') && !read(f).includes('"nightcheck-view.js"'));
    check("every page with the shared controls has Night check's words too, but one that uses them only for a time, a line of readings, for what counts as running or as a lock, or to say when a radiator changes", without.every(f => !/\bDashTile\.(?!words\b|line\b|runsAbove\b|isLock\b|zone\.setStatus\b)/.test(read(f))), without.join());
}

console.log("\na thing that must stay on (F-142)");
{
    const p = await openControls({ config: { mustStayOn: [1, 2, 3, 4] }, devices: [relay(1, "Freezer", true, { powerWatts: 61 }), relay(2, "Storage", false, { powerWatts: 0 }), relay(3, "Router", true, { deviceOnline: false }, { lastChanged: stamp(NOW - 2 * HOUR) }),
        sensor(4, "Freezer meter", undefined, { power: 0 }), relay(5, "Kettle", true)], draw: (T, by) => list([1, 2, 3, 5].map(i => T.row(by[i])).join("") + T.always(by[4])) });
    p.draw();
    checkIs("its watts, and no more", p.says(1), "Must stay on. Using 61 W");
    check("in no list a switch, and no other button", [1, 2, 3, 4].every(i => !has(p, i, "button")) && has(p, 5, ".d-sw"));
    check("one that is off is pale red, and says why that matters", p.says(2) === "Off. It must stay on." && fault(p, 2) && !fault(p, 1));
    check("one that does not answer is a fault here, whatever its plugin thinks of it", p.says(3) === "No answer since 10am" && p.row(3).words.includes("It must stay on.") && fault(p, 3));
    checkIs("one that uses nothing just now", p.says(4), "Must stay on. Using nothing now");
    p.win.INDIGO_CONFIG.mustStayOn = [5];
    p.draw();
    check("the list from Settings says which, and not a name: with another list it is another thing", !has(p, 5, "button") && has(p, 1, ".d-sw"));
}

console.log("\na window and a door");
{
    const contact = (id, name, open, states = {}, more = {}) => sensor(id, name, open, { battery: 67, lastSeen: stamp(NOW - 6 * MIN), ...states }, { deviceTypeId: "contactSensor", ...more });
    const p = await openControls({ config: { contactSilent: { hours: 26 } }, devices: [contact(1, "Front window", false), contact(2, "Side window", true, { battery: 12 }), contact(3, "Back door", true, { battery: 0 }),
        contact(4, "Loft window", undefined), contact(5, "Cellar door", false, { lastSeen: stamp(NOW - 30 * HOUR) }), contact(6, "Porch window", false, { lastSeen: stamp(NOW - 49 * HOUR) }, { id: 6 })],
        draw: (T, by) => list([1, 2, 3, 4, 5].map(i => T.opening(by[i])).join("")) });
    p.win.DashUI.noteOpenSince({ 2: (NOW - 115 * MIN) / 1000 }, NOW / 1000);
    p.draw();
    checkIs("Shut, and when it was last heard", p.says(1), "Shut. Heard 6 minutes ago");
    checkIs("with its battery at the right", p.in(1, ".d-end").words, "Battery 67%");
    check("one that is open is pale red", p.says(3) === "Open" && fault(p, 3) && !fault(p, 1));
    checkIs("with the time, where the plugin saw it open", p.says(2), "Open since 10:05am. Battery 12%. Change it soon.");
    check("a battery that is nearly flat is said in red, with what to do, and nought is no reading", p.in(2, ".d-state .d-bad").words === "Battery 12%. Change it soon." && !has(p, 2, ".d-end") && !has(p, 3, ".d-end"));
    check("one with no reading is not Shut", p.says(4) === "No reading" && fault(p, 4));
    check("nor is one that has gone silent", p.says(5) === "Not heard from since 6am yesterday" && fault(p, 5));
    check("a window and a door have a mark of their own", icon(p, 1) !== icon(p, 3));
    check("none has a switch", [1, 2, 3, 4, 5].every(i => !has(p, i, ".d-sw")));
    checkIs("kept from before: Checking, neither open nor closed, and not red", alone(p, p.T.opening(unanswered(p.by[2]))), "Checking");
    const inner = d => alone(p, p.T.opening(d, { inner: true }));
    check("a door inside the house is said to be open, and not red", inner(p.by[3]) === "Open" && inner(p.by[1]) === "Shut. Heard 6 minutes ago");
    check("but red when nobody can tell, as any other", inner(p.by[4]) === "No reading, red" && inner(p.by[5]).endsWith(", red"));
}

console.log("\na sensor");
{
    const p = await openControls({ devices: [sensor(1, "Movement by the sofa", false, { temperature: 16.3, humidity: 57.4, battery: 100 }), sensor(2, "Hall presence", true, { battery: 15 }), sensor(3, "Leak under the sink", true), sensor(4, "Water at the boiler", false),
        sensor(5, "Air", undefined, { temperature: 18.24, humidity: 48.6 }), sensor(6, "Fridge", undefined, { temperature: -0.04, lastSeen: stamp(NOW - 5 * HOUR) }), sensor(7, "Bed presence", false, { temperature: 21, humidity: 40, tempAndHumiditySampling: "Off" }),
        sensor(8, "Car battery", null, { voltage: 12.61 }, { supportsOnState: false }), sensor(9, "Side door", true, {}, { deviceTypeId: "contactSensor" }), sensor(10, "Front doorbell", false), sensor(11, "New air sensor", undefined, { temperature: 0, humidity: 0 }), sensor(12, "Shelf", "?")],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => T.sensor(by[i], { info: i === 1 })).join("")) });
    p.draw();
    check("what it sees, and its air at the right", p.says(1) === "No movement. Battery 100%" && p.row(1).querySelectorAll(".d-end span").map(e => e.words).join(" ") === "16.3° 57%");
    check("one that sees somebody, and whose battery is low", p.says(2) === "Somebody there. Battery 15%. Change it soon." && p.in(2, ".d-state .d-bad").words === "Battery 15%. Change it soon." && !fault(p, 2));
    check("a page may ask what a sensor sees", p.T.sees(p.by[2]).moves === true && !p.T.sees(p.by[10]).moves && p.T.sees(p.by[3]).bad === true && p.T.sees(p.by[9]).opening === true);
    checkEq("and what air it reads: none where none was ever read, or the measuring is off", [1, 5, 7, 11].map(i => p.T.air(p.by[i])), [{ t: 16.3, h: 57.4 }, { t: 18.24, h: 48.6 }, null, null]);
    check("wet is a thing to see to, dry is not", p.says(3) === "Wet" && fault(p, 3) && p.says(4) === "Dry" && !fault(p, 4));
    check("one that only measures says its figures", p.in(5, ".d-end").words === "18.2° 49%" && !has(p, 5, ".d-state"));
    check("an old figure says how old", p.says(6) === "Not heard from since 7am" && fault(p, 6));
    check("and nought is never minus nought", /^0\.0°$/.test(p.in(6, ".d-end").words), p.in(6, ".d-end").words);
    check("no figure from one whose measuring is switched off, nor the noughts from before the first report", !has(p, 7, ".d-end") && !has(p, 11, ".d-end"));
    checkIs("a voltage", p.in(8, ".d-end").words, "12.61 V");
    checkIs("a window or door sensor is drawn as one", p.says(9), "Open");
    checkIs("a doorbell", p.says(10), "Not pressed");
    check("no reading is not all clear", p.says(12) === "No reading" && fault(p, 12));
    check("one named after a door, in a list kept from before, is Checking and not red", ["Front door movement", "Leak by the back door", "Window contact"].every(n => alone(p, p.T.sensor(unanswered(sensor(20, n, true, { battery: 80 })))) === "Checking"));
    // A presence sensor sees somebody who sits still, and one for movement does not: each says what it can (3.110.1).
    const sees = name => [true, false].map(on => alone(p, p.T.sensor(sensor(20, name, on))));
    checkEq("a presence sensor says who is there, by its name", ["Hall presence", "Landing Occupancy Sensor"].map(sees), [["Somebody there", "Nobody seen"], ["Somebody there", "Nobody seen"]]);
    checkEq("one for movement says movement, whatever else is in its name", ["Hall Motion Sensor", "Hall Presence Motion", "Hall PIR Presence", "Movement and presence", "Front Door Person"].map(sees), Array(5).fill(["Movement", "No movement"]));
    checkEq("and a page may ask which it is", ["Hall presence", "Hall motion"].map(n => !!p.T.sees(sensor(20, n, true)).there), [true, false]);
}

console.log("\na door that opens from here");
{
    const D = { deviceId: 1, openAction: 71, closeAction: 72 }, door = states => ({ id: 1, name: "Garage door", class: "indigo.Device", enabled: true, states });
    const p = await openControls({ devices: [door({ doorState: "closed" }), sensor(2, "Gate contact", false), relay(3, "Gate relay", false), relay(4, "Side lock", true, { onOffState: "True" }), sensor(5, "Side door", false, { onOffState: "False" })],
        draw: (T, by, page) => list(T.door(page.cfg || D, by, { room: "Yard" })) });
    const now = cfg => { p.cfg = cfg; p.draw(); return p.one("#box li"); }, line = () => p.one("#box .d-state").words;
    let li = now(D);
    check("closed: it offers to open, with the scene that opens it", line() === "Shut" && p.one("#box .d-btn").words === "Open" && p.one("#box .d-btn").getAttribute("data-action") === "71" && !li.classList.contains("d-fault"));
    for (const [state, words, offers, red] of [["open", "Open", "Close", true], ["stuck", "Stuck part way. Check it.", "Close", true], ["unknown", "No reading", "", true], ["opening", "Opening", "Open", false], ["closing", "Closing", "Close", false]]) {
        p.by[1].states.doorState = state;
        li = now(D);
        const b = p.all("#box .d-btn")[0];
        check(`${state}: ${words}`, line() === words && (b ? b.words : "") === offers && li.classList.contains("d-fault") === red && (!/ing$/.test(state) || (b.disabled && b.classList.contains("d-waiting"))), `${line()} / ${b ? b.words : ""}`);
        check(`${state}: what a screen reader calls the button is what it says`, !b || b.getAttribute("aria-label") === offers + " Garage door", b && b.getAttribute("aria-label"));
    }
    p.by[1].errorState = "no response";
    li = now(D);
    check("one that does not answer says that, and not that nothing opens it", line() === "The device reports an error" && !p.has("#box .d-btn") && !li.words.includes("no opener") && li.getAttribute("data-dsh-act-key") === "door:dev:1", li.words);
    const R = { pulseRelay: 3, statusContactId: 2, openWhenContactOnState: true, label: "Gate" };
    now(R);
    check("a plain relay: the sensor says how it stands", line() === "Shut" && p.one("#box .d-btn").words === "Open" && p.one("#box .d-btn").getAttribute("data-relay") === "3");
    p.by[2].onState = true;
    now(R);
    check("open", line() === "Open" && p.one("#box .d-btn").words === "Close");
    p.by[2].errorState = "timeout";
    now(R);
    check("its sensor is out: it can still be pressed, and nobody says which way it goes", line() === "The device reports an error" && p.one("#box .d-btn").words === "Open or close");
    p.by[2].errorState = "";
    p.by[3].errorState = "timeout";
    now(R);
    check("its relay is out: no button, and why", !p.has("#box .d-btn") && p.one("#box li").words.includes("Its opener: the device reports an error."));
    p.by[2].onState = false;
    now({ statusContactId: 2, openWhenContactOnState: true, label: "Old door" });
    check("no opener is set up: it says so, and offers nothing", line() === "Shut" && !p.has("#box .d-btn") && p.one("#box li").words.includes("It cannot be opened from here: no opener is set up."));
    now({ id: 5, lockId: 4, openAction: 73, label: "Side door" });
    check("a front door with a lock: Locked, and it opens", line() === "Locked" && p.one("#box .d-btn").getAttribute("data-action") === "73");
    p.by[3].errorState = "";
    p.T.reading({ now: NOW, checking: true });
    const kept = p.T.door(R, p.by), marked = (p.T.reading({ now: NOW }), p.T.door(R, { ...p.by, 2: { ...p.by[2], checking: true, onState: null } }));
    check("from a list kept from before: Checking, and nothing to press", [kept, marked].every(h => h.includes(">Checking<") && !/<button|d-fault|Shut/.test(h)));
}

console.log("\nout of reach, where nobody can tell how it stands");
{
    const away = { errorState: "unreachable" };
    const p = await openControls({ config: { mustStayOn: [4] }, devices: [sensor(1, "Hall Window", false, {}, away), sensor(2, "Back Door", false, {}, away), lock(3, "Cellar lock", { lockState: "locked" }, away),
        relay(4, "Freezer plug", true, {}, away), relay(5, "Lamp plug", true, {}, away)],
        draw: (T, by) => T.opening(by[1]) + T.opening(by[2], { inner: true }) + T.lock(by[3]) + T.always(by[4]) + T.row(by[5]) + T.line({ name: "Dryer", words: "Not answering", later: true, key: "own:1" }) });
    p.draw();
    check("a window that counts, a lock and what must stay on are red all the same", [1, 3, 4].every(i => fault(p, i) && !later(p, i)));
    check("a plug is amber, and so are an inside door and a row the page calls so", [2, 5, "own:1"].every(i => later(p, i) && !fault(p, i)));
    // No error is raised, because their plugin was told to raise none: it is known no better how they stand.
    const mute = { states: { deviceOnline: false } };
    for (const i of [1, 2, 3, 4, 5]) Object.assign(p.by[i], { errorState: "", states: { ...p.by[i].states, ...mute.states } });
    p.draw();
    checkEq("nor does it help that their plugin calls it no error", [1, 2, 3, 4, 5].map(i => (fault(p, i) ? "red" : later(p, i) ? "amber" : "plain") + ": " + p.says(i).split(" since")[0]),
        ["red: Not answering", "plain: Not answering", "red: Not answering", "red: Not answering", "plain: Not answering"]);
    for (const i of [1, 3, 4]) p.by[i].enabled = false;
    p.draw();
    checkEq("disabled in Indigo is no fault", [1, 3, 4].map(i => fault(p, i) || later(p, i)), [false, false, false]);
}

console.log("\na row of the page's own, and a button for several");
{
    const p = await openControls({ config: { mustStayOn: [3] }, devices: [relay(1, "Lamp", true), relay(2, "Porch", false), relay(3, "Freezer plug", true), relay(4, "Fire", true), relay(5, "Old lamp", true, {}, { errorState: "no ack" })],
        draw: (T, by, page) => T.line({ name: "Dishwasher", words: "Ready in 20 minutes", end: "Using 1.90 kW", icon: "plug", on: true, key: "own:1" }) + T.bulk({ key: "room:lights", send: [1, 2, 3, 4, 5], look: [by[1], by[2], by[4], by[5]], openLoop: [4], ...page.more }) });
    const button = more => { p.more = more; p.draw(); return p.one("#box .d-bulk .d-btn"); };
    let b = button();
    check("the page's own row", p.says("own:1") === "Ready in 20 minutes" && p.row("own:1").classList.contains("d-on") && p.in("own:1", ".d-end").words === "Using 1.90 kW");
    check("one light of two is on: All off (F-112)", b.words === "All off" && b.getAttribute("data-want") === "0");
    checkIs("and it goes to everything but what must stay on", b.getAttribute("data-send"), "1,2,4,5");
    p.by[1].onState = false;
    b = button();
    check("none is on: All on, whatever the fire was last sent, and one that cannot be read has no say", b.words === "All on" && b.getAttribute("data-want") === "1" && b.getAttribute("data-send") === "1,2,3,4,5");
    p.by[1].onState = true;
    b = button({ label: "Turn these 2 off" });
    checkIs("a page may word it", b.words, "Turn these 2 off");
    b = button({ want: false, look: [] });
    check("or say what it always does", b.getAttribute("data-want") === "0" && b.words === "All off");
    check("nothing to switch: no button", p.T.bulk({ key: "x:1", send: [3], want: false }) === "" && p.T.bulk({ key: "x:1", send: [] }) === "");
}

console.log("\na plug that its own setting holds on (3.110.1)");
{
    const mode = more => ({ meteringOnlyMode: true, ...more });
    const p = await openControls({ config: { mustStayOn: [5] }, devices: [relay(1, "Boiler plug", true, mode({ powerWatts: 7.6 })), relay(2, "Chair plug", true, mode()), relay(3, "Spare plug", false, mode({ powerWatts: 0 })),
        relay(4, "Iron plug", true, { meteringOnlyMode: false, powerWatts: 9 }), relay(5, "Router", true, mode({ powerWatts: 9 })), dimmer(6, "Hall lamp", true, mode(), { brightness: 40 }), relay(7, "Dryer plug", true, mode({ deviceOnline: false }))],
        draw: (T, by) => list([1, 2, 3, 4, 5, 6, 7].map(i => T.lamp(by[i], { info: i === 1 })).join("") + T.row(by[1], { key: "other:1", end: ["8 W", null] })) });
    p.draw();
    const ends = i => p.row(i).querySelectorAll(".d-end").map(e => e.words);
    checkEq("it has no switch, and says that it stays on where the switch would be", [1, 2].map(i => [has(p, i, ".d-sw"), p.says(i), ends(i)]), [[false, "On, using 8 W", ["Stays on"]], [false, "On", ["Stays on"]]]);
    checkEq("nor has a lamp held on a slider or colours", [has(p, 6, ".d-sw"), has(p, 6, "input"), ends(6)], [false, false, ["Stays on"]]);
    checkEq("beside whatever the page puts at the end of the row", ends("other:1"), ["8 W", "Stays on"]);
    check("the words stand where the switch did, after the round i", /<\/button><span class="d-end"><span class="d-s d-dim">Stays on<\/span><\/span><\/li>$/.test(p.T.row(p.by[1], { info: true })));
    checkEq("one that is off, or no longer held, has its switch; one that is silent has neither", [3, 4, 7].map(i => [has(p, i, ".d-sw"), ends(i).length]), [[true, 0], [true, 0], [false, 0]]);
    checkEq("one that must stay on by Settings says so, as it did", [p.says(5), ends(5)], ["Must stay on. Using 9 W", []]);
    const button = (send, more) => { p.one("#box").innerHTML = p.T.bulk({ key: "room:lights", send, look: send.map(i => p.by[i]), ...more }); const b = p.all("#box .d-btn")[0]; return b ? [b.words, b.getAttribute("data-send"), b.getAttribute("data-look")] : "none"; };
    checkEq("a button for several sends it nothing, off or on, and does not go by it", [button([1, 2, 4]), (p.by[4].onState = false, button([1, 2, 4])), button([1, 2, 4], { want: true })], [["All off", "4", "4"], ["All on", "4", "4"], ["All on", "4", "4"]]);
    checkIs("where nothing else is left there is no button", button([1, 2]), "none");
}

console.log("\nthe same answers as the pages that had the rule first");
{
    const p = await openControls({ devices: [], draw: () => "", scripts: ["energy-calc", "plan-view", "weather-view", "home-view"] });
    const home = /function favIcon\(kind, name\) \{[\s\S]*?\n {4}\}/.exec(read("index.html"));
    check("Home's rule for a mark is where it was", !!home);
    const favIcon = p.run(`(${home[0]})`), mark = name => p.T.row(relay(1, name, true));
    const names = ["Hall lamp", "Garage door", "Fan heater", "Extractor fan", "Kettle", "TV plug", "Side door", "Loft window", "Electric blanket", "Air purifier", "Burglar alarm", "Drive camera", "Sofa light", "Thing", "LED strip", "Fire"];
    const wrong = names.filter(n => !mark(n).includes(p.win.DashIcons.svg(favIcon("device", n))));
    check("a thing has the mark that its tile on Home has", wrong.length === 0, wrong.join());
    const times = [0, 30 * MIN, 3 * HOUR, 11.99 * HOUR, 12.5 * HOUR, 26 * HOUR, 3 * 24 * HOUR, 6.4 * 24 * HOUR, 8 * 24 * HOUR, 400 * 24 * HOUR];
    for (const [season, now] of [["winter", NOW], ["summer", Date.UTC(2026, 6, 14, 22, 40)]]) {
        const other = times.map(t => now - t).filter(ms => p.T.words.since(ms, now) !== p.win.HomeView.sinceWords(ms, now) || p.T.words.at(ms, now) !== p.win.HomeView.atWords(ms, now));
        check(`a time gone by is said as Home says it, in ${season}`, other.length === 0, other.map(ms => `${p.T.words.since(ms, now)} / ${p.win.HomeView.sinceWords(ms, now)}`).join("; "));
    }
    const W = p.T.words;
    check("and a time to come", W.until(NOW + 15 * HOUR, NOW) === "3am tomorrow" && W.until(NOW + 3 * HOUR, NOW) === "3pm" && W.until(NOW + 4 * 24 * HOUR, NOW) === "noon on Saturday" && W.until(NOW + 20 * 24 * HOUR, NOW) === "11 January 2027",
        [15, 3, 96, 480].map(h => W.until(NOW + h * HOUR, NOW)).join(" / "));
    check("an age", W.ago(20000) === "just now" && W.ago(90000) === "a minute ago" && W.ago(5 * HOUR) === "5 hours ago" && W.ago(47 * HOUR) !== W.ago(49 * HOUR) && W.ago(49 * HOUR) === "2 days ago");
    check("a temperature, one way: no minus nought, and no figure for no reading", p.T.temp.say(-0.04) === "0.0°" && p.T.temp.say(null) === "No reading" && p.T.temp.say(-1.26) === "-1.3°" && p.T.temp.whole(17) === "17°" && p.T.temp.whole(62.6) === "62.6°",
        [p.T.temp.say(-0.04), p.T.temp.say(-1.26), p.T.temp.whole(17)].join(" / "));
    const said = { "Left Window": "the left window", "Alex's Lamp": "Alex's lamp", "TV": "the TV", "Philips TV Plug": "the Philips TV plug", "Halloween Lights": "the Halloween lights", "The Den Light": "the Den light",
        "Lamp 2": "the lamp 2", "SPOT LIGHTS": "the spot lights", "constructor lamp": "the constructor lamp",
        "Doorway Motion": "the doorway motion", "Kitchen Island Lamp": "the kitchen island lamp" };
    const unlike = Object.keys(said).filter(n => W.said(n) !== said[n]);
    check("a name inside a sentence: the house's plain words are small, and a person or a make keeps its capital", unlike.length === 0, unlike.map(W.said).join(" / "));
    check("one thing is, several are", ["Colour lamp", "Glass lamp", "Glass", "Cactus"].every(n => W.isAre(n) === "is") && ["Display lights", "Stars "].every(n => W.isAre(n) === "are"));
}

console.log("\nthe sheet");
{
    const css = read("dashboards-blocks.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
    const rule = sel => (css.split("}").find(r => r.split("{")[0].trim() === sel) || "").split("{")[1] || "";
    check("the round i, minus, plus and the switch are 44 px to touch (F-193)", /width:44px;height:44px/.test(rule(".d-i")) && /width:44px;min-height:44px/.test(rule(".d-step .d-ctl .d-btn")) && /height:44px/.test(rule(".d-sw")) && /height:44px/.test(rule(".d-dimmer input")));
    check("and so is every button on a touch screen", /@media \(pointer:coarse\),\(max-width:699px\)\{ ?\.d-btn,[^{]*\{min-height:44px/.test(css));
    check("a name that opens the thing's own page is 44 px to touch as well, in a row and in a list of figures", /@media \(pointer:coarse\)\{ ?\.d-txt>a\.d-name\{position:relative;z-index:1;padding:9px 0 17px\}\.d-kv a\.d-name\{[^}]*min-height:44px/.test(css));
    const lined = css.split("}").map(r => r.split("{")).filter(r => /text-decoration/.test(r[1] || "")).flatMap(r => r[0].split(",")).map(s => s.trim());
    check("only a name that is a link has the line under it: not a tile's on Home, nor a radiator's (compare 1)", lined.includes("a.d-name") && lined.filter(s => /\.d-name(?::hover)?$/.test(s)).every(s => /(?:^|[ >])a\.d-name/.test(s)), lined.join(" | "));
    check("the lines of a tile's name stand apart when the words are twice the size: their height is in rem (eyes 11)", /line-height:min\(1\.1875rem,1\.55em\)/.test(rule(".d-tile .d-name")), rule(".d-tile .d-name"));
    check("one place says where the arrow of a fold stands: the far edge of its card (eyes 29), with a count just before it", /margin-left:auto/.test(rule(":is(details.d-card.d-fold,.d-card>details.d-fold:only-child)>summary.d-pad>:is(.d-count,:is(.dsh-icon,[data-icon]):not(.d-count+*))")));
    check("the button under Home's cameras breaks its words, and so stays on the screen when they are twice the size (eyes 31)", /white-space:normal/.test(rule(".d-page .h-stills")));
    const parts = [".d-sw[aria-checked=true] i", ".d-btn[aria-pressed=true]", ".d-on>.d-ico"].map(rule), waits = [".d-sw.d-waiting i", ".d-btn.d-waiting", ".d-step output.d-waiting,.d-dimmer output.d-waiting"].map(rule);
    check("on and chosen are solid blue", parts.every(r => /background:var\(--accent\)/.test(r)), parts.join(" | "));
    check("a press on its way is solid red, everywhere", waits.every(r => /background:var\(--waiting\)/.test(r)), waits.join(" | "));
    check("never dotted or dashed: only a chart's key has a dash", !/dotted|dashed/.test(css.replace(/\.d-legend \.d-dash\{[^}]*\}/, "")));
    check("an empty line for what went wrong takes no room", /display:none/.test(rule(".d-page .d-note:empty")));
}

done();
