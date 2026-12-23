// Filename:    test_every_room.mjs
// Description: Every room (menu.html?g=rooms, 3.110.0), run whole: Home's tiles
//              for a made-up house under a sentence of Home's own words, when a
//              room was last moved in, and what the page says while nothing has
//              come, when the list of rooms does not come, when the readings
//              stop, to a guest, and before the house has answered. The words
//              have a test of their own (test_doors_view.mjs).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_every_room.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const NOW = Date.UTC(2026, 11, 22, 21, 0, 0), MIN = 60000;

const p2 = n => String(n).padStart(2, "0");
const wall = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; };
const thing = (id, name, on, type, states, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: type, class: /Light/.test(type) ? "indigo.DimmerDevice" : "indigo.SensorDevice", onState: on, states: Object.assign({ lastSeen: wall(NOW - MIN) }, states) }, o);
const ROOMS = { sig: "one", rooms: {
    Study: { lights: [10], motion: [1], windows: [4], sensors: [50], radiators: [], extras: [] }, "Living Room": { lights: [11], motion: [2], windows: [], sensors: [51], radiators: [], extras: [] },
    Shed: { lights: [], motion: [], windows: [], sensors: [], radiators: [], extras: [], doors: [{ deviceId: 40, openAction: 1, closeAction: 2 }] }, Attic: { extras: [30] } } };
const HOUSE = o => [thing(1, "Study Motion", false, "z2mMotionSensor", { occupancy: false }), thing(2, "Living Room Motion", false, "z2mMotionSensor", { occupancy: false }),
    thing(4, "Study Window", !!(o && o.open), "z2mContactSensor", { contact: !(o && o.open) }), thing(10, "Study Light", !!(o && o.lit), "z2mLight", {}), thing(11, "Living Room Light", false, "z2mLight", {}),
    thing(40, "Shed Door", null, "garageDoor", { doorState: "closed" }), thing(50, "Study Temperature", null, "z2mTemperature", { temperature: 17, sensorValue: 17 }, { sensorValue: 17 }), thing(51, "Living Room Temperature", null, "z2mTemperature", { temperature: 21, sensorValue: 21 }, { sensorValue: 21 })];
const record = (date, spans) => ({ ok: true, date, historyAgeSeconds: 0, builtAt: NOW / 1000 + 5, lanes: [{ key: "presence", devices: Object.entries(spans).map(([id, s]) => ({ id: Number(id), name: "x", spans: s })) }] });

async function open({ rooms = ROOMS, night = { ok: true, setup: { openings: [4], locks: [], garages: [40] }, rev: 1 }, days = {}, ...rest } = {}) {
    const at = { rooms, night, days };
    const page = await openPage("menu.html", { search: "?g=rooms", at: NOW, answer: (what, body) => /rooms\.json$/.test(what) ? at.rooms : what === "nightCheck" ? at.night
        : what === "timelineDay" ? at.days[body.date] || 503 : 404, ...rest });
    return Object.assign(page, { at,
        list: async devices => { await page.readings(devices); await page.pass(0); return page; },
        count: what => page.asked.filter(a => new RegExp(what).test(a[0])).length,
        says: () => [page.text("#ans-title"), page.text("#ans-line")],
        tiles: () => page.all("#n-rooms .d-room").map(t => t.words) });
}

