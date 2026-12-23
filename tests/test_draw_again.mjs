// Filename:    test_draw_again.mjs
// Description: What a page does with a reading that changes nothing on it, and
//              with one that comes while something is being pressed
//              (DashUI.draw and DashUI.placeOf, F-202 and F-203).
//              Run in the pages that use them, What's on, Heating and a room,
//              each whole in a stand-in page (lib/page.mjs). The one that
//              matters most is a reading that says what the last one said
//              after a switch was moved by hand: a page that skipped it would
//              go on showing the hand's answer and not the house's.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_draw_again.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage } from "./lib/page.mjs";

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0), ago = s => new Date(NOW - s * 1000).toISOString();
const dev = (id, name, kind, o = {}) => Object.assign({
    id, name, class: `indigo.${kind}Device`, enabled: true, errorState: "", onState: false, states: {}, deviceTypeId: "", lastChanged: ago(120) }, o);
const house = replies => what => { const r = replies[what]; return r === undefined ? 503 : typeof r === "function" ? r() : r; };
async function part(title, fn) {
    console.log("\n" + title);
    try { await fn(); } catch (e) { check("the part ran", false, e && (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}
const down = (p, el) => p.doc.fire(el, "pointerdown", { button: 0 }), up = (p, el) => p.doc.fire(el, "pointerup", { button: 0 });

const THINGS = () => [dev(1, "Desk Lamp", "Dimmer", { onState: true, brightness: 30 }), dev(2, "Kettle Plug", "Relay"), dev(3, "Porch Light", "Relay", { onState: true })];
const whatsOn = async () => { const p = await openPage("active.html"); await p.readings(THINGS()); return p; };
const row = (p, id) => p.one(`[data-dsh-act-key="device:${id}"]`), sw = (p, id) => p.one(`input[type="checkbox"][data-id="${id}"]`), dim = p => p.one('input[type="range"][data-id="1"]');
// What's on draws the shared rows (3.110.0): a switch is a button, and each of its groups is a box of its own.
const tap = (p, id) => p.one(`.d-sw[data-id="${id}"]`), isOn = (p, id) => tap(p, id).getAttribute("aria-checked") === "true";
const DIMMED = v => THINGS().map(d => d.id === 1 ? { ...d, brightness: v } : d);      // a change beside the porch light

await part("A reading that changes nothing on the page", async () => {
    const p = await whatsOn(), first = row(p, 1);
    await p.readings(THINGS());
    check("draws nothing", row(p, 1) === first);
    await p.readings([...THINGS(), dev(9, "Hall Presence Sensor", "Sensor", { onState: true })]);
    check("nor does a change to something the page does not show", row(p, 1) === first);
    const kettle = row(p, 2);
    await p.readings(THINGS().map(d => d.id === 2 ? { ...d, onState: true } : d));
    check("a change to one that it does show is drawn", row(p, 2) !== kettle && isOn(p, 2));
    check("and the group it is not in is left as it was", row(p, 1) === first);
});

await part("A reading that comes under a finger or a held mouse button", async () => {
    const p = await whatsOn(), button = tap(p, 3);
    down(p, button);
    await p.readings(DIMMED(45));
    check("waits, so that the press lands on the part it began on", tap(p, 3) === button && button.isConnected);
    up(p, button);
    await p.readings(DIMMED(45));
    check("and for the moment between letting go and the click", tap(p, 3) === button);
    p.commands.length = 0;
    await p.press(button);
    checkEq("one press, one command", p.commands.map(c => c.slice(0, 2)), [["turnOff", 3]]);
    await p.pass(5000);
    await p.readings(DIMMED(45));
    check("the next reading is drawn as it always was", tap(p, 3) !== button && dim(p).value === "45");
});
await part("One let go elsewhere, and one that is never let go", async () => {
    const p = await whatsOn();
    let was = tap(p, 3);
    down(p, was); up(p, p.one("h1"));
    await p.pass(400);
    await p.readings(DIMMED(31));
    check("let go outside the list: drawn from then on", tap(p, 3) !== was);
    was = tap(p, 3);
    down(p, was); p.doc.fire(was, "pointercancel");
    await p.pass(400);
    await p.readings(THINGS().map(d => d.id === 3 ? { ...d, onState: false } : d));
    check("a finger that went on to scroll the page: the same", tap(p, 3) !== was && !isOn(p, 3));
    was = tap(p, 3);
    down(p, was);
    await p.pass(9000); await p.readings(DIMMED(32));
    check("held for nine seconds: not yet", tap(p, 3) === was);
    await p.pass(1100); await p.readings(DIMMED(32));
    check("no page is held for ever by a finger that never went up", tap(p, 3) !== was);
});

await part("After a press the house has the last word, however late it says it", async () => {
    const p = await whatsOn();
    const lost = async () => { throw new Error("Network error: Failed to fetch"); };
    // The command went, and then no reading at all could be had for a minute.
    const real = p.house.getDevice;
    p.house.getDevice = lost;
    await p.press(tap(p, 2));
    await p.pass(13000);
    check("nothing has said otherwise: the switch stands as it was asked to", isOn(p, 2) === true);
    await p.pass(47000);
    check("after a minute the page speaks of the last reading, and the switch with it", / at noon: /.test(p.text("h1")) && isOn(p, 2) === false, p.text("h1"));
    await p.press(tap(p, 2));
    p.house.getDevice = real;
    await p.readings(THINGS());
    await p.pass(5000);
    await p.readings(THINGS());
    check("the first reading that comes back says it is off, and off it is drawn", isOn(p, 2) === false && !/noon/.test(p.text("h1")));
    await p.pass(16000);
    await p.readings(THINGS());
    const now = row(p, 2);
    await p.readings(THINGS());
    check("and then the page rests again", row(p, 2) === now);
    // A level moved by hand, by a page that never let go of it: nothing sent, nothing pressed.
    dim(p).value = "80";
    await p.readings(THINGS());
    checkEq("a slider that is not where it was drawn goes back to the lamp's own level", dim(p).value, "30");
});
await part("The first reading after a press is drawn whatever it says", async () => {
    const p = await whatsOn(), first = row(p, 3);
    await p.press(row(p, 1).querySelector(".d-txt"));      // on the words of a row: it does nothing
    await p.readings(THINGS());
    check("in the seconds after it", row(p, 3) !== first);
    await p.pass(14000); await p.readings(THINGS());
    const later = row(p, 3);
    await p.pass(2000); await p.readings(THINGS());
    check("once more when they are over", row(p, 3) !== later);
    const rest = row(p, 3);
    await p.pass(3000); await p.readings(THINGS());
    check("and not again", row(p, 3) === rest);
});

const LAMP = o => dev(1, "Hall Lamp", "Dimmer", Object.assign({ onState: true, brightness: 40, supportsRGB: true, states: { brightnessLevel: 40, colorMode: "xy" }, redLevel: 100, greenLevel: 50, blueLevel: 0 }, o));
const HALL = (o, reads = 17.4) => [LAMP(o), dev(2, "Hall Main Light", "Relay"), dev(21, "Hall Window Contact Sensor", "Sensor"), dev(31, "Hall Bay Radiator", "Thermostat", { setpointHeat: 18, states: { temperatureInput1: reads } })];
const room = async () => {
    const p = await openPage("room.html", { search: "?room=Hall", answer: house({ "rooms.json": { rooms: { Hall: { lights: [1, 2], windows: [21], radiators: [31] } } }, evoHomeStatus: { ok: false } }) });
    await p.readings(HALL());
    return p;
};
await part("The keyboard keeps its place in a room, on every kind of control (F-203)", async () => {
    const p = await room();
    let level = 40;
    for (const [what, find] of [
        ["a lamp's switch", () => p.one('.d-sw[data-id="1"]')], ["its slider", () => dim(p)], ["its details", () => p.one('.d-i[data-details-id="1"]')],
        ["a quick choice", () => p.button("Movie")], ["More colours", () => p.button("More colours")],
        ["the lights' one button", () => p.one('[data-dsh-act-key="room:lights"] .d-btn')],
        ["a radiator's minus", () => p.button("Bay Radiator, one degree cooler")], ["its plus", () => p.button("Bay Radiator, one degree warmer")],
        ["its details", () => p.button("Details for Bay Radiator")]]) {
        const was = find(); was.focus();
        await p.readings(HALL({ brightness: ++level }, 17.4 + (level - 40) / 10));
        // Each group is a box of its own (3.110.0): the button at the head says the same, so it is the same one.
        check(what, (find() !== was || what === "the lights' one button") && p.doc.activeElement === find(), p.doc.activeElement && p.doc.activeElement.outerHTML.slice(0, 120));
    }
    p.button("Bay Radiator, one degree warmer").focus();
    await p.readings(HALL({ brightness: 7 }).filter(d => d.id !== 2));
    check("also when a card before it has gone", p.doc.activeElement === p.button("Bay Radiator, one degree warmer"));
    await p.readings(HALL({ brightness: 8 }).filter(d => d.id !== 31));
    check("a control that is gone hands it to no other", p.doc.activeElement === p.doc.body);
});
await part("Two controls that do the same are told apart by their place", async () => {
    const p = await openPage("active.html", { now: NOW, replies: house({ devices: [] }) });
    const box = p.doc.createElement("div"); p.doc.body.appendChild(box);
    box.innerHTML = '<button type="button">One</button><button type="button">Two</button>';
    const back = p.win.DashUI.placeOf(box, box.querySelectorAll("button")[1]);
    box.innerHTML = '<button type="button">One more</button><button type="button">Two more</button>';
    checkEq("the second is found again, not the first", back().textContent, "Two more");
    box.innerHTML = "<p>Nothing to press</p>";
    checkEq("and nothing when it has gone", back(), null);
});

await part("The details of a radiator give the keyboard back to their own button", async () => {
    const p = await room(), i = () => p.button("Details for Bay Radiator");
    i().focus(); await p.press(i());
    check("open", p.one("#details").open);
    await p.readings(HALL({ brightness: 60 }));
    await p.press(p.one("#details").querySelector("button"));
    check("and back", !p.one("#details").open && p.doc.activeElement === i());
});

await part("Heating", async () => {
    const ZONES = t => [dev(31, "Hall Radiator", "Thermostat", { setpointHeat: 18, states: { temperatureInput1: t || 17.4 } }), dev(32, "Kitchen Radiator", "Thermostat", { setpointHeat: 19, states: { temperatureInput1: 19 } })];
    const p = await openPage("heating.html", { answer: house({ "rooms.json": { rooms: { Hall: { radiators: [31] }, Kitchen: { radiators: [32] } } }, evoHomeStatus: { ok: false } }) });
    await p.readings(ZONES());
    const zone = () => p.one('[data-dsh-act-key="device:31"]'), first = zone();
    await p.readings(ZONES());
    check("the same figures draw nothing", zone() === first);
    const plus = zone().querySelectorAll("button")[1];
    checkEq("the second button of a card is its plus", plus.getAttribute("aria-label"), "Hall, one degree warmer");
    down(p, plus); await p.readings(ZONES(17.6)); up(p, plus); p.commands.length = 0; await p.press(plus); await p.pass(1500);
    checkEq("a plus held across a reading still raises the radiator", p.commands.slice(0, 1), [["setHeatSetpoint", 31, 19]]);
    await p.pass(20000); await p.readings(ZONES()); await p.pass(20000); await p.readings(ZONES());
    await p.readings([]);
    check("no radiators is said", /There is no heating to show/.test(p.text("#content")));
    await p.readings(ZONES());
    check("and the same ones back are drawn over it", p.has('[data-dsh-act-key="device:31"]') && !/no heating to show/.test(p.text("#content")));
});

done();
