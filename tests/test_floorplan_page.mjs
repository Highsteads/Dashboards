// Filename:    test_floorplan_page.mjs
// Description: The Floor plan (floorplan.html, 3.114.0), run whole with a made-up
//              house: that the plan, its tiles, Every room and Home say one thing
//              of each room; what is told beneath the picture; and what the page
//              says with no plan, a wrong one, one that knows a room or a device
//              the house does not, one that comes late or not at all, to a guest,
//              and once the readings have stopped. The picture by itself, its
//              places and its sizes: test_floorplan_view.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_floorplan_page.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const NOW = Date.UTC(2026, 11, 22, 21, 0, 0), HOUR = 3600000;
const part = async (title, fn) => { console.log("\n" + title); try { await fn(); } catch (e) { check("the part ran", false, String(e && e.stack).split("\n").slice(0, 3).join(" ")); } };
const heard = new Date(NOW - 60000).toISOString().slice(0, 19).replace("T", " ");
const thing = (id, name, on, type, states, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: type, class: { z2mLight: "indigo.DimmerDevice", plug: "indigo.RelayDevice", trv: "indigo.ThermostatDevice" }[type] || "indigo.SensorDevice", onState: on,
    states: Object.assign({ lastSeen: heard }, states) }, o);
const air = (id, room, t) => thing(id, room + " Temperature", null, "z2mTemperature", { temperature: t, humidity: 52, sensorValue: t }, { sensorValue: t });
const valve = (id, name, t, more) => thing(id, name, null, "trv", Object.assign({ temperatureInput1: t, temperatureSeenEpoch: NOW / 1000 - 60, setpointHeat: 18, "valve-position": 0 }, more), { setpointHeat: 18 });

// Twelve rooms and what makes each hard: a fire, a dehumidifier, two valves, a
// wall thermostat, an inside door that stands open, a sensor that is dead.
const NAMES = ["Living Room", "Kitchen", "Dining Room", "Hall", "Study", "Bathroom", "Bedroom 1", "Bedroom 2", "Bedroom 3", "Larder", "Landing", "Shed"];
const ROOMS = { sig: "one", rooms: {
    "Living Room": { lights: [1, 2], fire: [3], sensors: [4] }, Kitchen: { lights: [5], sensors: [6] }, "Dining Room": { sensors: [7], windows: [8] }, Hall: { lights: [9], radiators: [10, 11] },
    Study: { radiators: [12] }, Bathroom: { sensors: [13], windows: [14] }, "Bedroom 1": { sensors: [15], motion: [16] }, "Bedroom 2": { radiators: [17] }, "Bedroom 3": { sensors: [18], plugs: [19] },
    Larder: { sensors: [20] }, Landing: { motion: [21] }, Shed: { lights: [22] }, Garden: { lights: [23] } } };
const HOUSE = () => [thing(1, "Living Room Lamp", true, "z2mLight"), thing(2, "Living Room Light", true, "z2mLight"), thing(3, "Living Room Fire", true, "plug", { measuredState: "on" }), air(4, "Living Room", 21.4), thing(5, "Kitchen Light", false, "z2mLight"), air(6, "Kitchen", 18.2),
    air(7, "Dining Room", 15.2), thing(8, "Dining Room Window", false, "z2mContactSensor", { contact: true }), thing(9, "Hall Light", true, "z2mLight"), valve(10, "Hall Door Radiator", 17.4), valve(11, "Hall Stairs Radiator", 18.6),
    thing(12, "Study Thermostat", null, "trv", { temperatureInput1: 24.3, temperatureSeenEpoch: NOW / 1000 - 60, setpointHeat: 20 }, { setpointHeat: 20 }), air(13, "Bathroom", 19), thing(14, "Bathroom Door", true, "z2mContactSensor", { contact: false }), air(15, "Bedroom 1", 17), thing(16, "Bedroom 1 Presence", true, "z2mOccupancySensor", { occupancy: true }),
    valve(17, "Bedroom 2 Radiator", 14.1), air(18, "Bedroom 3", 17.8), thing(19, "Bedroom 3 Dehumidifier Plug", true, "plug", { powerWatts: 180, curEnergyLevel: 180 }, { energyCurLevel: 180 }), thing(20, "Larder Temperature", null, "z2mTemperature", { temperature: 9 }, { errorState: "timeout" }),
    thing(21, "Landing Motion", false, "z2mMotionSensor", { occupancy: false }), thing(22, "Shed Light", false, "z2mLight"), thing(23, "Garden Light", true, "z2mLight")];
