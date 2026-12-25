// Filename:    tests/test_last_look_2026_12_23.mjs
// Description: What the last reading of the rooms and Heating pages found before
//              they went live (23-12-2026), each held here so that it stays
//              mended. Things that cannot be read: one that can wait hid one that
//              cannot, a favourite was plain where its room was red, a plug off
//              with its machine was told as news. A house that cools was told of
//              only as one that does not heat. And presses: a door on a relay
//              whose row said "Shut" once it was open, an answer that was lost
//              after the thing was done, a colour chosen just before the page
//              was left, and a link that moved under the finger. That a room's
//              card and its page agree is in test_card_and_page_agree.mjs.
//              Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_last_look_2026_12_23.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { HOUR, MIN, NOW, colourLamp, openControls, radiator, relay, sensor, stamp } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { openPage, read } from "./lib/page.mjs";
import { openHeating } from "./lib/heating.mjs";
import { homePage } from "./lib/home.mjs";

const heard = ms => new Date(NOW - ms).toISOString(), list = html => `<ul>${html}</ul>`;
const says = (id, name, on, states = {}, more = {}) => sensor(id, name, on, { lastSeen: heard(5 * MIN), battery: 90, ...states }, { deviceTypeId: "z2mOccupancySensor", ...more });
const contact = (id, name, open, more = {}) => says(id, name, open, {}, { deviceTypeId: "z2mContactSensor", ...more });
const broken = d => ({ ...d, errorState: "no ack" });
const away = d => ({ ...d, errorState: "unreachable", states: { ...d.states, availability: "offline" } });       // its plugin calls it an error
const mute = d => ({ ...d, states: { ...d.states, availability: "offline" }, lastChanged: stamp(NOW - 5 * HOUR) });   // and here it does not
const LOCK = { deviceTypeId: "zwLockType" };
const wall = (id, name, reads, set, states = {}, more = {}) => radiator(id, name, reads, set, { trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined, ...states }, more);
const cooler = (id, name, on) => wall(id, name, 26.1, 21, { hvacCoolerIsOn: on, setpointCool: 24 }, { hvacMode: "indigo.kHvacMode.Cool", setpointCool: 24 });
function rules(files = [], config = {}) {
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London", ...config }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${NOW};`, ctx);
    ["dashboards-ui", "dashboards-action", "dashboards-controls", "nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view", ...files].forEach(f => vm.runInContext(read(f + ".js"), ctx, { filename: f }));
    return ctx;
}
const card = (devices, room, { config, setup = { openings: [], locks: [], garages: [] } } = {}) =>
    rules([], config).HomeView.rooms(devices, { rooms: { Hall: room } }, { nowMs: NOW, setup })[0];
// What the Floor plan writes in the room's outline: it is drawn from the card's own entry (3.114.0).
const plan = (devices, room, config) => {
    const H = rules([], config), hall = H.HomeView.rooms(devices, { rooms: { Hall: room } }, { nowMs: NOW, setup: { openings: [], locks: [], garages: [] } })[0];
    return [...H.FloorPlanView.svg({ width: 600, height: 400, rooms: [{ room: "Hall", points: [[0, 0], [600, 0], [600, 400], [0, 400]] }] }, { Hall: hall }, { scale: 1, now: NOW }).html.matchAll(/<text [^>]*>(.*?)<\/text>/g)].slice(1).map(m => m[1].replace(/<[^>]+>/g, "")).join(", ");
};

console.log("\none that can wait does not hide one that cannot (figures 1 and 2)");
{
    const fire = away(relay(1, "Hall Fire On/Off", false)), bad = broken(relay(2, "Hall Lamp", false));
    const both = card([fire, bad], { lights: [1, 2], openLoop: [1] });
    checkEq("a fire out of reach beside a lamp in error: red", [both.fault, both.say], [true, "2 devices not answering"]);
    checkEq("the fire alone is said, and not in red", [card([fire], { lights: [1], openLoop: [1] })].map(r => [r.fault, r.say])[0], [false, "A device is not answering"]);
    const two = card([radiator(1, "Hall Radiator", 19, 18), away(radiator(2, "Hall Door Radiator", 19, 18)), mute(relay(3, "Hall Lamp", false))], { radiators: [1, 2], lights: [3] });
    check("one dead radiator of two, beside a lamp that is only silent: red", two.fault, two.say);
    const same = card([broken(contact(1, "Hall Window", false))], { windows: [1], motion: [1] });
    checkIs("one that stands in two of the room's lists is one device", same.say, "A device is not answering");
}

