// Filename:    test_tiles_not_live.mjs
// Description: A tile must not show a reading nobody has measured (3.73.4).
//              Found in the 25/26-Nov-2026 review:
//                1. room.html handed Array.map's index to renderMotion as its
//                   wording, so every motion tile after the first had no
//                   state word at all ("· 3m ago").
//                2. Only "disabled" and "error" marked a tile as not live. A
//                   Shelly that has dropped off the network keeps its last
//                   on/off and watts with an empty errorState, and read as
//                   live on room tiles, hub favourites, doors and locks.
//                3. A radiator that was disabled or silent was drawn as live,
//                   with its buttons on.
//                4. Indigo's times carry no zone and were read in the
//                   BROWSER's zone, so from Australia every age was eleven
//                   hours out and every radiator read as stale.
//              Runs the shipped room.html, index.html, dashboards-ui.js,
//              dashboards-action.js and dashboards-controls.js.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1 (the radiator's card, in the stand-in page of lib/controls.mjs)
//
// Run: node tests/test_tiles_not_live.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { loadHome } from "./lib/home.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { openControls, relay, sensor } from "./lib/controls.mjs";

// The viewer is in Sydney for every check below; the server is in London.
process.env.TZ = "Australia/Sydney";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function extractFn(src, name) {
    const start = src.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("function not found: " + name);
    let depth = 0;
    for (let j = src.indexOf("{", start); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}") { depth--; if (!depth) return src.slice(start, j + 1); }
    }
    throw new Error("unbalanced braces in " + name);
}

// ── the shared pieces, as the pages load them ────────────────────────────
function loadShared(config) {
    const box = {
        console, Promise, Math, JSON, String, Number, parseFloat, parseInt, isFinite, isNaN,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        AbortController,
        document: { getElementById: () => null, createElement: () => ({ style: {} }),
                    head: { appendChild() {} }, querySelectorAll: () => [],
                    addEventListener() {}, documentElement: { style: {} } },
        INDIGO_CONFIG: Object.assign({ apiKey: "k" }, config || {}),
        DashIcons: { svg: n => `<svg data-n="${n}"></svg>`, has: () => false },
    };
    box.window = box; box.globalThis = box;
    vm.createContext(box);
    vm.runInContext(read("dashboards-ui.js"), box);
    vm.runInContext(read("dashboards-action.js"), box);
    vm.runInContext(read("dashboards-controls.js"), box);
    return box;
}

const LONDON = { serverTz: "Europe/London", serverUtcOffsetMin: 0 };
const box = loadShared(LONDON);
const UI = box.DashUI, T = box.DashTile;

console.log("\nIndigo's times are read in the server's zone, not the viewer's");
check("the helper exists", typeof UI.serverTime === "function");
if (typeof UI.serverTime === "function") {
    checkEq("a winter time with a T", UI.serverTime("2026-11-25T23:12:32"), Date.UTC(2026, 10, 25, 23, 12, 32));
    checkEq("the same with a space (RAMSES lastSeen)", UI.serverTime("2026-11-25 23:12:32"), Date.UTC(2026, 10, 25, 23, 12, 32));
    checkEq("a summer time is an hour ahead of UTC", UI.serverTime("2026-07-01T12:00:00"), Date.UTC(2026, 6, 1, 11, 0, 0));
    checkEq("a time that names its zone is left alone", UI.serverTime("2026-11-25T23:12:32Z"), Date.UTC(2026, 10, 25, 23, 12, 32));
    checkEq("and one with an offset", UI.serverTime("2026-11-25T23:12:32+11:00"), Date.UTC(2026, 10, 25, 12, 12, 32));
    check("rubbish is not a time", isNaN(UI.serverTime("Excellent")) && isNaN(UI.serverTime("")) && isNaN(UI.serverTime(null)));
    const now = Date.UTC(2026, 10, 25, 23, 15, 32);
    checkEq("an age is right from Sydney", UI.ago("2026-11-25T23:12:32", { now }), "3m ago");
    // An older plugin publishes no zone: only the offset, then nothing.
    const offOnly = loadShared({ serverUtcOffsetMin: 60 });
    checkEq("with only an offset, that offset is used", offOnly.DashUI.serverTime("2026-07-01T12:00:00"), Date.UTC(2026, 6, 1, 11, 0, 0));
    const none = loadShared({});
    checkEq("with neither, it falls back to the browser's reading", none.DashUI.serverTime("2026-11-25T23:12:32"),
            new Date(2026, 10, 25, 23, 12, 32).getTime());
}

