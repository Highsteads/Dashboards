// Filename:    test_dash_tile.mjs
// Description: What the shared controls do behind what they draw. Runs the
//              shipped dashboards-controls.js with the real dashboards-action.js
//              reader and checks: one on/off rule; when a radiator is calling
//              for heat (the room page's old copy missed the heater flag in the
//              states), and that its new setting is read back from it; that a
//              favourite of Home's and a slider are confirmed from the device;
//              several devices behind one press; and that the pages carry no
//              copies of any of it. What is drawn is held by
//              test_control_rows.mjs and test_radiator_card.mjs, a row's switch
//              by test_control_press.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.2 (a setting is pressed on the card the pages draw, in the
//              stand-in page of lib/controls.mjs; the tile it was pressed on has gone)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { MIN, openControls, radiator } from "./lib/controls.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// the page's own rounding, taken from dashboards-ui.js
const deg = vm.runInNewContext("(" + read("dashboards-ui.js").match(/  function deg\(v, places\) \{[\s\S]*?\n  \}/)[0] + ")");
const timers = [];
const box = {
    console, Date, Promise, Math, JSON, String, Number, parseFloat, parseInt, isFinite, isNaN,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    document: { getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, removeAttribute() {}, appendChild() {}, remove() {}, querySelector: () => null, classList: classes([]) }),
                head: { appendChild() {} }, querySelectorAll: () => drawn },
    DashUI: { esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ago: () => "5m", deg },
    DashIcons: { svg: n => `<svg data-n="${n}"></svg>` },
};
box.window = box; box.globalThis = box;
vm.createContext(box);
vm.runInContext(read("dashboards-action.js"), box);
vm.runInContext(read("dashboards-controls.js"), box);
const NOTE = box.DashAction.note;          // the real one: the tests below put their own in its place
/* A row or tile as the shared press finds it: by its key, in the document. */
const drawn = [];
const host = (key, inner) => { const el = Object.assign({ getAttribute: a => (a === "data-dsh-act-key" ? key : null), dataset: {}, style: {}, appendChild() {},
    classList: classes([]), querySelector: () => null }, inner); drawn.push(el); return el; };
function classes(list) { const cls = new Set(list); return { cls, contains: c => cls.has(c), add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
    toggle: (c, f) => { const on = f === undefined ? !cls.has(c) : f; if (on) cls.add(c); else cls.delete(c); return on; } }; }
const mkTile = (id, on) => { const st = { textContent: on ? "On" : "Off" }, list = classes(on ? ["on"] : []);
    return host("device:" + id, { isConnected: true, st, cls: list.cls, classList: list, querySelector: s => (s === ".fav-state" ? st : null) }); };
const T = box.DashTile;
const settle = () => new Promise(r => setImmediate(r));
const flush = async () => { await settle(); while (timers.length) { const t = timers.shift(); await t.fn(); await settle(); } };

console.log("\none on/off rule");
checkEq("true", T.isOn(true), true);
checkEq("the v2 API's string True", T.isOn("True"), true);
checkEq("1 and on", T.isOn(1) && T.isOn("on"), true);
checkEq("false and False", T.isOn(false) || T.isOn("False"), false);
checkEq("missing is not on", T.isOn(undefined), false);
checkEq("but state() says it cannot tell", T.state(undefined), null);
checkEq("and says so for rubbish too", T.state("maybe"), null);
checkEq("it is DashAction's reader, not a second copy", T.state("yes"), box.DashAction.truthy("yes"));

console.log("\nthe heating zone");
{
    const Z = T.zone;
    const trv = (states, extra) => Object.assign({ id: 5, name: "Hall Radiator", hvacMode: "Heat",
        setpointHeat: 20, states: Object.assign({ temperature: "18.5" }, states) }, extra || {});
    check("the heater flag in the STATES counts (the room page's copy missed it)",
          Z.heating(trv({ hvacHeaterIsOn: "True" })) === true);
    check("the flag on the device still counts", Z.heating(trv({}, { hvacHeaterIsOn: true })) === true);
    check("an open valve is heating whatever the flag says", Z.heating(trv({ valvePosition: "40" })) === true);
    check("a radiator that says it is calling is believed, though the room is up to temperature",
          Z.heating(trv({ hvacHeaterIsOn: "True", temperature: "20" })) === true);
}

