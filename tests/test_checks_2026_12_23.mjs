// Filename:    tests/test_checks_2026_12_23.mjs
// Description: What the second reading of the rooms, Heating, What's on and
//              Night check found (23-12-2026), each held here so that it stays
//              mended: a sensor that has fallen silent, the fire told of twice,
//              a switch that opens a door, two cards of one name, a colour that
//              is on its way, plus and minus past their end, a thermostat that
//              cools, a wall thermostat called a radiator, a fan with speeds,
//              a room's card that hid a silent window, and a forecast asked
//              for where none is kept. And what the third reading found: two
//              plugs of one name, a colour of one's own, a figure set by hand
//              on the page before, and a page whose own lines were cut short.
//              Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1
//
// Run: node tests/test_checks_2026_12_23.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { DAY, HOUR, MIN, NOW, colourLamp, lamp, openControls, radiator, relay, sensor, stamp, week } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { openPage, read } from "./lib/page.mjs";
import { air, openHeating } from "./lib/heating.mjs";

const heard = ms => new Date(NOW - ms).toISOString();
const list = html => `<ul>${html}</ul>`;
const says = (id, name, on, ms, states = {}, more = {}) =>
    sensor(id, name, on, { lastSeen: heard(ms), battery: 90, ...states }, { deviceTypeId: "z2mOccupancySensor", lastChanged: stamp(NOW - ms), ...more });
const contact = (id, name, open, ms = MIN, more = {}) => says(id, name, open, ms, {}, { deviceTypeId: "z2mContactSensor", ...more });
// The shared rules by themselves, as a page has them.
function rules(files, config = {}) {
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London", ...config }, console, setTimeout, clearTimeout };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(`Date.now = () => ${NOW};`, ctx);
    ["dashboards-ui", "dashboards-action", "dashboards-controls", "nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view", ...files]
        .forEach(f => vm.runInContext(read(f + ".js"), ctx, { filename: f }));
    return ctx;
}

console.log("\na sensor that has fallen silent (figures 3)");
{
    const p = await openRoom({ motion: [1, 2, 3], sensors: [] }, [
        says(1, "Hall Leak Sensor", false, 5 * HOUR), says(2, "Hall Presence Sensor", false, 6 * HOUR, { temperature: 19.4, humidity: 51, tempAndHumiditySampling: true }),
        says(3, "Hall Doorway Motion Sensor", false, 2 * MIN)]);
    const row = id => p.one(`[data-dsh-act-key="device:${id}"]`).words;
    check("it says when it was last heard from", /Heard 5 hours ago/.test(row(1)) && /Heard 6 hours ago/.test(row(2)), row(1) + " | " + row(2));
    check("and its old temperature is not told as today's", !/19\.4/.test(row(2)), row(2));
    check("one that was heard two minutes ago says no such thing", !/Heard/.test(row(3)), row(3));
}

console.log("\na lamp that cannot be read (figures 8)");
{
    const p = (await openControls({ devices: [lamp(1, "Desk Lamp", 40, { onState: null, states: { curEnergyLevel: 11 } })], draw: (T, by) => list(T.lamp(by[1])) })).draw();
    check("it says that there is no reading, not what its plug uses", /No reading/.test(p.says(1)) && !/Using/.test(p.says(1)), p.says(1));
    checkIs("nor 0% beside its slider", p.in(1, "output").words, "\u2013");
}

