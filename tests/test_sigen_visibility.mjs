// Filename:    test_sigen_visibility.mjs
// Description: The browser half of "the Sigenergy pages hide themselves when
//              the plugin is absent" (v3.13.0). The auth shim's flag default
//              and its DashFeatures notice, the menu dropping exactly the
//              three tiles, the hub hiding its Energy/Solar cards and the
//              banner while SAYING why, the hub never polling the proxy, and
//              each of the four pages guarding its boot. An old config.js without the key reads as present.
// Author:      CliveS & Claude Fable 5.1
// Date:        10-09-2026
// Version:     1.0
//
// Run: node tests/test_sigen_visibility.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { inverter, openWeather, station } from "./lib/weather-air.mjs";
import { check, done } from "./lib/check.mjs";
import { houseContext } from "./lib/home.mjs";

const HERE  = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read  = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const auth  = read("dashboards-auth.js");
const menu  = read("menu.html");
const hub   = read("index.html");
const energy = read("energy.html"), money = read("money.html"), bill = read("bill.html");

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
function extractLiteral(s, head) {
    const start = s.indexOf(head);
    if (start < 0) throw new Error("not found: " + head);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(s.indexOf("{", start), j + 1); }
    }
    throw new Error("unterminated: " + head);
}

/* A tiny document: elements by id, a <main>, readyState, one listener bag. */
function fakeDocument(ids, readyState = "complete") {
    const els = {};
    for (const id of ids) els[id] = { id, style: {}, hidden: false, textContent: "", innerHTML: "" };
    const main = { innerHTML: "" };
    const listeners = {};
    return {
        els, main, listeners, readyState,
        getElementById: id => els[id] || null,
        querySelector: sel => (sel === "main" ? main : null),
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        body: main,
    };
}

console.log("\ndashboards-auth.js — the flag and the notice");
check("sigenAvailable defaults to TRUE when config.js lacks the key",
      /window\.INDIGO_CONFIG\.sigenAvailable = \(cfg\.sigenAvailable !== false\);/.test(auth),
      "an upgrade must never hide pages that were there yesterday");
check("DashFeatures is published before the reflector early-return",
      auth.indexOf("window.DashFeatures = {") > 0 &&
      auth.indexOf("window.DashFeatures = {") < auth.indexOf("cfg.reflectorBlock === true"));
{
    const src = extractFn(auth, "_dashSigenOn") + "\n" + extractFn(auth, "_dashSigenAbsent") +
                "\nglobalThis.__on = _dashSigenOn; globalThis.__absent = _dashSigenAbsent;";
    const run = cfg => {
        const document = fakeDocument([]);
        document.documentElement = { style: {} };
        const went = [];
        const ctx = { window: { INDIGO_CONFIG: cfg }, document, console,
                      location: { replace: u => went.push(u) } };
        vm.runInNewContext(src, ctx);
        return { r: ctx.__absent("Energy"), document, went, on: ctx.__on() };
    };
    let t = run({ sigenAvailable: false });
    check("absent: returns true and goes back to the hub", t.r === true && t.went.join() === "index.html");
    check("absent: the page is hidden while it goes", t.document.documentElement.style.visibility === "hidden");
    check("absent: no notice is drawn", t.document.main.innerHTML === "");
    check("absent: sigen() reads false", t.on === false);
    check("no text about the missing plugin is left in the shim",
          !/needs the SigenEnergyManager plugin/.test(auth) && !/It is not installed on/.test(auth));
    t = run({ sigenAvailable: true });
    check("present: returns false and touches nothing",
          t.r === false && t.went.length === 0 && t.document.documentElement.style.visibility === undefined);
    t = run({});
    check("no key at all: treated as present", t.r === false && t.on === true && t.went.length === 0);
}