/* One radiator's card on a page of its own. It has no timetable, so the figure
   between minus and plus is the valve's own setting. */
const heat = async (set, house = {}, states = {}) => {
    const p = await openControls({ devices: [radiator(5, "Hall", 17, set, { timetableData: undefined, ...states })], draw: (T, by) => T.radiator(by[5]), house });
    return Object.assign(p.draw(), {
        tap: dir => p.press(p.row(5).querySelectorAll(".d-ctl button")[dir < 0 ? 0 : 1]),
        // The figure, whether it is red, and the line under it with whether that is red.
        now: () => [p.in(5, "output").words, p.in(5, "output").classList.contains("d-waiting"), p.in(5, ".d-then").words, p.in(5, ".d-then").classList.contains("d-bad")],
    });
};
const deaf = { setHeatSetpoint: () => ({ success: true }) };       // it says yes, and the radiator keeps what it has

console.log("\na setpoint step is read back");
{
    const p = await heat(20, deaf);
    await p.tap(1);
    checkEq("shows it at once, but nothing is sent while the taps may still be coming", [p.now()[0], p.sent()], ["21\u00b0", []]);
    await p.tap(1);
    checkIs("a second tap chains from the pending value", p.now()[0], "22\u00b0");
    await p.pass(1500);
    checkEq("v3.71.4: a run of taps sends one command, the last", p.sent(), ["setHeatSetpoint 5 22"]);
    await p.pass(4 * MIN);
    checkEq("the controller tries for five minutes, and so long it waits", p.now(), ["22\u00b0", true, "Waiting for 22 degrees to be confirmed.", false]);
    await p.pass(2 * MIN);
    checkEq("the controller kept 20, so the card says 20 again, and says why", p.now(), ["20\u00b0", false,
        "Not confirmed after five minutes. The controller still reports 20.0 degrees. The controller may not have received it, or a heating rule changed it.", true]);
    checkEq("once, in its own line, and not over the card as well", [p.wrong(5), p.has(".dsh-act-veil")], ["", false]);
    await p.tap(1);
    checkEq("and the next press goes on from the 20", p.now().slice(0, 2), ["21\u00b0", true]);
}
{
    // v3.41.1, found on an iPhone: four quick taps from 8 to 12 on a radiator
    // that took every one. The first tap's check used to find 12 where it
    // expected 9 and report the change as refused.
    const p = await heat(8);
    for (let i = 0; i < 4; i++) await p.tap(1);
    await p.pass(8000);
    checkEq("four quick taps from 8 send 12 and nothing else", p.sent(), ["setHeatSetpoint 5 12"]);
    checkEq("a radiator that took every tap draws no complaint, and keeps showing 12", p.now(), ["12\u00b0", false, "Confirmed at 12 degrees.", false]);
}

