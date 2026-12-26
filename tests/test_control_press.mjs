// Filename:    tests/test_control_press.mjs
// Description: A press on a shared control (dashboards-controls.js 3.0): a
//              switch, a slider, a colour, a radiator, a door, and one button
//              for several things. Red until the device shows it, once however
//              often it is pressed, and never lost in silence. The page is
//              drawn anew in the middle of every one of them, as the real pages
//              are every few seconds. Held here: a press that failed says so in
//              its row and a redraw does not lose it (F-110); one button says
//              what it will do and does that (F-112); a door that is a plain
//              relay is one request, which the plugin times (F-116); a change
//              that waits goes at once when the page is left, and is dropped,
//              and said to be, when it has waited too long (F-129).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { MIN, NOW, colourLamp, lamp, openControls, radiator, relay, sensor } from "./lib/controls.mjs";

const fails = (words, more) => () => { throw Object.assign(new Error(words), more); };
const GONE = "Network error: Failed to fetch";
const leave = p => { p.doc.hidden = true; p.doc.fire(p.doc.body, "visibilitychange"); return p.pass(0); };
const list = html => `<ul class="d-card d-list">${html}</ul>`;

console.log("\na switch");
const one = more => openControls({ devices: [relay(1, "Porch", false), relay(2, "Hall", true)], draw: (T, by) => list(T.row(by[1]) + T.row(by[2])), ...more });
{
    const p = (await one()).draw(), sw = () => p.in(1, ".d-sw"), before = p.list();
    await p.press(sw());
    check("pressed: red, busy, and it says what is being done", sw().classList.contains("d-waiting") && sw().getAttribute("aria-busy") === "true" && p.says(1) === "Turning on");
    check("its row does not claim to be on yet", !p.row(1).classList.contains("d-on"));
    check("and it is not switched off meanwhile, or a keyboard would lose its place", !sw().disabled && sw().getAttribute("aria-disabled") === null);
    await p.press(sw());
    p.draw(before);
    await p.press(sw());
    checkIs("pressed again on its way, before and after a redraw: nothing more is sent", p.sent().join(), "turnOn 1");
    check("and the redraw keeps it red", sw().classList.contains("d-waiting") && p.says(1) === "Turning on" && p.red(2) === "");
    await p.pass(1000);
    check("the device shows it: on, and no longer red", !sw().classList.contains("d-waiting") && sw().getAttribute("aria-busy") === null && sw().getAttribute("aria-checked") === "true" && p.says(1) === "On" && p.row(1).classList.contains("d-on"));
    checkIs("nothing went wrong, so nothing is said", p.wrong(1), "");
    p.draw(before);
    check("a list that was already on its way does not flick it back", p.says(1) === "On" && sw().getAttribute("aria-checked") === "true");
    await p.pass(4000);
    p.by[1].onState = false;
    p.draw();
    checkIs("later the list is believed again", p.says(1), "Off");
    checkEq("the page was told that a press had ended, and again when what it was seen to do is kept no longer", p.after, 2);
    await p.press(p.in(2, ".d-sw"));
    checkIs("one that is on is sent off, by name and never as a toggle", p.sent().pop(), "turnOff 2");
}
{
    const p = (await one({ house: { turnOn: fails(GONE) } })).draw();
    await p.press(p.in(1, ".d-sw"));
    check("it did not go: the row says so, under its words (F-110)", p.wrong(1) === "Failed: no answer from the house" && p.says(1) === "Off" && p.in(1, ".d-sw").getAttribute("aria-checked") === "false" && p.red(1) === "");
    p.draw();
    p.draw();
    checkIs("a redraw does not lose it", p.wrong(1), "Failed: no answer from the house");
    checkIs("a screen reader is told once, by name", p.text(".dsh-act-told"), "Porch. Failed: no answer from the house.");
    p.house.turnOn = id => { p.by[id].onState = true; };
    await p.press(p.in(1, ".d-sw"));
    checkIs("pressing again puts it away", p.wrong(1), "");
}
{
    const p = (await one({ house: { turnOn: fails("PIN entry cancelled") } })).draw();
    await p.press(p.in(1, ".d-sw"));
    check("cancelled at the PIN: said, and not in red", p.wrong(1) === "Cancelled" && !p.in(1, ".d-note").classList.contains("d-bad"));
    p.house.turnOn = fails("Guest access is read-only", { status: 403 });
    await p.press(p.in(1, ".d-sw"));
    check("a guest has had the page's own word for it, so the row says nothing", p.wrong(1) === "" && p.says(1) === "Off");
}
{
    const p = (await one({ house: { turnOn: () => ({ success: true }) } })).draw();
    await p.press(p.in(1, ".d-sw"));
    await p.pass(3000);
    checkIs("a device that does nothing: still asked", p.says(1), "Turning on");
    await p.pass(2000);
    check("then it says that it does not know, and shows what the device shows", p.wrong(1) === "No confirmation, check it" && p.says(1) === "Off" && p.in(1, ".d-sw").getAttribute("aria-checked") === "false");
    p.draw();
    checkIs("while the device stays as it was, so do the words", p.wrong(1), "No confirmation, check it");
    p.by[1].onState = true;
    p.draw();
    check("a later reading shows it did after all: the words are untrue, and go", p.wrong(1) === "" && p.says(1) === "On");
}
{
    const p = (await one({ house: { getDevice: fails(GONE) } })).draw();
    await p.press(p.in(1, ".d-sw"));
    await p.pass(6000);
    check("no reading could be had: no verdict, neither failed nor confirmed", p.wrong(1) === "" && p.red(1) === "" && p.in(1, ".d-sw").getAttribute("aria-checked") === "true");
    const looks = p.reads.length;
    await p.pass(20000);
    check("it was asked for more than once, and not for ever", looks >= 4 && looks <= 15 && p.reads.length === looks, looks + " " + p.reads.length);
    await p.press(p.in(1, ".d-sw"));
    checkIs("and the switch takes a press again", p.sent().join(), "turnOn 1,turnOff 1");
}
{
    const p = (await one({ slowMs: 9000 })).draw();
    await p.press(p.in(1, ".d-sw"));
    p.by[1].errorState = "no ack";
    p.draw();
    check("it stops answering on the way: its row has no switch any more, and is not greyed like a tile", !p.row(1).querySelector(".d-sw") && !p.row(1).classList.contains("busy") && p.says(1) === "Turning on");
    await p.pass(5000);
    check("the press ends, and the row says what is known", p.says(1) === "The device reports an error" && p.red(1) === "", p.says(1));
}

