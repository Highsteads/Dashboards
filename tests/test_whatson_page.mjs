// Filename:    test_whatson_page.mjs
// Description: What's on (active.html), run whole in a made-up house: which
//              groups are drawn and what stands in them, what each press sends,
//              that a row stays under the finger that pressed it, what must
//              stay on has no switch, a lock is one line, a fold stays as it
//              was left, and what the page says before the first reading and
//              after the last. The words and the sums have a test of their own
//              (test_whatson_view.mjs).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_whatson_page.mjs   (exit 0 = pass)

import { check, checkEq as eq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { relay, sensor, dimmer, lamp, unanswered, NOW, MIN, stamp } from "./lib/controls.mjs";

const ENERGY = 900, SEC = 1000;
const ROOMS = { sig: "one", rooms: {
    Hall: { lights: [1, 2] }, Kitchen: { lights: [3], plugs: [31] }, "Living Room": { lights: [4, 5], tv: [42] },
    Garage: { doors: [{ label: "Garage", relayIds: [80] }] } } };
const plug = (id, name, watts, more = {}) => relay(id, name, true, { powerWatts: watts }, more);
const lock = (id, name, state, more = {}) => relay(id, name, state === "locked", { lockState: state }, { deviceTypeId: "zwLockType", ...more });
const HOUSE = () => [
    lamp(1, "Hall Light", 60), relay(2, "Hall Lamp", false), relay(3, "Kitchen Ceiling", true), lamp(4, "Living Room Corner Lamp", 30), lamp(5, "Living Room Wall Light", 0),
    plug(31, "Kettle Plug", 1850), plug(32, "Fish Tank Plug", 185), relay(33, "Dryer Plug", true, { powerWatts: 5, deviceOnline: false }, { lastChanged: stamp(NOW - 64 * MIN) }),
    plug(34, "Iron Plug", 0), relay(35, "Radio", true), relay(42, "Samsung TV", false),
    plug(70, "Garage Freezer Plug", 60), sensor(71, "Server Meter", null, { sensorValue: 34, "sensorValue.ui": "34 W" }), relay(72, "Network Switch", true), relay(74, "Hall Router Plug", true, { powerWatts: 9 }),
    relay(80, "Garage Button", false), lock(90, "Back Door Lock", "locked"),
    { id: ENERGY, name: "Energy", class: "indigo.Device", enabled: true, errorState: "", onState: null, lastChanged: stamp(NOW - MIN), states: { homePowerWatts: 2500 } }];

/* The page, opened. The house does as it is told a moment later, but for what
   the test says of it (house). rooms: what rooms.json answers: a list, a number
   (404) or an Error. */
async function open(devices, { rooms = ROOMS, config = {}, house = {}, ...rest } = {}) {
    const by = Object.fromEntries(devices.map(d => [d.id, d])), at = { rooms };
    const does = (id, more) => { p.clock.setTimeout(() => Object.assign(by[id], more), 200); return { success: true }; };
    const p = await openPage("active.html", {
        config: { sigenDeviceId: ENERGY, mustStayOn: [70, 71, 72, 73, 74], ...config }, at: NOW,
        answer: what => /rooms\.json$/.test(what) ? at.rooms : 404,
        house: { getDevice: id => structuredClone(by[id]), getDevices: () => structuredClone(devices), turnOn: id => does(id, { onState: true }),
                 turnOff: id => does(id, { onState: false, brightness: 0 }), setBrightness: (id, v) => does(id, { onState: v > 0, brightness: v }), ...house }, ...rest });
    const group = id => p.all(`#g-${id} [data-dsh-act-key]`).map(e => e.getAttribute("data-dsh-act-key")).filter(k => /^device:/.test(k)).map(k => Number(k.slice(7)));
    return Object.assign(p, {
        by, at, group,
        beat: async () => { await p.readings(devices); return p; },                                            // one poll that is answered
        async wait(ms) { for (let t = 0; t < ms; t += 3000) { await p.beat(); await p.pass(Math.min(3000, ms - t)); } await p.beat(); return p; },
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        shown: () => p.all("#groups section:not([hidden])").map(s => s.id.slice(2)),
        head: id => p.text(`#g-${id} h2`),
        row: id => p.one(`#groups [data-dsh-act-key="device:${id}"]`),
        sw: id => p.row(id).querySelector(".d-sw"),
        touch: () => p.doc.fire(p.doc.body, "pointerdown"),
        open: async name => { const d = p.one(`[data-fold="${name}"]`); d.setAttribute("open", ""); p.doc.fire(d, "toggle"); await p.beat(); },
        sent: () => p.commands.filter(c => c[0] !== "gateAny").map(c => c.join(" ")),
    });
}

/* ── a house of an ordinary evening ──────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    eq("the answer names the lights, and the quiet line the biggest user", p.says(), ["Three lights are on: hall, kitchen ceiling and living room corner lamp.", "The biggest that is measured is the kettle, at 1.85 kW."]);
    eq("the small line says which page this is", p.text(".d-over").split(" ").slice(0, 2).join(" "), "What\u2019s on");
    eq("the groups that have something in them, in their order", p.shown(), ["lights", "silent", "using", "always", "idle", "off"]);
    eq("their headings", p.shown().map(p.head), ["Lights on", "Not answering", "Using power now", "Must stay on", "On, not running", "Off"]);
    eq("what stands in each", ["lights", "silent", "using", "idle", "off"].map(p.group), [[1, 3, 4], [33], [31, 32], [34, 35], [2, 5, 42]]);
    const all = p.all("#groups [data-dsh-act-key]").map(e => e.getAttribute("data-dsh-act-key"));
    eq("nothing stands in two groups", all.length, new Set(all).size);
    check("everything that has a switch here is a light, a plug or a fan, and a door's relay is none of them", !all.includes("device:80") && !p.has('[data-id="80"]'));
    eq("each light that dims has its slider, and only those", p.all('#g-lights input[type="range"]').map(e => [e.dataset.id, e.value]), [["1", "60"], ["4", "30"]]);
    eq("a plug says its name without the word, and its watts at the right", [32].map(id => [p.row(id).querySelector(".d-b").words, p.row(id).querySelector(".d-end").words]), [["Fish Tank", "185 W"]]);
    eq("a switch is called by the whole name", [p.sw(32).getAttribute("aria-label"), p.sw(5) && p.sw(5).getAttribute("aria-label")], ["Fish Tank Plug", "Living Room Wall Light"]);
    const bars = q => q.all("#g-using .d-meter i").map(e => e.getAttribute("style"));
    eq("the bars are as long as the watts, the biggest whole", bars(p), ["width:100%", "width:10%"]);
    eq("and the smallest is still to be seen", bars(await (await open([plug(31, "Kettle Plug", 3000), plug(32, "Clock Plug", 2)])).beat()), ["width:100%", "width:1%"]);
    const only = await (await open([plug(31, "Kettle Plug", 1850)])).beat();
    only.touch();
    Object.assign(only.by[31], { onState: false, states: { powerWatts: 0 } });
    await only.beat();
    eq("one that has been put out has no bar, while its row stands there still", [bars(only), only.row(31).querySelector(".d-end").words, only.has("#g-using .w-sum")], [["width:0%"], "nothing", false]);
    const fire = await (await open([relay(60, "Living Room Fire", true, { measuredState: "on", measuredWatts: "1500", heavyLoad: "True" }), plug(31, "Kettle Plug", 40)])).beat();
    eq("a fire says itself what it does, in its own row, and has its switch: its watts are its plug's, two rows down", [fire.group("using"), fire.row(60).querySelector(".d-state").words, bars(fire).length, !!fire.sw(60)], [[60, 31], "Heater on", 1, true]);
    const both = await (await open([relay(60, "Living Room Fire On/Off", true, { measuredState: "on", measuredWatts: "1500" }), plug(61, "Living Room Fire Plug", 1500), plug(31, "Kettle Plug", 500)])).beat();
    eq("a fire and the plug it stands on have a name each, and its watts stand beside the plug and are counted once",
        [both.group("using").map(id => both.row(id).querySelector(".d-b").words), /1[.,]5/.test(both.row(60).words), both.row(61).querySelector(".d-end").words, both.text("#g-using .w-sum").split(",")[0]],
        [["Living Room Fire", "Living Room Fire Plug", "Kettle"], false, "1.50 kW", "2.00 kW on the 2 that measure it."]);
    const quiet = await (await open([plug(70, "Garage Freezer Plug", 0), relay(72, "Network Switch", true)])).beat();
    eq("what must stay on and draws nothing just now adds up to nothing, in words", quiet.text("#g-always .w-card > p"), "Two things, using nothing now. One of them measures it.");
    eq("the total says how many it is of, with the house's own beside it (F-143)", p.text("#g-using .w-sum"), "2.14 kW on the 6 that measure it, of the house\u2019s 2.50 kW.");
    // Under the heading it made that heading stand higher than the ones beside it.
    eq("inside the card, so that no heading stands higher than another", [p.all("#g-using header > span").length, p.one("#g-using .w-sum").closest(".d-card") === p.one("#g-using .d-meter").closest(".d-card")], [0, true]);
    eq("and what else is in it", p.all("#g-using > p").map(e => e.words), ["The total also counts what must stay on."]);
    eq("what does not answer says since when, and that it is meant to be so", [p.row(33).querySelector(".d-state").words, p.sw(33)], ["Off since 10:56am. Normal when the machine is off.", null]);
    check("no filter is left: the groups do their work", !p.has("#filters") && !p.has("[data-filter]"));
    eq("no warning in the console", p.warnings, []);
}
{
    // An air purifier and the plug it names are one thing (3.110.1).
    const devices = [relay(201, "Bedroom Air Cleaner", true), plug(202, "Air Cleaner Plug", 4.2), plug(31, "Kettle Plug", 40)], p = await (await open(devices, { config: { poweredBy: { 201: 202 } } })).beat();
    eq("one row, called by the thing, with the plug's watts", [p.group("using"), p.group("idle"), p.row(201).querySelector(".d-b").words, p.row(201).querySelector(".d-end").words], [[31, 201], [], "Bedroom Air Cleaner", "4 W"]);
    check("nothing on the page switches the plug under it", !p.has('[data-id="202"]'));
    p.touch();
    await p.press(p.sw(201));
    await p.wait(5000);
    eq("its switch is the thing's own, and then the plug has its row again", [p.sent(), p.group("using")], [["turnOff 201"], [31, 201, 202]]);
}
{
    // The cooker has no meter: the biggest plug was called the biggest user (3.110.1).
    const devices = HOUSE(), p = await open(devices), energy = devices.find(d => d.id === ENERGY);
    Object.assign(energy, { states: { homePowerWatts: 6000 }, lastChanged: stamp(NOW) });
    await p.beat();
    eq("what the house uses beyond all that is measured is said, where it is more than the biggest", p.says()[1], "The biggest that is measured is the kettle, at 1.85 kW. About 3.9 kW is going to things that do not measure it.");
    eq("both figures stand out alike", p.all("#ans-line b").map(b => b.words), ["1.85 kW", "3.9 kW"]);
    p.by[31].onState = false; p.by[31].states.powerWatts = 0;
    energy.states.homePowerWatts = 2000;
    await p.beat();
    eq("a kettle switched off a moment ago is still in the house's figure: it is not called a thing without a meter", p.says()[1], "The biggest that is measured is the fish tank, at 185 W.");
    Object.assign(energy, { states: { homePowerWatts: 900 }, lastChanged: stamp(NOW + 20 * SEC) });
    await p.wait(21 * SEC);
    eq("and once the house has been read again the rest is said as it is", p.says()[1], "The biggest that is measured is the fish tank, at 185 W. About 610 W is going to things that do not measure it.");
}

/* ── where a name leads (3.114.0) ────────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat(), to = id => p.row(id).querySelector("a.d-name");
    eq("what measures its power: what it costs", to(31).getAttribute("href"), "meter.html?id=31");
    eq("a lamp that does not: when it was on", to(3).getAttribute("href"), "timeline.html?view=chart&device=3&state=onoffstate");
    eq("the switch beside it is as it was", [p.sw(3).getAttribute("onclick"), p.sw(3).closest("a")], ["DashTile.flip(this)", null]);
}

/* ── what must stay on (F-142) ───────────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    eq("how many they are, and what they use now: once, and by the setting's own name (3.110.1)", [p.head("always"), p.text("#g-always .w-card > p"), p.has("#g-always .d-fig")], ["Must stay on", "Four things, using 103 W now. Three of them measure it.", false]);
    eq("folded away", p.one("#g-always details").getAttribute("open"), null);
    eq("each with what it uses", p.all("#g-always .d-kv").map(e => e.words), ["Garage Freezer 60 W", "Server Meter 34 W", "Hall Router 9 W", "Network Switch Not measured"]);
    eq("not one of them has a switch, here or anywhere", [70, 71, 72, 74].filter(id => p.has(`[data-id="${id}"]`)), []);
    eq("it says why, and where that is chosen", [p.text("#g-always .d-fold > p"), p.one("#g-always .d-more").getAttribute("href")],
        ["None of them has a switch here, so that a stray tap cannot turn one off. Change this in Settings", "settings.html#stay-on"]);
}
{
    const p = await (await open(HOUSE())).beat();
    p.touch();
    p.by[70].states.deviceOnline = false;
    await p.beat();
    eq("one that has just stopped answering is not in the total", [p.text("#g-always .w-card > p"), p.text("#g-always .d-kv")], ["Four things, using 43 W now. Two of them measure it.", "Garage Freezer Not answering"]);
}
{
    const p = await (await open(HOUSE(), { config: { guestToken: "guest" } })).beat();
    eq("nor to a meter, nor to the history of anything", p.all("#groups a[href]").map(e => e.getAttribute("href")).filter(h => /meter|timeline/.test(h)), []);
    check("a guest is not sent to Settings", !p.has('a[href="settings.html#stay-on"]') && p.has("#g-always .d-kv"));
}
{
    const p = await (await open([plug(70, "Garage Freezer Plug", 60), relay(35, "Radio", false)])).beat();
    eq("one, two or three are not folded", [p.has("#g-always details"), p.all("#g-always .d-kv").map(e => e.words), p.all("#g-always .w-card > p").map(e => e.words.split(" ").slice(0, 4).join(" "))],
        [false, ["Garage Freezer 60 W"], ["One thing, using 60", "It has no switch"]]);
}
{
    // Zigbee plugs that their own setting holds on: each had a switch that could do nothing (3.110.1).
    const held = (id, name, w) => relay(id, name, true, { powerWatts: w, meteringOnlyMode: true });
    const p = await (await open([lamp(1, "Hall Light", 60), relay(3, "Kitchen Ceiling", true), held(4, "Living Room Corner Lamp", 5), held(61, "Boiler Plug", 7.6), held(62, "Bridge Plug", 0), held(63, "Chair Plug", 0), plug(31, "Kettle Plug", 40)])).beat();
    eq("each stands where it belongs, and none under what is on and using nothing", [p.group("lights"), p.group("using"), p.has("#g-idle h2"), p.all("#g-always .d-kv").map(e => e.words)], [[1, 3, 4], [31, 61], false, ["Bridge Plug Nothing now", "Chair Plug Nothing now"]]);
    eq("where the switch would be it says that it stays on, beside its watts", [61, 4].map(id => [!p.sw(id), p.row(id).querySelectorAll(".d-end").map(e => e.words)]), [[true, ["8 W", "Stays on"]], [true, ["Stays on"]]]);
    const css = read("dashboards-blocks.css");
    check("those words have room for their size, and with large text on a narrow card they go under the watts (eyes 11)", css.includes(`
.w-use:has(>.d-end+.d-end){grid-template-columns:minmax(0,1fr) auto max(52px,3.25rem)}
@container (max-width:17rem){
  .w-use:has(>.d-end+.d-end){grid-template-columns:minmax(0,1fr) auto}
  .d-row.w-use>.d-end+.d-end{grid-area:2/1/3/3}
  .d-row.w-use>.d-end+.d-end+.d-meter{grid-row:3;margin-right:66px}
}`));
    eq("its bar is there like the others'", p.all("#g-using .d-meter > i").map(e => e.getAttribute("style")), ["width:100%", "width:19%"]);
    eq("why they have no switch, and no way to Settings, where nobody chose them", [p.all("#g-always p").map(e => e.words).pop(), p.has('a[href="settings.html#stay-on"]')], ["None of them has a switch here: their own settings keep them on.", false]);
    eq("the button for the lights says how many it turns off, and leaves that one alone", p.text("#g-lights .d-btn"), "Turn these 2 off");
    p.touch();
    await p.press(p.one("#g-lights .d-btn"));
    await p.wait(5000);
    eq("nothing is sent to it", p.sent().sort(), ["turnOff 1", "turnOff 3"]);
}
{
    const p = await (await open([lamp(1, "Hall Light", 60), relay(4, "Living Room Corner Lamp", true, { meteringOnlyMode: true })])).beat();
    eq("beside a lamp that is held on, one light is not several: no button", [p.group("lights"), p.has("#g-lights .d-btn"), !!p.sw(1)], [[1, 4], false, true]);
}
{
    const p = await open([relay(73, "Garage Freezer Plug", false, { powerWatts: 0 }), lamp(1, "Hall Light", 60)]);
    await p.beat();
    eq("one that is off comes before everything, on pale red, and says so", [p.shown(), p.head("down"), p.row(73).classList.contains("d-fault"), p.row(73).querySelector(".d-state").words],
        [["down", "lights"], "Should be on", true, "Off. It must stay on."]);
    await p.press(p.button("Turn it on"));
    eq("with its cure beside it", p.sent(), ["turnOn 73"]);
    await p.wait(6000);
    eq("which goes once it is on", [p.group("down"), p.has("#g-down .d-btn"), p.group("always")], [[73], false, []]);
    await p.wait(12000);
    eq("and the freezer goes to its group", [p.shown(), p.all("#g-always .d-kv").length], [["lights", "always"], 1]);
}

/* ── off, by room, and switched on again ─────────────────────────── */
{
    const devices = [...HOUSE(), relay(43, "Kitchen Radio", false), relay(99, "Aerial", false)], p = await (await open(devices)).beat();
    eq("folded, with the rooms as headings", [p.text("#g-off .w-card > p"), p.one("#g-off details").getAttribute("open"), p.all("#g-off h3").map(e => e.words)],
        ["Two lights and three other things are off.", null, ["Living Room", "Hall", "Kitchen", "Elsewhere"]]);
    eq("a name leaves its room out, and the switch keeps it", [2, 5, 43, 99].map(id => [p.row(id).querySelector(".d-b").words, p.sw(id).getAttribute("aria-label")]),
        [["Lamp", "Hall Lamp"], ["Wall Light", "Living Room Wall Light"], ["Radio", "Kitchen Radio"], ["Aerial", "Aerial"]]);
    eq("a lamp that dims can be set from there too", p.row(5).querySelector("input").getAttribute("aria-label"), "Living Room Wall Light brightness");
    await p.press(p.sw(2));
    eq("its switch turns it on", p.sent(), ["turnOn 2"]);
    await p.set(p.row(5).querySelector("input"), "40");
    await p.wait(3000);
    eq("and so does its slider", p.sent(), ["turnOn 2", "setBrightness 5 40"]);
}

/* ── a press moves nothing under the finger ──────────────────────── */
{
    const devices = HOUSE(), p = await (await open(devices)).beat();
    p.touch();
    await p.press(p.sw(3));
    eq("one command goes", p.sent(), ["turnOff 3"]);
    check("red until the light shows it", p.sw(3).classList.contains("d-waiting") && p.row(3).querySelector(".d-state").words === "Turning off");
    await p.wait(5000);
    eq("the row says so where it stands", [p.group("lights"), p.row(3).querySelector(".d-state").words, p.sw(3).getAttribute("aria-checked")], [[1, 3, 4], "Off", "false"]);
    eq("the sentence and the button follow at once", [p.says()[0], p.text("#g-lights .d-btn")], ["Two lights are on: hall and living room corner lamp.", "Turn these 2 off"]);
    p.touch();
    await p.wait(9000);
    eq("nine seconds after the last touch it is there still", p.group("lights"), [1, 3, 4]);
    await p.wait(3000);
    eq("then it goes where it belongs", [p.group("lights"), p.group("off").includes(3)], [[1, 4], true]);
}
{
    const p = await (await open(HOUSE())).beat();
    p.touch();
    p.by[31].onState = false; p.by[31].states.powerWatts = 0; p.by[32].states.powerWatts = 400;
    await p.beat();
    eq("nor does anything move that the house did by itself, while somebody is at the page", p.group("using"), [31, 32]);
    p.doc.hidden = true; p.doc.hidden = false; p.doc.fire(p.doc.body, "visibilitychange");
    eq("looked at again, everything stands where it belongs", [p.group("using"), p.group("off").includes(31)], [[32], true]);
}

{
    const p = await (await open(HOUSE())).beat();
    p.touch();
    await p.press(p.sw(3));
    await p.wait(5000);
    const heard = () => p.run("markRefreshed()");                                                            // answered, and nothing has changed
    for (let i = 0; i < 4; i++) { heard(); await p.pass(1000); }
    eq("in a house where nothing else changes it is there still", p.group("lights"), [1, 3, 4]);
    for (let i = 0; i < 4; i++) { heard(); await p.pass(1000); }
    eq("and goes by itself when ten quiet seconds have passed", p.group("lights"), [1, 4]);
}

/* ── a press that fails is said in its row (F-110) ───────────────── */
{
    let refuses = true;
    const p = await (await open(HOUSE(), { house: { turnOff: () => { if (refuses) throw Object.assign(new Error("HTTP 500"), { status: 500 }); return { success: true }; } } })).beat();
    const note = id => p.row(id).querySelector(".d-note"), now = id => [p.row(id).querySelector(".d-state").words, p.sw(id).getAttribute("aria-checked"), p.sw(id).classList.contains("d-waiting")];
    await p.press(p.sw(3));
    await p.wait(1000);
    eq("one the house could not do: in red, in the row's own line, and the light is still on", [note(3).words, note(3).classList.contains("d-bad"), now(3)], ["Failed: the house could not do it", true, ["On", "true", false]]);
    eq("no other row says so, and none has moved", [p.all(".d-note").filter(e => e.words).length, p.group("lights")], [1, [1, 3, 4]]);
    await p.wait(12000);
    eq("it is gone after a while", note(3).words, "");
    refuses = false;
    await p.press(p.sw(3));
    await p.wait(6000);
    eq("one the house took and the light did not follow", [note(3).words, now(3)], ["No confirmation, check it", ["On", "true", false]]);
    eq("each press was sent once", p.sent(), ["turnOff 3", "turnOff 3"]);
}

/* ── between a press and the next reading ────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    await p.press(p.sw(3));
    await p.pass(1500);
    eq("the sentence follows a press at once, and does not wait for the next reading", [p.says()[0], p.sw(3).getAttribute("aria-checked")], ["Two lights are on: hall and living room corner lamp.", "false"]);
}
{
    const p = await (await open(HOUSE(), { house: { getDevices: () => { throw new Error("Network error: Failed to fetch"); } } })).beat();
    await p.press(p.sw(3));
    await p.pass(12000);
    eq("with no reading since, the light stands as it was last seen, and not as in the older list", [p.sw(3).getAttribute("aria-checked"), p.group("lights")], ["false", [1, 3, 4]]);
}

/* ── turn these off ──────────────────────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    await p.press(p.button("Turn these 3 off"));
    await p.wait(6000);
    eq("it goes to the lights that are on, and to nothing else", p.sent().sort(), ["turnOff 1", "turnOff 3", "turnOff 4"]);
    eq("and the answer follows", [p.says()[0], p.group("lights"), p.has("#g-lights .d-btn")], ["No lights are on.", [1, 3, 4], false]);
}
{
    const p = await (await open([lamp(1, "Hall Light", 60), relay(70, "Freezer Light", true)], { rooms: 404 })).beat();
    eq("two lights have their button", (await (await open([lamp(1, "Hall Light", 60), relay(2, "Hall Lamp", true)], { rooms: 404 })).beat()).text("#g-lights .d-btn"), "Turn these 2 off");
    eq("a lone light has its switch and no button beside it; one that must stay on is no light to turn off", [p.group("lights"), p.has("#g-lights .d-btn"), p.has("#g-always")], [[1], false, true]);
}

/* ── the lights outside (3.110.1) ────────────────────────────────── */
{
    const rooms = { sig: "one", rooms: { ...ROOMS.rooms, Drive: { lights: [11, 12] }, Garden: { lights: [13] } } };
    const p = await (await open([...HOUSE(), lamp(11, "Front Door Light", 100), relay(12, "Gate Light", true), lamp(13, "Back Door Light", 30)], { rooms })).beat();
    eq("the lights that somebody left on are those indoors, and the others are named apart", [p.says(), p.shown().slice(0, 3), p.head("outside")],
        [["Three lights are on: hall, kitchen ceiling and living room corner lamp.", "Three more are on outside. The biggest that is measured is the kettle, at 1.85 kW."], ["lights", "outside", "silent"], "Outside"]);
    eq("each stands in one list, with its own switch", [p.group("lights"), p.group("outside"), p.all("#g-outside .d-sw").length], [[1, 3, 4], [13, 11, 12], 3]);
    eq("no button puts out all that burn outside", p.all("#g-outside button").filter(b => !b.classList.contains("d-sw")).length, 0);
    await p.press(p.button("Turn these 3 off"));
    await p.wait(6000);
    eq("the button for the lights reaches none of them", p.sent().sort(), ["turnOff 1", "turnOff 3", "turnOff 4"]);
    eq("and then only those outside are on", p.says()[0], "Only the outside lights are on.");
    await p.press(p.sw(12));
    eq("one of them can be put out by its switch", p.sent().slice(3), ["turnOff 12"]);
}

/* ── the lock (F-141) ────────────────────────────────────────────── */
{
    const devices = HOUSE(), p = await (await open(devices)).beat();
    eq("one quiet line, which leads to Home", [p.text("#locks"), p.one("#locks a").getAttribute("href"), p.has("#locks .d-bad")], ["The back door is locked.", "index.html", false]);
    check("and no switch, in no group", !p.has('[data-id="90"]') && !p.has('[data-dsh-act-key="device:90"]'));
    p.by[90].states.lockState = "unlocked";
    await p.beat();
    eq("one that is not locked is in red", [p.text("#locks"), p.text("#locks .d-bad")], ["The back door is unlocked.", "The back door is unlocked."]);
}

/* ── a fold ──────────────────────────────────────────────────────── */
{
    const devices = [...HOUSE(), relay(36, "Beacon", true), relay(37, "Clock", true)], p = await (await open(devices)).beat();
    const word = () => p.one('[data-fold="idle"] summary').textContent;
    eq("shut to begin with, and it says what is in it to one who cannot see", [p.one('[data-fold="idle"]').getAttribute("open"), word()], [null, "Show them: what is on and not running"]);
    await p.open("idle");
    p.by[34].states.powerWatts = 0.4;
    await p.beat();
    eq("opened, it stays open through any redraw", [p.one('[data-fold="idle"]').getAttribute("open"), word()], ["", "Hide them: what is on and not running"]);
    eq("a plug that is on and draws nothing keeps its whole name: the iron is not on", p.all("#g-idle .d-b").map(e => e.words), ["Beacon", "Clock", "Iron Plug", "Radio"]);
    eq("and the others stay shut", p.one('[data-fold="always"]').getAttribute("open"), null);
    eq("the next visit begins with it shut", (await (await open(devices)).beat()).one('[data-fold="idle"]').getAttribute("open"), null);
}
{
    const lights = Array.from({ length: 60 }, (_, i) => relay(200 + i, "Lamp " + String(i + 1).padStart(2, "0"), true)), p = await (await open(lights, { rooms: 404 })).beat();
    eq("sixty lights: the first twelve, and the rest in a fold", [p.says()[0], p.group("lights").length, p.all('[data-fold="lights"] [data-dsh-act-key]').length, p.text("#g-lights .w-card > p"), p.text("#g-lights .d-btn")],
        ["60 lights are on.", 60, 48, "And 48 more.", "Turn these 60 off"]);
    const plugs = Array.from({ length: 16 }, (_, i) => plug(300 + i, "Meter " + String(i + 1).padStart(2, "0"), 100 - i)), q = await (await open(plugs, { rooms: 404 })).beat();
    eq("and of what draws power the rest is added up", q.text("#g-using .w-card > p"), "The other four use 346 W between them.");
}

/* ── the keyboard keeps its place ────────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    p.touch();
    p.sw(3).focus();
    p.by[3].onState = false;
    await p.wait(15000);
    check("a row that has gone into a shut fold leaves the keyboard on that fold", p.group("off").includes(3) && (p.doc.activeElement === p.sw(3) || p.doc.activeElement === p.one("#g-off summary")), p.doc.activeElement && p.doc.activeElement.localName);
    p.by[3].onState = true;
    p.sw(3).focus();
    await p.wait(15000);
    check("and one that has come out of it takes the keyboard along", p.group("lights").includes(3) && p.doc.activeElement === p.sw(3), p.doc.activeElement && p.doc.activeElement.localName);
}

/* ── a house with little in it ───────────────────────────────────── */
{
    const p = await (await open([], { rooms: 404 })).beat();
    eq("nothing at all", [p.says(), p.shown(), p.has("#locks a")], [["There are no lights or switches to show.", "Whatever Indigo can switch on and off is listed here."], [], false]);
    eq("no column holds a place for nothing", p.all("#groups > .d-stack").map(e => e.hidden), [true, true, true]);
    const q = await (await open([lamp(1, "Hall Light", 60)], { rooms: 404, config: { sigenDeviceId: undefined, mustStayOn: undefined } })).beat();
    eq("one lamp", [q.says(), q.shown(), q.all("#groups > .d-stack").map(e => e.hidden)], [["The hall light is on.", "Nothing else is switched on."], ["lights"], [false, true, true]]);
    const r = await (await open([plug(31, "Kettle Plug", 40)], { rooms: 404, config: { sigenDeviceId: undefined } })).beat();
    eq("no energy system: the total stands alone", r.text("#g-using .w-sum"), "40 W on the one that measures it.");
}

/* ── before the first reading, and when none comes ───────────────── */
{
    const p = await open(HOUSE());
    const empty = () => [p.has("#ans-title .d-skel"), p.has("#ans-line .d-skel"), p.shown(), p.has("main .d-over")];
    eq("at first the frame, the page's name and empty lines", empty(), [true, true, [], true]);
    await p.noAnswer(Object.assign(new Error("Showing the last known states"), { fromCache: true }));
    eq("a list from the store is on its way: nothing is said yet", empty(), [true, true, [], true]);
    await p.noAnswer();
    const words = p.run("DashUI.noReadingWords()"), says = p.says();
    eq("no answer: the shared sentence, its first half large", [says.join(" "), says[0].endsWith("."), says[1].length > 0], [words, true, true]);
    p.run('DashGate.reason = () => "stopped"');
    await p.noAnswer();
    eq("asked for anew at each try, so that a restart is called one (F-192)", p.says().join(" "), p.run("DashUI.noReadingWords()"));
    check("and that is another sentence", p.says().join(" ") !== words, words);
    await p.beat();
    check("the first reading takes its place", /^Three lights/.test(p.says()[0]));
    await p.noAnswer();
    check("a reading that fails later wipes nothing", /^Three lights/.test(p.says()[0]) && p.shown().length === 6);
    const live = () => p.live[p.live.length - 1][1], first = live().at;
    p.run("DashAction.tick = list => { window.fed = list.length; }");
    await p.pass(3000);
    p.by[1].brightness = 50;
    await p.beat();
    eq("each reading is told to the frame, which says when it was, and to a press that waits for one", [live().at - first, live().stale, p.win.fed], [3000, false, HOUSE().length]);
}

/* ── when the house stops answering ──────────────────────────────── */
{
    const p = await (await open(HOUSE())).beat();
    await p.pass(17 * SEC);
    eq("after fifteen seconds the page speaks of the past", [p.says(), p.text("#locks")],
        [["Three lights were on at noon: hall, kitchen ceiling and living room corner lamp.", "The house has not answered since. Everything here is as it was then."], "The back door was locked at noon."]);
    await p.beat();
    eq("and of the present as soon as it answers", [p.says()[0].slice(0, 16), p.text("#locks")], ["Three lights are", "The back door is locked."]);
}
{
    const p = await open(HOUSE()), devices = HOUSE().map(d => d.id === 90 ? unanswered(d) : d);
    const kept = Object.assign(devices, { kept: true, readAt: NOW - 5 * MIN });
    await p.readings(kept);
    eq("a list kept from the page before is drawn, and the lock is not said to be anything", [p.says()[0].slice(0, 16), p.text("#locks"), p.has("#locks .d-bad")], ["Three lights are", "Checking the back door.", false]);
    const q = await open(HOUSE());
    q._draw(Object.assign(HOUSE(), { kept: true, readAt: NOW - 5 * MIN }));                               // and no answer comes after it
    await q.pass(17 * SEC);
    eq("when nothing follows, the page says when that list was read", q.says()[0], "Three lights were on at 11:55am: hall, kitchen ceiling and living room corner lamp.");
    const night = Date.UTC(2026, 11, 23, 0, 5), before = night - 10 * MIN, dryer = relay(33, "Dryer Plug", true, { deviceOnline: false }, { lastChanged: stamp(before - 60 * MIN) });
    const r = await open([dryer], { at: night, rooms: 404 });
    r._draw(Object.assign([dryer], { kept: true, readAt: before }));
    eq("and a row tells its times as of then", r.row(33).querySelector(".d-state").words, "Off since 10:55pm. Normal when the machine is off.");
}

/* ── the rooms (F-014) ───────────────────────────────────────────── */
const asks = p => p.asked.filter(a => /rooms\.json$/.test(a[0])).length;
{
    let come;
    const p = await open(HOUSE(), { rooms: new Promise(r => { come = r; }) });
    await p.beat();
    check("the first drawing waits for the rooms, so that nothing is sorted twice", p.has("#ans-title .d-skel"));
    come(ROOMS);
    await p.pass(1);
    check("and comes with them", /^Three lights/.test(p.says()[0]));
    const q = await open(HOUSE(), { rooms: new Promise(() => {}) });
    await q.beat();
    await q.pass(2100);
    check("but no longer than two seconds", !q.has("#ans-title .d-skel") && q.shown().length > 0);
}
{
    const p = await (await open(HOUSE(), { rooms: 404 })).beat();
    check("a house with no rooms is drawn at once: a dimmer is a light, and a relay named as one", p.group("lights").join() === "1,4", p.group("lights").join());
    await p.wait(90 * SEC);
    eq("and is not asked for them again", asks(p), 1);
}
{
    const p = await (await open(HOUSE(), { rooms: new Error("Failed to fetch") })).beat();
    p.at.rooms = ROOMS;
    await p.wait(20 * SEC);
    eq("a list of rooms that did not come is not asked for at every beat", asks(p), 1);
    await p.wait(15 * SEC);
    eq("but again after half a minute", [asks(p), p.group("lights")], [2, [1, 3, 4]]);
}
{
    const p = await (await open(HOUSE())).beat();
    p.run('DashGate.rooms = () => "one"');
    await p.wait(60 * SEC);
    eq("while the fingerprint is the same, the rooms are read once", asks(p), 1);
    p.at.rooms = { sig: "two", rooms: { ...ROOMS.rooms, Kitchen: { lights: [], plugs: [3, 31] } } };
    p.run('DashGate.rooms = () => "two"');
    await p.wait(6 * SEC);
    eq("a light that was moved to the plugs is one no more, on a screen that was left open", [asks(p), p.group("lights"), p.group("idle").includes(3)], [2, [1, 4], true]);
    await p.wait(60 * SEC);
    eq("and it is read once more, not over and over", asks(p), 2);
    p.run('DashGate.rooms = () => "three"');
    p.doc.hidden = true;
    await p.wait(60 * SEC);
    eq("nor for a page that nobody sees", asks(p), 2);
}
{
    const p = await (await open(HOUSE())).beat();
    await p.wait(20 * 60 * SEC);
    eq("each reading is judged by its own time: the house's total has not been heard for twenty minutes", p.text("#g-using .w-sum"), "2.14 kW on the 6 that measure it.");
}

/* ── nothing of its own that the shared controls draw ────────────── */
{
    const html = read("active.html");
    check("no list is given the padding that a list takes away again", !/class="[^"]*\bd-list\b[^"]*\bd-pad\b|class="[^"]*\bd-pad\b[^"]*\bd-list\b/.test(html));
    check("no switch, slider or button of the page's own", !/type="(checkbox|range)"|class="[^"]*\b(toggle|d-sw|d-btn)\b|<button/.test(html));
    check("the old sheets are gone", !/dashboards-(bridge|controls)\.css/.test(html));
    check("the old head is gone, and its live mark is in the small line", !/topbar/.test(html) && /<div class="d-over d-s">What\u2019s on <span class="d-phone h-live" data-live><span data-dn-live><\/span><\/span><\/div>/.test(html));
}

done();