console.log("\na slow controller reply is not a refusal");
{
    let looks = 0;
    const p = await heat(12, { ...deaf, getDevice: () => ({ setpointHeat: ++looks < 3 ? 15 : 11, states: {} }) });
    await p.tap(-1);
    checkEq("waiting is said in the card", p.now(), ["11\u00b0", true, "Waiting for 11 degrees to be confirmed.", false]);
    await p.pass(30000);
    checkIs("retries until the controller replies", looks, 3);
    checkEq("delayed success is confirmed", p.now(), ["11\u00b0", false, "Confirmed at 11 degrees.", false]);
    check("confirmed request no longer shadows the device", !p.T.zone._pending[5]);
}
{
    // A send that fails while a later tap is waiting must not erase the later target.
    let refuse;
    const p = await heat(12, { setHeatSetpoint: () => new Promise((_, no) => { refuse = no; }) });
    await p.tap(1);
    await p.pass(1500);                                             // the first tap's command leaves and hangs
    p.house.setHeatSetpoint = (id, v) => { p.by[id].states.setpointHeat = v; };
    await p.tap(1);
    refuse(new Error("old request failed"));
    await p.pass(0);
    checkEq("an old failure does not erase the newer target", p.now(), ["14\u00b0", true, "Waiting for 14 degrees to be confirmed.", false]);
    await p.pass(8000);
    checkEq("and the newer target is the one confirmed", p.now(), ["14\u00b0", false, "Confirmed at 14 degrees.", false]);
}
{
    // 22-12-2026: down one, then up one while the first is still on its way.
    // The page looked at what the radiator had, 20, and sent nothing: 19 stood.
    const p = await heat(20, deaf);
    await p.tap(-1);
    await p.pass(1500);                                             // 19 leaves
    await p.tap(1);
    await p.pass(8000);
    checkEq("down, then up while the first is on its way: both are sent", p.sent(), ["setHeatSetpoint 5 19", "setHeatSetpoint 5 20"]);
    await p.tap(-1);
    await p.tap(1);
    await p.pass(8000);
    checkEq("down and up again before anything has left: nothing is, and nothing is said", [p.sent().length, ...p.now()], [2, "20\u00b0", false, "", false]);
    p.house.setHeatSetpoint = () => { throw new Error("Network error: signal is aborted without reason"); };
    await p.tap(-1);
    await p.pass(1500);
    checkEq("no answer is said in words, and the figure goes back", p.now(), ["20\u00b0", false, "No answer from the house, so it may not have been set.", true]);
}
{
    // v3.71.4: a zone whose gateway is offline is told so at once, and nothing is sent.
    const p = await heat(12, {}, { gatewayStatus: "offline" });
    await p.tap(1);
    checkEq("an offline gateway refuses the tap: the real setting stays, and the card says why, in a sentence", p.now(),
        ["12\u00b0", false, "Not sent. The heating gateway is offline or cannot hear the heating controller, so the radiator would not get it.", true]);
    await p.pass(8000);
    checkEq("nothing is sent through it, and no pending value is left to shadow the device", [p.sent().length, !!p.T.zone._pending[5]], [0, false]);
    const other = await heat(12, {}, { gatewayStatus: undefined });
    await other.tap(1);
    await other.pass(1500);
    checkEq("a radiator with no such state is sent to as before", other.sent(), ["setHeatSetpoint 5 13"]);
}
{
    const p = await heat(20), draw = (d, o) => { p.one("#box").innerHTML = p.T.radiator({ ...p.by[5], ...d }, o); return p.row(5); };
    check("the card has the name the page asked for", draw({}, { name: "Lounge" }).querySelector(".d-h").words === "Lounge Not heating" && p.all(".d-ctl button")[0].getAttribute("aria-label") === "Lounge, one degree cooler", p.row(5).words);
    check("no setting, no buttons, and no figure for one", !draw({ states: { temperatureInput1: 17 } }).querySelector("button, output") && /No reading Set to$/.test(p.row(5).querySelector(".d-figs").words), p.row(5).words);
}

// Where a hold is said is the radiator's card: test_radiator_card.mjs, "set by hand, a Boost, and what lasts".
console.log("\na time as a person says it (v3.72.0)");
{
    const Z = T.zone;
    const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
    checkEq("a time as a person says it", Z.clockWords(at(14, 5)), "2:05pm");
    checkEq("on the hour", Z.clockWords(at(9, 0)), "9am");
    checkEq("noon and midnight by name", Z.clockWords(at(12, 0)) + " " + Z.clockWords(at(0, 0)), "noon midnight");
    checkEq("the small hours", Z.clockWords(at(0, 30)), "12:30am");
}