console.log("\na slider");
const dim = more => openControls({ devices: [lamp(3, "Shelf", 100), lamp(4, "Stairs", 0)], draw: (T, by) => list(T.lamp(by[3]) + T.lamp(by[4])), ...more });
{
    const p = (await dim()).draw(), before = p.list(), fig = () => p.in(3, "output");
    await p.set(p.in(3, "input"), 70);
    await p.set(p.in(3, "input"), 40);
    check("let go: its figure is red until the lamp is there", fig().words === "40%" && fig().classList.contains("d-waiting") && p.says(3) === "Changing" && p.red(4) === "");
    p.draw(before);
    check("a redraw keeps the figure, the knob and the red", fig().words === "40%" && fig().classList.contains("d-waiting") && p.in(3, "input").getAttribute("value") === "40" && p.says(3) === "Changing");
    await p.pass(400);
    checkIs("only the last figure goes", p.sent().join(), "setBrightness 3 40");
    await p.pass(1000);
    check("there: no longer red, and the row says it", !fig().classList.contains("d-waiting") && p.says(3) === "On at 40%");
    p.draw(before);
    check("a list from before does not send the knob back", p.in(3, "input").getAttribute("value") === "40" && p.says(3) === "On at 40%");
    await p.set(p.in(4, "input"), 25);
    await p.pass(1500);
    check("one that was off is on", p.row(4).querySelector(".d-row").classList.contains("d-on") && p.in(4, ".d-sw").getAttribute("aria-checked") === "true" && p.says(4) === "On at 25%");
}
{
    const p = (await dim({ house: { setBrightness: fails(GONE) } })).draw();
    await p.set(p.in(3, "input"), 40);
    await p.pass(500);
    check("it did not go: the row says so, and the knob is back where the lamp is", p.wrong(3) === "Failed: no answer from the house" && p.in(3, "output").words === "100%" && p.in(3, "input").value === "100" && p.red(3) === "");
    p.house.setBrightness = () => ({ success: true });
    await p.set(p.in(3, "input"), 40);
    checkIs("the next change puts the words away", p.wrong(3), "");
    await p.pass(6000);
    checkIs("a lamp that does not move says where it is", p.wrong(3), "No confirmation, it is at 100%");
}
{
    const p = (await dim()).draw(), slider = p.in(3, "input");
    p.doc.fire(slider, "pointerdown");
    slider.value = "30";
    p.doc.fire(slider, "input");
    p.doc.fire(slider, "pointercancel");
    p.doc.fire(slider, "change");
    await p.pass(1000);
    check("a finger that scrolled the page asked for nothing", p.sent().length === 0 && slider.value === "100" && p.in(3, "output").words === "100%");
}