console.log("\nthe list of pages — exactly the right ones go");
{
    // 3.109.0: Every page, the bar, the list and the favourites all read the one
    // list in dashboards-nav.js, so what an install has not got is decided once.
    const DashNav = (await import("node:module")).createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
    const files = cfg => DashNav.pages(cfg).map(p => p.href);
    const all = files({ sigenAvailable: true, levoitAvailable: true, recordings: true, trips: true });
    const hidden = cfg => all.filter(h => !files(cfg).includes(h)).sort();
    check("absent: energy, flow, battery plan, money and the bill are dropped",
          JSON.stringify(hidden({ sigenAvailable: false, recordings: true, trips: true })) === JSON.stringify(["battery.html", "bill.html", "energy-history.html", "energy.html", "flow.html", "money.html", "plan.html", "sessions.html", "solar.html"]));
    check("present: nothing dropped", hidden({ sigenAvailable: true, recordings: true, trips: true }).length === 0);
    // 3.93.0: Recordings is the other way about: shown only when config.js says
    // a Synology login is set, so a missing key (an older plugin) hides it.
    check("no key: nothing dropped but Recordings and Trips", JSON.stringify(hidden({})) === '["recordings.html","trips.html"]');
    check("Recordings shows only when set up",
          hidden({ recordings: true, trips: true }).length === 0 && JSON.stringify(hidden({ recordings: false, trips: true })) === '["recordings.html"]');
    // 3.112.0: the car charger's own page in the same way, only with a charger.
    check("Car charger shows only with a charger", !all.includes("charger.html") && files({ charger: true }).includes("charger.html"));
    // 3.111.0: Trips in the same way, when there is a folder with a map in it.
    check("Trips shows only when there are maps", JSON.stringify(hidden({ recordings: true, trips: false })) === '["trips.html"]'
          && JSON.stringify(hidden({ recordings: true })) === '["trips.html"]');
    check("Air needs the Levoit Purifier plugin",
          JSON.stringify(hidden({ levoitAvailable: false, recordings: true, trips: true })) === '["levoit.html"]');
    check("Weather needs a station or a forecast, and an older plugin that does not say keeps it",
          JSON.stringify(hidden({ weather: false, recordings: true, trips: true })) === '["ecowitt.html"]');
    check("carbon and laundry are not pages in the list (v3.34.0: a card on Energy)",
          !all.includes("carbon.html") && !all.includes("laundry.html"));
    const names = cfg => DashNav.sections(cfg).map(s => s.name);
    check("a section with no page left goes: no Money without the inverter",
          names({}).includes("Money") && !names({ sigenAvailable: false }).includes("Money"));
    check("Energy stays without it, for Plugs",
          JSON.stringify(DashNav.sections({ sigenAvailable: false }).find(s => s.key === "energy").pages.map(p => p.name)) === '["Plugs"]');
    // Mains is part of Plugs since 3.113.0, and its purpose promises nothing of an inverter in either house.
    const plugs = cfg => DashNav.pages(cfg).find(p => p.href === "plugs.html").purpose;
    check("plugs: the same words with an inverter and without", plugs({ sigenAvailable: false }) === "What each plug uses and costs, and how far to trust its meter" && plugs({ sigenAvailable: true }) === plugs({ sigenAvailable: false }));
    check("Every page is built from that list", /DashNav\.sections\(\)/.test(menu));
}

