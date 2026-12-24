// Filename:    test_decisions_2026_11_26.mjs
// Description: The page side of CliveS's answers to the deep review's
//              questions (3.74.0, 26-Nov-2026):
//                - a floor probe is left out of the Heating page's average,
//                  coldest and warmest;
//                - a window or door sensor not heard from for longer than its
//                  limit is "not heard from", named on the hub and left out
//                  of "All closed";
//                - an open window or door says for how long, from the
//                  plugin's own record;
//                - the Energy, Flow and hub pages say what the Flux
//                  controller is doing while it holds the inverter;
//                - the hub's VPP row says the figure is the month's;
//                - the Wi-Fi page does not print a failed speed test as 0;
//                - the Settings page sends back the store's revision.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_decisions_2026_11_26.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { sensor } from "./lib/controls.mjs";
import { houseContext } from "./lib/home.mjs";
import { NOW as NOON } from "./lib/controls.mjs";
import { openHeating } from "./lib/heating.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
function extractFn(s, name) {
    const start = s.indexOf("function " + name + "(");
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unterminated: " + name);
}
// The shared helpers, loaded whole, as a page loads them.
function loadShared(cfg) {
    const win = { setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise, AbortController, Intl,
                  INDIGO_CONFIG: Object.assign({ serverUtcOffsetMin: 0 }, cfg || {}),
                  document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, body: {} } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    vm.runInContext(read("dashboards-controls.js"), win);
    return win;
}
const NOW = Date.UTC(2026, 10, 26, 12, 0, 0);
const stamp = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

console.log("a window or door sensor that has gone quiet");
{
    const win = loadShared({ contactSilent: { hours: 13, byDevice: { "7": 4 } } });
    const T = win.DashTile;
    const contact = (id, hoursAgo, extra) => Object.assign({ id, name: "Window " + id, enabled: true, errorState: "",
        deviceTypeId: "z2mContactSensor", onState: false, states: { lastSeen: stamp(NOW - hoursAgo * 3600000) } }, extra);
    checkEq("heard five hours ago, limit 13: counted", T.silentHours(contact(1, 5), NOW), 0);
    check("heard twenty hours ago, limit 13: silent for twenty", Math.round(T.silentHours(contact(1, 20), NOW)) === 20);
    check("one of the fast sensors, limit 4, heard five hours ago: silent", T.silentHours(contact(7, 5), NOW) > 4);
    checkEq("a sensor that gives no last-heard time is not judged", T.silentHours(contact(1, 0, { states: {} }), NOW), 0);
    checkEq("nor is a device that is not a contact sensor",
            T.silentHours({ id: 3, deviceTypeId: "z2mRelay", states: { lastSeen: stamp(NOW - 99 * 3600000) } }, NOW), 0);
    const real = Date.now; Date.now = () => NOW;
    vm.runInContext("Date.now = () => " + NOW + ";", win);
    checkEq("every tile then calls it unknown", T.unknownReason(contact(1, 20)), "not heard from");
    checkEq("and a healthy one is not", T.unknownReason(contact(1, 5)), "");
    checkEq("a page whose readings stopped ten hours ago hands that time over, and the sensor is not blamed",
            [T.unknownReason(contact(1, 20), NOW - 10 * 3600000), T.unknownReason(contact(1, 20), NOW - 6 * 3600000)], ["", "not heard from"]);
    checkEq("no reading yet (0) is judged by now", T.unknownReason(contact(1, 20), 0), "not heard from");
    Date.now = real;
    const off = loadShared({ contactSilent: { hours: 0, byDevice: {} } });
    checkEq("0 hours switches the check off", off.DashTile.silentHours(contact(1, 500), NOW), 0);
    checkEq("an older plugin that sends no limit judges nothing", loadShared({}).DashTile.silentHours(contact(1, 500), NOW), 0);

    // Home's Doors & Windows card gave way to the sentence (3.109.0), which
    // names a sensor that cannot be read rather than counting it shut.
    const h = houseContext(NOW);
    h.ctx.__D = [{ id: 1, name: "Kitchen Window", deviceTypeId: "zwContactSensor", enabled: true, onState: null, errorState: "no ack", states: {} }];
    const said = h.run("HomeView.answer({ devices: __D, setup: { windows: [1] }, lastGoodMs: Date.now(), nowMs: Date.now() }, { devices: __D })");
    check("the sentence never counts a silent window as shut",
          !/shut\./i.test(said.title) || /Cannot tell/.test(said.title), said.title);
}