console.log("\na device tile pressed on the hub (v3.41.0)");
{
    const notes = [];
    box.DashAction.note = (k, ph, txt) => notes.push([k, ph, txt]);
    let reported = true;
    const api = { turnOn: async () => {}, turnOff: async () => {}, getDevice: async () => ({ onState: reported }) };
    const t = mkTile(5, false);
    const p = T.pressDevice(t, 5, { api, key: "device:5" });
    check("busy while it sends", t.cls.has("busy"));
    checkEq("and pressed again meanwhile it does nothing", await T.pressDevice(t, 5, { api, key: "device:5" }), false);
    check("the lamp shows it: the tile turns", await p && t.cls.has("on") && t.st.textContent === "On");
    check("and is no longer busy", !t.cls.has("busy"));
    await flush();
    check("a device that followed is left alone", t.cls.has("on") && !notes.length, JSON.stringify(notes) + " " + [...t.cls]);
    reported = false;
    const t2 = mkTile(6, false);
    const p2 = T.pressDevice(t2, 6, { api, key: "device:6" });
    await settle();
    check("a lamp that has not moved yet is not said to be on", t2.cls.has("busy") && !t2.cls.has("on") && t2.st.textContent === "Off");
    const again = Object.assign(mkTile(6, false), {});
    box.DashAction.repaint();
    check("a tile drawn again meanwhile is red as well", again.cls.has("busy"));
    await flush();
    checkEq("a device that did not follow is put back", [await p2, t2.cls.has("on"), t2.st.textContent, again.cls.has("busy")], [false, false, "Off", false]);
    check("and says so", notes.some(n => n[0] === "device:6" && n[1] === "timeout"));
    notes.length = 0;
    const t3 = mkTile(7, true);
    const ok = await T.pressDevice(t3, 7, { api: { turnOff: async () => { throw Object.assign(new Error("offline"), { status: 0 }); } }, key: "device:7" });
    check("a failed send changes nothing", ok === false && t3.cls.has("on"));
    check("and names the failure", notes.some(n => n[0] === "device:7" && n[1] === "error" && /offline/.test(n[2])));
    notes.length = 0;
    const turnedDown = async (id, message, more) => { notes.length = 0; await T.pressDevice(mkTile(id, true), id, { api: { turnOff: async () => { throw Object.assign(new Error(message), more); } } }); return notes.map(n => n[1]); };
    checkEq("a key the house refuses is said, at every press", [await turnedDown(8, "Auth failed", { status: 401 }), await turnedDown(8, "Auth failed", { status: 403, body: { error: "read only" } })], [["error"], ["error"]]);
    checkEq("a guest has had the alert, and is not told twice", await turnedDown(8, "Guest access is read-only", { status: 403 }), []);
    box.DashUI = { isReflectorRefusal: e => e.reason === "reflector_blocked" };
    checkEq("nor is what the reflector may not do, which the page's own bar says", await turnedDown(8, "Auth failed", { status: 403, reason: "reflector_blocked" }), []);
    checkEq("but a wrong key is", await turnedDown(8, "Auth failed", { status: 401, reason: "" }), ["error"]);
}

console.log("\nwhy it failed, in words");
{
    const box = { console }; box.window = box; vm.createContext(box); vm.runInContext(read("dashboards-action.js"), box);
    checkEq("no number that means nothing to the reader, and the house's own words where it gives them",
            ["Network error: Failed to fetch", "HTTP 500", "Auth failed", "Incorrect PIN"].map(m => box.DashAction.why(new Error(m))),
            ["no answer from the house", "the house could not do it", "the house refused this browser\u2019s key", "Incorrect PIN"]);
}