const at = (i) => [i % 4 * 250, Math.floor(i / 4) * 200];
const PLAN = { width: 1000, height: 600, rooms: NAMES.map((room, i) => { const [x, y] = at(i); return { room, points: [[x, y], [x + 250, y], [x + 250, y + 200], [x, y + 200]] }; }),
    openings: [{ id: 14, from: [260, 200], to: [340, 200] }, { id: 8, from: [600, 0], to: [700, 0] }] };
const NIGHT = { ok: true, setup: { openings: [8], locks: [], garages: [] }, rev: 1 };

async function open(o = {}) {
    const { name = "floorplan.html", at: more, ...rest } = o, has = Object.assign({ rooms: ROOMS, plan: { ok: true, plan: PLAN } }, more);
    const p = await openPage(name, { at: NOW, answer: what => (/rooms\.json$/.test(what) ? has.rooms : what === "floorPlan" ? has.plan : what === "nightCheck" ? NIGHT : what === "timelineDay" ? 503 : 404), ...rest });
    return Object.assign(p, { has_: has, list: async d => { await p.readings(d); await p.pass(0); return p; }, says: () => [p.text("#ans-title"), p.text("#ans-line")],
        tiles: () => p.all("#f-rooms .d-room").map(t => t.words), asks: what => p.asked.filter(a => a[0] === what).length, card: () => p.text("#f-plan .d-card") });
}