console.log("\nthe page is left, or the phone locked (F-129)");
{
    const p = (await dim()).draw();
    await p.set(p.in(3, "input"), 40);
    checkIs("a level waits a moment for the finger to be done", p.sent().length, 0);
    await leave(p);
    checkIs("the page is hidden: it goes at once", p.sent().join(), "setBrightness 3 40");
    await p.pass(2000);
    checkIs("and once", p.sent().length, 1);
}
{
    const p = (await dim()).draw();
    await p.set(p.in(3, "input"), 40);
    p.clock.sleep(5 * MIN);
    await p.pass(0);
    check("the phone slept on it: it is not sent five minutes late, and says so", p.sent().length === 0 && p.wrong(3) === "Not sent" && p.in(3, "output").words === "100%", p.sent().join() + p.wrong(3));
}
const heat = more => openControls({ devices: [radiator(5, "Hall", 17, 17)], draw: (T, by) => T.radiator(by[5]), ...more });
{
    const p = (await heat()).draw(), plus = () => p.row(5).querySelectorAll(".d-ctl button")[1];
    await p.press(plus());
    await p.press(plus());
    checkIs("a radiator waits longer, for the last tap", p.sent().length, 0);
    p.win.listeners.pagehide.forEach(f => f());
    await p.pass(0);
    checkIs("the page is left: the last figure goes at once", p.sent().join(), "setHeatSetpoint 5 19");
    await p.pass(3000);
    checkIs("and once", p.sent().length, 1);
}
{
    const p = (await heat()).draw();
    await p.press(p.row(5).querySelectorAll(".d-ctl button")[1]);
    p.clock.sleep(20 * MIN);
    await p.pass(0);
    check("the phone slept on it: not sent, and the figure is what the room is meant to have", p.sent().length === 0 && p.in(5, ".d-then").words === "Not sent. This device went to sleep before it could be." && p.in(5, "output").words === "17°" && p.red(5) === "",
        `${p.sent().join()} ${p.in(5, ".d-then").words} ${p.in(5, "output").words}`);
    check("in red", p.in(5, ".d-then").classList.contains("d-bad"));
    await p.press(p.row(5).querySelectorAll(".d-ctl button")[1]);
    await p.pass(2000);
    checkIs("the next tap starts from there", p.sent().join(), "setHeatSetpoint 5 18");
}

console.log("\na colour");
{
    const p = (await openControls({ devices: [colourLamp(6, "Ceiling", 60)], draw: (T, by) => list(T.lamp(by[6])) })).draw(), pick = i => p.in(6, `[data-pick="${i}"]`);
    await p.press(pick(1));
    check("the one that was pressed is red, and the switch is not", pick(1).classList.contains("d-waiting") && !pick(0).classList.contains("d-waiting") && !p.in(6, ".d-sw").classList.contains("d-waiting") && p.says(6) === "Changing");
    await p.press(pick(0));
    await p.press(p.in(6, ".d-sw"));
    check("nothing else on that lamp is sent meanwhile", p.commands.length === 1 && p.commands[0][0] === "applyColour" && p.commands[0][2].preset === "movie");
    p.draw();
    check("a redraw keeps it red", pick(1).classList.contains("d-waiting"));
    await p.pass(1000);
    p.draw();
    check("it is there", p.red(6) === "" && p.says(6) === "On at 18%" && p.wrong(6) === "");
    p.house.applyColour = fails("HTTP 500");
    await p.press(pick(0));
    checkIs("one that failed says so", p.wrong(6), "Failed: the house could not do it");
}

console.log("\none button for several (F-112)");
const several = more => openControls({ config: { mustStayOn: [9] }, devices: [relay(1, "Sofa", true), relay(2, "Shelf", false), relay(3, "Fire", true), relay(9, "Aquarium", true)],
    draw: (T, by) => T.bulk({ key: "room:lights", send: [1, 2, 3, 9], look: [by[1], by[2], by[3]], openLoop: [3] }) + list([1, 2, 3, 9].map(i => T.row(by[i])).join("")), ...more });