/* ── an ordinary evening ─────────────────────────────────────────── */
{
    const p = await open({ days: { "2026-12-22": record("2026-12-22", { 1: [[430, 432]] }), "2026-12-21": record("2026-12-21", { 2: [[1290, 1300]] }) } });
    checkEq("before anything has come: the page's name, and nothing that is not so", [p.text(".d-over"), p.text("#ans-title"), p.one("header.topbar").hidden, p.has("#n-rooms .d-room")], ["Every room", "", true, false]);
    check("the title bar of the other two views is gone for the eye too", p.one("header.topbar").style.display === "none" && p.one("body").className === "rooms-page");
    await p.pass(2200);
    checkEq("after two seconds it says what it is doing", p.text("#ans-line"), "Asking the house");
    await p.list(HOUSE({ lit: true }));
    checkEq("the sentence: what stands out, then the doors in Home's words", p.says(), ["The Study light is on, and everything is shut.", "19.0\u00b0 indoors on average, from 17.0\u00b0 in the Study to 21.0\u00b0 in the Living Room."]);
    checkEq("a tile for every room, in the house's order", p.tiles(), ["Living Room 21.0\u00b0 Quiet since 9:40pm yesterday", "Shed All off", "Study 1 light on 17.0\u00b0 Quiet since 7:12am", "Attic 1 device"]);
    checkEq("each opens its room", p.all("#n-rooms a.d-room").map(a => a.getAttribute("href")), ["Living%20Room", "Shed", "Study", "Attic"].map(n => "room.html?room=" + n));
    checkEq("one question each for the rooms, the choice and the two days", ["rooms\\.json", "nightCheck", "timelineDay"].map(p.count), [1, 1, 2]);
    checkEq("nothing is sent to the house", p.commands, []);
    checkEq("the heading over the tiles is there for who cannot see that they are rooms", p.one("#n-rooms h2").outerHTML, '<h2 class="sr-only">Rooms</h2>');
    // a window is opened, somebody comes in
    const d = HOUSE({ lit: true, open: true });
    d[0].onState = true;
    await p.list(d);
    checkEq("a window open is said first", p.says()[0], "The study window is open, and the Study light is on.");
    const study = p.all("#n-rooms .d-room")[2];
    checkEq("and its room is pale red, with red words", [study.classList.contains("d-fault"), study.querySelector(".d-bad").words, study.words], [true, "Window open", "Study Window open, 1 light on 17.0\u00b0 Movement"]);
    await p.pass(3000);
    await p.list(HOUSE({ lit: true }));
    check("the page saw it go quiet itself: the time is that of the list, not of the record", /Quiet since 9pm$/.test(p.tiles()[2]), p.tiles()[2]);
    checkEq("no second record is asked for", p.count("timelineDay"), 2);
}
{
    const p = await open({ days: { "2026-12-22": record("2026-12-22", { 1: [[430, 432]], 2: [[500, 501]] }) } });
    await p.list(HOUSE());
    checkEq("yesterday is asked for only where today leaves a room without a time", p.asked.filter(a => a[0] === "timelineDay").map(a => a[1].date), ["2026-12-22"]);
}

{
    // Drawn up 40 seconds before this page looked, for another one: what happened in between is in neither.
    const old = Object.assign(record("2026-12-22", { 1: [[430, 432]], 2: [[500, 501]] }), { builtAt: NOW / 1000 - 40 });
    const p = await open({ days: { "2026-12-22": old } });
    await p.list(HOUSE());
    checkEq("a record from before the page looked is used", p.tiles()[2], "Study 17.0\u00b0 Quiet since 7:12am");
    p.at.days["2026-12-22"] = Object.assign(record("2026-12-22", { 1: [[430, 432], [1258, 1259]], 2: [[500, 501]] }), { builtAt: NOW / 1000 + 60 });
    for (let i = 0; i < 40; i++) { await p.pass(3000); await p.list(HOUSE()); }
    checkEq("and asked for once more, when the house has a newer one", [p.count("timelineDay"), p.tiles()[2]], [2, "Study 17.0\u00b0 Quiet since 8:59pm"]);
}

/* ── names as people type them ───────────────────────────────────── */
{
    const odd = `<img src=x onerror=1> & "Q's"`, rooms = { sig: "one", rooms: { [odd]: ROOMS.rooms.Study, "Living Room": ROOMS.rooms["Living Room"], [odd + " 2"]: { extras: [30] } } };
    const p = await open({ rooms, night: { ok: true, setup: null, rev: 1 } });
    await p.list(HOUSE({ lit: true, open: true }).map(d => ({ ...d, name: odd + " " + d.name })));
    checkEq("a name with markup in it stands as it was typed, and makes nothing of its own",
            [p.all("img").length, p.all("#n-rooms .d-room").filter(t => t.textContent.includes(odd)).length, p.all("#n-rooms a.d-room").map(a => decodeURIComponent(a.getAttribute("href").split("room=")[1])).includes(odd), p.says().map(t => t.toLowerCase().includes(odd.toLowerCase()))], [0, 2, true, [true, true]]);
}