console.log("\nan open window or door says for how long");
{
    const win = loadShared({});
    const U = win.DashUI;
    checkEq("before the plugin has said anything: not known", U.openFor(5, NOW), null);
    U.noteOpenSince({ "5": 1000, "6": 4000 }, 4600, NOW);                 // server clock 4600 s at the reply
    checkEq("opened an hour ago by the server's clock", U.openFor(5, NOW), 3600000);
    checkEq("and it keeps counting on this device's clock", U.openFor(5, NOW + 120000), 3720000);
    checkEq("one the plugin did not see open", U.openFor(9, NOW), null);
    checkEq("in words", [U.openWords(6, NOW), U.openWords(5, NOW), U.openWords(9, NOW)],
            ["open for 10 minutes", "open for 1 hour", "open"]);
    const hub = read("index.html") + "\n" + read("home-view.js"), api = read("dashboard.js");
    check("the change poll hands the times over", /window\.DashUI\.noteOpenSince\(resp\.openSince, resp\.now\);/.test(api));
    check("Home never passes off a device's last change as how long it has been open",
          !/relTime\(d\.lastChanged\)/.test(hub));
    // The room's page itself, run whole (3.110.0): a window the plugin saw open, and one it did not.
    const p = await openRoom({ windows: [5, 9] }, [5, 9].map(id => sensor(id, "Hall Window " + id, true, { contact: false })));
    p.win.DashUI.noteOpenSince({ "5": 1000 }, 4600, p.clock.now());
    await p.readings([5, 9].map(id => sensor(id, "Hall Window " + id, true, { contact: false }, { lastChanged: "2026-12-22 11:59:00" })));
    checkEq("so does a room's window, and neither passes off its last change", p.all("#g-openings .d-state").map(e => e.words), ["Open since 11am", "Open"]);
}

console.log("\nHeating: a floor probe is not a room");
{
    // The page itself, run whole (3.110.0): its answer, and what stands under "More".
    const secs = NOON / 1000, zone = (id, name, t) => ({ id, name, enabled: true, errorState: "", pluginId: "uk.co.clives.ramses.esp",
        states: { temperatureInput1: t, temperatureSeenEpoch: secs - 60, setpointHeat: 18 }, temperatures: [t] });
    const says = async notRoomTemp => { const p = await openHeating([zone(1, "Hall", 18), zone(2, "Kitchen", 20), zone(9, "En Suite Floor", 8)], { rooms: 404, config: { heatingControls: false, notRoomTemp } });
        await p.beat(); await p.pass(50); return [p.text("#ans-title") + " " + p.text("#ans-line"), p.text("#s-more"), p.cards("#s-floor")]; };
    const [title, more, floor] = await says([9]);
    check("the average is of the two rooms", /averages 19\.0\u00b0/.test(title), title);
    check("the coldest is a room, not the floor", /the coldest is the Hall, 18\.0\u00b0/.test(more) && !/Floor, 8/.test(more), more);
    check("the floor has its own card, and is no radiator", floor.length === 1 && floor[0] === 9, floor);
    const all = await says([]);
    check("unticked, the floor counts as before", /averages 15\.3\u00b0/.test(all[0]) && /the coldest is the En Suite Floor, 8\.0\u00b0/.test(all[1]) && !all[2].length, all.join(" | "));
}

console.log("\nwhat the Flux controller is doing");
{
    const win = loadShared({});
    const F = win.DashUI.fluxDoing;
    checkEq("an older manager sends no flux block", F({ decision: { action: "self_consumption" } }), null);
    checkEq("Flux not in charge", F({ flux: { owns: false, mode: "charge" } }), null);
    checkEq("the 2am charge", F({ flux: { owns: true, mode: "charge", status: "charge: buying 20 kWh" } }).label, "Charging from the grid");
    checkEq("the peak sale", F({ flux: { owns: true, mode: "export" } }).doing, "Selling to the grid at the peak rate");
    checkEq("a mode this page does not know says nothing rather than something wrong", F({ flux: { owns: true, mode: "brand_new" } }), null);
    const box = { console, Math, Number, String, isFinite, parseFloat, Date, DashUI: win.DashUI };
    box.window = box; vm.createContext(box);
    vm.runInContext(read("flow-popups.js"), box);
    const view = st => box.FlowPopups.batteryView(st, NOW).lines.find(l => l.key === "doing").text;
    const base = { battery: { soc_pct: 40, capacity_kwh: 35, power_w: 9800 }, decision: { action: "self_consumption" } };
    check("without Flux in charge the old line stands", /solar is charging it/.test(view(base)), view(base));
    checkEq("a Flux grid charge is not called solar",
            view(Object.assign({}, base, { flux: { owns: true, mode: "charge" } })),
            "Charging from the grid on the cheap rate, taking 9.8 kW.");
    checkEq("a Flux sale", view({ battery: { soc_pct: 80, capacity_kwh: 35, power_w: -10000 }, decision: { action: "self_consumption" }, flux: { owns: true, mode: "export" } }),
            "Selling to the grid at the peak rate, giving 10 kW.");
    const energy = read("energy.html"), hub = read("index.html");
    check("the Energy page's chip, badge, reason and flow line ask the same question",
          (energy.match(/DashUI\.fluxDoing/g) || []).length >= 4);
    check("Home says what the battery is doing from the plan, not from its own guess",
          /planLine\(plan, status, pct, nowMs\)/.test(read("home-view.js")) && !/Charging from solar/.test(hub));
}