console.log("\none rule for a tile that cannot be believed");
checkEq("disabled", T.unknownReason({ enabled: false, states: {} }), "disabled");
checkEq("an error", T.unknownReason({ errorState: "no ack", states: {} }), "error");
checkEq("a Shelly off the network", T.unknownReason({ errorState: "", states: { deviceOnline: false } }), "not answering");
checkEq("a Shelly marked unreachable", T.unknownReason({ errorState: "unreachable", states: { deviceOnline: false } }), "not answering");
checkEq("a Shelly Gen 1 marked unreachable", T.unknownReason({ errorState: "unreachable", states: {} }), "not answering");
checkEq("another Shelly at its address", T.unknownReason({ errorState: "wrong device", states: { deviceOnline: false } }), "error");
checkEq("the v2 API's string", T.unknownReason({ states: { deviceOnline: "False" } }), "not answering");
checkEq("Tasmota availability", T.unknownReason({ states: { availability: "Offline" } }), "not answering");
checkEq("ESPHome connected", T.unknownReason({ states: { connected: false } }), "not answering");
checkEq("a live device", T.unknownReason({ enabled: true, errorState: "", states: { deviceOnline: true } }), "");

console.log("\na radiator's card");
{
    const p = await openControls({ devices: [], draw: () => "", at: Date.UTC(2026, 10, 25, 23, 15, 0) });
    // Its head, its first figure, what stands under them, and how many buttons it has.
    const card = extra => {
        p.one("#box").innerHTML = p.T.radiator(Object.assign({ id: 7, name: "En Suite Radiator", enabled: true, errorState: "", hvacMode: "Heat",
            setpointHeat: 22, states: { temperatureInput1: 17.4, hvacHeaterIsOn: true, lastSeen: "2026-11-25 23:10:00" } }, extra));
        const c = p.one("#box .d-rad"), fig = c.querySelector(".d-figs > span");
        return { says: c.querySelector(".d-h").words.replace("En Suite Radiator", "").trim(), reads: fig.words, faint: !!fig.querySelector(".d-dim.d-big, .d-dim.d-none"),
                 under: c.querySelectorAll(".d-foot").map(e => e.words).join(" "), heat: c.classList.contains("d-heat") || !!c.querySelector(".d-flame"), buttons: c.querySelectorAll(".d-ctl button").length };
    };
    checkEq("a live zone calls for heat, and was heard five minutes ago, even from Sydney", card({}),
        { says: "Heating", reads: "17.4° At radiator", faint: false, under: "", heat: true, buttons: 2 });
    checkEq("one heard four hours ago says when, by the house's clock, and claims no heat", card({ states: { temperatureInput1: 17.4, hvacHeaterIsOn: true, lastSeen: "2026-11-25 19:10:00" } }),
        { says: "", reads: "17.4° At radiator", faint: true, under: "Last measured at 7:10pm.", heat: false, buttons: 2 });
    checkEq("a disabled zone says so, claims no heat, gives no reading, and its buttons are off", card({ enabled: false }),
        { says: "Disabled in Indigo", reads: "No reading At radiator", faint: true, under: "", heat: false, buttons: 0 });
    checkEq("a zone in error says so", card({ errorState: "valve silent" }),
        { says: "Reports an error", reads: "No reading At radiator", faint: true, under: "", heat: false, buttons: 0 });
    checkEq("a zone behind an offline gateway says so, and its buttons stay, so the press can explain itself",
        card({ states: { temperatureInput1: 17.4, hvacHeaterIsOn: true, gatewayStatus: "offline" } }),
        { says: "Gateway offline", reads: "17.4° At radiator", faint: true, under: "", heat: false, buttons: 2 });
}
checkEq("a setpoint that is not a number is no setpoint", T.zone.setpoint({ setpointHeat: "n/a", states: {} }), null);

console.log("\nthe group tile leaves out a member that cannot be believed");
const byId = new Map([[1, { id: 1, onState: true, states: {} }],
                      [2, { id: 2, onState: true, enabled: false, states: {} }],
                      [3, { id: 3, onState: false, states: { deviceOnline: false } }]]);
const g = box.DashAction.groupTile([{ id: 1 }, { id: 2 }, { id: 3 }], byId);
checkEq("one believed, two unknown", [g.on, g.total, g.unknown], [1, 1, 2]);