/* ── nothing comes, or not all of it ─────────────────────────────── */
{
    const p = await open();
    await p.noAnswer();
    checkEq("the house does not answer: the shared words", p.says(), ["Cannot reach the house yet.", "Trying again."]);
    checkEq("and every room by its name, in the order it has when they are read", p.tiles(), ["Living Room Checking", "Shed Checking", "Study Checking", "Attic 1 device"]);
    checkEq("each still the way to its page", p.all("#n-rooms a.d-room").map(a => a.getAttribute("href")), ["Living%20Room", "Shed", "Study", "Attic"].map(n => "room.html?room=" + n));
    p.win.DashGate.reason = () => "stopped";
    await p.noAnswer();
    checkEq("while the plugin starts again: its own", p.says(), ["The dashboard is restarting.", "This page will fill in by itself."]);
    p.win.DashGate.reason = () => "";
    await p.list(HOUSE());
    checkEq("and it fills in by itself", [p.says()[0], p.tiles().length], ["Everything is shut, and no lights are on.", 4]);
}
{
    // The line has gone quiet: neither an answer nor an error.
    const p = await open();
    await p.pass(2500);
    checkEq("for three seconds the house may still answer", p.has("#n-rooms .d-room"), false);
    await p.pass(3000);
    checkEq("then the rooms stand there by name", p.tiles().length, 4);
    await p.list(HOUSE());
    checkEq("until they are read", p.tiles()[0], "Living Room 21.0\u00b0 Quiet");
}
{
    const p = await open({ rooms: 503 });
    await p.list(HOUSE());
    checkEq("the list of rooms did not come: said, without a code", [...p.says(), p.tiles()], ["Could not read the room list.", "Trying again.", []]);
    await p.pass(3100);
    checkEq("asked again after three seconds", p.count("rooms\\.json"), 2);
    p.at.rooms = ROOMS;
    await p.pass(10100);
    checkEq("and after ten more, and drawn when it comes", [p.count("rooms\\.json"), p.tiles().length, p.says()[0]], [3, 4, "Everything is shut, and no lights are on."]);
}
{
    const p = await open({ rooms: { rooms: {} } });
    await p.list(HOUSE());
    checkEq("no rooms yet: where to choose them", [...p.says(), p.one("#n-rooms a").getAttribute("href")], ["No rooms yet.", "Choose the folders that are rooms in Settings, under Rooms.", "settings.html"]);
    const g = await open({ rooms: { rooms: {} }, config: { apiKey: "", guestToken: "made-up" } });
    await g.list(HOUSE());
    checkEq("a guest cannot choose them, and is not sent there", [...g.says(), g.has("#n-rooms a")], ["No rooms yet.", "", false]);
}
{
    const p = await open({ config: { apiKey: "", guestToken: "made-up" } }), tried = [], send = p.win.DashUI.message;
    p.win.DashUI.message = (name, ...rest) => { tried.push(name); return send(name, ...rest); };
    await p.list(HOUSE({ open: true, lit: true }));
    checkEq("a guest sees the rooms", [p.says()[0], p.tiles().length], ["The Study light is on.", 4]);
    await p.pass(5 * MIN);
    checkEq("and nothing is asked that a guest may not ask, nor tried", [p.count("nightCheck"), p.count("timelineDay"), tried], [0, 0, []]);
}

/* ── before the house has answered, and after it has stopped ─────── */
{
    const kept = Object.assign(HOUSE({ lit: true }).map(d => ([4, 40].includes(d.id) ? Object.assign(d, { checking: true, onState: null, states: {} }) : d)), { kept: true, readAt: NOW - 2 * MIN });
    const p = await open({ stored: { dash_answer_height_rooms: "390:123" } }), box = p.one("#ans-title").parentNode;
    box.offsetHeight = 88;
    p._draw(kept);
    await p.pass(100);
    checkEq("the list the last page left: the rooms at once, and not a word about a door", [p.says(), p.tiles()], [["Checking the doors and windows.", "Asking the house"], ["Living Room 21.0\u00b0 Quiet", "Study 1 light on 17.0\u00b0 Quiet", "Shed Checking", "Attic 1 device"]]);
    checkEq("nor is the day's record asked for yet", p.count("timelineDay"), 0);
    checkEq("the place of the sentence is as high as on the last visit, so that nothing jumps when it comes", p.one("#ans-title").parentNode.style.minHeight, "123px");
    await p.list(HOUSE({ lit: true }));
    checkEq("then what the house says", p.says()[0], "The Study light is on, and everything is shut.");
    checkEq("and the height is kept for the next one, and is not made lower in this one", [box.style.minHeight, p.win.localStorage.getItem("dash_answer_height_rooms")], ["88px", "390:88"]);
    const other = await open({ stored: { dash_answer_height_rooms: "1440:60" } });
    check("but not the height of another width", !other.one("#ans-title").parentNode.style.minHeight);
}
{
    const p = await open({ days: { "2026-12-22": record("2026-12-22", { 1: [[430, 432]], 2: [[500, 501]] }) } });
    await p.list(HOUSE({ lit: true, open: true }));
    const before = p.tiles();
    await p.pass(36000);
    checkEq("half a minute without a reading: the sentence is withdrawn, in Home's words", p.says()[0], "Cannot tell: the readings have stopped.");
    checkEq("the tiles stay as they were read, and say when that was", [p.one("#n-rooms h2").outerHTML, p.tiles()], ["<h2>Rooms at 9pm</h2>", before]);
    await p.list(HOUSE({ lit: true }));
    checkEq("and all of it comes back", [p.says()[0], p.one("#n-rooms h2").getAttribute("class")], ["The Study light is on, and everything is shut.", "sr-only"]);
}
{
    const p = await open();
    await p.list(HOUSE());
    const gone = Object.assign(new Error("Showing the last known states"), { fromCache: true });
    await p.noAnswer(gone);
    checkEq("a list from a stopped plugin: no verdict from it, at once", p.says()[0], "Cannot tell: the readings have stopped.");
}
{
    const p = await open();
    await p.list(HOUSE());
    p.doc.hidden = true;
    p.clock.sleep(60 * MIN);
    await p.pass(6000);
    checkEq("nobody looks: nothing is drawn", p.says()[0], "Everything is shut, and no lights are on.");
    p.doc.hidden = false;
    p.doc.fire(p.doc.body, "visibilitychange");
    await p.pass(1000);
    checkEq("looked at again: what was read stands until the house has answered, five seconds at most", p.says()[0], "Everything is shut, and no lights are on.");
    await p.pass(5000);
    checkEq("then it is said that it is being asked", [p.says()[0], p.one("#n-rooms h2").words], ["Cannot tell yet: asking the house.", "Rooms at 9pm"]);
    await p.pass(30000);
    checkEq("and at last that it is old", p.says()[0], "Cannot tell: the readings have stopped.");
}

