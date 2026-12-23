// Filename:    test_dash_tile.mjs
// Description: One tile system (v3.37.0). Runs the shipped dashboards-controls.js
//              with the real dashboards-action.js reader and checks: one on/off
//              rule, the toggle confirmed from the device, the heating zone
//              tile (the room page's old copy missed the heater flag in the
//              states and never read a setpoint back), and that the pages no
//              longer carry their own copies of any of it.
// Author:      CliveS & Claude Opus 5.5
// Date:        23-09-2026
// Version:     1.1 (v3.41.0: the hub's device press, one door memory, reading tiles)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// the page's own rounding, taken from dashboards-ui.js
const deg = vm.runInNewContext("(" + read("dashboards-ui.js").match(/  function deg\(v, places\) \{[\s\S]*?\n  \}/)[0] + ")");
const timers = [];
const els = {};
const box = {
    console, Date, Promise, Math, JSON, String, Number, parseFloat, parseInt, isFinite, isNaN,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    document: { getElementById: id => els[id] || null, createElement: () => ({ style: {}, setAttribute() {}, removeAttribute() {}, appendChild() {}, remove() {}, querySelector: () => null, classList: classes([]) }),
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
/* A switch in its row, as room.html and active.html draw one. */
function mkSwitch(id, checked) {
    const box = { classList: classes([]) }, el = { dataset: { id: String(id) }, checked, disabled: false, closest: () => box, box };
    host("device:" + id, { querySelector: s => (s === ".toggle input" ? el : null) });
    return el;
}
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

console.log("\na toggle is confirmed from the device");
{
    const notes = [];
    box.DashAction.note = (k, ph, txt) => notes.push([k, ph, txt]);
    let deviceOn = false;
    T.bind({ turnOn: async () => {}, turnOff: async () => {}, getDevice: async () => ({ onState: deviceOn }) });
    const waiting = e => e.box.classList.contains("waiting");
    const el = mkSwitch(7, true);
    let p = T.toggle(el);
    check("the switch is red while it sends", waiting(el) && el.checked === true);
    check("and keeps the keyboard's place", el.disabled === false);
    await flush(); await p;
    check("the device did not follow, so the switch goes back", el.checked === false);
    check("and says so on the tile", notes.some(n => n[0] === "device:7" && n[1] === "timeout"));
    check("and is no longer red", !waiting(el));
    notes.length = 0; deviceOn = true;
    const el2 = mkSwitch(8, true);
    p = T.toggle(el2); await flush(); await p;
    check("a device that did follow is left alone", el2.checked === true && !waiting(el2) && !notes.length);
    T.bind({ turnOn: async () => { throw new Error("no"); }, turnOff: async () => { throw new Error("no"); }, getDevice: async () => ({}) });
    const el3 = mkSwitch(9, true);
    p = T.toggle(el3); await settle();
    check("a failed send puts the switch back at once", el3.checked === false && !waiting(el3) && timers.length === 0);
    await p;
    check("and says so", notes.some(n => n[0] === "device:9" && n[1] === "error"));
}

console.log("\na pressed switch is red until the device shows it, through a redraw and a second press (3.109.0)");
{
    const waiting = e => e.box.classList.contains("waiting"), sent = [];
    let onNow = false;
    T.bind({ turnOn: async id => { sent.push(["on", id]); }, turnOff: async id => { sent.push(["off", id]); }, getDevice: async () => ({ onState: onNow }) });
    const row = mkSwitch(41, true);
    const p = T.toggle(row);
    await settle();
    check("accepted, and still red: the lamp has not moved yet", waiting(row));
    // The page draws itself again from a list that has the lamp off.
    drawn.pop();
    const fresh = mkSwitch(41, false);
    box.DashAction.repaint();
    check("the new row is red too, and says what was asked", waiting(fresh) && fresh.checked === true);
    fresh.checked = false;                                       // a second press: the browser turns it over first
    await T.toggle(fresh);
    checkEq("pressed again meanwhile, nothing more is sent", [sent, fresh.checked], [[["on", 41]], true]);
    onNow = true;
    await flush(); await p;
    check("red ends when the lamp shows it", !waiting(fresh) && fresh.checked === true);
    const other = mkSwitch(42, false);
    box.DashAction.repaint();
    check("no other row is touched", !waiting(other));
    const p2 = T.toggle(Object.assign(fresh, { checked: false })); onNow = false;
    await flush(); await p2;
    checkEq("and then it takes a press as before", [sent.length, fresh.checked], [2, false]);
    let looks = 0;
    T.bind({ turnOn: async () => {}, turnOff: async () => {}, getDevice: async () => { looks++; throw new Error("offline"); } });
    const mute = mkSwitch(43, true), notes = []; box.DashAction.note = (k, ph) => notes.push(ph);
    const p3 = T.toggle(mute); await flush(); await p3;
    check("a reading that cannot be had is no verdict, and it is not asked for ever", mute.checked === true && !notes.length && looks >= 4 && looks <= 15, looks + " " + notes);
}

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
    // heard a moment ago: an old reading is not calling, so a fixed date would not do
    const t = new Date(), p2 = n => String(n).padStart(2, "0");
    const justNow = `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}:00`;
    const html = Z.render(trv({ hvacHeaterIsOn: "True", humidityInput1: "55", valvePosition: "30",
                                 lastSeen: justNow }), { name: "Hall", info: true });
    check("heating class and flame", /class="zone heating"/.test(html) && /zone-flame on/.test(html));
    check("the name the page asked for", /zone-name">Hall</.test(html));
    check("the details button when asked", /openDeviceDetails\(5\)/.test(html));
    check("humidity, valve and last heard in the meta line",
          /55% humidity/.test(html) && /Valve 30%/.test(html) && /Heard 5m/.test(html));
    check("the tile carries the key a note lands on", /data-dsh-act-key="device:5"/.test(html));
    check("the buttons call the shared bump", /DashTile\.zone\.bump\(5, 1\)/.test(html));
    check("no setpoint, no buttons", /setpoint-btn"[^>]*disabled/.test(Z.render(trv({}, { setpointHeat: null }))));
    check("off says Off", /<span>Off<\/span>/.test(Z.render(trv({}, { hvacMode: "Off" }))));
}

console.log("\na setpoint step is read back");
{
    const notes = [];
    box.DashAction.note = (k, ph, txt) => notes.push([k, ph, txt]);
    let reported = 20, sent = [];
    T.bind({ setHeatSetpoint: async (id, v) => { sent.push(v); }, getDevice: async () => ({ setpointHeat: reported }) });
    els["sp-5"] = { dataset: { sp: "20" }, textContent: "20.0°" };
    await T.zone.bump(5, 1);
    checkEq("shows it at once", els["sp-5"].textContent, "21°");
    checkEq("but nothing is sent while the taps may still be coming", sent.length, 0);
    await T.zone.bump(5, 1);
    checkEq("a second tap chains from the pending value", els["sp-5"].textContent, "22°");
    await flush();
    checkEq("v3.71.4: a run of taps sends one command, the last", JSON.stringify(sent), "[22]");
    check("the plugin kept 20, so the tile says 20 again", els["sp-5"].textContent === "20.0°");
    check("and says why", /Not confirmed/.test(T.zone._notices[5]) && notes.length === 0);
    els["sp-6"] = { dataset: { sp: "28" }, textContent: "28.0°" };
    checkEq("at the ceiling nothing is sent", await T.zone.bump(6, 1), false);
    els["sp-7"] = { dataset: { sp: "17.5" }, textContent: "17.5°" };
    sent.length = 0; await T.zone.bump(7, 1);
    await flush();          // the send, and its read-back, fire here
    checkEq("a half degree rounds in the direction tapped", sent[0], 18);

    // v3.41.1, found on an iPhone: four quick taps from 8 to 12 on a radiator
    // that took every one. The first tap's check used to find 12 where it
    // expected 9 and report the change as refused.
    notes.length = 0;
    let latest = 8;
    const quick = [];
    T.bind({ setHeatSetpoint: async (id, v) => { latest = v; quick.push(v); }, getDevice: async () => ({ setpointHeat: latest }) });
    els["sp-11"] = { dataset: { sp: "8" }, textContent: "8.0°" };
    for (let i = 0; i < 4; i++) await T.zone.bump(11, 1);
    await flush();
    checkEq("four quick taps from 8 send 12 and nothing else", JSON.stringify(quick), "[12]");
    check("a radiator that took every tap draws no complaint", !notes.length, JSON.stringify(notes));
    checkEq("and the tile keeps showing 12", els["sp-11"].textContent, "12.0°");
    // One tap the radiator ignores still gets its message, in its own words.
    notes.length = 0;
    T.bind({ setHeatSetpoint: async () => {}, getDevice: async () => ({ setpointHeat: 8 }) });
    els["sp-12"] = { dataset: { sp: "8" }, textContent: "8.0°" };
    await T.zone.bump(12, 1); await flush();
    check("an ignored change is still reported",
          /still reports 8\.0 degrees/.test(T.zone._notices[12]) && notes.length === 0, JSON.stringify(notes));
    check("and no longer blames the plugin", !notes.some(n => /plugin running/.test(n[2])));
}

console.log("\na slow controller reply is not a refusal");
{
    let checks = 0;
    T.bind({setHeatSetpoint:async()=>{},getDevice:async()=>({setpointHeat:++checks < 3 ? 15 : 11})});
    els['sp-90']={dataset:{sp:'12'},textContent:'12.0°'};
    await T.zone.bump(90,-1);
    check("waiting is shown inline", /Waiting/.test(T.zone._notices[90]));
    await flush();
    checkEq("retries until the controller replies",checks,3);
    check("delayed success is confirmed",/Confirmed at 11/.test(T.zone._notices[90]));
    check("confirmed request no longer shadows the device",!T.zone._pending[90]);
    // A send that fails while a later tap is waiting must not erase the later target.
    let rejectOld;
    T.bind({setHeatSetpoint:()=>new Promise((resolve,reject)=>{rejectOld=reject;}),getDevice:async()=>({setpointHeat:14})});
    els['sp-91']={dataset:{sp:'12'},textContent:'12.0°'};
    await T.zone.bump(91,1);
    const oldSend=timers.shift().fn();          // the first tap's command leaves and hangs
    T.bind({setHeatSetpoint:async()=>{},getDevice:async()=>({setpointHeat:14})});
    await T.zone.bump(91,1);
    rejectOld(new Error('old request failed')); await oldSend;
    checkEq("an old failure does not erase the newer target",T.zone._pending[91].v,14);
    await flush();
    check("and the newer target is the one confirmed",/Confirmed at 14/.test(T.zone._notices[91]));

    // 22-12-2026: down one, then up one while the first is still on its way.
    // The page looked at what the radiator had, 20, and sent nothing: 19 stood.
    const both=[];
    T.bind({setHeatSetpoint:async(id,v)=>{both.push(v);},getDevice:async()=>({setpointHeat:20})});
    els['sp-96']={dataset:{sp:'20'},textContent:'20.0°'};
    await T.zone.bump(96,-1); await timers.shift().fn();          // 19 leaves
    await T.zone.bump(96,1); await flush();
    checkEq("down, then up while the first is on its way: both are sent",both,[19,20]);
    await T.zone.bump(96,-1); await T.zone.bump(96,1); await flush();
    checkEq("down and up again before anything has left: nothing is",both.length,2);
    T.bind({setHeatSetpoint:async()=>{throw new Error('Network error: signal is aborted without reason');},getDevice:async()=>({setpointHeat:20})});
    await T.zone.bump(96,-1); await flush();
    checkEq("no answer is said in words",T.zone._notices[96],"No answer from the house, so it may not have been set.");

    // v3.71.4: a zone whose gateway is offline is told so at once, and nothing is sent.
    const gone=[];
    T.bind({setHeatSetpoint:async(id,v)=>{gone.push(v);},getDevice:async()=>({setpointHeat:12})});
    els['sp-92']={dataset:{sp:'12',gw:'offline'},textContent:'12.0°'};
    checkEq("an offline gateway refuses the tap",await T.zone.bump(92,1),false);
    await flush();
    checkEq("nothing is sent through it",gone.length,0);
    check("the tile says why, in a sentence",/^Not sent\. The heating gateway is offline or cannot hear/.test(T.zone._notices[92])&&/\.$/.test(T.zone._notices[92]));
    checkEq("and still shows the real target",els['sp-92'].textContent,"12.0°");
    check("no pending value is left to shadow the device",!T.zone._pending[92]);
    const gwHtml=T.zone.render({id:93,name:'Hall',states:{temperatureInput1:18,setpointHeat:14,gatewayStatus:'offline'}});
    check("the tile carries the gateway's status for the tap to read",/data-gw="offline"/.test(gwHtml));
    check("a zone with no such state carries none",/data-gw=""/.test(T.zone.render({id:94,name:'Hall',states:{temperatureInput1:18,setpointHeat:14}})));
    els['sp-95']={dataset:{sp:'12',gw:'online'},textContent:'12.0°'};
    await T.zone.bump(95,1); await flush();
    checkEq("an online gateway is sent to as before",JSON.stringify(gone),"[13]");
    const html=T.zone.render({id:91,name:'Hall',states:{temperatureInput1:18,setpointHeat:14}},{history:true});
    check("zone has a real keyboard-accessible history link",html.includes('href="heating.html?zone=91"'));
}

console.log("\na room held by hand says until when (v3.72.0)");
{
    const Z = T.zone;
    const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
    checkEq("a time as a person says it", Z.clockWords(at(14, 5)), "2:05pm");
    checkEq("on the hour", Z.clockWords(at(9, 0)), "9am");
    checkEq("noon and midnight by name", Z.clockWords(at(12, 0)) + " " + Z.clockWords(at(0, 0)), "noon midnight");
    checkEq("the small hours", Z.clockWords(at(0, 30)), "12:30am");
    const soon = Date.now() + 40 * 60 * 1000;
    Z.setHolds([{ id: 21, room: "En Suite", until: soon / 1000 }, { id: 22, room: "Bathroom", until: null },
                { id: 23, room: "Over", until: (Date.now() - 1000) / 1000 }, { id: "x", until: 5 }, null]);
    const zone = id => Z.render({ id, name: "Room", states: { temperatureInput1: 18, setpointHeat: 22 } });
    check("the tile says until when", zone(21).includes('<span class="zone-hold">Set by hand, held until ' + Z.clockWords(soon) + '</span>'));
    check("a permanent one says so without a time", zone(22).includes("Set by hand, held until it is changed"));
    check("a hold that has run out says nothing", !/zone-hold/.test(zone(23)));
    check("a room that is not held says nothing", !/zone-hold/.test(zone(24)));
    check("no value dump", !/[|=]\s*\d/.test(Z.holdText(21)));
    Z.setHolds([]);
    check("an empty list clears every hold", !/zone-hold/.test(zone(21)) && !/zone-hold/.test(zone(22)));
    Z.setHolds([{ id: 21, until: soon / 1000 }]); Z.setHolds(undefined);
    check("and so does no list at all", Z.holdText(21) === "");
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
    // intent, so they send turnOn or turnOff.
    const sent = [];
    const api = { turnOn: async id => { sent.push(["on", id]); }, turnOff: async id => { sent.push(["off", id]); },
                  toggle: async id => { sent.push(["toggle", id]); }, getDevice: async () => ({}) };
    T.bind(api);
    const all = [T.toggle(mkSwitch(3, true)), T.toggle(mkSwitch(4, false)), T.pressDevice(mkTile(15, false), 5, { api }), T.pressDevice(mkTile(16, true), 6, { api })];
    await flush(); await Promise.all(all);
    checkEq("switch on -> turnOn, switch off -> turnOff, tile off -> turnOn, tile on -> turnOff",
            sent, [["on", 3], ["off", 4], ["on", 5], ["off", 6]]);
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
    checkEq("closed", A.doorTileRemembered(9, "closed").label, "Closed");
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
    check(`${page} links the shared tile stylesheet`, src.includes('href="dashboards-controls.css"'));
}
{
    const css = read("dashboards-controls.css");
    for (const sel of [".light-card", ".toggle .slider", ".zone", ".setpoint-btn", ".cur-temp.cold"]) {
        check(`the stylesheet has ${sel}`, css.includes(sel + " {"));
    }
    for (const page of ["room.html", "heating.html", "active.html", "ecowitt.html"]) {
        const style = (read(page).match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];
        check(`${page} no longer defines .toggle or .zone itself`, !/^\s*\.(toggle|zone) \{/m.test(style));
        check(`${page} leaves a radiator's shape to the stylesheet`, !/\.(zone-flame|cur-temp|temps|setpoint-val)\b|\.zone > |\.setpoint \{[^}]*(background|padding|grid-column)/.test(style));
    }
    // F-128: 5 px beside, above or below plus or minus opened the radiator's own page.
    check("a press that just misses plus or minus lands on nothing: their row lies over the tile's link",
          /\.zone \.setpoint, \.zone \.setpoint-btn, \.zone \.info-btn \{ position: relative; z-index: 1; \}/.test(css)
          && /\.zone \.setpoint::before \{ content: ""; position: absolute; inset: -8px; \}/.test(css));
    check("on a phone what it reads and what it is set to stand on one line",
          /@media \(max-width: 699px\) \{[^@]*\.zone \{ display: grid;[^}]*\}[^@]*\.zone > \.temps \{ grid-column: 1; \}[^@]*\.zone > \.setpoint \{ grid-column: 2;/.test(css));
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