console.log("\nWhat's on: the fire, and a switch that opens a door (eyes 1 and 4, figures 4)");
{
    const ctx = rules(["whatson-view"]), V = ctx.WhatsOnView, ROOMS = { rooms: { Lounge: { fire: [1], plugs: [2] }, Porch: { plugs: [3, 4, 5] } } };
    const things = V.read([
        relay(1, "Lounge Fire On/Off", false, { measuredState: "on", measuredWatts: 1450 }), relay(2, "Lounge Fire Plug", true, { curEnergyLevel: 1450 }),
        relay(3, "Front Door Opener", false), relay(4, "Garage Opener", false), relay(5, "Tin Opener Plug", true, { curEnergyLevel: 30 })], ROOMS, NOW);
    checkEq("the fire and its plug are two names", things.filter(t => t.id < 3).map(t => t.short), ["Lounge Fire", "Lounge Fire Plug"]);
    checkEq("a switch that opens a door is not among the plugs, and a tin opener is", things.filter(t => t.id > 2).map(t => t.name), ["Tin Opener Plug"]);
    checkIs("the fire's watts are counted once", V.sum(things.filter(t => t.on)), 1480);
    const p = (await openControls({ devices: [relay(1, "Lounge Fire On/Off", true, { measuredState: "on", measuredWatts: 1450, feedbackStatus: "On, using 1450 W (measured)" })],
        draw: (T, by) => list(T.row(by[1], { noWatts: true })) })).draw();
    check("and said beside its plug alone", !/1[.,]?4/.test(p.says(1)), p.says(1));
}

console.log("\none name for one light, on every page (eyes 5)");
{
    const V = rules(["doors-view"]).DoorsView;
    const on = V.lightsOn([relay(1, "Shelf Lights Plug", true), relay(2, "Desk Lamp Plug", true), relay(3, "Desk Lamp", true)], { rooms: { Study: { lights: [1, 2, 3] } } }, ["Study"], NOW);
    checkEq("without the word Plug, but where another thing has that name", on.map(x => x.name), ["Shelf Lights", "Desk Lamp Plug", "Desk Lamp"]);
}

console.log("\ntwo heating cards of one name (houses 2)");
{
    const V = rules(["heating-view"]).HeatingView, zones = l => V.zones(l, { rooms: { Hall: { radiators: l.map(d => d.id) } } }).map(z => z.name);
    checkEq("each has its whole name", zones([radiator(1, "Hall Radiator", 18, 19), radiator(2, "Hall Thermostat", 18, 19)]).sort(), ["Hall Radiator", "Hall Thermostat"]);
    checkEq("one by itself has the short one", zones([radiator(1, "Hall Radiator", 18, 19)]), ["Hall"]);
}

console.log("\nthe way to the timetable (lost 3)");
{
    const way = async (ids, config) => (await openRoom({ radiators: ids }, ids.map(i => radiator(i, "Hall Radiator " + i, 18, 19)), { config })).one("#g-heating .d-more");
    const told = a => [a.words, a.getAttribute("href")];
    checkEq("a room with one radiator: to that radiator's page", told(await way([7], { heatingControls: true })), ["Timetable", "heating.html?zone=7"]);
    checkEq("with two: to the list of them", told(await way([7, 8], { heatingControls: true })), ["Timetable", "heating.html"]);
    checkEq("a house with no timetable: to all the radiators", told(await way([7], { heatingControls: false })), ["All radiators", "heating.html"]);
}

console.log("\na colour on its way (press 6)");
{
    // A lamp that is at once as bright as it was asked to be, and takes two seconds to change its colour.
    const slow = { applyColour: (id, c) => { const d = p.by[id]; d.onState = true; d.brightness = 100;
        if (c.preset === "warm") p.clock.setTimeout(() => { d.whiteTemperature = 2700; d.states.colorMode = "color_temp"; }, 2000); return { success: true }; } };
    const orange = () => colourLamp(6, "Corner Lamp", 100, { whiteTemperature: 0, redLevel: 100, greenLevel: 35, blueLevel: 8, states: { colorMode: "xy" } });
    let p = await openControls({ devices: [orange()], draw: (T, by) => list(T.lamp(by[6])), house: slow });
    p.draw();
    const pick = i => p.in(6, `[data-pick="${i}"]`), red = i => pick(i).classList.contains("d-waiting"), blue = i => pick(i).getAttribute("aria-pressed") === "true";
    const old = p.list();
    await p.press(pick(0));
    await p.pass(1000);
    p.draw(old);
    check("as bright as it was asked to be and still the old colour: red", red(0) && !blue(0), pick(0).outerHTML);
    await p.pass(2000);
    p.draw(old);                                    // a list from before the change
    check("the colour is there: blue, and the one before it is not", !red(0) && blue(0) && !blue(1) && p.wrong(6) === "", p.wrong(6));
    p.by[6] = Object.assign(p.by[6], orange());
    p.house.applyColour = () => ({ success: true });   // it takes the brightness it has already, and says no other colour
    await p.press(pick(0));
    await p.pass(5000);
    p.draw();
    checkEq("one that has not shown it may round it or may have ignored it: no failure, and no blue button either", [p.wrong(6), p.says(6), red(0), blue(0)], ["", "Sent", false, false]);
}