console.log("\na plug that is off with its machine is no news (figures 10)");
{
    const plug = mute(relay(1, "Hall Mixer Plug", true)), pump = mute(relay(2, "Hall Pump", true)), lamp = relay(3, "Hall Lamp", true);
    checkEq("the card tells of the lamp", [card([plug, pump, lamp], { plugs: [1], switches: [2], lights: [3] }).say, card([plug, pump, lamp], { plugs: [1], switches: [2], lights: [3] }).quiet.map(q => q.id)], ["1 light on", [2, 1]]);
    checkIs("and so does the Floor plan", plan([plug, pump, lamp], { plugs: [1], switches: [2], lights: [3] }), "1 light on");
    const must = card([mute(relay(1, "Hall Router Plug", true))], { plugs: [1] }, { config: { mustStayOn: [1] } });
    checkEq("one that must stay on is red", [must.fault, must.say], [true, "A plug is not answering"]);
    checkEq("so is a lock", [card([mute(relay(1, "Hall Door Lock", true, {}, LOCK))], { plugs: [1] }).fault], [true]);
}

console.log("\na washing machine and a fridge are told of on the card (the card said \"All off\")");
{
    const monitor = states => relay(1, "Hall Fridge Monitor", true, { health: "ok", runState: "running", ...states }), room = { appliances: [{ label: "Fridge-Freezer", cycleId: 1, monitorId: 2 }] };
    const plug = relay(2, "Hall Fridge Plug", true, { powerWatts: 60 });
    checkEq("well: nothing is said", [card([monitor(), plug], room).fault, card([monitor(), plug], room).say], [false, "All off"]);
    const bad = card([monitor({ health: "notRunning", status: "The compressor has not run" }), plug], room);
    checkEq("one that needs a look is red, by its own name", [bad.fault, bad.say], [true, "Fridge-Freezer needs a look"]);
    checkIs("and the Floor plan says so too", plan([monitor({ health: "notRunning" }), plug], room), "Fridge-Freezer needs a look");
    checkEq("a meter fault is that, and not a device in error", [card([broken(monitor({ health: "meterFault" })), plug], room).say], ["Fridge-Freezer needs a look"]);
    const quiet = card([monitor(), mute(plug)], room), page = await openRoom(room, [monitor(), mute(plug)]);
    check("a fridge that says nothing is never off with its machine: red on the card", quiet.fault && /not answering/.test(quiet.say), quiet.say);
    check("and on its page, which does not call it normal", page.one("#g-appliances .d-row").classList.contains("d-fault") && /No answer since/.test(page.text("#g-appliances")) && !/Normal/.test(page.text("#g-appliances")), page.text("#g-appliances"));
}

console.log("\nfavourites are red for what their rooms are red for (figures 3 and 7)");
{
    const favourites = [21, 22, 23, 24, 25].map(id => ({ type: "device", id })).concat({ type: "door", id: 26, label: "Shed" });
    const page = homePage({ now: NOW, config: { favourites }, nightRead: async () => ({ setup: { openings: [21], locks: [], garages: [] }, problem: null }) });
    const door = { id: 26, name: "Shed Door", class: "indigo.Device", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "closed" } };
    const devices = [contact(21, "Hall Window", false), radiator(22, "Hall Radiator", 19, 18), wall(23, "Hall Thermostat", 19, 18), relay(24, "Hall Lamp", false), contact(25, "Hall Cupboard Door", false), door];
    page.run("CHOICE = { openings: [21], locks: [], garages: [] }");
    const red = l => { page.draw(l); page.run("renderAll()"); return page.el("favourites").querySelectorAll(".fav-tile").map(t => t.classList.contains("d-fault")); };
    const how = make => devices.map(make);
    checkEq("while they answer none is", red(devices), [false, false, false, false, false, false]);
    const gone = red(how(away));
    checkEq("a radiator, a thermostat and a door that are out of reach are; a lamp is not", [gone[1], gone[2], gone[3], gone[5]], [true, true, false, true]);
    checkEq("disabled in Indigo none is, a door's tile no more than another", red(how(d => ({ ...d, enabled: false }))), [false, false, false, false, false, false]);
}