// The tiles of this page say the humidity too: without it they are Home's and Every room's.
const dry = html => html.replace(/,<\/span> <span>\d+% humidity<\/span>/g, "</span>");
await part("the plan, its tiles, Every room and Home say one thing", async () => {
    const p = await open({ width: 1440 }), every = await open({ name: "menu.html", search: "?g=rooms" });
    await p.list(HOUSE());
    await every.list(HOUSE());
    checkEq("the sentence is Every room's, and so is the line under it", p.says(), every.says());
    check("which names no page but answers", /lights? on|open|not answering/.test(p.says()[0]) && !/plan/i.test(p.says()[0]), p.says()[0]);
    const theirs = Object.fromEntries(every.all("#n-rooms .d-room").map(t => [t.querySelector(".d-b").words, t]));
    const mine = Object.fromEntries(p.all("#f-rooms .d-room").map(t => [t.querySelector(".d-b").words, t]));
    checkEq("every room has a tile here and there", Object.keys(mine).sort(), Object.keys(theirs).sort());
    // Every room says "Quiet since 9pm", where it knows, in the place of "Quiet".
    const bare = t => dry(t.outerHTML).replace(/<span class="[^"]*d-also[^"]*">.*?<\/span>/, "").replace('<span class="d-s d-dim"><span>Quiet</span></span>', "");
    checkEq("the same to the letter, but for the humidity and how long it has been quiet", Object.keys(mine).filter(n => bare(mine[n]) !== bare(theirs[n])), []);
    checkEq("in the order of the plan, then what is not on it under its own heading", [p.all("#f-rooms .d-room .d-b").map(b => b.words), p.all("#f-rooms h2").map(h => h.words)], [[...NAMES, "Garden"], ["Rooms", "Not on the plan"]]);
    // what the picture draws, against each tile
    const wrong = [];
    p.all("#f-plan .fp-link").forEach((a, i) => {
        const tile = mine[NAMES[i]], words = a.querySelectorAll("text").map(t => t.words).join(" "), figure = tile.querySelector(".d-big"), said = tile.querySelector(".d-dim").words.replace(/, \d+% humidity$/, "");
        if (!words.startsWith(NAMES[i])) wrong.push(NAMES[i] + " has no name");
        if (figure ? !words.includes(/[\d.]+\u00b0/.exec(figure.words)[0]) : /\d\u00b0/.test(words) && !/at radiators/.test(said)) wrong.push(NAMES[i] + " figure: " + words);
        if (figure && figure.classList.contains("d-dim") !== !!a.querySelector(".fp-grey")) wrong.push(NAMES[i] + " grey: " + words);
        if (!/^(Quiet|All off)$/.test(said) && !words.toLowerCase().includes(said.split(",")[0].toLowerCase())) wrong.push(NAMES[i] + " says " + words + " and its tile " + said);
        if (!a.getAttribute("aria-label").includes(said)) wrong.push(NAMES[i] + " is said as " + a.getAttribute("aria-label"));
    });
    checkEq("each room of the picture says what its tile says", wrong, []);
    const room = n => p.all("#f-plan .fp-link")[NAMES.indexOf(n)], cls = (n, s) => { const t = room(n).querySelector(s); return t ? t.getAttribute("class") : null; };
    checkEq("the tile says the humidity where a sensor measures it, last", ["Living Room", "Kitchen", "Study", "Larder"].map(n => mine[n].querySelector(".d-dim").words.replace(/\u00a0/g, " ")),
        ["Fire on, 2 lights on, 52% humidity", "Quiet, 52% humidity", mine.Study.querySelector(".d-dim").words, mine.Larder.querySelector(".d-dim").words]);
    check("and nowhere else", !/humidity/.test(mine.Study.words + mine.Larder.words + every.text("#n-rooms")));
    check("a cold room is blue, a thermostat's warm one red, a valve's grey", /t-cold/.test(room("Dining Room").innerHTML) && /t-hot/.test(room("Study").innerHTML) && cls("Bedroom 2", ".fp-temp") === "fp-temp fp-grey", cls("Bedroom 2", ".fp-temp"));
    check("the inside door that stands open is drawn open, and nothing is red for it", p.has(".fp-opening.open") && !p.has(".fp-opening.counts") && !p.has(".fp-room.open"));
    check("the room with a dead sensor has a dashed wall", /unread/.test(cls("Larder", ".fp-room")) && p.all(".fp-room.unread").length === 1);
    checkEq("which is named beneath, with the way to its room", [p.text("#f-plan p"), p.one("#f-plan p a").getAttribute("href")], ["Not answering: the larder temperature.", "room.html?room=Larder"]);
    const d = HOUSE();
    d[7].onState = true; d[7].states.contact = false;
    await p.list(d);
    check("a window that counts is red on its wall, and in the sentence", p.has(".fp-opening.counts") && /window is open/i.test(p.says()[0]), p.says()[0]);
    checkEq("nothing was sent to the house", [p.commands, every.commands], [[], []]);
});

await part("more that cannot be read than there is room to name", async () => {
    const p = await open(), dead = ids => p.list(HOUSE().map(d => (ids.includes(d.id) ? { ...d, errorState: "timeout" } : d)));
    await dead([1, 5, 9, 13, 15, 22]);
    check("six are named, and the rest are counted", /^Not answering: .* and 1 more\.$/.test(p.text("#f-plan p")) && p.all("#f-plan p a").length === 6, p.text("#f-plan p"));
    await dead([1, 5, 9, 13, 15]);
    check("six alone are all named", !/more/.test(p.text("#f-plan p")) && p.all("#f-plan p a").length === 6, p.text("#f-plan p"));
});

await part("a window made wider or narrower", async () => {
    const p = await open({ width: 390 });
    await p.list(HOUSE());
    const size = () => Number(/font-size="([\d.]+)"/.exec(p.one("svg.fp").innerHTML)[1]), was = size();
    p.doc.width = p.win.innerWidth = 1440;
    p.doc.fire(p.doc.body, "resize");
    checkIs("not while it is being drawn out", size(), was);
    await p.pass(300);
    check("then the words are measured for it anew", size() !== was, size() + " " + was);
});

