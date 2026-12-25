// Filename:    test_runs_above.mjs
// Description: "Counts as running above N watts" (3.113.0), on the pages:
//              DashTile.runs and everyone who asks it (Home's rooms, a room,
//              What's on, a favourite, a TV on standby), and the card in
//              Settings. What the server keeps of it is in test_runs_above.py.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_runs_above.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq as eq, done } from "./lib/check.mjs";
import { open, words, settle } from "./lib/syspage.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8"), NOW = Date.UTC(2026, 11, 22, 18, 0, 0);
function world(runsAbove) {
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London", mustStayOn: [70], runsAbove }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${NOW};`, ctx);
    for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "energy-calc.js", "nightcheck-view.js",
                     "floorplan-view.js", "plan-view.js", "weather-view.js", "home-view.js", "whatson-view.js"]) vm.runInContext(read(f), ctx, { filename: f });
    return ctx;
}
const plug = (id, name, w, more = {}) => ({ id, name, class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true,
    states: { powerWatts: w }, lastChanged: "2026-12-22 17:00:00", ...more });
const PLAIN = world(undefined), SET = world({ 1: 20, 2: 5, 42: 60, 70: 100, 71: 100 });
const boiler = w => plug(1, "Boiler Plug", w), charger = w => plug(2, "Charger Plug", w);

console.log("the one rule");
eq("its own figure, reached or passed", [6, 19.9, 20, 54].map(w => SET.DashTile.runs(boiler(w), 1)), [false, false, true, true]);
eq("without one the page's own", [0.4, 1, 6].map(w => PLAIN.DashTile.runs(boiler(w), 1)), [false, true, true]);
eq("lower than the usual works too", [SET.DashTile.runs(charger(6), 10), PLAIN.DashTile.runs(charger(6), 10)], [true, false]);
eq("one that feeds power in is at work", PLAIN.DashTile.runs(plug(3, "Panel", -40), 10), true);
eq("one that does not measure is not said to run", SET.DashTile.runs({ ...boiler(0), states: {} }, 1), false);
eq("a setting of another shape is none", [{ 1: "lots" }, null, [20]].map(r => world(r).DashTile.runsAbove(boiler(6))), [0, 0, 0]);

console.log("a row, in a room and on What's on");
const say = (W, d) => W.DashTile.row(d).match(/d-state[^>]*>([^<]*)</)[1];
eq("at rest it says so, with its watts", [say(SET, boiler(6)), say(SET, boiler(0)), say(SET, boiler(54))], ["On, not running, 6 W", "On, not running", "On, using 54 W"]);
eq("one with no figure of its own reads as it did", [say(PLAIN, boiler(6)), say(PLAIN, boiler(0))], ["On, using 6 W", "On, using nothing"]);
eq("off is off", say(SET, { ...boiler(6), onState: false }), "Off");
eq("a TV's own figure is where its standby ends", [say(SET, plug(42, "Samsung TV", 45)), say(PLAIN, plug(42, "Samsung TV", 45)), say(PLAIN, plug(42, "Samsung TV", 12))],
    ["On standby, using 45 W", "On, using 45 W", "On standby, using 12 W"]);

console.log("What's on");
{
    const V = SET.WhatsOnView, group = list => list.map(d => V.groupOf(V.read([d], null, NOW)[0]));
    eq("the boiler at rest leaves what is using power", group([boiler(6), boiler(54), charger(6), plug(3, "Kettle Plug", 6)]), ["idle", "using", "using", "using"]);
    eq("what must stay on and what does not answer come first", group([plug(70, "Freezer Plug", 60), { ...boiler(6), states: { powerWatts: 6, deviceOnline: false } }]), ["always", "silent"]);
    const g = V.place(V.read([boiler(6), plug(3, "Kettle Plug", 1800), plug(4, "Iron Plug", 0)], null, NOW));
    eq("its part says what it draws", V.idleWords(g.idle), { title: "On, not running", words: "One thing is on and not running, using 6 W. One plug is switched on and drawing nothing." });
    eq("two of them, between them", V.idleWords(V.read([boiler(6), plug(71, "Pump Plug", 9)], null, NOW)).words, "Two things are on and not running, using 15 W between them.");
    eq("and the total says that it counts it", V.alsoCounts(g), "The total also counts what is on but not running.");
    eq("nothing more is counted when it is at nought", V.alsoCounts(V.place(V.read([boiler(0)], null, NOW))), "");
    SET.INDIGO_CONFIG.poweredBy = { 60: 1 };
    const pair = V.read([boiler(6), { ...plug(60, "Air Cleaner", 0), states: {} }], null, NOW);
    eq("a thing joined with its plug goes by the plug's figure", [pair.length, V.groupOf(pair[0])], [1, "idle"]);
    delete SET.INDIGO_CONFIG.poweredBy;
}