console.log("\none name, once (figures 4 and 5)");
{
    const parts = plan([radiator(1, "Hall Radiator", 18, 19), radiator(2, "Hall Stairs Radiator", 17, 19)], { radiators: [1, 2] });
    check("the Floor plan does not say \"radiator radiator\"", !/radiator radiator/.test(parts) && /18\.0\u00b0 and 17\.0\u00b0 at radiators/.test(parts), parts);
    const mixed = plan([radiator(1, "Hall Radiator", 18, 19), wall(2, "Hall Thermostat", 17, 19)], { radiators: [1, 2] });
    check("nor calls a wall thermostat a radiator", !/thermostat radiator|radiator radiator/.test(mixed) && /18\.0\u00b0 at radiator and 17\.0\u00b0 at thermostat/.test(mixed), mixed);
    const p = await openRoom({ radiators: [1] }, [broken(wall(1, "Hall Thermostat", 19, 18))]);
    check("nor does the room's own sentence", /The thermostat is not answering\./.test(p.text("#ans-title")), p.text("#ans-title"));
}

console.log("\nwhat needs a look, on Home (figures 6 and 9)");
{
    const ctx = rules([], { mustStayOn: [1] }), H = ctx.HomeView;
    const told = (devices, quiet = []) => H.things({ nowMs: NOW, devices, devicesAt: NOW, quiet }, []).items.map(i => [i.kind, i.level, (i.html || i.text || "").replace(/<[^>]+>/g, "")]);
    const one = d => told([d]).map(i => i[1]);
    checkEq("a router, a lock and a thermostat that do not answer are listed in red, whatever their plugins call it",
        [one(mute(relay(1, "Hall Router Plug", true))), one(mute(relay(2, "Hall Door Lock", true, {}, LOCK))), one(mute(wall(3, "Hall Thermostat", 19, 18)))], [["bad"], ["bad"], ["bad"]]);
    checkEq("a lamp and a plug that do not are not", [one(mute(relay(4, "Hall Lamp", false))), one(mute(relay(5, "Hall Mixer Plug", false)))], [[], []]);
    checkEq("a lamp whose plugin calls it an error is, and it can wait", one(away(relay(4, "Hall Lamp", false))), ["warn"]);
}

console.log("\na house that cools (figures 11, eyes 5)");
{
    const rooms = { sig: "one", rooms: { Hall: { radiators: [1] }, Study: { radiators: [2] } } };
    const title = async devices => { const p = await openHeating(devices, { rooms }); await p.beat(); return p.says(); };
    const both = await title([cooler(1, "Hall Thermostat", true), cooler(2, "Study Thermostat", true)]);
    check("Heating says that the cooling runs, and where", /^The cooling is running, in the Hall and the Study\.$/.test(both[0]), both.join(" | "));
    const one = await title([cooler(1, "Hall Thermostat", true), wall(2, "Study Thermostat", 19, 21, { hvacHeaterIsOn: true })]);
    check("beside a room that heats both are told", /^The heating is running, in the Study\.$/.test(one[0]) && /The cooling is running, in the Hall\./.test(one[1]), one.join(" | "));
    const none = await title([cooler(1, "Hall Thermostat", false), cooler(2, "Study Thermostat", false)]);
    checkIs("and when neither runs, that the heating does not", none[0], "The heating is not running.");
    checkIs("the room's card", card([cooler(1, "Hall Thermostat", true)], { radiators: [1] }).say, "Cooling");
    check("the Floor plan", /Cooling$/.test(plan([cooler(1, "Hall Thermostat", true)], { radiators: [1] })), plan([cooler(1, "Hall Thermostat", true)], { radiators: [1] }));
    const link = async (d, controls) => (await openRoom({ radiators: [1] }, [d], { config: { heatingControls: controls } })).one("#g-heating .d-more").words;
    checkEq("the way to the rest of them is named for what is there", [await link(cooler(1, "Hall Thermostat", true), false), await link(radiator(1, "Hall Radiator", 19, 18), false)], ["All heating", "All radiators"]);
}

console.log("\nno history is kept: the graph is folded from the start (eyes 6)");
{
    const session = (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, clear: () => m.clear() }; })();
    const visit = async history => { const p = await openHeating(undefined, { search: "?zone=1", history, session }); await p.beat(); await p.pass(200); return p.one("#z-chart").classList.contains("z-none"); };
    const gone = new Error("SQL Logger database not found"), asked = () => new Promise(() => {}), kept = { ok: true, deviceId: 1, start: NOW / 1000 - 86400, end: NOW / 1000, series: {}, decisions: { available: false, items: [] } };
    checkEq("not before it is known; then before the next page has its answer", [await visit(asked), await visit(gone), await visit(asked)], [false, true, true]);
    checkEq("and no longer once it is kept again", [await visit(kept), await visit(asked)], [false, false]);
}