// ── room.html ────────────────────────────────────────────────────────────
// The page is run whole (3.110.0): what it says is read off what it draws.
console.log("\nroom page");
{
    const p = await openRoom({ motion: [1, 2, 3, 5, 6], windows: [4, 7] }, [
        sensor(1, "Hall Left Presence", false), sensor(2, "Hall Right Presence", false), sensor(3, "Hall Shelf Presence", true),
        sensor(4, "Hall Left Window", false, { contact: true, lastSeen: "2026-12-22 11:36:04" }, { deviceTypeId: "z2mSensor", lastChanged: "2026-12-22T11:52:32" }),
        sensor(5, "Rear Garage Person", false, {}, { lastChanged: "2026-12-22T11:12:32" }),
        // review 16-12-2026 (8): a motion or camera sensor named door sees movement, it is not a door
        sensor(6, "Hall Front Door Person", true, {}, { deviceTypeId: "dahuaDetection" }),
        sensor(7, "Hall Back Door", true, { contact: false }, { deviceTypeId: "z2mSensor" }),
    ]);
    const row = id => p.one(`[data-dsh-act-key="device:${id}"]`), says = id => row(id).querySelector(".d-state").words;
    checkEq("every presence sensor says its state, not only the first", [1, 2, 3].map(says), ["Nobody seen", "Nobody seen", "Somebody there"]);
    check("a sensor that says when it was last heard shows that, not the record's last write", /^Shut\. Heard 23 minutes ago$/.test(says(4)), says(4));
    const sheet = async id => {
        await p.press(row(id).querySelector(".d-i"));
        const said = p.all("#details-now .d-kv").map(k => k.words);
        await p.press(p.one("#details").querySelector("button"));
        return said;
    };
    const heard = await sheet(4), plain = await sheet(5);
    check("its sheet tells the two apart", heard.includes("Last heard from 23 minutes ago") && heard.includes("Last changed 7 minutes ago"), heard.join(", "));
    check("one that does not keeps the record's time", plain.includes("Last changed 47 minutes ago") && !/heard/.test(plain.join()), plain.join(", "));
    check("a camera's Front Door Person reads Movement, not Open", says(6) === "Movement");
    check("a contact sensor named door still reads Open", says(7) === "Open");
}
{
    // The door that is a device of its own.
    const door = more => openRoom({ doors: [{ label: "Garage Door", deviceId: 9, openAction: 11, closeAction: 12 }] },
        [{ id: 9, name: "Hall Garage Door", class: "indigo.Device", enabled: true, errorState: "", states: { doorState: "closed" }, ...more }]);
    const ok = await door({}), dead = await door({ enabled: false });
    check("a live closed door offers to open", ok.one("#g-openings .d-btn").words === "Open" && !ok.one("#g-openings .d-btn").disabled);
    const says = dead.one("#g-openings .d-state").words;
    check("a disabled door device is not called Shut", says === "Disabled in Indigo", says);
    check("and there is nothing to press", !dead.has("#g-openings .d-btn"));
}
{
    // What the two group buttons offer is decided by the ones that can be believed:
    // one switched off in Indigo and one that is silent are both frozen "on".
    const off = { enabled: false }, silent = { deviceOnline: false };
    const p = await openRoom({ tv: [1, 2, 5], lights: [3, 4, 6] }, [
        relay(1, "Hall TV", false), relay(2, "Hall Speaker", true, {}, off), relay(5, "Hall Soundbar", true, silent),
        relay(3, "Hall Lamp", false), relay(4, "Hall Shelf Lamp", true, {}, off), relay(6, "Hall Desk Lamp", true, silent)]);
    const tv = p.one("#g-tv .d-bulk .d-btn"), lights = p.one("#head-act .d-btn");
    checkEq("neither turns All on into All off", [tv.words, lights.words], ["All on", "All on"]);
    await p.press(tv);
    await p.pass(1000);
    checkEq("and the press is by the same rule as its words", [...new Set(p.commands.filter(c => /^turn/.test(c[0])).map(c => c[0]))], ["turnOn"]);
    check("one that is switched off in Indigo is not on the page", !p.has('[data-dsh-act-key="device:2"]') && !p.has('[data-dsh-act-key="device:4"]'));
}