await part("Home's tiles too", async () => {
    const p = await open();
    await p.list(HOUSE());
    const list = p.win.HomeView.rooms(structuredClone(HOUSE()), structuredClone(ROOMS), { nowMs: NOW, notRoomTemp: [], setup: NIGHT.setup });
    const html = dry(p.one("#f-rooms").innerHTML), differ = list.filter(r => !html.includes(/<span class="d-b d-s">.*?(?=<\/a>)/.exec(p.win.HomeView.roomTile(r))[0].replace(/ title="[^"]*"/, "")) && !r.marked).map(r => r.name);
    checkEq("they are HomeView's, for the same readings", differ, []);
});

await part("what the colours mean", async () => {
    const p = await open();
    await p.list(HOUSE());
    const fold = () => p.one('[data-fold="key"]');
    check("folded, and every mark has words", !fold().hasAttribute("open") && p.all('[data-fold="key"] li').length > 4 && p.all('[data-fold="key"] li').every(l => l.words.length > 6));
    check("with no degree in two colours", /Below 16\u00b0 is blue, 21\u00b0 or more amber, 24\u00b0 or more red\. Grey is read at a radiator, not in the room\./.test(fold().words), fold().words);
    check("water is not among them: nothing here can find it", !/Water/.test(fold().words));
    fold().setAttribute("open", "");
    p.doc.fire(fold(), "toggle");
    await p.list(HOUSE().map(d => (d.id === 5 ? { ...d, onState: true } : d)));
    check("opened, it stays open when the page is drawn again", fold().hasAttribute("open"));
});

await part("before the house has answered", async () => {
    let come, readings = new Promise(r => { come = r; });
    const p = await open({ at: { plan: readings } });
    await p.list(HOUSE());
    checkEq("the picture and the tiles come together: no tile stands where the picture will", [p.tiles().length, p.has("svg.fp")], [0, false]);
    come({ ok: true, plan: PLAN });
    await p.pass(0);
    check("then both", p.has("svg.fp") && p.tiles().length === 13);
    const late = await open({ at: { plan: new Promise(() => {}) } });
    await late.list(HOUSE());
    await late.pass(3200);
    check("a drawing that is late holds the tiles for three seconds and no more", late.tiles().length === 13 && !late.has("svg.fp"));
    const names = await open();
    await names.pass(3200);
    checkEq("with no reading: the names, and no figure or colour", [names.has("svg.fp"), names.has(".fp-temp"), names.has(".fp-room.lit"), names.has(".fp-opening"), names.tiles().slice(0, 2)], [true, false, false, false, ["Living Room", "Kitchen"]]);
    await names.noAnswer();
    checkIs("and why", names.says()[0], names.win.DashUI.noReadingWords().split(".")[0] + ".");
});

await part("a drawing that is not there, or not right", async () => {
    const none = await open({ at: { plan: { ok: true, plan: null } } });
    await none.list(HOUSE());
    checkEq("none yet: the sentence and the tiles are there all the same", [/on/.test(none.says()[0]), none.tiles().length, none.has("svg")&& none.has("svg.fp")], [true, 13, false]);
    check("and how to have one", /^No floor plan has been drawn yet\. It takes a list of outlines in Settings\. The guide shows how/.test(none.card()) && /docs\/pages\/floorplan\.md$/.test(none.one("#f-plan a.d-link").getAttribute("href")) && none.has('#f-plan a.d-btn[href="settings.html"]'), none.card());
    checkEq("with no heading for what is not on it", none.all("#f-rooms h2").map(h => h.words), ["Rooms"]);
    const wrong = await open({ at: { plan: { ok: true, plan: null, error: "floorPlan.width is missing." } } });
    await wrong.list(HOUSE());
    checkIs("a mistake is given as the plugin gives it", wrong.card(), "The drawing cannot be shown: floorPlan.width is missing. Mend it in Settings, under All the settings as text. Open Settings");
    wrong.has_.plan = { ok: true, plan: PLAN };
    await wrong.pass(61000);
    check("and it is drawn once it is right", wrong.has("svg.fp"));
    const part_ = { ...PLAN, rooms: [...PLAN.rooms.slice(0, 11), { room: "Attic", points: PLAN.rooms[11].points }], marks: [{ id: 999, at: [20, 580] }] };
    const some = await open({ at: { plan: { ok: true, plan: part_ } } });
    await some.list(HOUSE());
    checkEq("what the house does not know is told in one fold, shut", [some.one('[data-fold="mend"]').hasAttribute("open"), some.text('[data-fold="mend"] summary'), some.all('[data-fold="mend"] li').map(l => l.words)],
        [false, "Two things in the drawing need mending", ["No room has the name Attic.", "Device 999 is not in Indigo. It is drawn as one that is not answering."]]);
    checkEq("the outline is drawn, and leads nowhere", [some.all(".fp-room").length, some.all(".fp-link").length], [12, 11]);
    check("and a whole plan has no such fold", !wrong.has('[data-fold="mend"]'));
});

await part("a drawing that does not come", async () => {
    const lost = await open({ at: { plan: 503 } });
    await lost.list(HOUSE());
    await lost.pass(200);
    checkIs("it is said, and asked for again", lost.card(), "The drawing did not come. Trying again.");
    check("beside every tile", lost.tiles().length === 13);
    lost.has_.plan = { ok: true, plan: PLAN };
    await lost.pass(61000);
    check("and drawn when it comes", lost.has("svg.fp"));
    lost.has_.plan = 503;
    await lost.pass(121000);
    check("one that has come stays when the next question fails", lost.has("svg.fp") && !/did not come/.test(lost.text("#f-plan")));
});

await part("readings that have stopped", async () => {
    const p = await open();
    await p.list(HOUSE());
    const live = p.all("#f-plan .fp-link").map(a => a.getAttribute("aria-label")), told = () => (p.live.filter(l => l[1] && l[1].at).pop() || ["", {}])[1];
    check("the frame is told when the last reading came", told().stale === false && p.clock.now() - told().at < 1000, JSON.stringify(told()));
    p.clock.sleep(14 * HOUR);
    await p.pass(5000);
    checkIs("the sentence is that nobody can tell", p.says()[0], "Cannot tell: the readings have stopped.");
    checkEq("the picture is as it was, faded, and says from when", [p.all("#f-plan .fp-link").map(a => a.getAttribute("aria-label")).join() === live.join(), p.has("#f-plan .f-old"), p.text("#f-plan h2")], [true, true, "As it was at 9pm yesterday"]);
    checkEq("no door is drawn as if anybody knew", [p.all(".fp-opening.unsure").length, p.has(".fp-opening.open"), p.has(".fp-opening.shut")], [2, false, false]);
    check("nothing is called silent that was read then", !/Not answering/.test(p.text("#f-plan")));
    check("and the frame knows it is out of date", told().stale === true, JSON.stringify(told()));
});

await part("no rooms, no list of rooms, a guest and no key", async () => {
    const empty = await open({ at: { rooms: { sig: "x", rooms: {} } } });
    await empty.list(HOUSE());
    checkEq("no rooms chosen: Every room's words, and the way there", [empty.says(), empty.one("#f-rooms a").getAttribute("href"), empty.one("#f-plan").hidden], [["No rooms yet.", "Choose the folders that are rooms in Settings, under Rooms."], "settings.html", true]);
    const lost = await open({ at: { rooms: 503 } });
    await lost.list(HOUSE());
    await lost.pass(200);
    checkEq("the list did not come", lost.says(), ["Could not read the room list.", "Trying again."]);
    const guest = await open({ config: { guestToken: "guest-token", guestScreens: ["living-room"] } });
    checkEq("a guest is told so, and asks for nothing", [guest.says()[0], guest.one("#f-rooms a").getAttribute("href"), guest.asks("floorPlan"), guest.asks("nightCheck")], ["A guest cannot see the floor plan.", "menu.html?g=rooms", 0, 0]);
    const told = guest.text("body");
    await guest.pass(5000);
    checkEq("and is still told so when the time for the first devices is up", [guest.says()[0], guest.text("body")], ["A guest cannot see the floor plan.", told]);
});

await part("names as people type them", async () => {
    const odd = `<img src=x onerror=1> & "Q's"`, rooms = { sig: "one", rooms: { [odd]: ROOMS.rooms.Larder } };
    const p = await open({ at: { rooms, plan: { ok: true, plan: { ...PLAN, openings: [], rooms: [{ ...PLAN.rooms[0], room: odd }, { ...PLAN.rooms[1], room: odd + "2" }] } } } });
    await p.list(HOUSE().map(d => (d.id === 20 ? { ...d, name: odd } : d)));
    const words = p.all('#f-plan .fp-link, #f-plan g[role="img"]').map(a => a.getAttribute("aria-label"));
    check("and in what a room is called for a screen reader, a link or not", words.length === 2 && words[0].startsWith(odd + ". ") && words[1].startsWith(odd + "2"), JSON.stringify(words));
    checkEq("markup in a name stands as it was typed", [p.all("img").length, p.text('[data-fold="mend"] li').includes(odd + "2"), p.all("#f-plan p").some(x => /^Not answering: /.test(x.words))], [0, true, true]);
});

await part("the page about the picture", async () => {
    const page = read("floorplan.html"), style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
    check("beside the plan there are two tiles in a row, or one where a name would be broken in the middle", /@media \(min-width: 1100px\) \{[\s\S]*\n    \.f-two \.d-rooms \{ grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, max\(12rem, 50% - 4px\)\), 1fr\)\); \}/.test(style));
    check("a window or door not reading is drawn in the warning colour, in the picture and in its key", /\.fp-opening\.unread :is\(\.fp-glass, \.fp-jamb\) \{ stroke: var\(--warn\)/.test(style) && /\.f-key \.opening-unread \{[^}]*var\(--warn\)/.test(style));
    check("somebody there is the blue of on, in the picture and in its key", /\.fp-move \{ fill: var\(--accent\)/.test(style) && /\.f-key \.move \{ background: var\(--accent\)/.test(style) && /\.fp-dev\.motion\.on \{ fill: var\(--accent\)/.test(style));
    check("an opening's name can show on hover, and the room behind it still opens", /\.fp-opening \{ pointer-events: visibleStroke/.test(style));
    // A phone on its side is 340 px high: held to 78% of that, small rooms had no
    // space for their temperature (F-138). The words are measured for the size drawn.
    const drawn = Number((/\.fp \{[^}]*max-height: max\(78vh, (\d+)px\)/.exec(style) || [])[1]);
    const scale = (high, inner, wide) => vm.runInNewContext("const wideWindow = () => " + !!wide + ";" + page.match(/function planScale\(\) \{[\s\S]*?\n\}/)[0] + "; planScale()",
        { box: () => ({ clientWidth: inner }), window: { innerHeight: high, matchMedia: () => ({ matches: false }) }, plan: { width: 1000, height: 1000 }, Math });
    check("a phone on its side gets a plan of a useful height, and words measured for it", drawn >= 500 && Math.abs(scale(340, 844) - drawn / 1000) < 1e-9, drawn + " " + scale(340, 844));
    check("a tall window keeps it to 78%, a narrow one to its width", Math.abs(scale(1000, 844) - 0.78) < 1e-9 && Math.abs(scale(340, 442) - 0.4) < 1e-9);
    check("and a wide window to what is left under the sentence", /max-height: max\(420px, 100vh - 260px\)/.test(style) && Math.abs(scale(900, 1200, true) - 0.64) < 1e-9 && Math.abs(scale(600, 1200, true) - 0.42) < 1e-9);
});

done();