console.log("Home");
{
    const text = (W, d) => W.HomeView.rooms([d], { rooms: { Den: { plugs: [d.id] } } }, { nowMs: NOW }).flatMap(r => r.states.map(s => s.text)).join("|");
    eq("a room's card: at work from its own figure", [text(SET, boiler(15)), text(PLAIN, boiler(15)), text(SET, boiler(54)), text(SET, charger(6)), text(PLAIN, charger(6))],
        ["Quiet", "Boiler on", "Boiler on", "Charger on", "Quiet"]);
    const src = read("index.html"), fn = src.slice(src.indexOf("function favIdle(d)"), src.indexOf("function renderFavouritesCard"));
    const idle = (W, d) => { vm.runInContext("var _favOffAt = {};" + fn, W); W.d = d; return vm.runInContext("favIdle(d)", W); };
    eq("a favourite at rest reads On, idle", [idle(SET, boiler(6)), idle(SET, boiler(54)), idle(PLAIN, boiler(6)), idle(PLAIN, boiler(0.4))], [true, false, false, true]);
}

console.log("its part in Settings");
{
    const METERS = [{ id: 1, name: "Boiler Plug" }, { id: 2, name: "Charger <Plug>" }];
    const page = set => open("settings.html", { config: { baseURL: "http://192.0.2.10:8176" }, answers: {
        getDashboardsConfig: { ok: true, source: "store", rev: "17.5", config: set === undefined ? {} : { runsAbove: set }, thermostats: [], folders: [], actionGroups: [],
            devices: [], meterDevices: METERS, stayOnDevices: [] }, saveDashboardsConfig: { ok: true, refreshed: true } } });
    const save = async p => { await p.el("save-btn").click(); await settle(); const m = p.sent.filter(x => x[0] === "saveDashboardsConfig").pop(); return m && m[1].config; };
    const rows = p => p.all("#runs-list .runs-row");
    const p = await page({ 1: 20 });
    eq("the figure that is set is drawn", [rows(p).length, rows(p)[0].querySelector(".runs-watts").getAttribute("value")], [1, "20"]);
    check("in the words of the pages", /Counts as running above/.test(words(rows(p)[0])));
    const fill = (r, id, w) => { r.querySelector(".runs-id").value = id; r.querySelector(".runs-watts").value = w; };
    fill(rows(p)[0], "1", "20");
    await p.el("runs-add").click();
    fill(rows(p)[1], "", "");
    eq("a blank row is left out", (await save(p)).runsAbove, { 1: 20 });
    await p.el("runs-add").click();                       // a save reads the page anew
    fill(rows(p)[1], "2", "5");
    eq("a second is kept beside it", (await save(p)).runsAbove, { 1: 20, 2: 5 });
    await p.el("runs-add").click();
    const saves = () => p.sent.filter(x => x[0] === "saveDashboardsConfig").length, before = saves();
    for (const [id, w, why] of [["2", "0", "nought"], ["2", "2.5", "half a watt"], ["2", "3001", "more than a socket gives"], ["2", "", "no figure"], ["", "9", "no thing"], ["1", "30", "two figures"]]) {
        fill(rows(p)[1], id, w);
        await save(p);
        check(`${why}: refused, and nothing is sent`, saves() === before && /What counts as running|whole watts from 1 to 3000/.test(words(p.el("save-no"))) && !p.el("save-no").hidden, words(p.el("save-no")));
    }
    await rows(p)[1].querySelector(".s-gone").click();
    await rows(p)[0].querySelector(".s-gone").click();
    eq("taking them away sends none, which removes the setting", (await save(p)).runsAbove, {});
    check("the part has a name to be linked to", words(p.el("runs-above")).startsWith("What counts as running"));
}
done();