console.log("\nplus and minus past their end (press 8)");
{
    const at = async (set, dir) => {
        const p = await openControls({ devices: [radiator(1, "Study Radiator", 20, set, { timetableData: undefined })], draw: (T, by) => T.radiator(by[1]) });
        p.draw();
        await p.press(p.row(1).querySelectorAll(".d-ctl button")[dir < 0 ? 0 : 1]);
        await p.pass(2000);
        return p.sent().join();
    };
    checkIs("set to 30 elsewhere, plus sends nothing", await at(30, 1), "");
    checkIs("and minus sends the next one down", await at(30, -1), "setHeatSetpoint 1 28");
    checkIs("set to 5 elsewhere, minus sends nothing", await at(5, -1), "");
    checkIs("at an ordinary figure each is one degree", [await at(20, 1), await at(20, -1)].join(), "setHeatSetpoint 1 21,setHeatSetpoint 1 19");
}

console.log("\na thermostat that cools (houses 5)");
{
    const stat = (more, states) => radiator(1, "Hall Thermostat", 79, 70, { trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined, setpointCool: 76, ...states }, more);
    const card = async d => { const p = await openControls({ devices: [d], draw: (T, by) => T.radiator(by[1]) }); p.draw(); return p; };
    let p = await card(stat({ hvacMode: "Cool" }, { hvacCoolerIsOn: true }));
    check("its cooling figure, and that it is cooling", /Cooling/.test(p.row(1).words) && /76° Cool to/.test(p.row(1).words) && !/70/.test(p.row(1).words), p.row(1).words);
    check("no plus and minus, which would send the heating figure", !p.row(1).querySelector(".d-step"));
    check("and it is not marked as heating", !p.row(1).classList.contains("d-heat"));
    p = await card(stat({ hvacMode: "indigo.kHvacMode.Cool" }, { hvacCoolerIsOn: false }));
    check("not running now", /Not cooling/.test(p.row(1).words), p.row(1).words);
    p = await card(stat({ hvacMode: "HeatCool" }, { hvacCoolerIsOn: false }));
    check("one that does both is shown by its heating, with its plus and minus", /70° Set to/.test(p.row(1).words) && !!p.row(1).querySelector(".d-step"), p.row(1).words);
}

console.log("\na wall thermostat is no radiator (houses 4)");
{
    const ctx = rules([]), wall = { trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined };
    const air = (name, states) => ctx.FloorPlanView.airSources({ radiators: [1] }, { 1: radiator(1, name, 19, 20, states) }, { now: NOW }).rt;
    checkIs("a room's figure comes from the thermostat", ctx.FloorPlanView.roomTempSource(air("Hall", wall)), "from the thermostat");
    checkIs("or from the valve, which reads low", ctx.FloorPlanView.roomTempSource(air("Hall", {})), "from the radiator valve, which often reads a degree or so low");
    // Home's own sentence for such a house: test_home_view.mjs.
}

console.log("\na contact named for one way it can stand (houses 9)");
{
    const p = await openRoom({ windows: [1] }, [contact(1, "Hall Porch Door Closed", false)]);
    check("it is the door", !/door closed is/i.test(p.text("#ans-title") + p.text("#ans-line")) && /Porch Door\b(?! Closed)/.test(p.one('[data-dsh-act-key="device:1"]').words), p.text("#ans-line") + " | " + p.one('[data-dsh-act-key="device:1"]').words);
}