// ── index.html (the hub) ─────────────────────────────────────────────────
console.log("\nhub favourites");
const hub = read("index.html");
{
    const host = { id: "favourites", innerHTML: "", style: { display: "" } };
    const ctx = vm.createContext({ console,
        document: { getElementById: id => (id === "favourites" ? host : null) },
        window: { INDIGO_CONFIG: { favourites: [] }, DashAction: box.DashAction },
        escapeAttr: s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
        DashAction: box.DashAction, DashTile: T, DashIcons: { has: () => false, svg: () => "" } });
    loadHome(ctx);
    const render = (favs, devices) => {
        ctx.window.INDIGO_CONFIG.favourites = favs; ctx.__d = devices;
        vm.runInContext("renderFavouritesCard(__d)", ctx);
        return host.innerHTML;
    };
    const car = { id: 5, name: "Qashqai Battery Monitor", enabled: true, errorState: "unreachable",
                  states: { voltage: 12.12, "voltage.ui": "12.12 V" } };
    const reading = [{ type: "device", id: 5, label: "Qashqai 12V", state: "voltage", warnBelow: 12.2, badBelow: 11.8 }];
    const away = render(reading, [car]);
    check("a reading from a device in error is not shown as a reading", !/12\.12/.test(away) && /Not answering|Error/i.test(away), (/fav-state[^>]*>([^<]*)/.exec(away) || [])[1]);
    check("and carries no colour band", !/fav-val-(good|warn|bad)/.test(away) && /off-line/.test(away));
    check("it is only out of reach, so the tile is amber and not red", /d-later/.test(away) && !/d-fault/.test(away));
    const ill = render(reading, [Object.assign({}, car, { errorState: "no ack" })]);
    check("one in error is red", /d-fault/.test(ill) && !/d-later/.test(ill));
    const home = render(reading, [Object.assign({}, car, { errorState: "" })]);
    check("a live reading still shows, with its band", /12\.12 V/.test(home) && /fav-val-warn/.test(home));
    const blank = render(reading, [Object.assign({}, car, { errorState: "", states: { voltage: "" } })]);
    check("an empty reading gets a dash and no colour", /fav-state d-state d-s val">—</.test(blank), (/fav-state[^>]*>[^<]*/.exec(blank) || [])[0]);
    const sw = render([{ type: "device", id: 6 }], [{ id: 6, name: "Twigs", onState: true, enabled: true, errorState: "", states: { deviceOnline: false } }]);
    check("a switch that is not answering does not read On", !/>On</.test(sw) && /Not answering/.test(sw) && /data-fav-dead="1"/.test(sw));
    const far = render([{ type: "device", id: 6 }], [{ id: 6, name: "Twigs", onState: true, enabled: true, errorState: "unreachable", states: {} }]);
    check("and one that is out of reach is amber", /d-later/.test(far) && !/d-fault/.test(far));
    const lock = [{ type: "door", id: 7, lockId: 8, openAction: 1, label: "Front Door" }];
    const locked = render(lock, [{ id: 7, enabled: true, errorState: "", states: { onOffState: false } },
                                 { id: 8, enabled: true, errorState: "", states: { onOffState: true } }]);
    check("a live locked door reads Locked", />Locked</.test(locked));
    const silent = render(lock, [{ id: 7, enabled: true, errorState: "", states: { onOffState: false } },
                                 { id: 8, enabled: true, errorState: "no ack", states: { onOffState: true } }]);
    check("a lock in error is not called Locked", !/>Locked</.test(silent) && /data-door-intent=""/.test(silent), (/fav-state[^>]*>([^<]*)/.exec(silent) || [])[1]);
    const garage = [{ type: "door", id: 9, openAction: 1, closeAction: 2, label: "Garage" }];
    const gone = render(garage, [{ id: 9, enabled: false, errorState: "", states: { doorState: "closed" } }]);
    check("a disabled door device is not called Shut", !/>Shut</.test(gone) && /data-door-intent=""/.test(gone), (/fav-state[^>]*>([^<]*)/.exec(gone) || [])[1]);
}
check("the hub's Not live row no longer says 'ago ago'", !/DashUI\.ago\(sigen\.lastChanged\)\) \+ " ago"/.test(hub));
check("the hub reads the Sigen device's time in the server's zone", /DashUI\.serverTime\(sigen\.lastChanged\)/.test(read("home-view.js")));

// ── nothing parses a server time in the browser's zone any more ──────────
console.log("\nno page reads a zone-less server time with Date.parse");
check("dashboards-controls.js", /root\.DashUI\.serverTime\(v\)/.test(read("dashboards-controls.js")));
for (const [file, bad] of [["heating.html", /Date\.parse\(String\(out\.lastSuccessfulComm/],
                           ["ecowitt.html", /Date\.parse\(String\(dev\.lastSuccessfulComm/],
                           ["index.html", /Date\.parse\((sigen|a|b)\.lastChanged/],
                           ["home-view.js", /Date\.parse\([a-z]+\.lastChanged/]]) {
    check(file, !bad.test(read(file)));
}
{
    const calc = read("energy-calc.js");
    const ctx = vm.createContext({ console, DashUI: UI });
    vm.runInContext(extractFn(calc, "localStamp"), ctx);
    checkEq("the car charger's last report is read in the server's zone",
            vm.runInContext('localStamp("2026-11-25 23:12:32")', ctx), Date.UTC(2026, 10, 25, 23, 12, 32));
}

done();
