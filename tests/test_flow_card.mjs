// Filename:    test_flow_card.mjs
// Description: What Dashboards changed in Power flow's picture for the new
//              look, run on the card's own class with nothing behind it. The
//              house, what is bought and what is sold have the names the other
//              pages use; under 50 W is idle, as on Home and on Energy; a
//              power is written as those pages write it; what the house's
//              window lists, and the car charger, can come after the first
//              picture without the card being built again; an old reading is
//              told with its time and runs no light; and letters too large
//              for the picture leave it, in one step and back.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_flow_card.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const CARD = read("sigenergy-flow-card.js");

const classes = {}, page = { letters: 16 }, sizes = new Map();
const ctx = vm.createContext({
    HTMLElement: class { toggleAttribute(k, on) { (this.attrs ||= {})[k] = !!on; } },
    customElements: { get: () => undefined, define: (name, c) => { classes[name] = c; } },
    document: { documentElement: { root: true } }, matchMedia: () => ({ matches: false }), Intl, Date, Math, Map, Set, Number, Object, String,
    getComputedStyle: el => ({ fontSize: (el.root ? page.letters : sizes.get(el) * page.letters / 16) + "px" }), window: {},
});
vm.runInContext(CARD.replace(/base64,[A-Za-z0-9+/=]*/g, "base64,") + "\nthis.t = { formatPower, FLOWS_KW, CHART_SERIES, STAT_SOURCES, STAT_SINKS, SCENE, READINGS };", ctx);
const { formatPower, CHART_SERIES, STAT_SOURCES, STAT_SINKS, SCENE, READINGS } = ctx.t, FlowCard = classes["sigenergy-flow-card"];

/** A card with a stand-in for each element it asks for, and a note of what was written on it. */
function bare(states = {}, config = {}) {
    const card = new FlowCard(), els = {}, said = {}, asked = [];
    card.config = { home_entities: [], entities: {}, ...config };
    card._backend = { entities: new Proxy({}, { get: (_, key) => [key] }) };
    card._hass = { states: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { state: String(v), attributes: {} }])) };
    card.root = { querySelectorAll: () => [], querySelector: () => ({ toggleAttribute() {} }) };
    card._id = id => els[id] ??= { id, dataset: {}, style: {}, toggleAttribute(k, on) { this[k] = !!on; }, classList: { on: new Set(), toggle(c, on) { on ? this.on.add(c) : this.on.delete(c); } }, setAttribute(k, v) { this[k] = v; }, closest() { return this; }, replaceChildren() { this.innerHTML = ""; } };
    card._text = card._parts = (id, words) => { said[id] = String(words); };
    for (const f of ["_loadHistory", "_loadForecast", "_loadStatistics"]) card[f] = () => { asked.push(f.slice(5)); };
    return { card, els, said, asked };
}

