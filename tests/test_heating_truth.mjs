// Filename:    test_heating_truth.mjs
// Description: The heating tiles and summary say only what is measured
//              (3.73.5, review 26-11-2026):
//                - a valve's temperature is judged by when the TEMPERATURE
//                  was last reported (temperatureSeenEpoch), not lastSeen,
//                  which setpoint and mode reports keep moving, so a dead
//                  sensor's frozen reading looked fresh;
//                - a zone never measured (RAMSES seeds 0.0) shows a dash;
//                - a thermostat with no call-for-heat state is not told
//                  "Not calling for heat";
//                - a tile's note ("Confirmed at 21 degrees") goes after a
//                  couple of minutes instead of contradicting the tile;
//                - "Calling for heat" counts live zones by the tile's rule;
//                - a radiator's own flag or heat demand is believed, however
//                  warm the room reads, on the tile, the floor plan, the room
//                  pages and the hub's chip, and the tile shows the demand;
//                - a boost line with a reason and no figure does not stop
//                  the page drawing.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_heating_truth.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
function extractFn(s, name) {
    const start = s.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}

let NOW = Date.UTC(2026, 10, 25, 23, 0, 0);
const els = {};
const box = { console, Promise, Math, JSON, String, Number, parseFloat, parseInt, isFinite, isNaN,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {}, AbortController,
    document: { getElementById: id => els[id] || null, createElement: () => ({ style: {} }), head: { appendChild() {} },
                querySelectorAll: () => [], addEventListener() {}, documentElement: { style: {} } },
    INDIGO_CONFIG: { apiKey: "k", serverTz: "Europe/London", serverUtcOffsetMin: 0 },
    DashIcons: { svg: n => `<svg data-n="${n}"></svg>`, has: () => false }, __now: () => NOW };
box.window = box; box.globalThis = box;
vm.createContext(box);
vm.runInContext("Date.now = function () { return __now(); };", box);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js"]) vm.runInContext(read(f), box);
const T = box.DashTile, Z = T.zone;
const secs = ms => Math.floor(ms / 1000);
const ramses = (st = {}, extra = {}) => Object.assign({ id: 7, name: "En Suite Radiator", enabled: true, errorState: "", hvacMode: "Heat",
    setpointHeat: 18, states: Object.assign({ temperatureInput1: 17.8, setpointHeat: 18, hvacHeaterIsOn: false, online: "true",
        gatewayStatus: "online", trvStatus: "answering", lastSeen: "2026-11-25 22:59:00",
        temperatureSeenEpoch: secs(NOW) - 60 }, st) }, extra);

console.log("a valve's temperature is as old as its last temperature report");
const fresh = Z.render(ramses());
check("a live valve says when it was measured", /measured 1m ago/.test(fresh) && !/trv-age stale/.test(fresh), (/trv-age[^<]*<?[^<]*/.exec(fresh) || [])[0]);
const dead = ramses({ temperatureSeenEpoch: secs(NOW) - 4 * 3600 });       // lastSeen is still a minute old
check("one whose sensor stopped four hours ago is stale, though it was heard a minute ago", Z.stale(dead) === true);
const deadTile = Z.render(dead);
check("and its tile says so", /trv-age stale/.test(deadTile) && /measured 4h ago/.test(deadTile));
check("a valve the heating plugin calls silent is stale whatever its times", Z.stale(ramses({ trvStatus: "silent" })) === true);
check("a live one is not", Z.stale(ramses()) === false);
const old = { id: 8, name: "Old", states: { temperatureInput1: 19, lastSeen: "2026-11-25 19:00:00" } };
check("a zone with only lastSeen is judged by that", Z.stale(old) === true && /heard 4h ago/.test(Z.render(old)));
check("a zone that reports neither is never called stale", Z.stale({ id: 9, states: { temperatureInput1: 19 } }) === false);