console.log("\na fan with speeds is one of the room's switches (houses 7)");
{
    const p = await openRoom({ lights: [], switches: [1] }, [{ ...relay(1, "Hall Ceiling Fan", true), class: "indigo.SpeedControlDevice", speedLevel: 60 }]);
    const row = p.one('[data-dsh-act-key="device:1"]');
    check("drawn with a switch", !!row.querySelector(".d-sw") && /Ceiling Fan/.test(row.words), row.words);
    check("and said in the answer", /fan/i.test(p.text("#ans-title") + " " + p.text("#ans-line")), p.text("#ans-title") + " | " + p.text("#ans-line"));
}

console.log("\na room's card on Home is as red as the room (the guide's writer)");
{
    const ctx = rules([], { mustStayOn: [3] }), gone = d => ({ ...d, states: { ...d.states, availability: "offline" }, lastChanged: stamp(NOW - 5 * HOUR) });
    const tile = l => ctx.HomeView.rooms(l, { rooms: { Hall: { lights: [1], windows: [2], plugs: [3, 4] } } }, { nowMs: NOW, setup: null })[0];
    const all = (dead) => [lamp(1, "Hall Lamp", 0), contact(2, "Hall Window", false), relay(3, "Hall Freezer Plug", true), relay(4, "Hall Radio Plug", false)].map(d => (d.id === dead ? gone(d) : d));
    checkEq("a lamp or a plug that is out of reach is no fault, a window and a freezer are", [0, 1, 2, 3, 4].map(id => tile(all(id)).fault), [false, false, true, true, false]);
}

console.log("\na room: what a phone leaves out, and where a radiator's name leads (eyes 14)");
{
    const air = (id, t) => says(id, `Hall Presence Sensor ${id}`, false, MIN, { temperature: t, humidity: 50, tempAndHumiditySampling: true });
    const at = async (width, def, l) => (await openRoom(def, l, { width, media: q => /min-width: 1200px/.test(q) ? width >= 1200 : /min-width: 700px/.test(q) ? width >= 700 : /max-width: 699px/.test(q) ? width < 700 : false })).text("#ans-line");
    const own = [{ motion: [1, 2] }, [air(1, 19), air(2, 20)]], valve = [{ radiators: [7] }, [radiator(7, "Hall Radiator", 18, 19)]];
    checkEq("whose thermometers they were is said on a Mac, not on a phone", [/The temperature is the average of two presence sensors\./.test(await at(1440, ...own)), /The temperature is/.test(await at(390, ...own))], [true, false]);
    checkEq("a radiator's own reading says so on both", [/from the radiator valve/.test(await at(1440, ...valve)), /from the radiator valve/.test(await at(390, ...valve))], [true, true]);
    const p = await openRoom(...valve), a = p.one("#g-heating .d-rad .d-name a");
    checkEq("the radiator's name leads to its own page", [a.words, a.getAttribute("href")], ["Radiator", "heating.html?zone=7"]);
}

console.log("\na fold says Show all when it is shut and Hide when it is open (eyes 13)");
{
    const css = read("dashboards-blocks.css");
    check("one of the two words is drawn", /\.d-when details\[open\] \.d-more-w,\.d-when details:not\(\[open\]\) \.d-less-w\{display:none\}/.test(css));
    checkEq("on Home and on Night check", ["index.html", "nightcheck.html"].map(f => /<span class="d-more-w">Show&nbsp;all<\/span><span class="d-less-w">Hide<\/span>/.test(read(f))), [true, true]);
}