console.log("\nwhat was said of the last press is not in the way of the next");
{
    const act = read("dashboards-action.js"), blocks = read("dashboards-blocks.css");
    check("'Set' and 'Sent' lie over a whole card and take no press meant for what is under them", act.includes("'.dsh-act-done .dsh-act-veil{pointer-events:none}'"));
    check("the switch on a card stands above 'Failed' and 'No confirmation', and their words beside it (F-113, test_action_watch.mjs has the tap)",
          act.includes("':is(.dsh-act-error,.dsh-act-timeout) .toggle{position:relative;z-index:3}'") && /:has\(\.toggle\) \.dsh-act-veil\{',\s*'justify-content:flex-start;padding:8px 80px 8px 16px/.test(act));
    check("a tile that is on and pressed has its words in the pressed colour, not its own",
          /\.d-tile\.on\.busy \.d-state,\.d-tile\.on\.busy \.d-ring\{color:var\(--on-waiting\)/.test(blocks));
}

console.log("\na press sends the state asked for, never a toggle");
{
    // A light a motion rule had just switched on went OFF when somebody tapped
    // it on: the page sent a toggle. The switch and the hub tile know the
    // intent, so they send turnOn or turnOff. The switch is test_control_press.mjs's.
    const sent = [];
    const api = { turnOn: async id => { sent.push(["on", id]); }, turnOff: async id => { sent.push(["off", id]); },
                  toggle: async id => { sent.push(["toggle", id]); }, getDevice: async () => ({}) };
    T.bind(api);
    const all = [T.pressDevice(mkTile(15, false), 5, { api }), T.pressDevice(mkTile(16, true), 6, { api })];
    await flush(); await Promise.all(all);
    checkEq("tile off -> turnOn, tile on -> turnOff", sent, [["on", 5], ["off", 6]]);
}

console.log("\nreachability and the unknown reason");
{
    check("no reachability state means reachable", T.isReachable({ states: { powerWatts: 5 } }));
    check("ShellyDirect deviceOnline false is unreachable", !T.isReachable({ states: { deviceOnline: false } }));
    check("and the v2 API's string \"false\" too", !T.isReachable({ states: { deviceOnline: "false" } }));
    check("\"False\" as well", !T.isReachable({ states: { deviceOnline: "False" } }));
    check("Tasmota availability Offline", !T.isReachable({ states: { availability: "Offline" } }));
    check("z2m availability online is reachable", T.isReachable({ states: { availability: "online" } }));
    check("ESPHome connected false", !T.isReachable({ states: { connected: false } }));
    check("an errorState", !T.isReachable({ errorState: "timeout", states: {} }));
    checkEq("disabled", T.unknownReason({ enabled: false }), "disabled");
    checkEq("error", T.unknownReason({ enabled: true, errorState: "comm" }), "error");
    checkEq("live", T.unknownReason({ enabled: true, errorState: "" }), "");
}

console.log("\nseveral devices behind one press, and the press itself (3.109.0)");
{
    const notes = [], A = box.DashAction, note = A.note, on = { 21: false, 22: true, 23: false };
    A.note = (k, ph, txt) => notes.push([k, ph, txt]);
    const api = { turnOn: async () => {}, turnOff: async () => {}, getDevice: async id => (id in on ? { onState: on[id] } : {}) };
    const ask = async (ids, want, bad) => { notes.length = 0; const p = T.allShown(api, "room:lights", ids, want, bad); await flush(); await p; return notes.slice(); };
    checkEq("all went off: nothing to say", await ask([21, 23], false, 0), []);
    checkEq("one stayed on: how many went off", await ask([21, 22, 23], false, 0), [["room:lights", "timeout", "2 of 3 went off"]]);
    checkEq("how many came on", await ask([21, 22], true, 0), [["room:lights", "timeout", "1 of 2 came on"]]);
    checkEq("one that gave no reading is not counted", await ask([21, 99], false, 0), []);
    checkEq("a failed send has been said already, and its words stay", await ask([21, 22], false, 1), []);

    let sent = 0, go;
    const first = T.hold("room:lights", undefined, () => { sent++; return new Promise(r => { go = r; }); });
    await settle();
    await T.hold("room:lights", undefined, () => { sent++; });
    checkEq("All off pressed twice is sent once", sent, 1);
    go(); await first;
    await T.hold("room:lights", undefined, () => { sent++; });
    checkEq("and when it has ended it goes again", sent, 2);

    notes.length = 0;
    const lamp = mkTile(99, false), p = T.pressDevice(lamp, 99, { api, key: "device:99" });
    await flush();
    checkEq("no reading is no verdict: the tile as asked for, and nothing said", [await p, lamp.cls.has("on"), notes.length], [true, true, 0]);

    // What was said of the last press goes; what is still running does not.
    A.note = NOTE; A.reset();
    const said = host("device:31", {}), runs = host("device:32", {});
    A.note("device:31", "error", "Failed");
    let answer; A.run({ key: "device:32", spec: { sendingText: "Sending" }, exec: () => new Promise(r => { answer = r; }) });
    await settle();
    check("one failed and one is on its way", said.classList.contains("dsh-act-error") && runs.classList.contains("dsh-act-sending"), [...said.classList.cls, "|", ...runs.classList.cls].join(" "));
    A.forget("device:31"); A.forget("device:32");
    check("pressed again: the failure goes, the one on its way stays", !said.classList.contains("dsh-act-error") && runs.classList.contains("dsh-act-sending"), [...said.classList.cls, "|", ...runs.classList.cls].join(" "));
    if (answer) answer({});
    await settle(); A.reset(); A.note = note;
}

console.log("\none memory of each door (v3.41.0)");
{
    const A = box.DashAction;
    A.reset();
    checkEq("closed", A.doorTileRemembered(9, "closed").label, "Shut");
    checkEq("then moving is Opening", A.doorTileRemembered(9, "moving").label, "Opening…");
    checkEq("open", A.doorTileRemembered(9, "open").label, "Open");
    checkEq("then moving is Closing", A.doorTileRemembered(9, "moving").label, "Closing…");
    checkEq("another door keeps its own memory", A.doorTileRemembered(10, "moving").label, "Moving…");
    A.reset();
    checkEq("reset forgets", A.doorTileRemembered(9, "moving").label, "Moving…");
}

console.log("\nthe pages carry no copies");
for (const page of ["room.html", "active.html", "heating.html"]) {
    const src = read(page);
    check(`${page} loads the shared module`, src.includes('<script src="dashboards-controls.js"></script>'));
    check(`${page} has no toggle or zone copy of its own`,
          !/function (onToggle|_confirmToggle|onSliderCommit|renderZone|bumpSetpoint|isHeating|getSetpoint)\(/.test(src));
    check(`${page} links the sheet of what it draws`, src.includes('href="dashboards-blocks.css"') && !src.includes("dashboards-controls.css"));
}
{
    // What is left of the old sheet is for two pages that draw a control of
    // their own: the round i of the Weather page and the switch of the Air page.
    const css = read("dashboards-controls.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const chosen = css.match(/[^{}]+(?=\{)/g).flatMap(s => s.split(",")).map(s => s.trim());
    checkEq("two pages link the old sheet", fs.readdirSync(PAGES).filter(f => /\.(html|js)$/.test(f) && read(f).includes('"dashboards-controls.css"')), ["ecowitt.html", "levoit.html"]);
    check("it has what those two draw, and nothing else", chosen.every(s => /^\.(info-btn|toggle)(?![\w-])/.test(s)) && /class="info-btn"/.test(read("ecowitt.html")) && /<label class="toggle\$\{/.test(read("levoit.html")), chosen.join(" | "));
    for (const sel of [".info-btn", ".toggle", ".toggle .slider", ".toggle input:checked + .slider", ".toggle.waiting input + .slider"]) {
        check(`the stylesheet has ${sel}`, css.includes(sel + " {"));
    }
    const blocks = read("dashboards-blocks.css");
    for (const sel of [".d-row", ".d-sw", ".d-rad", ".d-figs", ".d-step"]) {
        check(`the sheet of the blocks has ${sel}`, new RegExp("^\\" + sel + " ?\\{", "m").test(blocks));
    }
    for (const page of ["room.html", "heating.html", "active.html", "ecowitt.html"]) {
        const style = (read(page).match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
        check(`${page} no longer defines .toggle or .zone itself`, !/^\s*\.(toggle|zone) \{/m.test(style));
        check(`${page} leaves a radiator's shape to the stylesheet`, !/\.(d-rad|d-figs|d-figlink|d-ctl|d-then|d-heat)\b|\.d-step \{[^}]*(background|padding|grid-column)/.test(style));
    }
}
check("the room page's own three-state reader is gone", !/_threeState/.test(read("room.html")));
{
    const hub = read("index.html");
    check("the hub loads the tile module after DashAction",
          hub.indexOf('<script src="dashboards-action.js">') < hub.indexOf('<script src="dashboards-controls.js">')
          && hub.includes('<script src="dashboards-controls.js">'));
    check("the hub's favourite press is the shared one", hub.includes("DashTile.pressDevice(tile, id,"));
    check("no page keeps its own door memory", !/_doorLast/.test(hub) && !/_doorLast/.test(read("room.html")));
    // favTile() draws every tile (3.109.0): a reading is asked for as a div
    // that is a group, never the default button.
    check("a reading tile is not a button", /favTile\(\{ tag: "div",[^\n]*cls: `fav-reading[\s\S]{0,250}role="group"/.test(hub));
}
check("no page tests on/off with === true any more",
      ["room.html", "active.html"].every(p => !/onState === true/.test(read(p))));


console.log("\na brightness change is confirmed from the device");
{
    const flush2 = async () => { await flush(); await flush(); await flush(); };
    const notes = [];
    box.DashAction.note = (k, ph, txt) => notes.push([k, ph, txt]);
    let level = 40;
    T.bind({ setBrightness: async (id, v) => { level = v; }, getDevice: async () => ({ brightness: level }) });
    const el = { dataset: { id: "21" }, value: "70", style: { set: {}, setProperty(k, v) { this.set[k] = v; } } };
    T.slideCommit(el); await flush2();
    check("a lamp that follows is left alone", el.value === "70" && notes.length === 0, JSON.stringify(notes));

    T.bind({ setBrightness: async () => {}, getDevice: async () => ({ brightness: 40 }) });
    el.value = "80";
    T.slideCommit(el); await flush2();
    checkEq("a lamp that did not move puts the slider back, and its lit part with it", [el.value, el.style.set["--v"], "background" in el.style], ["40", "40%", false]);
    check("and says so", notes.length === 1 && notes[0][0] === "device:21" && /40%/.test(notes[0][2]), JSON.stringify(notes));

    notes.length = 0;
    T.bind({ setBrightness: async () => {}, getDevice: async () => ({ brightness: 79 }) });
    el.value = "80";
    T.slideCommit(el); await flush2();
    check("a level within 2% counts as reached", el.value === "80" && notes.length === 0);

    notes.length = 0;
    T.bind({ setBrightness: async () => { throw new Error("network down"); }, getDevice: async () => ({ brightness: 0 }) });
    T.slideCommit(el); await flush2();
    check("a failed send is noted, not swallowed", notes.length === 1 && notes[0][1] === "error"
          && /network down/.test(notes[0][2]), JSON.stringify(notes));

    checkEq("and the knob goes back to where the lamp is", [el.value, el.style.set["--v"]], ["0", "0%"]);

    notes.length = 0;
    const e401 = Object.assign(new Error("auth"), { status: 401 });
    T.bind({ setBrightness: async () => { throw e401; }, getDevice: async () => ({}) });
    T.slideCommit(el); await flush2();
    checkEq("a refused key is said there too", notes.map(n => n[1]), ["error"]);
}

console.log("\na finger that lands on a slider and scrolls the page");
{
    const on = {}, sent = [];
    const win = { document: { addEventListener: (t, f) => { on[t] = f; }, getElementById: () => null }, setTimeout: f => { f(); return 0; }, clearTimeout() {} };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-controls.js"), win);
    win.DashTile.bind({ setBrightness: async (id, v) => { sent.push([id, v]); }, getDevice: async () => ({ brightness: 60 }) });
    const el = { type: "range", dataset: { id: "4" }, value: "0", style: { set: {}, setProperty(k, v) { this.set[k] = v; } } };
    on.pointerdown({ target: el }); el.value = "48"; win.DashTile.slide(el);       // the browser moves the knob under the finger
    on.pointercancel({ target: el });                                             // and then takes the finger for the scroll
    win.DashTile.slideCommit(el); await flush();
    checkEq("the lamp is sent nothing, and its knob is back", [sent, el.value, el.style.set["--v"]], [[], "0", "0%"]);
    on.pointerdown({ target: el }); el.value = "60"; win.DashTile.slideCommit(el); await flush();
    checkEq("the next press on it is sent", sent, [[4, 60]]);
    on.pointerdown({ target: { type: "checkbox", dataset: { id: "4" } } }); on.pointercancel({}); win.DashTile.slideCommit(el); await flush();
    checkEq("another thing's scroll does not lose it one", sent.length, 2);
}

done();