console.log("\nHome's sheet (eyes 1 and 3)");
{
    const own = read("index.html"), wide = own.slice(own.indexOf("@media (min-width: 1200px)"));
    check("the answer reaches down beside the two cards only where they stand beside it", (own.match(/grid-template-rows: auto 1fr/g) || []).length === 1 && /^@media \(min-width: 1200px\) \{\s*\/\*[^]*?\*\/\s*#top3:not\(:has\(#peek\)\) \{ grid-template-rows: auto 1fr; row-gap: 0; \}/.test(wide));
    check("the Weather card's sentences have a line each", /#s-weather \.d-card > \.d-s \{ display: block; \}/.test(own));
}

console.log("\nHome's list names what a room is red for");
{
    const said = (devices, room, config = {}, setup = { openings: [1], locks: [], garages: [] }) => {
        const H = rules([], config).HomeView, [r] = H.rooms(devices, { rooms: { Hall: room } }, { nowMs: NOW, setup });
        const t = H.things({ devices, devicesAt: NOW, nowMs: NOW, quiet: r.quiet, battery: { items: [] }, batteryAt: NOW }, [], null);
        return [r.fault, t.items.map(x => x.say), t.notes.some(n => /^The hall lamp is not answering\. It may be switched off at the wall\.$/.test(n))];
    };
    const fridge = { appliances: [{ label: "Fridge", monitorId: 1 }] };
    checkEq("a fridge's plug that does not answer, which its plugin calls no fault", said([mute(relay(1, "Hall Fridge Plug", true))], fridge), [true, ["Hall Fridge Plug is not answering"], false]);
    checkEq("a window that counts, the same", said([mute(contact(1, "Hall Window", false))], { windows: [1] }), [true, ["Hall Window is not answering"], false]);
    checkEq("a lamp off at the wall is only noted", said([mute(relay(1, "Hall Lamp", false))], { lights: [1] }), [false, [], true]);
    checkEq("a freezer's plug that must stay on, and is off, is red in its room too",
            said([relay(1, "Hall Freezer Plug", false)], { appliances: [{ label: "Freezer", monitorId: 1 }] }, { mustStayOn: [1] }), [true, ["Hall Freezer Plug is off"], false]);
}

console.log("\na washing machine that says how its own door is, in a list kept from the page before");
{
    const H = rules().HomeView, machine = relay(1, "Hall Washing Machine Monitor", null, { cycleState: "running", doorState: "closed" }, { checking: true });
    const k = H.unopened([machine, relay(2, "Hall Lamp", false)], { rooms: { Hall: { lights: [2], appliances: [{ label: "Washing Machine", cycleId: 1 }, { label: "Dryer", cycleId: 9 }] } } });
    const [r] = H.rooms(k.devices, k.roomsJson, { nowMs: NOW, setup: { openings: [], locks: [], garages: [] } });
    checkEq("the room says nothing of it until the house has answered", k.roomsJson.rooms.Hall.appliances.map(a => a.label), ["Dryer"]);
    checkIs("and one that is gone from Indigo is still told of", r.say, "A device is not answering");
}

console.log("\na door on a relay, in a house where nothing else happens (press 1)");
{
    const HTML = `<!doctype html><html><head><title>Rows</title></head><body><ul><li class="d-row" data-dsh-act-key="door:9"><span class="d-txt"><span class="d-b">Side door</span>
        <span class="d-s d-dim d-state">Shut</span><span class="d-s d-note"></span></span><button type="button" class="d-btn" data-act>Open</button></li></ul>
        <script src="dashboards-ui.js"></script><script src="dashboards-action.js"></script></body></html>`;
    const SPEC = { timeoutSec: 60, holdDone: 0, sendingText: "Opening…", workingText: "Opening…", rules: [{ when: [{ id: 9, state: "onState", is: true }], phase: "done", text: "Open" }, { when: [], phase: "working", text: "Opening…" }] };
    const at = on => [{ id: 9, onState: on, states: { onState: on } }];
    const open = async (feeds, exec = async () => {}) => {
        const s = { on: false }, p = await openPage("rows", { html: HTML, at: NOW, house: { getDevices: () => at(s.on) } }), A = p.win.DashAction;
        if (feeds) A.tick(at(false));
        await A.run({ key: "door:9", title: "Side door", spec: SPEC, exec });
        return { p, A, s, state: () => p.text(".d-state"), note: () => p.text(".d-note") };
    };
    const page = await open(true);
    await page.p.pass(4000);
    page.s.on = true;                                        // open; the page itself has not read it yet
    const seen = new Set();
    for (let i = 0; i < 8; i++) { await page.p.pass(500); seen.add(page.state()); }
    checkEq("a page that reads for itself goes on saying \"Opening\" until it has", [...seen], ["Opening"]);
    page.A.tick(at(true));
    checkIs("and is let go when it has", page.state(), "Shut");
    const scenes = await open(false);
    await scenes.p.pass(4000);
    scenes.s.on = true;
    await scenes.p.pass(4000);
    checkIs("a page that never reads is told by the watch's own look", scenes.state(), "Shut");
    const left = await open(true);
    await left.p.pass(4000);
    left.s.on = true;
    await left.p.pass(12000);
    checkIs("and one whose own reading does not come is not left saying it", left.state(), "Shut");

    console.log("\nonly the answer was lost (press 3)");
    const lost = await open(true, async () => { throw new Error("Network error: Failed to fetch"); });
    checkIs("it says that no answer came", lost.note(), "Failed: no answer from the house");
    await lost.p.pass(3000);
    lost.s.on = true;
    await lost.p.pass(6500);
    checkIs("until the sensor shows that it was done", lost.note(), "");
    const still = await open(true, async () => { throw new Error("Network error: Failed to fetch"); });
    await still.p.pass(8000);
    checkIs("and if it was not, the words stay their time", still.note(), "Failed: no answer from the house");
    // The page sees the door open while the answer is still awaited.
    const slow = await openPage("rows", { html: HTML, at: NOW, house: { getDevices: () => at(true) } }), A = slow.win.DashAction, note = () => slow.text(".d-note");
    A.tick(at(false));
    let fail, over = null;
    A.run({ key: "door:9", title: "Side door", spec: SPEC, exec: () => new Promise((_, no) => { fail = no; }) }).then(ok => { over = ok; });
    await slow.pass(4000);
    A.tick(at(true));
    await slow.pass(8000);
    fail(new Error("Network error: Failed to fetch"));
    await slow.pass(50);
    checkEq("seen open before the answer was given up: nothing is said to have failed", [over, note(), slow.text(".d-state")], [true, "", "Shut"]);
    const refused = await open(true, async () => { throw Object.assign(new Error("HTTP 500"), { status: 500 }); });
    refused.s.on = true;
    await refused.p.pass(6500);
    checkIs("a house that said no is believed, whatever the door does", refused.note(), "Failed: the house could not do it");
}

console.log("\na lamp on Home whose answer was lost (press 2)");
{
    const page = homePage({ config: { favourites: [{ type: "device", id: 3 }] } });
    const lamp = on => [{ id: 3, name: "One", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: on, states: {} }];
    let on = false;
    page.ctx.IndigoAPI = class { onAuthFailure() {} async turnOn() { on = true; throw new Error("Network error: Failed to fetch"); } async turnOff() { on = false; } async getDevice(id) { return { id, onState: on }; } };
    page.ctx.loadSummary = async () => {};
    page.el("favourites").getBoundingClientRect = () => ({ top: 0, bottom: 200 });
    page.run("setupFavourites(); renderFirstFrame(false)");
    page.draw(lamp(false));
    await page.advance(3000);
    const tile = () => page.el("favourites").querySelector(".fav-tile"), state = () => tile().querySelector(".fav-state").textContent;
    page.el("favourites").listeners.click[0]({ target: tile(), detail: 0, preventDefault() {} });
    page.draw(lamp(true));                                   // the house's next word arrives while the press is on its way
    await page.advance(1500);
    page.draw(lamp(true));
    checkIs("it is on, and its tile says so", state(), "On");
}

console.log("\na colour chosen while the lamp's switch is on its way (press 4 and 6)");
{
    const by = {}, sent = p => p.commands.filter(c => /^turn|^applyColour/.test(c[0])).map(c => c[0]).join(", ");
    const open = async () => {
        const p = await openControls({ devices: [by.d = colourLamp(1, "Desk Lamp", 0)], slowMs: 1500, draw: (T, all) => list(T.lamp(all[1])) });
        return p.draw();
    };
    const p = await open();
    await p.press(p.in(1, ".d-sw"));
    p.T.colour(1, { whiteTemperature: 4000 });
    await p.pass(300);
    checkIs("it waits its turn", sent(p), "turnOn");
    (p.win.listeners.pagehide || []).forEach(f => f({}));
    await p.pass(50);
    checkIs("and goes at once when the page is left", sent(p), "turnOn, applyColour");
    await p.pass(8000);
    checkIs("once", sent(p), "turnOn, applyColour");
    const q = await open();
    await q.press(q.in(1, ".d-sw"));
    q.T.colour(1, { whiteTemperature: 4000 });
    await q.pass(9000);
    checkIs("with the page left open it goes when the switch is done, and once", sent(q), "turnOn, applyColour");
}
{
    const by = {}, tint = { redLevel: 0, greenLevel: 40, blueLevel: 90 };
    const p = await openControls({ devices: [by.d = colourLamp(1, "Desk Lamp", 100)], slowMs: 300, draw: (T, all) => list(T.lamp(all[1])),
        house: { applyColour: (id, c) => { p.clock.setTimeout(() => { c.preset ? Object.assign(by.d, { onState: true, brightness: 100, whiteTemperature: 2710, states: { colorMode: "color_temp" } }) : Object.assign(by.d, c, { states: { colorMode: "xy" } }); }, 300); return { success: true }; } } });
    p.draw();
    const blue = () => p.row(1).querySelectorAll(".d-presets button").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.words);
    await p.press(p.row(1).querySelectorAll(".d-presets button")[0]);
    await p.pass(700);
    p.draw();
    const first = blue();
    const old = p.list();                                    // the page's list from before the next change
    p.T.colour(1, tint);
    await p.pass(700);
    p.draw(old);
    checkEq("the preset is blue while the lamp stands at it, and not once it shows a colour of one's own", [first.length, blue()], [1, []]);
}

console.log("\na link that moved under the finger (press 5)");
{
    let clock = 1_000_000;
    const on = {}, went = [];
    const el = (tag, attrs, y) => ({ tagName: tag, attrs, y, type: "", getAttribute(n) { return n in attrs ? String(attrs[n]) : null; }, hasAttribute: n => n in attrs, classList: { add() {}, remove() {}, contains: () => false },
        getBoundingClientRect() { return { left: 10, right: 110, top: this.y, bottom: this.y + 40 }; }, closest(sel) { return sel.split(",").some(s => s.trim().replace(/\[.*$/, "").toUpperCase() === this.tagName) ? this : null; } });
    const document = { its: [], body: {}, head: { appendChild() {} }, createElement: () => ({ style: {} }), documentElement: { style: {}, classList: { add() {}, remove() {}, contains: () => false } },
        querySelectorAll(sel) { return this.its.filter(e => e.closest(sel)); }, querySelector: () => null, getElementById: () => null, addEventListener(n, f, o) { (on[n] ||= []).push({ f, first: o === true || !!(o && o.capture) }); } };
    const win = { document, innerWidth: 390, addEventListener() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), navigator: {}, console,
        location: { pathname: "/x.html", search: "", href: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Intl,
        Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    const press = y => {
        const target = document.its.find(e => y >= e.y && y <= e.y + 40);
        for (const type of ["pointerdown", "pointerup", "click"]) {
            let off = false;
            const ev = { type, target, clientX: 50, clientY: y, pointerType: "touch", detail: 1, preventDefault() { off = true; }, stopImmediatePropagation() { off = true; }, stopPropagation() {} };
            for (const l of on[type] || []) { if (l.first) l.f(ev); if (off) return ""; }
        }
        return target.attrs.href || target.tagName;
    };
    const cams = y => el("A", { href: "cameras.html" }, y), door = y => el("BUTTON", { onclick: "door()" }, y), more = y => el("SUMMARY", {}, y);
    document.its = [cams(100), door(160), more(220)];
    clock += 2000;
    checkEq("standing still each has its press", [press(110), press(170), press(230)], ["cameras.html", "BUTTON", "SUMMARY"]);
    win.DashUI.drawing(() => { document.its = [door(100), cams(160), more(280)]; });
    clock += 150;
    checkEq("a tap meant for the door does not open the page that came in its place", press(170), "");
    checkEq("nor one that finds a line to unfold there", [press(290)], [""]);
    clock += 600;
    checkEq("half a second later it is what was seen", press(170), "cameras.html");
    win.DashUI.drawing(() => { document.its = [door(100), cams(160), more(280)]; });
    clock += 50;
    checkEq("a drawing that moves nothing takes no press", press(170), "cameras.html");
}

done("the last look of 23 December");