console.log("\na door that does not count in 'everything is shut' says that it is an inside one (eyes 18)");
{
    const W = (names, inside) => { const box = { window: {} }; box.globalThis = box.window; vm.createContext(box); vm.runInContext(read("floorplan-view.js"), box); return box.window.FloorPlanView.openWords(names, inside); };
    checkEq("one, two, and with a window", [W(["Larder Door"], true), W(["Larder Door", "Bath Door"], true), W(["Hatch", "Larder Door"], true)],
        ["an inside door open", "2 inside doors open", "a window and an inside door open"]);
    checkEq("and nowhere else", [W(["Larder Door"]), W(["Larder Door", "Bath Door"])], ["a door open", "2 doors open"]);
}

console.log("\nno forecast is asked for where none is kept (houses 8), but it is looked for once an hour: a key may have been entered since");
{
    const src = f => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    check("Night check", /ask\("forecast", 10 \* 60000, async \(\) => \{\s*if \(!DashUI\.wantsForecast\(\)\) return;/.test(src("nightcheck.html")));
    check("Home, which takes it as an answer", /if \(!DashUI\.wantsForecast\(\)\) \{ _heard\.forecast = Date\.now\(\); return; \}/.test(src("index.html")));
    check("Energy flow", /async function pollWeather\(\) \{\s*if \(!DashUI\.wantsForecast\(\)\) return;/.test(src("flow.html")));
    for (const [with_key, config] of [[true, {}], [false, { forecast: false }]]) {
        const p = await openControls({ devices: [], draw: () => "", config }), asks = () => p.win.DashUI.wantsForecast(), got = [asks()];
        await p.pass(59 * MIN); got.push(asks());
        await p.pass(2 * MIN); got.push(asks(), asks());
        checkEq(with_key ? "with a key, every time" : "without one, once in an hour", got, with_key ? [true, true, true, true] : [false, false, true, false]);
    }
}

console.log("\ntwo that would read the same keep their whole names (houses 3.1)");
{
    const ctx = rules(["whatson-view", "doors-view"]), rooms = { rooms: { Study: { lights: [1, 2, 3] } } };
    const all = [relay(1, "Desk Lamp Plug", true), relay(2, "Desk Lamp Socket", true), relay(3, "Shelf Lamp Plug", true), relay(4, "Heater Plug (Kitchen)", true, { powerWatts: 900 }), relay(5, "Heater Plug (Bedroom)", true, { powerWatts: 900 })];
    checkEq("What's on", ctx.WhatsOnView.read(all, rooms, NOW).map(t => t.short), ["Desk Lamp Plug", "Desk Lamp Socket", "Shelf Lamp", "Heater Plug (Kitchen)", "Heater Plug (Bedroom)"]);
    checkEq("Night check", ctx.DoorsView.lightsOn(all, rooms, ["Study"], NOW).map(t => t.name), ["Desk Lamp Plug", "Desk Lamp Socket", "Shelf Lamp"]);
}

console.log("\nwater in a house with no window or lock to count");
{
    const ctx = rules(["doors-view"]), wet = says(1, "Bath Leak Sensor", true, MIN, { water_leak: true }), json = { rooms: { Bathroom: { motion: [1] } } };
    const rooms = ctx.HomeView.rooms([wet], json, { nowMs: NOW }), night = { devices: [wet], setup: { openings: [], locks: [], garages: [] }, lastGoodMs: NOW, openedMs: NOW - HOUR, nowMs: NOW };
    const a = ctx.DoorsView.nightAnswer(ctx.HomeView.answer(night, { siteName: "Home", rooms, weather: null, devices: [wet], roomsJson: json })), line = a.line.map(s => s.t).join("");
    check("Night check says the water, and then that there is nothing to check", a.title === "Water was found in the Bathroom." && line.startsWith("There is nothing to check yet. ") && !/Home/.test(line), a.title + " | " + line);
}

console.log("\na sensor of movement that has not been heard for hours (figures 4.2)");
{
    const V = rules(["doors-view"]).DoorsView, t = V.times(), when = d => V.movement({ motion: [1] }, { 1: d }, t, NOW);
    t.look([says(1, "Hall Motion", false, MIN)], NOW - 1000);
    const at = { at: () => NOW - HOUR }, of = d => V.movement({ motion: [1] }, { 1: d }, at, NOW);
    checkEq("the room is not said to have been quiet since", [!!of(says(1, "Hall Motion", false, 5 * HOUR)), !!of(says(1, "Hall Motion", false, 5 * MIN))], [false, true]);
    checkEq("what still shows movement is believed", of(says(1, "Hall Motion", true, 5 * HOUR)), { now: true });
    check("(nothing is known of one never looked at)", when(says(1, "Hall Motion", false, 5 * HOUR)) === null);
}

console.log("\na thermostat set to cool, on a page of its own (houses 3.3, figures 4.4)");
{
    const cooler = on => [radiator(1, "Hall Thermostat", 26.1, 21, { hvacCoolerIsOn: on, setpointCool: 24, trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined }, { hvacMode: "indigo.kHvacMode.Cool", setpointCool: 24 }), radiator(2, "Study Radiator", 18, 19)];
    for (const on of [true, false]) {
        const p = await openHeating(cooler(on), { rooms: { sig: "one", rooms: { Hall: { radiators: [1] }, Study: { radiators: [2] } } }, search: "?zone=1" });
        await p.beat();
        const [title, line] = p.says();
        check(on ? "cooling: its sentence says so, with its own figure" : "and when it is not", title.includes(on ? "is cooling." : "is not cooling.") && !/heating/.test(title) && /set to cool to 24°/.test(line), title + " | " + line);
    }
    const V = rules(["room-view"]).RoomView, said = V.details(cooler(true)[0], NOW), figure = [].concat(said.now, said.about).find(r => /set to/i.test(r[0]));
    check("nor does its sheet give the heating figure", !!figure && /24/.test(figure[1]) && !/21/.test(figure[1]), JSON.stringify(figure));
}

console.log("\na room whose only thermometer is the thermostat on its wall (houses 3.4)");
{
    const wall = radiator(1, "Hall Thermostat", 19.5, 20, { trvStatus: undefined, trvBattery: undefined, heatDemand: undefined, timetableData: undefined });
    const p = await openHeating([wall, radiator(2, "Study Radiator", 18, 19), air(12, "Study Sensor", 18.4)], { rooms: { sig: "one", rooms: { Hall: { radiators: [1] }, Study: { radiators: [2], sensors: [12] } } } });
    await p.beat();
    const figs = id => p.card(id).querySelectorAll(".d-figs > span, .d-figs > a").map(e => e.words);
    checkEq("its figure is given once", figs(1), ["19.5° At thermostat , Hall", "20° Set to"]);
    check("a room with a sensor of its own has both", figs(2).length === 3 && /18\.4° In the room/.test(figs(2)[0]), figs(2).join(" | "));
}

console.log("\na figure set by hand, and then another page (figures 4.3)");
{
    const store = {}, session = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const rad = () => radiator(1, "Bathroom Radiator", 18, 17), page = async d => (await openControls({ devices: [d], session, draw: (T, by) => T.radiator(by[1]) })).draw();
    const p = await page(rad());
    for (let i = 0; i < 4; i++) await p.press(p.row(1).querySelectorAll(".d-ctl button")[1]);
    await p.pass(8000);                      // sent, and read back from the radiator
    p.draw();
    checkIs("the page it was set on", p.row(1).querySelectorAll(".d-figs > span, .d-figs > a").map(e => e.words).pop(), "21° Set by hand");
    const q = await page(structuredClone(p.by[1]));
    checkIs("and the next says the same", q.row(1).querySelectorAll(".d-figs > span, .d-figs > a").map(e => e.words).pop(), "21° Set by hand");
    await q.press(q.row(1).querySelectorAll(".d-ctl button")[1]);
    await q.pass(2000);
    checkIs("plus goes on from there", q.sent().join(), "setHeatSetpoint 1 22");
}

console.log("\na colour of one's own, from the sheet");
{
    let shows = 2000;
    const by = {}, house = { applyColour: (id, c) => { p.clock.setTimeout(() => { Object.assign(by.d, c); by.d.states.colorMode = c.whiteTemperature ? "color_temp" : "xy"; }, shows); return { success: true }; } };
    const p = await openControls({ devices: [by.d = colourLamp(1, "Desk Lamp", 60)], house, draw: (T, all) => list(T.lamp(all[1])) });
    p.draw();
    const more = () => p.row(1).querySelectorAll(".d-presets button")[2], red = () => more().classList.contains("d-waiting");
    p.T.colour(1, { redLevel: 0, greenLevel: 40, blueLevel: 90 });
    await p.pass(1000);
    checkEq("red until the lamp shows it, and the row says what is being done", [red(), p.says(1)], [true, "Changing"]);
    const sent = () => p.commands.filter(c => c[0] === "applyColour").map(c => c[2].whiteTemperature || "a colour").join(", ");
    p.T.colour(1, { whiteTemperature: 3000 });
    await p.pass(100);
    checkIs("a second one, chosen on the sheet meanwhile, waits its turn", sent(), "a colour");
    await p.pass(1500);
    checkEq("and goes as soon as the first is there: it is not lost", [sent(), red()], ["a colour, 3000", true]);
    await p.pass(3000);
    checkEq("then the button is red no more, and nothing more is said", [red(), p.wrong(1)], [false, ""]);
    shows = 60000;
    p.T.colour(1, { whiteTemperature: 3500 });
    await p.pass(5000);
    checkEq("one that has not shown it in four seconds was sent it, and no more is said than that", [red(), p.says(1) + p.wrong(1)], [false, "Sent"]);
    p.house.applyColour = () => { throw new Error("Network error: Failed to fetch"); };
    await p.pass(6000);
    p.T.colour(1, { whiteTemperature: 4000 });
    await p.pass(500);
    check("and one that never went says so", /Not sent/.test(p.wrong(1)) || /no answer|not reach/i.test(p.wrong(1)), p.wrong(1));
}

console.log("\na lamp that goes off by itself just after it was pressed on (press C)");
{
    const p = await openControls({ devices: [relay(1, "Hall Light", false)], draw: (T, by) => list(T.row(by[1])) });
    p.draw();
    let again = 0;
    p.T.bind(p.run("new IndigoAPI()"), () => { again++; p.draw(); });
    await p.press(p.in(1, ".d-sw"));
    await p.pass(1500);
    p.by[1].onState = false;                 // a sensor, or somebody at the wall
    await p.pass(4500);
    check("the page draws again by itself when what it was seen to do is kept no longer", p.says(1) === "Off" && again >= 2, p.says(1) + " " + again);
}

console.log("\na long list of lights in one room (eyes 5.4)");
{
    const V = rules(["room-view"]).RoomView, all = n => Array.from({ length: n }, (_, i) => relay(i + 1, "Lamp " + (i + 1), i === 13));
    const f = n => { const l = all(n), r = V.read("Study", { lights: l.map(d => d.id) }, l, { now: NOW }); return V.fold(r.groups[0]); };
    checkEq("fourteen are all shown", [f(14).shown.length, f(14).hidden.length], [14, 0]);
    checkEq("of twenty the first twelve, wherever the one that is on stands", [f(20).shown.length, f(20).hidden.length, f(20).words, f(20).of], [12, 8, "Eight more: one is on.", "eight more lights"]);
}

console.log("\nno history is kept: the reason, and no empty graph (houses 3.7)");
{
    const p = await openHeating(undefined, { search: "?zone=1", history: new Error("SQL Logger database not found") });
    await p.beat(); await p.pass(200);
    const none = () => p.one("#z-chart").classList.contains("z-none");
    checkEq("the graph gives its place to the reason", [none(), p.text("#heat-status")], [true, "No history is kept: the SQL Logger plugin is not running in Indigo."]);
    check("which the sheet does", /\.z-none \.d-choice,\.z-none \.d-card>:not\(#heat-status\)\{display:none\}/.test(read("dashboards-blocks.css")));
}

done("the checks of 23 December");