console.log("\nNames");
{
    checkEq("the lines of the day", CHART_SERIES.map(s => s.name).join(), "Solar,Battery,Bought,Sold,Car charger,DC charger,House");
    checkEq("the boxes of where it went", STAT_SOURCES.map(s => s.name).join() + " / " + STAT_SINKS.map(s => s.name).join(), "Solar,Battery,Car,Bought / Battery,Car (DC),House,Car,Sold");
    const said = CARD.replace(/base64,[A-Za-z0-9+/=]*/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
    checkEq("no word of his for them is left", ["<small>Home", ">Home<", "'Home'", "Discharging", "Importing", "Exporting", "name: 'Grid'"].filter(w => said.includes(w)).join(), "");
}

console.log("\nA power, as the other pages write it");
{
    const box = {};
    vm.runInContext(read("energy-calc.js"), vm.createContext({ window: box, Date, Math, Number, isFinite, isNaN }));
    const odd = [0, 5, 49, 50, 308, 999, 999.4, 1000, 1210, 2523, 9994, 9999, 10000, 10249, 12050, 99999].filter(w => formatPower(w / 1000) !== box.DashCalc.fmtKw(w));
    checkEq("the same words from nothing to 100 kW", odd.map(w => `${w}: ${formatPower(w / 1000)}, not ${box.DashCalc.fmtKw(w)}`).join("; "), "");
}

console.log("\nWhat is said of each reading");
{
    const told = (states) => { const b = bare({ pv_power: .3, home_power: .8, battery_soc: 85.04, battery_capacity: 35, ...states }); b.card._update(); return b; };
    const words = s => { const { said } = told(s); return [said.battStatus, said.gridStatus].join(); };
    checkEq("a battery that gives, and a grid that is bought from", words({ battery_power: -.5, grid_import_power: 2.5, grid_export_power: 0 }), "Giving,Buying");
    checkEq("a battery that charges, and a grid that is sold to", words({ battery_power: 5, grid_import_power: 0, grid_export_power: 4 }), "Charging,Selling");
    checkEq("under 50 W is idle", words({ battery_power: -.049, grid_import_power: 0, grid_export_power: .049 }), "Idle,Idle");
    checkEq("and 50 W is not", words({ battery_power: -.05, grid_import_power: .05, grid_export_power: 0 }), "Giving,Buying");
    checkEq("no reading, no word", words({}), ",");
    const { said, card } = told({ battery_power: -.459, grid_import_power: 0, grid_export_power: .016 });
    checkEq("the level is whole, as the pages say it", [said.soc, said.socLarge, said.battery, said.grid].join(), "85%,85%,459 W,16 W");
    checkEq("light runs where 50 W and more does, and nowhere else", Object.entries(card._flowStates).filter(([, s]) => s.active).map(([k]) => k).join(), "solarFlow,inverterFlow,homeFlow,homeBranch");
}

console.log("\nA house without a battery");
{
    const at = (states) => {
        const b = bare({ pv_power: .3, home_power: .8, grid_import_power: .5, daily_pv_energy: 2, daily_battery_charge_energy: 0, daily_battery_discharge_energy: 0, ...states }), leader = { toggleAttribute(k, on) { this[k] = on; } };
        b.card.root.querySelector = s => (s === ".lowerLeader" ? leader : null);
        b.card._update();
        return { ...b, gone: ["battery", "legend_battery_power", "socLevel"].map(id => b.els[id].hidden).concat(leader.hidden), rows: ["dayPv", "dayCharge", "dayDischarge"].map(id => b.els[id].hidden) };
    };
    const none = at({});
    checkEq("its reading, the line to it, its name under the chart and its card are left out", none.gone.join(), "true,true,true,true");
    checkEq("and what went into it and out of it today", none.rows.join(), "false,true,true");
    checkEq("the rest is told", [none.said.pv, none.said.home, none.said.grid, none.said.dayPv].join(), "300 W,800 W,500 W,2.0 kWh");
    for (const [name, states] of [["a level", { battery_soc: 0 }], ["a power", { battery_power: 0 }], ["a size", { battery_capacity: 10 }]])
        checkEq(`${name} alone is a battery, though the rest be silent`, at(states).gone.concat(at(states).rows).join(), "false,false,false,false,false,false,false");
}

console.log("\nWhat comes after the first picture");
{
    const { card, els, said, asked } = bare({ home_power: .8 });
    let window = 0;
    card._updateHome = () => { window++; };
    els.homeNode = { innerHTML: card._homeMarkup() };
    check("with nothing to list the house is no button", !/button/.test(els.homeNode.innerHTML) && /House/.test(els.homeNode.innerHTML));
    card.setLoads(["a", "b"]);
    check("the list makes it one", /id="homeButton"/.test(els.homeNode.innerHTML) && card.config.home_entities.join() === "a,b");
    checkEq("and its figure is on it at once", said.home, "800 W");
    els.homeNode.innerHTML = "as it was";
    card.setLoads(["a", "b"]);
    checkEq("the same list again changes nothing", [els.homeNode.innerHTML, window].join(), "as it was,1");
    card.setLoads(["a", "b", "c"]);
    checkEq("a longer one is only for the window: the button under a finger is left", [els.homeNode.innerHTML, window, card.config.home_entities.length].join(), "as it was,2,3");
    card.setLoads([]);
    check("no list any more, no button", !/button/.test(els.homeNode.innerHTML));

    for (const f of ["_update", "_updateSunTimes", "_updateScene", "_updateWeather"]) card[f] = () => {};
    card._hass = undefined;
    const reading = (...ids) => ({ config: { time_zone: "Europe/London" }, states: Object.fromEntries(ids.map(id => [id, { state: "1", attributes: {} }])) });
    card.hass = reading("pv_power");
    card.hass = reading("pv_power");
    checkEq("the first reading asks for the day once", asked.join(), "History,Forecast,Statistics");
    card.hass = reading("pv_power", "ac_charger_power");
    card.hass = reading("pv_power", "ac_charger_power");
    checkEq("a charger that comes later has the day read again for its line, once, and nothing else", asked.join(), "History,Forecast,Statistics,History");
}

console.log("\nThe day's lines");
{
    const { card, said } = bare({ pv_power: 1.5, battery_power: -.5 }, {}), order = [], ago = Date.now() - 4 * 60000;
    delete card._loadHistory;
    Object.assign(card, { _homeFromBalance: () => false, _has: id => id in card._hass.states, _ent: key => key, _todayHistory: async ids => ({ start: ago, data: ids }),
        _renderChart(data, specs, start) { order.push(data.join()); this._chartLive = { start, specs, series: specs.map(() => ({ points: [{ t: ago, v: 1 }] })) }; } });
    await card._loadHistory();
    const ends = card._chartLive.series.map(s => s.points).filter(p => p.length === 2).map(p => [p[1].v, Date.now() - p[1].t < 2000].join(" "));
    checkEq("the record ends minutes ago: each line that has a reading runs on to now as soon as it is drawn", [order.length, ends.join()].join(" / "), "1 / 1.5 true,0.5 true");       // a battery that gives stands above the line
    card._loadHistory = FlowCard.prototype._loadHistory; card._todayHistory = async () => { throw new Error("no answer"); };
    await card._loadHistory();
    checkEq("no record: it is said, and asked for again the next time", [said.chartStatus, card._loading].join(), "The day\u2019s record did not come,false");
}

console.log("\nAn old reading");
{
    const { card } = bare(), said = [{ dataset: { now: "Stored now", then: "Stored {at}" }, textContent: "Stored now" }, { dataset: { now: "now", then: "then" }, textContent: "now" }];
    card.root = { querySelectorAll: s => (s === "[data-now]" ? said : []) };
    card.setAsOf("at 9:12am");
    checkEq("its windows say the time where they said now", said.map(e => e.textContent).join() + " " + card.attrs.old, "Stored at 9:12am,then true");
    card.setAsOf("");
    checkEq("and now again when a reading comes", said.map(e => e.textContent).join() + " " + card.attrs.old, "Stored now,now false");
    const marked = [...CARD.matchAll(/data-now="([^"]*)" data-then="([^"]*)">([^<]*)</g)];
    checkEq("every place that says now is marked", marked.map(m => m[1]).join(), "Now,now,Stored now,Now,The house now");
    checkEq("each begins with its own word, and has no now in the other", marked.filter(m => m[1] !== m[3] || /now/i.test(m[2])).length, 0);
    check("no light runs along a line then", /:host\(\[old\]\) \.flow :is\(\.glow, \.comet\) \{ display: none; \}/.test(read("flow-look.js")));
}

console.log("\nBeside its cards");
{
    // The cards beside the picture are stretched to its height. As tall as it is, they would hold it open for ever.
    const { card, els } = bare(), says = { height: 0 };
    const make = (cards, scene, top = 0) => {
        const side = { style: {}, offsetTop: top };
        side.children = cards.map((height, i) => ({ hidden: height === null, get offsetTop() { return i * 300; }, get offsetHeight() { return side.style.alignSelf === "start" ? height : 900; } }));
        els.scene = { clientWidth: scene, offsetTop: 0, style: {}, classList: { toggle() {} } };
        els.plane = { style: { setProperty() {} }, classList: { toggle() {} } };
        card.root.querySelector = s => (s === ".sidebar" ? side : { style: {}, offsetTop: 0, offsetHeight: 0 });
        for (const f of ["_standApart", "_stackLifetime", "_alignChargers"]) card[f] = () => {};
        card._fitScene();
        says.left = side.style.alignSelf;
        return Math.round(Number.parseFloat(els.scene.style.height));
    };
    const alone = make([10, 10], 860, 500);
    checkEq("cards under it have no say in its height", [alone > 480, says.left].join(), "true,");
    checkEq("nor have shorter ones beside it, however far they are stretched", make([200, 150], 860), alone);
    checkEq("taller ones make it as tall as they are by themselves", make([200, 420], 860), 720);
    checkEq("and one that is not shown is not counted", [make([720, null], 860), says.left].join(), "720,");
}

console.log("\nLetters too large for the picture");
{
    const { card, els } = bare();
    // The picture as it is built: each reading in its place, among what else stands there.
    class Node {
        constructor(name, ...kids) { this.name = name; this.kids = []; this.append(...kids); }
        get parentNode() { return this.up; }
        get nextElementSibling() { return this.up?.kids[this.up.kids.indexOf(this) + 1] ?? null; }
        append(...kids) { for (const k of kids) this.insertBefore(k, null); }
        insertBefore(kid, before) {
            if (before && !this.kids.includes(before)) throw new Error(before.name + " is not in " + this.name);
            if (kid.up) kid.up.kids.splice(kid.up.kids.indexOf(kid), 1);
            this.kids.splice(before ? this.kids.indexOf(before) : this.kids.length, 0, kid);
            kid.up = this;
        }
        says() { return this.name + (this.kids.length ? "(" + this.kids.map(k => k.says()).join(" ") + ")" : ""); }
    }
    const node = Object.fromEntries(["weather", "pv", "home", "battery", "grid", "ac", "dc"].map(n => [n, new Node(n)]));
    const plane = new Node("plane", new Node("photo"), node.weather, node.pv, node.home, new Node("lower", node.battery, node.grid), new Node("chargers", node.ac, node.dc));
    els.apart = Object.assign(new Node("apart"), { hidden: true });
    const figure = { nextElementSibling: {} };
    els.battery = figure;
    sizes.set(figure, 17); sizes.set(figure.nextElementSibling, 13);
    card._stand = Object.values(node).map(n => ({ node: n, parent: n.parentNode, before: n.nextElementSibling }));
    const before = plane.says();
    const room = (scene, [left, right] = SCENE.keepNarrow) => { const k = scene / (right - left), [a, b] = READINGS.lower.columns; return { battery: (b - a) * k, grid: (right - b) * k }; };
    const at = (letters, scene, keep) => { page.letters = letters; card._standApart(room(scene, keep)); return els.apart.hidden ? "on it" : "under it"; };
    checkEq("a phone's usual letters stay on the picture, at every usual width", [430, 398, 358, 343, 328].map(w => at(16, w)).join(), "on it,on it,on it,on it,on it");
    checkEq("nothing was moved for it", plane.says(), before);
    checkEq("twice the size they leave it", at(32, 358), "under it");
    checkEq("in the order they are read, the weather last", els.apart.says(), "apart(pv home battery grid ac dc weather)");
    checkEq("and the wires and the shade they had go with them", [...els.scene.classList.on].join(), "bare");
    const moved = els.apart.kids[0];
    checkEq("asked again they are left where they are", at(32, 358) + (els.apart.kids[0] === moved), "under ittrue");
    checkEq("the usual size again puts each back in its own place", at(16, 358) + " " + plane.says() + [...els.scene.classList.on].join(), "on it " + before);
    checkEq("the smallest screens have no room for them either", at(16, 288), "under it");
    checkEq("a Mac has room at twice the size", at(32, 1160, SCENE.keep), "on it");
    page.letters = 16;

    const drawn = {};
    const svg = { clientWidth: 600, style: {}, setAttribute(k, v) { drawn[k] = v; }, replaceChildren() {}, append() {} };
    ctx.document.createElementNS = () => ({ setAttribute() {}, append() {} });
    const plot = letters => { page.letters = letters; card._plot(svg, [{ points: [{ t: 0, v: 1 }, { t: 1, v: 2 }] }], Date.UTC(2026, 11, 22), true); return drawn.viewBox + " " + svg.style.height; };
    checkEq("the day's chart is drawn at its own width", plot(16), "0 0 600 170 170px");
    checkEq("and twice as large for twice the letters: half the units in the same width", plot(32), "0 0 300 170 340px");
    page.letters = 16;
}

done("flow card");