/* ── the list of rooms, changed while the page is open (F-014) ────── */
{
    const p = await open();
    let mark = "one";
    p.win.DashGate.rooms = () => mark;
    await p.list(HOUSE());
    await p.pass(11000);
    await p.list(HOUSE());
    checkEq("the same list is not asked for again", p.count("rooms\\.json"), 1);
    p.at.rooms = { sig: "two", rooms: { Den: ROOMS.rooms.Study } };
    mark = "two";
    await p.list(HOUSE());
    checkEq("a room renamed in Settings is here within one reading", [p.count("rooms\\.json"), p.tiles()], [2, ["Den 17.0\u00b0 Quiet"]]);
}

/* ── the choice of what is counted ───────────────────────────────── */
{
    const p = await open({ night: new Promise(() => {}) });
    await p.list(HOUSE({ open: true }));
    checkEq("while the choice is not known the sentence waits, and no room is red", [p.says()[0], p.has("#n-rooms .d-fault"), p.tiles().length], ["", false, 4]);
    await p.pass(5000);
    check("after four seconds every door counts, and it is said", /^The study window is open/.test(p.says()[0]) && /could not be read/.test(p.says()[1]), p.says().join(" / "));
    p.at.night = { ok: true, setup: { openings: [], locks: [], garages: [40] }, rev: 2 };
    await p.pass(5 * MIN);
    await p.list(HOUSE({ open: true }));
    check("and when it comes, only those that were chosen", /^Everything is shut/.test(p.says()[0]) && !p.has("#n-rooms .d-fault"), p.says().join(" / "));
}

/* ── the page it lives in ────────────────────────────────────────── */
{
    const MENU = read("menu.html"), its = MENU.match(/const FOR_ROOMS = \[([\s\S]*?)\]/)[1].match(/[\w-]+\.js/g);
    const added = async search => { const p = await openPage("menu.html", { search, html: MENU.replace("<script>", "<script>DashNav.sections = () => []; DashNav.SECTIONS = [];") });
        return p.all("script").filter(s => s.src).map(s => [s.src, s.async]); };
    checkEq("its scripts are loaded for this view alone, one after the other", [await added("?g=rooms"), await added("")], [its.map(f => [f, false]), []]);
    const row = async search => { const p = await openPage("menu.html", { search, html: MENU.replace("<script>", `<script>DashNav.sections = () => []; DashNav.SECTIONS = [];
        window.rowAt = []; DashNav.render = () => { rowAt.push(document.querySelectorAll("script").filter(s => s.src).length + (document.querySelector("header.topbar").hidden ? " hidden" : "") + (window.DashUI ? " late" : "")); };`) });
        return p.win.rowAt; };
    checkEq("the row of pages is put in with the sentence, before anything is loaded, so that it pushes nothing down", [await row("?g=rooms"), await row("")], [["0 hidden"], []]);
    check("a browser the house does not know gets the form on Home", /if \(!IndigoAPI\.isConfigured\(\)\) \{ location\.href = "index\.html"; return; \}/.test(read("every-room.js")));
    check("the list of rooms is asked for once: This screen, on the same page, does not ask as well", /view\(\) === "rooms"\) return;/.test(MENU));
    check("live by the rule Home has: half a minute", /DashUI\.liveness\(\{ staleAfterMs: STALE_MS \}\)/.test(read("doors-page.js")) && /const STALE_MS = 30000;/.test(read("doors-page.js")) && /<span data-dn-live><\/span>/.test(MENU));
}

done("every room");