console.log("\nsmall wording");
{
    // The VPP rows left Home (3.109.0); the Cost page's Grid events card has them.
    const cost = read("cost.html");
    check("the month's grid event figure is not claimed when nothing has settled", /if \(d\.month_to_date_gbp == null\)/.test(cost)
          && /set\('v-life', _vppMoney\(d\.lifetime_gbp\)/.test(cost));
    const wifi = read("wifi.html");
    const w = vm.createContext({ console, String, num: v => (v == null || v === "" ? null : Number(v)), fmtNum: v => String(v) });
    vm.runInContext(extractFn(wifi, "speedTestWords") + "\nglobalThis.S = speedTestWords;", w);
    checkEq("a test that worked", w.S({ speedtestDown: 512.3, speedtestUp: 110 }), { down: "512.3", up: "110", failed: false });
    checkEq("0 down and 0 up is a failed test, not a dead line", w.S({ speedtestDown: 0, speedtestUp: 0 }), { down: "—", up: "—", failed: true });
    checkEq("the router's own word for it wins", w.S({ speedtestDown: 3, speedtestUp: 1, speedtestStatus: "Error" }).failed, true);
    // 3.74.1: UniFi Health 0.10.0 sends the word, and where there is one the
    // page no longer guesses from the figures.
    checkEq("a word that is not a failure is believed over two noughts",
        w.S({ speedtestDown: 0, speedtestUp: 0, speedtestStatus: "Success" }), { down: "0", up: "0", failed: false });
    checkEq("the real failed record: Error with two noughts",
        w.S({ speedtestDown: 0, speedtestUp: 0, speedtestStatus: "Error" }), { down: "—", up: "—", failed: true });
    checkEq("a blank word is no word: an older UniFi Health is still judged on the figures",
        w.S({ speedtestDown: 0, speedtestUp: 0, speedtestStatus: "" }).failed, true);
    checkEq("a blank word with real figures is a test that worked",
        w.S({ speedtestDown: 512.3, speedtestUp: 110, speedtestStatus: "  " }).failed, false);
    check("the not-live card shows a failed last test as dashes too",
        /const last = speedTestWords\(s\);/.test(wifi) && /\$\{last\.down\}/.test(wifi) && !/\$\{fmtNum\(s\.speedtestDown\)\}/.test(wifi));
    check("the card says the last test failed", /st\.failed \? 'Last test failed' : 'Tested'/.test(wifi));
}

console.log("\nSettings: an old tab cannot overwrite a newer save");
{
    const set = read("settings.html");
    check("the page keeps the revision it loaded", /window\._cfgRev = \(typeof res\.rev === "string"\) \? res\.rev : "";/.test(set));
    check("and sends it back with the save", /api\("saveDashboardsConfig", \{ config: cfg, rev: window\._cfgRev \}\)/.test(set));
    check("the new card is on the page", /main\.appendChild\(renderHeatingSensors\(\)\);/.test(set));
    const els = { hours: { value: " 13 " }, ticks: [{ dataset: { id: "9" } }, { dataset: { id: "x" } }] };
    const c = vm.createContext({ console, Array, Number, Object, isNaN, cfg: { contactSilent: { hours: 25, byDevice: { "7": 4 } } } });
    vm.runInContext(extractFn(set, "collectHeatingSensors") + "\nglobalThis.C = collectHeatingSensors;", c);
    const root = { querySelector: s => (s === "#silent-hours" ? els.hours : null), querySelectorAll: () => els.ticks };
    checkEq("the form's values, with a sensor's own limit kept",
            c.C(root), { notRoomTemp: [9], contactSilent: { hours: 13, byDevice: { "7": 4 } } });
    els.hours.value = "";
    checkEq("a blank limit goes back to the default", c.C(root).contactSilent, { byDevice: { "7": 4 } });
    checkEq("with the card not on the page the stored values are left alone", c.C({ querySelector: () => null, querySelectorAll: () => [] }), null);
}

done();