console.log("\nindex.html — Home leaves out its energy cards, quietly");
{
    const PARTS = ["card-battery", "card-money", "s-power", "s-plan", "house-banner"];
    const house = available => {
        const h = houseContext(Date.now(), { sigenAvailable: available });
        h.ctx.__D = [{ id: 900, lastChanged: "", states: { pvPowerWatts: "100", homePowerWatts: "400", batterySoc: "50" } }];
        h.ctx.__SIGEN_DATA = { power_cut: { ongoing: true }, economics: { today: { solar_benefit_gbp: 1 } }, battery: { soc_pct: 50 } };
        h.ctx.__SIGEN_AT = Date.now();
        for (const id of PARTS) h.el(id).hidden = false;
        return h;
    };
    const draw = "renderBatteryCard(__D, Date.now()); renderMoneyCard(Date.now()); renderPower(__D, Date.now()); renderBanner(Date.now());";
    let h = house(false);
    check("absent: returns true", h.run("applySigenAvailability()") === true);
    check("absent: every energy part is hidden", PARTS.every(id => h.el(id).hidden));
    // A leftover inverter device must not bring them back on the next poll.
    h.run(draw);
    check("absent: and stays hidden when the page redraws", PARTS.every(id => h.el(id).hidden));
    h = house(true);
    check("present: nothing is hidden by it", h.run("applySigenAvailability()") === false && PARTS.every(id => !h.el(id).hidden));
    h.run(draw);
    check("present: the cards are drawn", /Battery/.test(h.el("card-battery").innerHTML) && /Power now/.test(h.el("s-power").innerHTML));
    check("no note about the missing plugin is left on Home",
          !/hub-feature-note/.test(hub) && !/which is not installed/.test(hub));
    const boot = extractFn(hub, "bootCommandCentre");
    check("boot applies the availability before polling",
          boot.indexOf("applySigenAvailability()") > 0 && boot.indexOf("applySigenAvailability()") < boot.indexOf("_refreshSigen();"));
    check("boot never starts the Sigen poll when absent",
          /if \(!_sigenOff\) \{\s*_refreshSigen\(\);\s*setInterval\(_refreshSigen, 30 \* 1000\);/.test(boot));
    const rs = hub.slice(hub.indexOf("async function _refreshSigen()"));
    check("_refreshSigen itself returns before asking the proxy",
          rs.indexOf("sigenAvailable === false) return;") > 0 && rs.indexOf("sigenAvailable === false) return;") < rs.indexOf('_sigenFeed.live('));
}

console.log("\nelsewhere the leftover inverter device is not believed either (3.48.3)");
{
    const list = station().concat(inverter(3500));
    const row = async sigenAvailable => { const p = await openWeather({ config: { sigenAvailable } }); await p.show(list); return /Solar panels now/.test(p.card("Sun")); };
    check("Weather: no row of the panels from a leftover inverter device without the plugin", !(await row(false)) && await row(true));
}

// Plugs (with Mains in it) and a meter's own page without the inverter: test_plugs_view.mjs, "where it goes now",
// and test_meter_page.mjs, "how far to trust it", which run them (3.113.0).

console.log("\ntimeline.html — the Battery & solar lane goes without the plugin (3.48.6)");
{
    const tl = read("timeline.html");
    const ctx = { Object };
    vm.runInNewContext(extractFn(tl, "dayForThisHouse") + "\nglobalThis.__d = dayForThisHouse;", ctx);
    const day = { lanes: [{ key: "lights" }], energy: { points: [{ m: 0, soc: 50, pv: 100 }] } };
    ctx.window = { INDIGO_CONFIG: { sigenAvailable: false } };
    let out = ctx.__d(day);
    check("absent: energy is dropped, the lanes are kept", out.energy === null && out.lanes.length === 1);
    check("absent: the fetched payload itself is not changed", day.energy !== null);
    ctx.window = { INDIGO_CONFIG: { sigenAvailable: true } };
    check("present: the day is untouched", ctx.__d(day) === day);
    ctx.window = { INDIGO_CONFIG: {} };
    check("no key: treated as present", ctx.__d(day).energy === day.energy);
    check("load() passes every fetched day through it", /DAY = dayForThisHouse\(day\);/.test(tl) && !/DAY = day;/.test(tl));
}

console.log("\nthe four pages guard their boot");
{
    check("energy: it starts only behind the key and the guard",
          (energy.match(/\bstart\(\)/g) || []).length === 2 && /if \(!IndigoAPI\.isConfigured\(\)\) location\.href = "index\.html";\s*else if \(!\(window\.DashFeatures && DashFeatures\.sigenAbsent\("Energy"\)\)\) start\(\);/.test(energy));
    for (const [page, src, name] of [["money", money, "Money"], ["bill", bill, "The whole bill"]])
        check(`${page}: it starts only behind the key and the guard`, (src.match(/\bstart\(\)/g) || []).length === 2
              && src.includes(`if (!(window.INDIGO_CONFIG || {}).apiKey) location.href = "index.html";\n    else if (!(window.DashFeatures && DashFeatures.sigenAbsent("${name}"))) start();`));
    check("each page loads the auth shim (where DashFeatures lives)",
          [energy, money, bill].every(p => /<script src="dashboards-auth\.js">/.test(p)));
}

done();