const bulk = p => p.in("room:lights", ".d-btn");
{
    const p = (await several()).draw();
    checkIs("one of two is on: it offers All off", bulk(p).words, "All off");
    await p.press(bulk(p));
    check("red, whatever is drawn meanwhile", bulk(p).classList.contains("d-waiting") && (p.draw(), bulk(p).classList.contains("d-waiting")));
    await p.press(bulk(p));
    checkIs("everything is sent off, the fire with them, and what must stay on is left alone", p.sent().join(), "turnOff 1,turnOff 2,turnOff 3");
    await p.pass(1500);
    p.draw();
    check("done: it offers All on, and has nothing to say", bulk(p).words === "All on" && p.wrong("room:lights") === "" && !bulk(p).classList.contains("d-waiting"));
    await p.press(bulk(p));
    checkIs("and does what it says", p.sent().slice(3).join(), "turnOn 1,turnOn 2,turnOn 3,turnOn 9");
}
{
    const p = (await several({ house: { turnOff: id => { if (id === 2) throw new Error(GONE); p.by[id].onState = false; } } })).draw();
    await p.press(bulk(p));
    await p.pass(1500);
    checkIs("one of three failed", p.wrong("room:lights"), "1 of 3 failed");
    await p.pass(5000);                 // what the press found is not believed for ever
    p.house.turnOff = fails(GONE);
    p.by[1].onState = true;
    p.draw();
    checkIs("it is on again", bulk(p).words, "All off");
    await p.press(bulk(p));
    checkIs("all of them did", p.wrong("room:lights"), "Failed: no answer from the house");
    p.house.turnOff = () => ({ success: true });
    await p.press(bulk(p));
    await p.pass(6000);
    checkIs("all were sent and one did not go off", p.wrong("room:lights"), "1 of 2 went off");
}
{
    const p = (await several({ house: { gateAny: fails("PIN entry cancelled") } })).draw();
    await p.press(bulk(p));
    check("asked once whether this browser may, before anything goes", p.commands.map(c => c[0]).join() === "gateAny" && p.wrong("room:lights") === "Cancelled");
    checkEq("and for all of them together, so that the PIN is asked for once and not once a lamp", [p.commands[0][1].length > 1, [...p.commands[0][1]].join()], [true, bulk(p).getAttribute("data-send")]);
}
{
    const words = { off: "All lamps off", icon: "bulb" };
    const p = (await several({ draw: (T, by) => T.bulk({ key: "room:lights", send: [1, 2], look: [by[1], by[2]], ...words }) })).draw();
    check("a page may give its own words for off, and a mark in front", bulk(p).words === "All lamps off" && !!bulk(p).querySelector(".dsh-icon"));
    checkIs("which keep their width in bold", p.in("room:lights", ".d-btn [data-words]").getAttribute("data-words"), "All lamps off");
    await p.press(bulk(p));
    await p.pass(1500);
    p.draw();
    check("for on it says All on", p.sent().join() === "turnOff 1,turnOff 2" && bulk(p).words === "All on");
}

console.log("\na door that is a plain relay (F-116)");
const GATE = { pulseRelay: 21, statusContactId: 22, openWhenContactOnState: true, label: "Gate" };
const gate = (plugin, more = {}) => openControls({ devices: [relay(21, "Gate relay", false), sensor(22, "Gate contact", false)], draw: (T, by) => list(T.door(more.door || GATE, by, { room: "Yard" })),
    answer: (what, body, p) => { (p.told ||= []).push([what, body]); return (plugin[what] || (() => 404))(body, p); }, ...more });
