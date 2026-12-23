// Filename:    test_rooms_pages.mjs
// Description: The rooms pages, each run whole in a stand-in page.
//              A room, Heating, What's on, Scenes, Night check and the Floor
//              plan, run by lib/page.mjs. What each says before a reading,
//              when the house does not answer and when it comes back; that a
//              press sends what it always sent; that the keyboard keeps its
//              place; and the words the 22-12-2026 mending gave them.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_rooms_pages.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0), ago = s => new Date(NOW - s * 1000).toISOString();
const dev = (id, name, kind, o = {}) => Object.assign({
    id, name, class: `indigo.${kind}Device`, enabled: true, errorState: "", onState: false, states: {}, deviceTypeId: "", lastChanged: ago(120) }, o);
const never = () => new Promise(() => {});
const FAILED = new TypeError("Failed to fetch");
// A page whose test cannot run is one failure, and the rest still run.
async function part(title, fn) {
    console.log("\n" + title);
    try { await fn(); } catch (e) { check("the part ran", false, e && (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}

// ── a room ──────────────────────────────────────────────────────────────────
const LAMP = o => dev(1, "Hall Lamp", "Dimmer", Object.assign({ onState: true, brightness: 40, supportsRGB: true, states: { brightnessLevel: 40, colorMode: "xy" }, redLevel: 100, greenLevel: 50, blueLevel: 0 }, o));
const HALL = () => [LAMP(), dev(2, "Hall Main Light", "Relay", { pluginId: "org.example.lights.bridge" }),
    dev(11, "Hall Presence Sensor", "Sensor", { onState: true }), dev(12, "Hall Doorbell", "Sensor"), dev(13, "Hall Smoke Alarm", "Sensor"),
    dev(14, "Hall Boiler Leak Sensor", "Sensor", { onState: true }), dev(15, "Hall Old Camera Person", "Sensor", { enabled: false }),
    dev(21, "Hall Window Contact Sensor", "Sensor"), dev(31, "Hall Bedroom Radiator", "Thermostat", { setpointHeat: 18, states: { temperatureInput1: 17.4 } })];
const ROOMS = { rooms: { "Living Room": { lights: [] }, Hall: { lights: [1, 2], motion: [11, 12, 13, 14, 15], windows: [21], radiators: [31], cameras: [{ host: "192.0.2.50", name: "Front" }] } } };
const STILLS = { imagePattern: "stills-x/{host}.jpg", thumbPattern: "stills-x/{host}-small.jpg" };
const house = replies => what => { const r = replies[what]; return r === undefined ? 503 : typeof r === "function" ? r() : r; };
const room = async (o = {}, replies = {}) => openPage("room.html", { search: "?room=Hall", ...o, answer: house({ "rooms.json": ROOMS, cameraStills: STILLS, evoHomeStatus: { ok: false }, ...replies }) });

// The answer and its line, a group's names, and one thing's row, by its id.
const answer = p => p.text("#ans-title") + (p.one("#ans-line").hidden ? "" : " | " + p.text("#ans-line"));
const row = (p, id) => p.one(`[data-dsh-act-key="device:${id}"]`), says = (p, id) => row(p, id).querySelector(".d-state").words;
const sw = (p, id) => p.one(`.d-sw[data-id="${id}"]`), wrong = (p, id) => row(p, id).querySelector(".d-note").words;

await part("Room page: before the room list has come", async () => {
    let list = () => never();
    const p = await openPage("room.html", { search: "?room=Hall", answer: house({ "rooms.json": () => list() }) });
    checkEq("the page is called by the room in its address, and asks", [p.doc.title, p.text("#over"), p.text("#ans-line")], ["Hall · Dashboards", "Hall", "Asking the house"]);
    check("with nothing said of the room yet", !!p.one("#ans-title .d-skel") && p.text("#groups") === "");
    const asks = () => p.asked.filter(a => a[0] === "rooms.json").length;
    list = () => FAILED;
    await p.pass(10500);
    checkEq("a list that does not come: it cannot reach the house, and goes on asking", answer(p), "Cannot reach the house yet. | Trying again.");
    const so = asks();
    await p.pass(9000);
    checkEq("it is not asked for again before ten seconds", asks(), so);
    list = never;
    await p.pass(1500);
    checkEq("and it is after", asks(), so + 1);
    await p.pass(10500);
    check("a list that never answers is given up on after ten seconds", /Cannot reach the house yet/.test(answer(p)));
    list = () => ROOMS;
    await p.pass(10500);
    checkEq("the next answer opens the room, with no press from the reader", asks(), so + 2);
    await p.readings(HALL());
    checkEq("and its things are drawn", says(p, 2), "Off");
});

await part("Room page: a room that is not there", async () => {
    const p = await room({ search: "?room=Attic" }, { "rooms.json": { rooms: { ...ROOMS.rooms, "Bedroom 1": { lights: [1] } } } });
    checkEq("it says so", answer(p), "There is no room called Attic. | It may have been renamed.");
    checkEq("and the rooms with something in them stand above it, each a link to its own page", p.all("#rooms a").map(a => a.words + " " + a.getAttribute("href")), ["Bedroom 1 room.html?room=Bedroom%201", "Hall room.html?room=Hall"]);
    check("none of them is the one that is open", !p.has("#rooms [aria-current]"));
    await p.readings(HALL());
    check("and no other room's switches are drawn (F-114)", !p.has(".d-sw") && /no room called Attic/.test(answer(p)));
});

await part("Room page: the readings do not come", async () => {
    const p = await room();
    await p.noAnswer(Object.assign(new Error("the plugin is restarting"), { fromCache: true }));
    checkEq("a list from the store is no refusal", p.text("#ans-line"), "Asking the house");
    await p.noAnswer();
    checkEq("a page with nothing drawn says so", answer(p), "Cannot reach the house yet. | Trying again.");
    await p.readings(HALL());
    const drawn = p.text("#content");
    await p.noAnswer();
    checkEq("one that is drawn keeps what it has", p.text("#content"), drawn);
    const bare = await room({ search: "?room=Living%20Room" }, { "rooms.json": { rooms: { "Living Room": {} } } });
    await bare.readings([]);
    checkEq("a room with nothing in it says where its devices are chosen", answer(bare),
        "There is nothing to show in this room yet. | Choose its devices on the Settings page, under Rooms. If it is not a room, untick its folder there.");
    checkEq("with the way there", bare.one("#ans-line a").getAttribute("href"), "settings.html");
});

await part("Room page: what the rows say", async () => {
    const p = await room();
    await p.readings(HALL());
    checkEq("a lamp says its level, a relay on or off", [says(p, 1), says(p, 2)], ["On at 40%", "Off"]);
    checkEq("presence, a doorbell, an alarm and a leak each in its own words", [11, 12, 13, 14, 21].map(id => says(p, id)), ["Somebody there", "Not pressed", "Clear", "Wet", "Shut"]);
    checkEq("each under its own heading", p.all("#groups section").map(s => s.querySelector("h2").words + ": " + s.querySelectorAll(".d-txt .d-b, .d-name .d-b").map(n => n.words).join(", ")).slice(0, 4),
        ["Lights: Lamp, Main Light", "Heating: Bedroom Radiator", "Windows: Window", "Sensors: Presence, Doorbell, Smoke Alarm, Boiler Leak"]);
    check("water found is red, somebody there is not", row(p, 14).classList.contains("d-fault") && !row(p, 11).classList.contains("d-fault"));
    check("a device switched off in Indigo has no row (F-123)", !/Old Camera/.test(p.text("#content")));
    check("a radiator says that it is one, to a screen reader too", p.has('[aria-label="Details for Bedroom Radiator"]'));
    await p.readings(HALL().map(d => d.id === 12 || d.id === 13 ? { ...d, onState: true } : d.id === 14 || d.id === 11 ? { ...d, onState: false } : d));
    checkEq("and the other way about", [11, 12, 13, 14].map(id => says(p, id)), ["Nobody seen", "Pressed", "Set off", "Dry"]);
    checkEq("one answer, and every heading stands under it", [p.all("h1").length, p.all("#groups h2").length === p.all("#groups section").length], [1, true]);
});

await part("Room page: a press is red until the lamp shows it, whatever is drawn meanwhile", async () => {
    const p = await room();
    let lamp = false, take = null;
    Object.assign(p.house, { getDevice: async id => ({ id, onState: id === 2 ? lamp : true }), applyColour: () => new Promise(ok => { take = ok; }) });
    await p.readings(HALL());
    const now = () => [sw(p, 2).getAttribute("aria-checked"), sw(p, 2).classList.contains("d-waiting")];
    await p.press(sw(p, 2));
    checkEq("pressed on", now(), ["true", true]);
    await p.readings(HALL());
    checkEq("a list read before the lamp moved draws the room anew: it is still red", now(), ["true", true]);
    await p.press(sw(p, 2));
    checkEq("a second press sends nothing", [p.commands, now()], [[["turnOn", 2]], ["true", true]]);
    lamp = true;
    await p.pass(400);
    checkEq("the lamp shows it, and the red ends", now(), ["true", false]);
    const lit = () => HALL().map(d => d.id === 2 ? { ...d, onState: true } : d);
    await p.readings(lit());
    await p.press(sw(p, 2));
    lamp = true;                                              // and now it does not follow
    await p.pass(4500);
    checkEq("one that does not follow goes back", now(), ["true", false]);
    checkEq("and is told of on its row (F-110)", wrong(p, 2), "No confirmation, check it");
    await p.readings(lit());
    checkEq("which a new drawing leaves", wrong(p, 2), "No confirmation, check it");
    await p.press(sw(p, 2));
    checkEq("pressed again under those words, they go and it is sent", [wrong(p, 2), p.commands.length], ["", 3]);
    p.commands.length = 0;
    const warm = () => p.button("Warm white"), movie = () => p.button("Movie");
    await p.press(warm());
    await p.press(movie());
    checkEq("a colour is red until the house has it, and a second meanwhile does nothing", [warm().classList.contains("d-waiting"), p.commands], [true, [["applyColour", 1, { preset: "warm" }]]]);
    take({ ok: true });
    await p.pass(100);
    checkEq("then it is not", warm().classList.contains("d-waiting"), false);
    await p.press(movie());
    checkEq("and the next press is taken", p.commands.length, 2);
});

await part("Room page: a press sends what it always sent", async () => {
    const p = await room();
    await p.readings(HALL());
    const sent = () => p.commands.splice(0).filter(c => c[0] !== "gateAny");
    await p.press(sw(p, 2));
    await p.press(sw(p, 1));
    checkEq("a switch", sent(), [["turnOn", 2], ["turnOff", 1]]);
    check("and the lamp's own switch opens nothing", !p.has("dialog[open]"));
    await p.pass(5000);
    await p.readings(HALL());
    await p.set('input[type="range"][data-id="1"]', "70");
    checkEq("whose filled part goes with the knob", p.one('input[type="range"][data-id="1"]').style.getPropertyValue("--v"), "70%");
    await p.pass(1000);
    checkEq("a slider", sent(), [["setBrightness", 1, 70]]);
    await p.pass(5000);
    await p.readings(HALL());
    await p.press(p.button("Warm white"));
    checkEq("a colour, by its key", sent(), [["applyColour", 1, { preset: "warm" }]]);
    await p.pass(5000);
    await p.readings(HALL());
    await p.press(p.button("All lights off"));
    await p.pass(5000);
    checkEq("one lamp is on: the button turns the lights off, all of them (F-112)", sent(), [["turnOff", 1], ["turnOff", 2]]);
    await p.readings(HALL().map(d => d.id === 1 ? { ...d, onState: false, brightness: 0 } : d));
    await p.press(p.button("All on"));
    checkEq("none is on: it turns them on", sent(), [["turnOn", 1], ["turnOn", 2]]);
    await p.pass(8000);
    await p.readings(HALL());
    await p.press(p.button("Bedroom Radiator, one degree warmer"));
    await p.pass(1500);
    checkEq("a radiator, by one whole degree", sent().slice(0, 1), [["setHeatSetpoint", 31, 19]]);
    await p.pass(5000);
    p.house.applyColour = async () => { throw new Error("Network error: Failed to fetch"); };
    await p.press(p.button("Movie"));
    checkEq("one that gets no answer says so in its row, in words", wrong(p, 1), "Failed: no answer from the house");
    p.house.applyColour = async () => { throw new Error("Incorrect PIN"); };
    await p.press(p.button("Movie"));
    checkEq("and one that is refused gives the reason", wrong(p, 1), "Not sent: wrong PIN");
});

await part("Room page: the two sheets", async () => {
    const p = await room();
    await p.readings(HALL());
    const i = () => p.one('.d-i[data-details-id="2"]');
    i().focus();
    await p.press(i());
    check("the i opens the details, and only them", p.one("#details").open && !p.one("#colour").open);
    checkEq("named as the row is", p.text("#details-title"), "Main Light");
    checkEq("with its whole name in it", p.all("#details-about .d-kv").map(x => x.words)[0], "Name in Indigo Hall Main Light");
    checkEq("a long id can break at its dots", p.all("#details-about wbr").length, 3);
    check("all its readings and the full record wait to be asked for", !p.one("#details-all").open && !p.one("#details-record").open && p.text("#details-raw") === "");
    await p.readings(HALL());
    await p.press(p.one("#details").querySelector("button"));
    check("closed, the keyboard is back on the same i of the rows drawn since", !p.one("#details").open && p.doc.activeElement === i());
    p.button("More colours").focus();
    await p.press(p.button("More colours"));
    check("More colours opens the lamp's colours", p.one("#colour").open && p.text("#colour-title") === "Lamp");
    await p.press(p.button("Cancel"));
    check("Cancel sends nothing", !p.has("dialog[open]") && p.commands.length === 0);
    p.button("More colours").focus();
    await p.press(p.button("More colours"));
    await p.press("#colour-white");
    checkEq("the chosen one of the two is the pressed one", [p.one("#colour-white").getAttribute("aria-pressed"), p.one("#colour-any").getAttribute("aria-pressed")], ["true", "false"]);
    await p.set("#ct-slider", "2700");
    p.commands.length = 0;
    await p.press(p.button("Apply"));
    checkEq("Apply sends the one that was chosen", p.commands, [["applyColour", 1, { whiteTemperature: 2700 }]]);
    check("and gives the keyboard back to More colours", !p.has("dialog[open]") && p.doc.activeElement === p.button("More colours"));
});

await part("Room page: its camera", async () => {
    let stills = 503;
    const p = await room({}, { cameraStills: () => stills });
    await p.readings(HALL());
    const asks = () => p.asked.filter(a => a[0] === "cameraStills").length, frame = () => p.one("#g-cameras .home-cam-frame");
    check("no address for the pictures: it says no picture", frame().classList.contains("cam-nopic"));
    const before = asks();
    stills = STILLS;
    await p.pass(61000);
    check("and it asks again after a minute (F-115)", asks() > before);
    check("then the picture is fetched", p.asked.some(a => /^stills-x\/192\.0\.2\.50-small\.jpg/.test(a[0])));
    p.went = "";
    await p.press("#g-cameras a");
    checkEq("a press opens the Cameras page at that camera, and as a link so does Enter", p.went, "cameras.html?focus=192.0.2.50");
});

// ── Heating ─────────────────────────────────────────────────────────────────
const ZONES = () => [dev(31, "Hall Radiator", "Thermostat", { setpointHeat: 18, hvacHeaterIsOn: false, states: { temperatureInput1: 17.4, temperatureSeenEpoch: NOW / 1000 - 60, lastSeen: ago(60) } }),
    dev(32, "Kitchen Radiator", "Thermostat", { setpointHeat: 20, hvacHeaterIsOn: true, states: { temperatureInput1: 19, temperatureSeenEpoch: NOW / 1000 - 60, lastSeen: ago(60) } }),
    dev(33, "Bathroom Floor Thermostat", "Thermostat", { setpointHeat: 12, states: { temperatureInput1: 8, temperatureSeenEpoch: NOW / 1000 - 60, lastSeen: ago(60) } })];
const quiet = { ok: true, serverNow: NOW / 1000, boostExpiry: null, boostHours: null, summerExpiry: null, boostRooms: [], handHolds: [] };
const heating = async (replies = {}, o = {}) => openPage("heating.html", { config: { heatingControls: true, notRoomTemp: [33] }, ...o,
    answer: house({ "rooms.json": { rooms: { Hall: { radiators: [31] }, Kitchen: { radiators: [32] }, Bathroom: { radiators: [33] } } }, evoHomeStatus: quiet, ...replies }) });

await part("A device that does not answer, on a room page and on Heating alike", async () => {
    const gone = list => list.map(d => (d.id === 31 ? { ...d, errorState: "timeout" } : d));
    for (const [page, open, all] of [["a room", room, HALL], ["Heating", heating, ZONES]]) {
        const p = await open(), card = () => p.one('[data-dsh-act-key="device:31"]');
        await p.readings(all());
        check(`${page}: one that answers has its reading, not faint`, !!card().querySelector(".d-figs .d-big") && !card().querySelector(".d-figs .d-none, .d-big.d-dim"), card().words);
        await p.readings(gone(all()));
        const none = card().querySelector(".d-figs .d-none");
        check(`${page}: a radiator that does not has no figure for it, and what stands there is faint`, !!none && none.words === "No reading" && none.classList.contains("d-dim"), card().words);
    }
    check("and no row is faded whole, so its reason can be read", !["room.html", "heating.html", "active.html", "dashboards-blocks.css"].some(f => /\.(d-fault|d-later|d-row|d-rad)\b[^{}]*\{[^}]*opacity/.test(read(f))));
});

// Heating is in the new look since 3.110.0. What each of these parts promised still holds, in its new words;
// what is new on the page has a test of its own, test_heating_page.mjs.
const choice = (p, pick) => p.one(`[data-pick="${pick}"]`), picks = p => p.all("[data-pick]").map(b => b.getAttribute("data-pick"));
await part("Heating: the boost and the bypass of the summer shut-off", async () => {
    let status = quiet;
    const p = await heating({ evoHomeStatus: () => status });
    const poll = async ms => { for (let t = 0; t < ms; t += 3000) { await p.readings(ZONES()); await p.pass(3000); } };
    await poll(3000);
    checkEq("nothing runs: there is nothing to cancel, and nothing says that it runs", [picks(p), p.all('[aria-pressed="true"]').length], [["boost1", "boost2", "bypass", "log"], 0]);
    const words = p.one("#s-boost .d-state");
    await poll(6000);
    check("the line is not written again at each reading, so it is not read out again", p.one("#s-boost .d-state") === words);
    status = { ...quiet, boostHours: 1, boostExpiry: NOW / 1000 + 3600 };
    await poll(15000);
    checkEq("a boost runs: it alone can be cancelled", ["unboost", "unpass"].map(k => p.has(`[data-pick="${k}"]`)), [true, false]);
    checkEq("its button is the pressed one", ["boost1", "boost2", "bypass"].map(k => choice(p, k).getAttribute("aria-pressed")), ["true", "false", "false"]);
    checkEq("with the time left beside it", p.text("#s-boost .d-state"), "Until 1pm, 1 hour left");
    status = 503;
    await poll(60000);
    checkEq("no word of either: both can be cancelled, as one may be running", ["unboost", "unpass"].map(k => p.has(`[data-pick="${k}"]`)), [true, true]);
    checkEq("and it says so", p.all(".d-state").map(e => e.words).filter(Boolean).slice(0, 2), ["Cannot tell if a boost is running.", "Cannot tell if the summer shut-off is bypassed."]);
});

await part("Heating: a press on the panel", async () => {
    let answered, status = quiet;
    const p = await heating({ evoHomeAction: () => new Promise(r => { answered = r; }), evoHomeStatus: () => status });
    await p.readings(ZONES());
    await p.pass(50);
    await p.press(choice(p, "boost1"));
    check("on its way it is the one marked, and the other does nothing", choice(p, "boost1").classList.contains("d-waiting") && !choice(p, "boost2").classList.contains("d-waiting"));
    await p.press(choice(p, "boost2"));
    checkEq("the control PIN is asked for every radiator on the page", p.commands.map(c => [c[0], [...c[1]].sort()]), [["gateAny", [31, 32, 33]]]);
    checkEq("and the plugin is sent the same action", p.asked.filter(a => a[0] === "evoHomeAction"), [["evoHomeAction", { action_id: "startTimedBoost1h" }]]);
    status = { ...quiet, boostHours: 1, boostExpiry: NOW / 1000 + 3600 };
    answered({ ok: true });
    await p.pass(1200);
    await p.readings(ZONES());
    checkEq("answered, it says that it runs and lets go", [p.text("#s-boost .d-state"), p.has(".d-waiting"), choice(p, "boost1").getAttribute("aria-pressed")], ["Until 1pm, 1 hour left", false, "true"]);
    p.answer = house({ evoHomeAction: () => FAILED, evoHomeStatus: () => status });
    await p.press(choice(p, "boost2"));
    await p.pass(100);
    checkEq("no answer is said as that, not as done or refused", p.text("#s-boost .d-note"), "No answer from the house, so it may not have been done.");
});

await part("Heating: the house in figures, and none to give", async () => {
    const p = await heating();
    await p.noAnswer();
    checkEq("no reading yet is said", [p.text("#ans-title"), p.text("#ans-line")], ["Cannot reach the house yet.", "Trying again."]);
    await p.readings(ZONES());
    await p.pass(50);
    checkEq("the average is of the rooms, not of the floor, and it says whose figure it is", [p.text("#ans-title"), p.text("#ans-line")], ["One radiator is heating, in the Kitchen.", "The house averages 18.2° at its radiators."]);
    check("the coldest, the warmest, and that they are read at the radiators", /At the radiators, the coldest is the Hall, 17\.4°, and the warmest the Kitchen, 19\.0°\./.test(p.text("#s-more")));
    check("the floor is said to be left out", /Floor temperature, not counted in the room figures\./.test(p.text("#s-floor")));
    p.one("#s-rads .d-rad a").focus();
    const at = p.doc.activeElement.getAttribute("href");
    await p.readings(ZONES().map(d => d.id === 31 ? { ...d, states: { ...d.states, temperatureInput1: 17.9 } } : d));
    checkEq("the keyboard keeps its place when the cards are drawn anew", [p.doc.activeElement.getAttribute("href"), /17\.9°/.test(p.text("#s-rads"))], [at, true]);
    const silent = ZONES().map(d => d.id === 33 ? d : { ...d, states: { ...d.states, temperatureSeenEpoch: NOW / 1000 - 4 * 3600, lastSeen: ago(4 * 3600) } });
    await p.readings(silent);
    checkEq("radiators gone quiet are named, with an and", [p.text("#ans-title"), p.text("#ans-line")], ["Cannot tell if any radiator is heating.", "The Hall radiator and the Kitchen radiator are not answering."]);
    await p.readings([]);
    checkEq("none at all: where they are chosen", [p.text("#ans-title"), p.text("#ans-line"), p.has('a[href="settings.html"]')],
        ["There is no heating to show.", "Radiators and thermostats are chosen on the Settings page, under Rooms.", true]);
});

await part("A radiator's own page", async () => {
    // Fifteen changes: fourteen through one night, each asked for and reported 30 s later, and one the thermostat made itself.
    const start = NOW / 1000 - 86400, end = NOW / 1000, series = { temperatureinput1: [{ t: start, v: 17 }], temperatureseenepoch: [], setpointheat: [{ t: start - 60, v: 10 }], hvacheaterison: [{ t: start, v: 0 }] }, items = [];
    for (let t = start; t < end; t += 1800) series.temperatureseenepoch.push({ t, v: t });
    for (let i = 0; i < 14; i++) { const t = start + 3600 + i * 3600, v = i % 2 ? 18 : 12; items.push({ t, target: v, reason: i % 2 ? "Schedule step up" : "Overheat +0.6degC above target" }); series.setpointheat.push({ t: t + 30, v }); }
    series.setpointheat.push({ t: end - 600, v: 21 });
    let history = { start, end, gapSeconds: 10800, series, decisions: { available: true, items } };
    const p = await openPage("heating.html", { search: "?zone=31", answer: house({ "rooms.json": 404, historyQuery: () => history }) });
    const library = () => p.all("script").filter(s => s.src === "chart.umd.min.js");
    checkEq("the chart library is asked for on this page, and on this page only (F-051)", [library().length, (await heating()).all("script").filter(s => s.src === "chart.umd.min.js").length], [1, 0]);
    p.win.Chart = class { constructor(_, o) { p.drawn = o; this.chartArea = { left: 40, right: 340 }; this.width = 350; } destroy() {}
        static defaults = { font: {}, plugins: { legend: { labels: { generateLabels: c => c.data.datasets.map(d => ({ text: d.label })) } } } }; };
    library()[0].onload();
    await p.readings(ZONES());
    await p.pass(100);
    checkEq("it is named by its room, with a way back, and has no Boost of its own", [p.text("h1"), p.one("a.dn-back").getAttribute("href"), p.has("#s-boost")], ["The Hall radiator is not heating.", "heating.html", false]);
    checkEq("the graph's key draws each line as the graph does: what it is set to dashed", p.drawn.options.plugins.legend.labels.generateLabels(p.drawn).map(m => m.text + (m.lineDash ? ", dashed" : "")),
        ["At the radiator", "Set to, dashed", "Asked for"]);
    const lines = () => p.all("#heat-events li").map(l => l.words);
    checkEq("the newest dozen changes, one line each", [lines().length, p.text("#heat-more")], [12, "Show all 15"]);
    checkEq("asked for and reported in one line, and one it was not asked for", [lines()[0], lines()[1], lines()[2]],
        ["11:50am The thermostat reports 21°.", "2am Set to 18°. Its timetable went up.", "1am Set to 12°. 0.6 degrees over its target."]);
    checkEq("the days are headings, one rank under the card's own", [p.text("#z-changed h2"), p.all("#heat-events h3").map(h => h.words)], ["What changed", ["Today", "Yesterday"]]);
    await p.press("#heat-more");
    checkEq("the rest is one press away", [lines().length, p.has("#heat-more")], [15, false]);
    checkEq("what it did is said in one sentence, in whole hours and minutes", p.text("#heat-summary"),
        "It stayed at 17.0° at the radiator in the last 24 hours. It did not heat in that time. Its valve has been set to 21° since 11:50am.");
    history = 503;
    await p.pass(61000);
    checkEq("a failed reading keeps the picture and says it is the last that came", p.text("#heat-status"),
        "The history cannot be read just now. What is drawn is the last that came. It is asked for again each minute.");
});

{
    console.log("\nHeating on a narrow screen");
    const narrow = read("dashboards-blocks.css").split("@media (max-width:699px){")[1].split("\n}")[0];
    check("one radiator across up to 699 px: with larger text two put the minus button over the temperature", /\.d-zones\{grid-template-columns:minmax\(0,1fr\)\}/.test(narrow)
          && !/\.d-zones \{ grid-template-columns: (?!minmax\(0, 1fr\);)/.test(read("heating.html")));
    check("no list to choose a radiator from, which made an iPhone zoom the page (F-184): each is a press away", !/<select/.test(read("heating.html") + read("heating-history.js")));
}

await part("A radiator's history: its reasons and times in words", async () => {
    const H = (await heating()).win.HeatingHistory;
    checkEq("the controller's words as a person says them", ["Schedule step down", "Overheat +0.0degC above target", "Overheat +1.2degC above target", "Still warming, turned down early 0.4degC below target",
        "Window open (12degC)", "Something new", "Solar/passive gain (+2.4degC)", "Overheat prevention", "Slide door closed", "Window/door closed"].map(r => H.sayReason(r)),
        ["Its timetable went down", "It reached its target", "1.2 degrees over its target", "Still warming, so turned down early, 0.4 degrees under its target", "Window open, 12 degrees", "Something new",
            "Still 2.4 degrees over its target", "Turned down so that it does not get too warm", "Slide door shut", "Window or door shut"]);
    checkEq("how long", [0, 1, 60, 61, 135].map(H.lasting), ["no time", "1 minute", "1 hour", "1 hour 1 minute", "2 hours 15 minutes"]);
    const t = NOW / 1000, one = H.changes([{ t, target: 18, reason: "Schedule step up" }], [{ t: t + 599, target: 18, reason: "" }]), two = H.changes([{ t, target: 18, reason: "Schedule step up" }], [{ t: t + 601, target: 18, reason: "" }]);
    checkEq("a report within ten minutes is the same change, a later one is not", [one.length, two.length], [1, 2]);
    checkEq("a request nothing followed is said as a request", [H.sayChange(two[1], t + 60), H.sayChange(two[1], t + 7200)],
        ["18° was asked for. Its timetable went up. The thermostat has not reported it yet.", "18° was asked for. Its timetable went up. The thermostat reported no change."]);
});

// ── What's on ───────────────────────────────────────────────────────────────
// Its groups, and how a row moves between them, have a test of their own (test_whatson_page.mjs, 3.110.0).
await part("What's on: what it says", async () => {
    const p = await openPage("active.html"), answer = () => p.text("#ans-title") + " " + p.text("#ans-line");
    await p.noAnswer();
    checkEq("no reading yet is said", answer(), "Cannot reach the house yet. Trying again.");
    const all = [dev(1, "Desk Lamp", "Dimmer", { onState: true, brightness: 30 }), dev(2, "Kettle Plug", "Relay", { onState: true, states: { powerWatts: 40 } }), dev(3, "Hall Light", "Relay"),
        dev(4, "Freezer Plug", "Relay", { onState: true, states: { powerWatts: 5, deviceOnline: false } }), dev(5, "Porch Light", "Relay", { onState: null }),
        dev(6, "Back Door Lock", "Relay", { onState: true, deviceTypeId: "doorLock", states: { lockState: "locked" } }), dev(7, "Old Plug", "Relay", { enabled: false })];
    await p.readings(all);
    checkEq("which lights are on, what is not answering and what uses most", answer(), "The desk lamp is on. The porch light is not answering. The biggest that is measured is the kettle, at 40 W.");
    checkEq("how much is measured, the plug that does not answer not among it", p.text("#g-using header .d-dim"), "40 W on the one that measures it");
    const lines = () => p.all("#groups [data-dsh-act-key]").filter(r => r.querySelector(".d-b")).map(r => r.querySelector(".d-b").words + ": " + r.querySelector(".d-state").words);
    checkEq("a line a device, in words", lines(), ["Desk Lamp: On at 30%", "Porch Light: No reading", "Freezer Plug: No answer since 11:58am", "Kettle: On, using 40 W", "Hall Light: Off"]);
    checkEq("a locked door is a line at the foot, and no switch", [p.text("#locks"), p.has('[data-id="6"]')], ["The back door is locked.", false]);
    const tap = id => p.all(`.d-sw[data-id="${id}"]`)[0], on = id => (tap(id) ? tap(id).getAttribute("aria-checked") : "no switch");
    checkEq("a plug that is not answering is not drawn as on, and cannot be switched, as in its room", [2, 4, 5].map(on), ["true", "no switch", "false"]);
    await p.readings(all.map(d => d.id === 1 ? { ...d, states: { deviceOnline: "false" } } : d));
    check("nor has a silent lamp a level to set", !p.has('input[type="range"][data-id="1"]') && !tap(1));
    await p.readings(all);
    check("back when it answers", p.has('input[type="range"][data-id="1"]') && on(1) === "true");
    tap(3).focus();
    await p.readings(all.map(d => d.id === 2 ? { ...d, onState: false } : d));
    check("the keyboard keeps its place when the list is drawn anew", p.doc.activeElement === tap(3));
    await p.press(tap(3));
    await p.set('input[type="range"][data-id="1"]', "55");
    await p.pass(1000);
    checkEq("a press sends what it always sent", p.commands, [["turnOn", 3], ["setBrightness", 1, 55]]);
    await p.readings([]);
    checkEq("a house with none says so", answer(), "There are no lights or switches to show. Whatever Indigo can switch on and off is listed here.");
});

// ── Scenes ──────────────────────────────────────────────────────────────────
const SCENES = { folders: [{ name: "Evening", scenes: [{ id: 71, name: "Movie_Night__late" }, { id: 72, name: "All off" }] }, { name: "Garden_Lights", scenes: [{ id: 73, name: "Path" }] }] };
await part("Scenes: a list that fails, and comes back", async () => {
    let list = () => FAILED;
    const p = await openPage("scenes.html", { answer: house({ "scenes.json": () => list() }) });
    checkEq("nothing yet is said", p.text("#content"), "Cannot reach the house yet. Trying again.");
    list = () => SCENES;
    await p.pass(10500);
    checkEq("and asked for again after ten seconds", p.all(".scene-btn").map(b => b.words), ["Movie Night late", "All off", "Path"]);
    checkEq("with how many there are", p.text("#status"), "3 scenes in 2 folders");
    const button = p.one(".scene-btn");
    button.focus();
    list = () => 503;
    await p.pass(60500);
    checkEq("a reading that fails later leaves the list, and says so", [p.all(".scene-btn").length, p.text("#status")], [3, "Cannot reach the house. Trying again."]);
    list = () => SCENES;
    await p.pass(10500);
    check("the same list back touches neither the buttons nor the keyboard's place", p.one(".scene-btn") === button && p.doc.activeElement === button);
    checkEq("and the count is back", p.text("#status"), "3 scenes in 2 folders");
    await p.press(button);
    checkEq("a press sends the scene's own number", p.commands, [["executeActionGroup", 71]]);
    checkEq("and says its name as it is shown", p.text("#toast"), "Movie Night late: sent");
    p.house.executeActionGroup = async () => { throw new Error("down"); };
    await p.press(p.button("Path"));
    checkEq("or that it did not go", p.text("#toast"), "Path did not go through");
    list = () => ({ folders: [{ name: "Evening", scenes: [{ id: 71, name: "One" }] }] });
    await p.pass(60500);
    checkEq("one is one", p.text("#status"), "1 scene in 1 folder");
    list = () => ({ folders: [] });
    await p.pass(60500);
    checkEq("none says where they are chosen", [p.text("#content"), p.text("#status")], ["There are no scenes to show. Hidden scenes are chosen on the Settings page.", ""]);
});

// ── Night check ─────────────────────────────────────────────────────────────
const DOORS = () => [dev(1, "Kitchen Window Contact Sensor", "Sensor", { deviceTypeId: "z2mContactSensor" }), dev(2, "Back Door Contact Sensor", "Sensor", { deviceTypeId: "z2mContactSensor", errorState: "timeout" }),
    dev(4, "Front Door Lock", "Relay", { onState: true, deviceTypeId: "doorLock", states: { lockState: "locked" } })];
// Its rows, its times, its fold and what is counted have a test of their own (test_nightcheck_page.mjs, 3.110.0).
await part("Night check: the answer, its reasons and the choice", async () => {
    let saved = () => ({ ok: true, setup: { openings: [1, 2], locks: [4], garages: [] }, rev: 8 }), smooth = true;
    const p = await openPage("nightcheck.html", { media: q => /reduced-motion/.test(q) && !smooth, answer: house({ nightCheck: { ok: true, setup: { openings: [1, 2], locks: [4], garages: [] }, rev: 7 }, saveNightCheck: () => saved() }) });
    const answer = () => (p.text("#ans-title") + " " + p.text("#ans-line")).trim();
    await p.noAnswer();
    checkEq("no reading yet is said", answer(), "Cannot reach the house yet. Trying again.");
    const cam = dev(9, "Drive Person", "Sensor", { deviceTypeId: "dahuaDetection", address: "192.0.2.50", states: { lastDetection: "2026-12-22 10:05:09" } });
    await p.readings([...DOORS(), cam]);
    await p.pass(5000);                                       // the list of rooms does not come here, and is not waited for
    const row = name => p.all("#night .d-row").find(l => l.querySelector(".d-b").words === name).querySelector(".d-state").words;
    checkEq("shut, locked, and why one cannot be read", [row("Kitchen Window"), row("Back Door"), row("Front Door Lock")], ["Shut", "The device reports an error", "Locked"]);
    checkEq("which stands first, and in the answer", [p.all("#n-first .d-b").map(b => b.words), answer()], [["Back Door"], "Cannot tell if the house is shut. No answer from the back door. Everything else is shut."]);
    checkEq("what a camera saw opens the recording there", [p.one("#n-seen a").words, p.one("#n-seen a").getAttribute("href")],
        ["10:05am Drive: someone", "recordings.html?camera=192.0.2.50&date=2026-12-22&seen=10:05:09"]);
    await p.readings(DOORS().map(d => d.id === 2 ? { ...d, enabled: false } : d));
    checkEq("one switched off says that", row("Back Door"), "Disabled in Indigo");
    const open = async () => { p.one("#choose-open").focus(); await p.press("#choose-open"); };
    await open();
    checkEq("the list opens and is brought up gently", p.one("#chooser").scrolled, [{ behavior: "smooth", block: "start" }]);
    await p.press("#choose-cancel");
    check("Cancel closes it and gives the keyboard back", p.one("#chooser").innerHTML === "" && p.doc.activeElement === p.one("#choose-open"));
    smooth = false;
    await open();
    checkEq("at once for a reader who asks for less movement", p.one("#chooser").scrolled[1].behavior, "auto");
    await p.press('#chooser input[value="2"]');
    saved = () => FAILED;
    await p.press("#choose-save");
    checkEq("a save that got no answer says so in words", p.text("#choose-msg"), "Not saved: no answer from the house.");
    saved = () => ({ ok: false, error: "The list is too long." });
    await p.press("#choose-save");
    checkEq("a refused one gives the reason, with one full stop", p.text("#choose-msg"), "Not saved: The list is too long.");
    saved = () => ({ ok: true, setup: { openings: [1], locks: [4], garages: [] }, rev: 8 });
    await p.press("#choose-save");
    checkEq("a save sends what is ticked, against the list it was read from", p.asked.filter(a => a[0] === "saveNightCheck").pop()[1], { setup: { openings: [1], locks: [4], garages: [] }, rev: 7 });
    check("and closes the list", p.one("#chooser").innerHTML === "" && p.doc.activeElement === p.one("#choose-open"));
});

// ── the Floor plan ──────────────────────────────────────────────────────────
await part("Floor plan: with a plan, without one, and with one that failed", async () => {
    const plan = { width: 1000, height: 600, rooms: [{ name: "Hall", points: [[0, 0], [600, 0], [600, 600], [0, 600]] }] };
    let rooms = () => FAILED, answer = () => ({ ok: true, plan });
    const p = await openPage("floorplan.html", { answer: house({ "rooms.json": () => rooms(), floorPlan: () => answer() }) });
    checkEq("no room list yet is said", p.text("#content"), "Cannot reach the house yet. Trying again.");
    rooms = () => ROOMS;
    await p.pass(10500);
    await p.readings(HALL());
    check("then the picture and the rooms, side by side where there is room", p.has("svg.fp") && p.one("#content").classList.contains("two"));
    const line = () => p.all(".rooms li").find(l => l.querySelector(".rname").words === "Hall").querySelector(".rtext").words;
    check("a room's line starts with a capital and has one and", /^[A-Z]/.test(line()) && (line().match(/ and /g) || []).length === 1, line());
    check("every mark in the key has words", p.all(".legend .key").every(k => k.words.length > 6));
    answer = () => FAILED;
    const q = await openPage("floorplan.html", { answer: house({ "rooms.json": ROOMS, floorPlan: () => answer() }) });
    check("a plan that did not come is not called one never drawn", /^The plan could not be shown The house did not send it\. This page goes on asking\./.test(q.text("#content")), q.text("#content").slice(0, 90));
    check("and the list is not squeezed into half the page", !q.one("#content").classList.contains("two"));
    answer = () => ({ ok: true, plan: null, error: "width is missing" });
    await q.pass(61000);
    check("a mistake in it is given", /There is a mistake in the plan on the Settings page: width is missing\./.test(q.text("#content")));
    answer = () => ({ ok: true, plan });
    await q.pass(61000);
    check("and it is drawn once it is right", q.has("svg.fp"));
});

// ── readings that have stopped ──────────────────────────────────────────────
// Winter, so the house's clock and UTC agree. Both windows were heard in the
// last hour, one with a shorter limit of its own, and so were the air sensor
// and the radiator.
await part("Readings that have stopped: every sensor is judged as it was last read, not hours later", async () => {
    const HOUR = 3600000, stamp = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
    const config = { serverTz: "Europe/London", contactSilent: { hours: 13, byDevice: { 22: 4 } } };
    const heard = mins => stamp(NOW - mins * 60000);
    const last = () => [
        dev(21, "Hall Window Contact Sensor", "Sensor", { deviceTypeId: "z2mContactSensor", states: { contact: true, lastSeen: heard(50) } }),
        dev(22, "Hall Door Contact Sensor", "Sensor", { deviceTypeId: "z2mContactSensor", states: { contact: true, lastSeen: heard(20) } }),
        dev(23, "Hall Temperature Sensor", "Sensor", { deviceTypeId: "z2mSensor", states: { temperature: 20.5, humidity: 50, lastSeen: heard(10) } }),
        dev(24, "Porch Door Contact Sensor", "Sensor", { deviceTypeId: "z2mContactSensor", states: { contact: true, lastSeen: heard(30) } }),
        dev(31, "Hall Radiator", "Thermostat", { setpointHeat: 18, states: { temperatureInput1: 17.4, temperatureSeenEpoch: NOW / 1000 - 600 } })];
    const rooms = { rooms: { Hall: { windows: [21, 22], sensors: [23], radiators: [31] } } };

    const night = await openPage("nightcheck.html", { config, answer: house({ nightCheck: { ok: true, setup: { openings: [21, 22], locks: [], garages: [] }, rev: 1 } }) });
    await night.readings(last());
    await night.pass(5000);
    const said = () => [night.text("#ans-title"), night.all("#n-first .d-state, #n-shut .d-state").map(e => e.words).join(", ")];
    checkEq("Night check, live", said(), ["Everything is shut.", "Shut. Heard 50 minutes ago, Shut. Heard 20 minutes ago"]);
    for (const [more, words] of [[5 / 60, "No reading has come for 5 minutes. It last read all shut at noon."], [55 / 60, "No reading has come for 1 hour. It last read all shut at noon."],
                                 [8, "No reading has come for 9 hours. It last read all shut at noon."], [5, "No reading has come for 14 hours. It last read all shut at noon yesterday."]]) {
        night.clock.sleep(more * HOUR);
        await night.pass(5000);
        checkEq(words.slice(20).split(".")[0], [...said(), night.text("#ans-line")], ["Cannot tell: the readings have stopped.", "Shut, Shut", words]);
    }
    await night.readings(last());
    checkEq("a sensor still silent when the readings come back is said to be", said(), ["Cannot tell if the house is shut.", "Not heard from since 11:10am yesterday, Not heard from since 11:40am yesterday"]);

    const plan = { width: 600, height: 600, rooms: [{ room: "Hall", points: [[0, 0], [600, 0], [600, 600], [0, 600]] }],
        openings: [{ id: 21, from: [0, 100], to: [0, 200] }, { id: 24, from: [0, 300], to: [0, 400] }], marks: [{ id: 22, at: [300, 500] }] };   // 24 is in no room's list
    const fp = await openPage("floorplan.html", { config, answer: house({ "rooms.json": rooms, floorPlan: { ok: true, plan } }) });
    await fp.readings(last());
    const shown = () => [fp.text(".rooms .rtext"), fp.all(".fp-opening.shut").length, fp.all(".fp-dev.unread").length, fp.all("p.note").length];
    const quiet = ["All quiet, 20.5\u00b0 and 50% humidity", 2, 0, 0];
    checkEq("Floor plan, live: the room, the openings on the wall, the sensor in its place, and no note", shown(), quiet);
    for (const more of [9, 5]) {
        fp.clock.sleep(more * HOUR);
        await fp.pass(60500);
        checkEq(`drawn again ${more} hours on, it is as it was`, shown(), quiet);
    }
    await fp.readings(last());
    checkEq("and says so of what is still silent when they come back", shown(), ["4 devices not reading", 0, 1, 2]);

    // Here the porch door is among the room's other sensors, not its windows.
    const hall = await room({ config }, { "rooms.json": { rooms: { Hall: { ...rooms.rooms.Hall, sensors: [23, 24] } } } });
    await hall.readings(last());
    const rows = () => [21, 22, 24, 23].map(id => row(hall, id)).map(r => (r.classList.contains("d-fault") ? "red: " : "") + r.querySelector(".d-txt .d-s").words + (r.querySelector(".d-end") ? " | " + r.querySelector(".d-end").words : ""));
    const live = [answer(hall), ...rows()];
    checkEq("a room, live", live, ["20.5\u00b0 in here. | 50% humidity and the windows and doors shut.",
        "Shut. Heard 50 minutes ago", "Shut. Heard 20 minutes ago", "Shut. Heard 30 minutes ago", " | 20.5\u00b0 50%"]);
    hall.clock.sleep(14 * HOUR);
    await hall.pass(5000);
    checkEq("drawn again fourteen hours on, its rows are as they were", rows(), live.slice(1));
    checkEq("and nothing is said of now", answer(hall), "Cannot tell: the readings have stopped. | It was 20.5\u00b0 in here at noon yesterday. What is below was read then.");
    await hall.readings(last());
    checkEq("until a new reading says otherwise", [answer(hall).split(" | ")[0], ...rows().map(r => r.split(" since ")[0])],
        ["Five things are not answering.", "red: Not heard from", "red: Not heard from", "red: Not heard from", "red: Not heard from"]);
});

await part("Colours and sizes a picture cannot be asked about", async () => {
    const css = f => read(f).match(/<style>[\s\S]*?<\/style>/g).join("\n");
    // the rules of a room's pictures: which stand in which media block of its own style
    const under = px => (css("room.html").split(`@media (max-width: ${px}px) {`)[1] || "").split("@media")[0];
    check("a room's pictures stand two across on a phone, as before, the first of an odd number across the width",
        /#g-cameras \.d-cams \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/.test(under(699))
        && /#g-cameras \.d-cams:is\(\[data-n="1"\], \[data-n="3"\], \[data-n="5"\]\) > :first-child \{ grid-column: 1 \/ -1; \}/.test(under(699)));
    check("on a larger screen no picture is under 220 px wide, and four stand two by two until they fit in one row",
        /\n#g-cameras \.d-cams \{ grid-template-columns: repeat\(auto-fit, minmax\(220px, 1fr\)\); \}/.test(css("room.html"))
        && /#g-cameras \.d-cams\[data-n="4"\] \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/.test(under(1199)));
    check("the key of the plan has a word for each kind of sensor", read("floorplan.html").includes('<i class="move"></i>Occupied, or movement</span>'));
    check("movement on the plan is the blue of on, in the picture and in its key", /\.fp-move\{fill:var\(--accent\)/.test(css("floorplan.html")) && /\.legend i\.move\{background:var\(--accent\)/.test(css("floorplan.html"))
        && /\.fp-dev\.motion\.on\{fill:var\(--accent\)/.test(css("floorplan.html")));
    // A line of 16 px text is 18 px at the least: 13 px above and below it makes 44.
    const tall = (f, rx) => { const m = rx.exec(css(f)); return !!m && Number(m[1]) >= 13; };
    check("a row that is a link is 44 px under a finger", /#n-seen a \{[^}]*min-height: 44px;/.test(css("nightcheck.html")) && tall("floorplan.html", /\.rooms a\{padding:(\d+)px 0\}\}/));
    for (const f of ["scenes.html"])           // a room and What's on say it in the row itself (test_room_page.mjs, test_whatson_page.mjs)
        check(`a press that failed is pale red with red words (${f})`, /\.dsh-act-error \.dsh-act-veil\s*\{[^}]*background: var\(--bad-tint\)[^}]*color: var\(--bad\)/.test(css(f)));
});

done();