console.log("\na zone never measured shows no reading");
const seed = ramses({ temperatureInput1: 0.0, setpointHeat: 0.0, temperatureSeenEpoch: 0 }, { setpointHeat: 0 });
checkEq("its temperature is unknown, not 0.0", Z.currentTemp(seed), null);
checkEq("its setpoint is unknown, not 0.0", Z.setpoint(seed), null);
const seedTile = Z.render(seed);
check("the tile draws dashes and no colour", />—<span class="cur-unit">/.test(seedTile) && !/cur-temp cold/.test(seedTile) && !/measured/.test(seedTile));
checkEq("a real 0.5 degrees on a zone that has been measured still shows", Z.currentTemp(ramses({ temperatureInput1: 0.5 })), 0.5);
checkEq("a Z-Wave thermostat at 8.0 is untouched", Z.currentTemp({ states: { temperatureInput1: 8.0 } }), 8);

console.log("\na thermostat that cannot say whether it is heating is not told that it is not");
const floor = { id: 20, name: "En Suite Floor Heating Thermostat", enabled: true, hvacMode: "Heat", setpointHeat: 14,
                states: { temperatureInput1: 12.0, setpointHeat: 14.0 } };
const floorTile = Z.render(floor);
check("no 'Not calling for heat'", !/calling for heat/i.test(floorTile), (/zone-meta">.*?<\/div>/.exec(floorTile) || [])[0]);
check("Off is still said", /<span>Off<\/span>/.test(Z.render(Object.assign({}, floor, { hvacMode: "Off" }))));
check("a valve that does report still says", /Not calling for heat/.test(fresh));

console.log("\na tile's note does not outstay what it describes");
T.bind({ setHeatSetpoint: async () => {}, getDevice: async () => null });
els["sp-7"] = { dataset: { sp: "18", gw: "offline" }, textContent: "" };
els["zone-note-7"] = { textContent: "" };
await Z.bump(7, 1);
check("a refused press is explained", /^Not sent\./.test(Z._notices[7] || ""));
check("the note is on the tile straight away", /zone-notice[^>]*>Not sent\./.test(Z.render(ramses({ gatewayStatus: "offline" }))));
NOW += 3 * 60 * 1000;
const later = Z.render(ramses({ temperatureSeenEpoch: secs(NOW) - 60 }));
check("three minutes on it has gone", /zone-notice[^>]*><\/div>/.test(later) && !Z._notices[7], (/zone-notice[^>]*>[^<]*/.exec(later) || [])[0]);

console.log("\nthe Heating page's summary");
const heat = read("heating.html");
{
    const ctx = vm.createContext({ console, Math, String, parseFloat, isFinite, isNaN, JSON, Object,
        DashTile: T, DashUI: box.DashUI, __now: () => NOW });
    vm.runInContext("Date.now = function () { return __now(); };", ctx);
    vm.runInContext(`const getCurrentTemp = DashTile.zone.currentTemp; const getLastSeen = DashTile.zone.lastSeen;
        const TRV_STALE_MS = DashTile.zone.TRV_STALE_MS;
        function cleanZoneName(s) { return String(s || ""); }
        function escapeHtml(s) { return String(s); } function I() { return ""; }\n`
        + extractFn(heat, "houseSummaryCard") + "\nglobalThis.__h = houseSummaryCard;"
        + extractFn(heat, "_deg") + extractFn(heat, "_clockWords").replace("_pad(m)", "String(m).padStart(2, '0')")
        + "\nvar _zoneById = new Map();\n" + extractFn(heat, "boostRoomLine") + "\nglobalThis.__b = boostRoomLine;", ctx);
    const z = (id, name, st, extra) => Object.assign(ramses(Object.assign({ temperatureSeenEpoch: secs(NOW) - 60 }, st), extra), { id, name });
    const zones = [z(1, "Hall", { temperatureInput1: 17.0, setpointHeat: 20, hvacHeaterIsOn: true }, { setpointHeat: 20 }),
                   z(2, "Kitchen", { temperatureInput1: 21.0 }),
                   z(3, "Garage", { temperatureInput1: 5.0, setpointHeat: 20, hvacHeaterIsOn: true }, { setpointHeat: 20, enabled: false }),
                   z(4, "Loft", { temperatureInput1: 9.0, temperatureSeenEpoch: secs(NOW) - 5 * 3600 }),
                   z(5, "Study", { temperatureInput1: 22.0, setpointHeat: 18, hvacHeaterIsOn: true })];   // calling, though already warm
    const h = ctx.__h(zones, zones);
    check("every live zone that is calling is counted, the warm one too", /<div class="h-mval warn">2<\/div><div class="h-mlab">Calling for heat/.test(h), (/h-mval[^>]*>[^<]*<\/div><div class="h-mlab">Calling/.exec(h) || [])[0]);
    check("the average leaves out the disabled and the stale", /20\.0°<\/div><div class="h-mlab">House avg<span class="h-msub">2 zones not counted/.test(h));
    check("a zone stale by its temperature is named in the warning", /Loft/.test(h) && /h-stale/.test(h));
    let line;
    try { line = ctx.__b({ id: 9, room: "Hall", held: "a window is open", requested: null }, "3pm"); } catch (e) { line = ["threw", String(e)]; }
    checkEq("a blocked room with no figure still gets its line", line, ["held", "Hall: not boosted because a window is open."]);
    // 3.73.13: "set to" only when the radiator says so itself. Zone 9 is not
    // one this page knows, so the figure is what was sent.
    checkEq("with a figure it says the figure", ctx.__b({ id: 9, room: "Hall", held: "a window is open", requested: 12 }, "3pm"),
            ["held", "Hall: not boosted. 12 degrees sent because a window is open, waiting for Evohome to confirm."]);
    const B = (zone, r) => { vm.runInContext("_zoneById.clear();", ctx); if (zone) { ctx.__z = zone; vm.runInContext("_zoneById.set(__z.id, __z);", ctx); } return ctx.__b(r, "3pm"); };
    const rad = (sp, extra, st) => z(9, "Hall", Object.assign({ setpointHeat: sp }, st), Object.assign({ setpointHeat: sp }, extra));
    checkEq("the radiator agrees: set to 12",
            B(rad(12), { id: 9, room: "Hall", held: "a window is open", requested: 12 }),
            ["held", "Hall: not boosted, set to 12 degrees because a window is open."]);
    checkEq("the 12 has not reached the radiator, which still says 20",
            B(rad(20), { id: 9, room: "Hall", held: "a window is open", requested: 12 }),
            ["held", "Hall: not boosted. 12 degrees sent because a window is open, waiting for Evohome to confirm (the radiator still says 20)."]);
    checkEq("a boosted radiator that agrees is confirmed",
            B(rad(22), { id: 9, room: "Hall", held: "", requested: 22 }),
            ["ok", "Hall: set to 22 degrees until 3pm, confirmed by Evohome."]);
    checkEq("a disabled radiator's last setting confirms nothing",
            B(rad(22, { enabled: false }), { id: 9, room: "Hall", held: "", requested: 22 }),
            ["wait", "Hall: 22 degrees sent, but the radiator cannot be heard, so it is not confirmed."]);
    checkEq("nor one behind a gateway that has gone",
            B(rad(22, {}, { gatewayStatus: "offline" }), { id: 9, room: "Hall", held: "", requested: 22 }),
            ["wait", "Hall: 22 degrees sent, but the radiator cannot be heard, so it is not confirmed."]);
    checkEq("a by-hand hold that has ended is not quoted as still running",
            B(rad(19), { id: 9, room: "Hall", byHand: true, holdEnded: true, until: null, requested: 19, held: "it was set by hand" }),
            ["held", "Hall: set to 19 degrees by hand. Its hold has ended, so the next heating check takes it back."]);
    vm.runInContext(extractFn(heat, "boostLinesAge").replace(/^/, "const BOOST_LINES_OLD_S = 720;\n") + "\nglobalThis.__age = boostLinesAge;", ctx);
    const nowS = secs(NOW);
    checkEq("lines from a check five minutes ago carry no date", ctx.__age([{ at: nowS - 300 }, { at: nowS - 290 }], nowS), "");
    check("lines from a check forty minutes ago say so",
          /^As of the heating check at \d{1,2}(:\d\d)?(am|pm)|^As of the heating check at (noon|midnight)/.test(ctx.__age([{ at: nowS - 2400 }], nowS)), ctx.__age([{ at: nowS - 2400 }], nowS));
    checkEq("an older heating plugin gives no time, and nothing is claimed", ctx.__age([{ at: null }, {}], nowS), "");
    check("the summary line is not drawn over old lines", /if \(!aged && rooms\.length > 1 && lines\.every/.test(heat));
    checkEq("_deg never throws on a missing number", [vm.runInContext("_deg(null)", ctx), vm.runInContext("_deg('x')", ctx), vm.runInContext("_deg(21.5)", ctx)], ["—", "—", "21.5"]);
}

console.log("\na radiator's own flag or heat demand is believed (F-126)");
{
    const words = d => (/zone-meta"><span>(.*?)<\/span>/.exec(Z.render(d)) || [])[1];
    const lit = d => /class="zone heating"/.test(Z.render(d)) && /zone-flame on/.test(Z.render(d));
    // every room here is at or above its setting: 19.0 wanting 18
    const warm = (st = {}, extra = {}) => ramses(Object.assign({ temperatureInput1: 19.0 }, st), extra);
    check("flag on in a warm room is calling", Z.heating(warm({ hvacHeaterIsOn: true, heatDemand: 67 })) === true && lit(warm({ hvacHeaterIsOn: true, heatDemand: 67 })));
    checkEq("the tile says how hard", words(warm({ hvacHeaterIsOn: true, heatDemand: 67 })), "Calling for heat, 67%");
    checkEq("the v2 API's strings read the same", words(warm({ hvacHeaterIsOn: "True", heatDemand: "100" })), "Calling for heat, 100%");
    checkEq("demand above nought counts with the flag off", words(warm({ hvacHeaterIsOn: false, heatDemand: 40 })), "Calling for heat, 40%");
    checkEq("flag on, no demand figure: no figure is shown", words(warm({ hvacHeaterIsOn: true, heatDemand: -1 })), "Calling for heat");
    checkEq("flag on, demand nought: no '0%'", words(warm({ hvacHeaterIsOn: true, heatDemand: 0 })), "Calling for heat");
    checkEq("flag on, an empty demand: no figure", words(warm({ hvacHeaterIsOn: true, heatDemand: "" })), "Calling for heat");
    checkEq("flag off, demand nought, cold room: not calling",
            words(ramses({ temperatureInput1: 12.0, hvacHeaterIsOn: false, heatDemand: 0 })), "Not calling for heat");
    checkEq("flag off, demand unknown: not calling", words(warm({ heatDemand: -1 })), "Not calling for heat");

    const only = (demand) => ({ id: 30, name: "Study", setpointHeat: 18, states: { temperatureInput1: 19, heatDemand: demand } });
    check("a radiator that sends a demand and no flag is believed", Z.heating(only(25)) === true);
    checkEq("its tile says so", words(only(25)), "Calling for heat, 25%");
    checkEq("and at nought says it is not", words(only(0)), "Not calling for heat");
    check("with no figure and no flag it is not told either way", !/calling for heat/i.test(Z.render(only(-1))) && Z.knowsDemand(only(-1)) === false);
    check("a thermostat that sends neither is never said to be calling, however cold",
          Z.heating({ id: 31, setpointHeat: 25, states: { temperatureInput1: 10, setpointHeat: 25 } }) === false);

    const gone = warm({ gatewayStatus: "offline", hvacHeaterIsOn: false, heatDemand: 80 });
    check("a demand left behind by a gateway that has gone is not believed", Z.heating(gone) === false && !lit(gone));
    checkEq("its tile keeps its words", words(gone), "Heating gateway offline");
    check("nor one marked offline", Z.heating(warm({ online: "false", heatDemand: 80 })) === false);
    checkEq("a radiator that is not answering keeps its words",
            words(warm({ heatDemand: 80, hvacHeaterIsOn: true }, { errorState: "unreachable" })), "Not answering");
    // the smallest demands in the recorded week, and a setting held only in the states
    checkEq("a demand of 9 counts", words(warm({ heatDemand: 9 })), "Calling for heat, 9%");
    checkEq("and of 10", words(warm({ heatDemand: 10 })), "Calling for heat, 10%");
    checkEq("anything above nought counts", words(warm({ heatDemand: 1 })), "Calling for heat, 1%");
    checkEq("the figure is a whole number", words(warm({ heatDemand: 66.6 })), "Calling for heat, 67%");
    const statesOnly = { id: 32, name: "Porch", states: { temperatureInput1: 19, setpointHeat: 18, heatDemand: 25 } };
    check("a setting held only in the states is a radiator's setting", Z.heating(statesOnly) === true && Z.knowsDemand(statesOnly) === true);

    // warm, flagged and old: not calling, and not said either way
    const oldOne = warm({ heatDemand: 100, hvacHeaterIsOn: true, temperatureSeenEpoch: secs(NOW) - 30 * 3600 });
    const silent = warm({ heatDemand: 100, hvacHeaterIsOn: true, trvStatus: "silent" });
    for (const [what, d] of [["an old reading", oldOne], ["a silent valve", silent]]) {
        check(what + " is not calling", Z.heating(d) === false && !lit(d));
        check("and its tile says neither calling nor not calling", !/calling for heat/i.test(Z.render(d)), words(d));
        check("and says why instead", /trv-age stale/.test(Z.render(d)));
    }
    check("age is judged at the time the floor plan asks about", Z.heating(warm({ heatDemand: 50 }), NOW + 4 * 3600 * 1000) === false);
    check("a radiator that is not answering is not calling", Z.heating(warm({ heatDemand: 80 }, { errorState: "unreachable" })) === false);

    // the boiler relay carries a heat demand too, and is not a radiator
    const relay = { id: 40, name: "Boiler Relay", enabled: true, states: { heatDemand: 100, relayStatus: "on", onOffState: true } };
    check("the boiler relay is not a calling radiator", Z.heating(relay) === false && Z.knowsDemand(relay) === false);

    // the floor plan and the room page's temperature card
    vm.runInContext(read("floorplan-view.js"), box);
    const rt = box.FloorPlanView.roomTemp({ radiators: [50] }, { 50: warm({ hvacHeaterIsOn: true, heatDemand: 30 }, { id: 50 }) }, { now: NOW });
    checkEq("the floor plan and the room page call a warm calling radiator 'heating'", rt && rt.heating, true);

    // the hub's chip, counted by the same rule
    const hub = read("index.html");
    const pulse = { innerHTML: "" };
    const ctx = vm.createContext({ console, Date, Math, JSON, String, Number, Object, Set, Map, DashTile: T,
        DashIcons: box.DashIcons, document: { getElementById: id => id === "pulse-row" ? pulse : null },
        escapeAttr: s => String(s), DashAction: box.DashAction, ROOMS: null,
        fireHeaterChip: () => null, savingSessionChip: () => null, _sigen: () => null, renderAttention() {} });
    vm.runInContext("Date.now = function () { return " + NOW + "; };", ctx);
    vm.runInContext((hub.match(/const asBool = [^\n]+\n/) || [""])[0] + "let DEVCOUNTS = null;\n"
        + extractFn(hub, "favNotLive") + "\n" + extractFn(hub, "renderHousePulse") + "\nglobalThis.__p = renderHousePulse;", ctx);
    const id = (n, d) => Object.assign(d, { id: n });
    ctx.__p([
        id(1, warm({ hvacHeaterIsOn: true, heatDemand: 67 })),                       // counts
        id(2, warm({ hvacHeaterIsOn: false, heatDemand: 40 })),                      // counts
        id(3, only(25)),                                                             // counts
        id(4, warm({ hvacHeaterIsOn: false, heatDemand: 0 })),
        id(5, warm({ hvacHeaterIsOn: true, heatDemand: 90 }, { enabled: false })),
        id(6, warm({ hvacHeaterIsOn: true, heatDemand: -1, temperatureSeenEpoch: secs(NOW) - 4 * 3600 })),
        id(7, gone),
        relay,
    ]);
    check("the hub counts the three that are calling and can be believed, and not the boiler relay",
          /pc-num">3<\/span> zones heating/.test(pulse.innerHTML), (/pc-num">\d+<\/span> \w+ heating/.exec(pulse.innerHTML) || [pulse.innerHTML])[0]);
}

done();