const RED = "door:relay:21";
{
    let state = "working";
    const p = (await gate({ pulseRelay: () => ({ ok: true, state: "started", deviceId: 21, press: 4, ms: 1500 }), pulseState: () => ({ ok: true, deviceId: 21, press: 4, state, error: "" }) })).draw();
    await p.press(p.in(RED, ".d-btn"));
    check("one request, with the relay and its room", p.told.length === 1 && p.told[0][0] === "pulseRelay" && p.told[0][1].deviceId === 21 && p.told[0][1].room === "Yard", JSON.stringify(p.told));
    check("the page itself never switches the relay, so a locked phone cannot leave it on", !p.commands.some(c => /^turn|^toggle/.test(c[0])) && p.commands.map(c => c.join(" ")).join() === "gateAny 21,22");
    check("red until its sensor shows it", p.in(RED, ".d-btn").classList.contains("d-waiting") && p.says(RED) === "Opening" && (p.draw(), p.says(RED) === "Opening" && p.in(RED, ".d-btn").classList.contains("d-waiting")));
    await p.press(p.in(RED, ".d-btn"));
    checkIs("pressed again on its way: nothing goes", p.told.filter(t => t[0] === "pulseRelay").length, 1);
    await p.pass(3000);
    state = "done";
    await p.pass(3000);
    const asked = p.told.length;
    await p.pass(5000);
    checkIs("the plugin says how it went, and is then left alone", p.told.length, asked);
    p.by[22].onState = true;
    p.draw();
    check("the sensor shows it", p.says(RED) === "Open" && p.in(RED, ".d-btn").words === "Close" && p.wrong(RED) === "" && !p.in(RED, ".d-btn").classList.contains("d-waiting"));
}
{
    const p = (await gate({ pulseRelay: () => ({ ok: true, state: "started", press: 5, ms: 1500 }), pulseState: () => ({ ok: true, press: 5, state: "failed", error: "The relay may still be on. Check it." }) })).draw();
    await p.press(p.in(RED, ".d-btn"));
    await p.pass(3000);
    checkIs("a relay that may still be on says so in the plugin's own words", p.wrong(RED), "The relay may still be on. Check it.");
    await p.pass(40000);
    p.draw();
    checkIs("and goes on saying it: it is not to be missed", p.wrong(RED), "The relay may still be on. Check it.");
}
{
    const p = (await gate({ pulseRelay: () => ({ ok: true, state: "busy", press: 6, ms: 1500 }), pulseState: () => ({ ok: true, press: 9, state: "failed", error: "Another press altogether." }) })).draw();
    await p.press(p.in(RED, ".d-btn"));
    await p.pass(5000);
    checkIs("what became of another press is not said of this one", p.wrong(RED), "");
}
{
    const p = (await gate({ pulseRelay: () => new Error("Failed to fetch") })).draw();
    await p.press(p.in(RED, ".d-btn"));
    check("no answer came: the row does not say that nothing was done, and it can be pressed again",
        p.wrong(RED) === "No answer from the house, so it may not have been done." && !p.in(RED, ".d-btn").classList.contains("d-waiting"), p.wrong(RED));
    p.draw();
    checkIs("a list in which the gate still stands shut leaves the words", p.wrong(RED), "No answer from the house, so it may not have been done.");
    p.by[22].onState = true;                 // the press had arrived all the same
    p.draw();
    checkEq("its sensor shows it open: the words go", [p.says(RED), p.wrong(RED)], ["Open", ""]);
}
{
    const p = (await gate({ pulseRelay: () => 500 })).draw();
    await p.press(p.in(RED, ".d-btn"));
    check("the house said no: that is what the row says", /^Failed: /.test(p.wrong(RED)), p.wrong(RED));
}
{
    const p = (await gate({ pulseRelay: () => ({ ok: true, state: "started", press: 1, ms: 1500 }), pulseState: () => ({ ok: true, press: 1, state: "done", error: "" }) }, { house: { gateAny: fails("Incorrect PIN") } })).draw();
    await p.press(p.in(RED, ".d-btn"));
    check("a wrong PIN: nothing is asked of the plugin", !p.told && p.wrong(RED) === "Not sent: wrong PIN", p.wrong(RED));
}
{
    const p = (await gate({ pulseRelay: () => ({ ok: true, state: "started", press: 1, ms: 1500 }), pulseState: () => ({ ok: true, press: 1, state: "done", error: "" }) }, { door: { pulseRelay: 21, label: "Gate" } })).draw();
    checkIs("no sensor says how it stands", p.in(RED, ".d-btn").words, "Open or close");
    await p.press(p.in(RED, ".d-btn"));
    checkIs("so it says only that it was pressed", p.says(RED), "Pressed");
}

console.log("\na door with a scene for each way");
{
    const door = { id: 31, name: "Garage door", class: "indigo.Device", enabled: true, states: { doorState: "closed" } }, K = "door:dev:31";
    const actionWatch = { 71: { timeoutSec: 30, sendingText: "Opening…", workingText: "Opening…", timeoutText: "No confirmation — check the door", rules: [{ when: [{ id: 31, state: "doorState", is: "open" }], phase: "done", text: "Open" }] } };
    const p = (await openControls({ devices: [door], config: { actionWatch }, draw: (T, by) => list(T.door({ deviceId: 31, openAction: 71, closeAction: 72 }, by)) })).draw();
    await p.press(p.in(K, ".d-btn"));
    check("it runs the scene that opens it, once", p.sent().join() === "executeActionGroup 71" && p.says(K) === "Opening");
    p.by[31].states.doorState = "opening";
    p.draw();
    check("the door says that it moves", p.says(K) === "Opening" && p.in(K, ".d-btn").disabled);
    p.by[31].states.doorState = "open";
    p.draw();
    check("and that it is open, with nothing green in between", p.says(K) === "Open" && p.in(K, ".d-btn").words === "Close" && p.red(K) === "" && p.wrong(K) === "");
}
void NOW;
done();
