#! /usr/bin/env node
// Filename:    test_find.mjs
// Description: Find (3.115.0), driven by the shipped files. What is found and
//              in what order; that every answer goes to a page that is there,
//              and a thing to a page that shows it; the box itself, with a
//              keyboard; what it says when the house does not answer, when
//              the plugin has stopped, to a guest and to a browser with no
//              key; that it never sends a command; and its button, "/" and
//              Cmd+K in the frame. Last, every kind of address it gives is
//              opened, and the row that is ringed there is the thing asked for.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_find.mjs   (exit 0 = pass)
import fs from "node:fs";
import path from "node:path";
import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read, PAGES } from "./lib/page.mjs";
import { frame } from "./lib/navpage.mjs";
import { devices, rooms } from "./lib/room_house.mjs";
import { NOW, HOUR, relay, lamp, stamp } from "./lib/controls.mjs";
import { open as openSystem, words } from "./lib/syspage.mjs";
import { settings } from "./lib/settings-house.mjs";

// What the room house has not: an access point, a thing in no room, a lock in no room, a sensor no page shows, an address in a name.
const MORE = [
    { id: 801, name: "Landing Access Point", class: "indigo.Device", deviceTypeId: "unifiAP", enabled: true, errorState: "", states: {} },
    relay(802, "Shed Pump", false), lamp(803, "Lamp by the caf\u00e9 192.0.2.44", 0),
    { id: 804, name: "Back Gate Lock", class: "indigo.RelayDevice", deviceTypeId: "zwLockType", enabled: true, errorState: "", onState: true, states: { lockState: "locked" } },
    { id: 805, name: "Rack Temperature", class: "indigo.SensorDevice", enabled: true, errorState: "", states: { sensorValue: 21 } },
    { id: 806, name: "Rack Humidity", class: "indigo.SensorDevice", enabled: true, errorState: "", states: { sensorValue: 40 } },
];
const LIST = [...devices, ...MORE];
const SCENES = { folders: [{ name: "Kitchen", folder: true, scenes: [{ id: 9501, name: "Cooking", about: "" }] }, { name: "", folder: false, scenes: [{ id: 9502, name: "Good night", about: "" }] }], hidden: 0 };
const CONFIG = { apiKey: "test", heatingControls: true };
const CAMERAS = { hosts: ["192.0.2.11"], names: { "192.0.2.11": "Kitchen Camera" } };
const HOUSE = ["dashboards-gate.js", "dashboard.js", "dashboards-action.js", "dashboards-controls.js", "nightcheck-view.js", "floorplan-view.js", "levoit-view.js", "room-view.js", "whatson-view.js"];

// Every page with the real frame and Find, and a house that answers as `says` has it.
async function open({ says = {}, config = CONFIG, cameras = CAMERAS, gate = "ok", fetchable = true, name = "menu.html", list = LIST, ...o } = {}) {
    const has = { "rooms.json": { rooms }, scenes: SCENES, ...says };
    // No page's own script: any page has the box, and this one has nothing else.
    const html = '<html><head></head><body><nav id="dash-nav" class="dash-nav"></nav><script src="dashboards-icons.js"></script><script src="dashboards-ui.js"></script><main class="d-page"></main></body></html>';
    const p = await openPage(name, { html, at: NOW, config, house: { getDevices: () => { if (has.devices instanceof Error) throw has.devices; return Object.assign(structuredClone(list), { readAt: p.clock.now() }); } }, ...o,
        answer: what => what in has ? has[what] : 404 });
    p.says = has;
    p.scripts = [];
    p.win.CAMERA_CONFIG = cameras;
    p.win.HTMLDialogElement = class { showModal() {} };
    p.win.MouseEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
    p.win.DashGate = { check: async () => gate, reason: () => gate === "down" ? "stopped" : "" };
    p.moved = [];
    const El = p.doc.body.constructor;
    // The stand-in's links do not go anywhere: where they would is kept.
    if (!El.prototype.goes) {
        El.prototype.goes = true;
        El.prototype.dispatchEvent = function (e) { if (e.type === "click") this.doc.press(this); else this.doc.fire(this, e.type, e); return true; };
        Object.defineProperty(El.prototype, "href", { configurable: true, get() { return new URL(this.getAttribute("href") || "", this.doc.base).href; }, set(v) { this.setAttribute("href", v); } });
    }
    p.doc.base = "http://192.0.2.10:8176/public/dashboards/" + name;
    delete p.win.DashNav;
    p.run(read("dashboards-nav.js"), "dashboards-nav.js");
    if (fetchable) for (const f of HOUSE) if (!/gate|^dashboard\.js/.test(f)) p.run(read(f), f);
    p.run(read("dashboards-find.js"), "dashboards-find.js");
    p.open = async from => { p.win.DashFind.open(from || null); await p.pass(10); };
    p.type = async text => { const i = p.one("#find-text"); i.value = text; p.doc.fire(i, "input"); await p.pass(10); };
    p.rows = () => p.all('#dash-find [role="option"]');
    p.names = () => p.rows().map(r => r.querySelector(".d-b").textContent);
    p.marked = () => p.rows().filter(r => r.getAttribute("aria-selected") === "true").map(r => r.querySelector(".d-b").textContent).join();
    p.said = () => p.one("#dash-find").words;
    return p;
}

console.log("\nevery page, by the name it has and the names it had");
{
    const p = await open(), F = p.win.DashFind, Nav = p.win.DashNav;
    await p.open();
    const first = async t => { await p.type(t); const r = p.rows()[0]; return r ? r.getAttribute("href") : null; };
    const wrong = [];
    for (const s of Nav.sections()) for (const g of s.pages) if (await first(g.alone) !== g.href) wrong.push(g.alone + " -> " + await first(g.alone));
    checkEq("each page's own name finds it first", wrong, []);
    const olds = [...Nav.sections().flatMap(s => s.pages), Nav.EVERY].flatMap(g => (g.old || []).map(o => [o, g.href]));
    check("there are old names to find", olds.length > 8, olds.length);
    const lost = [];
    for (const [o, href] of olds) { await p.type(o); if (!p.rows().some(r => r.getAttribute("href") === href)) lost.push(o); }
    checkEq("each name a page used to have finds it", lost, []);
    checkEq("and so do the addresses that only send you on",
            [await first("mains"), await first("savings"), await first("cost"), await first("laundry"), await first("presence"), await first("activity")],
            ["plugs.html", "money.html", "money.html", "energy.html", "timeline.html?view=nights", "timeline.html?view=diary"]);
    await p.type("graphs");
    checkEq("and the answer says that it was called that", p.rows()[0].words, "Chart a reading Used to be Graphs");
    await p.type("hub");
    checkEq("Home among them, that was the Hub", p.rows()[0].words, "Home Used to be Hub");
    await p.type("chart a reading");
    check("which it does not say of a page found by its own name", !/Used to be/.test(p.said()));
    const files = F.entries().map(e => e.href.replace(/[?#].*$/, "")).filter((f, i, all) => all.indexOf(f) === i);
    checkEq("every address is a page that is there", files.filter(f => !fs.existsSync(path.join(PAGES, f))), []);
}

console.log("\nwhat answers, and in what order");
{
    const p = await open(), F = p.win.DashFind;
    await p.open();
    const all = async t => { await p.type(t); return p.names(); };
    checkEq("every word typed must begin a word", [await all("kit isl"), await all("isl kit"), await all("itchen isl")], [["Kitchen Island Lamp", "Kitchen Island Presence Sensor"], ["Kitchen Island Lamp", "Kitchen Island Presence Sensor"], ["Every page"]]);
    checkEq("more than one of a thing finds the one: lamps, plugs, a room before it", [(await all("kitchen lamps")).includes("Kitchen Island Lamp"), await all("kettle plugs"), await all("kitchen lamsp")], [true, await all("kettle plug"), ["Every page"]]);
    for (const [a, b] of [["access point", "access points"], ["left window", "left windows"], ["leak sensor", "leak sensors"]]) checkEq(b, await all(b), await all(a));
    check("capitals, accents, hyphens and apostrophes do not matter", (await all("CAFE")).join() === "Lamp by the caf\u00e9" && (await all("wifi"))[0] === (await all("wi-fi"))[0] && (await all("whats on"))[0] === "What\u2019s on");
    checkEq("a name with an address in it is given without it, and is found by it", [await all("192.0.2.44")], [["Lamp by the caf\u00e9"]]);
    await p.type("kitchen");
    checkEq("a room by its whole name comes first, and its things after", [p.names()[0], p.rows()[0].getAttribute("href")], ["Kitchen", "room.html?room=Kitchen"]);
    check("five of a kind, then a row for all of them", p.names().includes(p.names().find(n => /^All \d+ things$/.test(n))) && p.names().filter(n => /^Kitchen ./.test(n)).length === 5, p.names().join("|"));
    const many = p.rows().find(r => r.getAttribute("data-all") === "things"), n = Number(/\d+/.exec(many.words)[0]);
    await p.press(many);
    checkEq("which shows them all, the first of them marked, and the box still has the keyboard", [p.rows().length, p.marked() === p.names()[0], p.doc.activeElement.id], [Math.min(n, 40), true, "find-text"]);
    check("and with that many the rest is told, not left out in silence", n <= 40 || /The first 40 of \d+\. Type more of the name\./.test(p.said()));
    await p.type("kitchen");
    check("typed again, every kind is shown again", p.all("#dash-find h2").length > 1 && p.rows().length < 20, p.rows().length);
    checkEq("a scene by its name, and by its folder", [await all("good night"), (await all("cooking"))[0]], [["Good night"], "Cooking"]);
    check("a scene goes to its row on Scenes, and says that it is one", (await all("cooking"), p.rows()[0].getAttribute("href") === "scenes.html#a-9501" && p.rows()[0].words === "Cooking Kitchen, scene"));
    checkEq("the same thing is given once", F.entries().filter(e => e.group === "things").map(e => e.name).filter((x, i, a) => a.indexOf(x) !== i), []);
}

console.log("\na thing goes to a page that has a row for it");
{
    const p = await open(), F = p.win.DashFind;
    await p.open();
    const to = Object.fromEntries(F.entries().filter(e => e.group === "things").map(e => [e.name, [e.href, e.line]]));
    checkEq("a lamp, a plug, a window, a sensor: its row in its room", [to["Kitchen Island Lamp"], to["Kitchen Kettle Plug"], to["Kitchen Left Window Contact Sensor"], to["Kitchen Under Sink Leak Sensor"]],
            [["room.html?room=Kitchen#d-102", "Kitchen, light"], ["room.html?room=Kitchen#d-150", "Kitchen, plug"], ["room.html?room=Kitchen#d-120", "Kitchen, window"], ["room.html?room=Kitchen#d-163", "Kitchen, sensor"]]);
    checkEq("a fan is not called a light", to["Kitchen Extractor Fan"][1], "Kitchen, fan");
    checkEq("a radiator: itself, on Heating", to["Kitchen Window Radiator"], ["heating.html?zone=110", "Kitchen, radiator"]);
    checkEq("a garage door by the name its room gives it", to["Garage Door"], ["room.html?room=Garage#d-301", "Garage, door"]);
    checkEq("a camera: the Cameras page at that one", to["Kitchen Camera"], ["cameras.html?camera=192.0.2.11", "Camera"]);
    checkEq("an access point: its own page", to["Landing Access Point"], ["wifi-ap.html?id=801", "Access point"]);
    checkEq("what is in no room and can be switched: What\u2019s on", to["Shed Pump"], ["active.html#d-802", "Switch"]);
    checkEq("a lock in no room: Night check", to["Back Gate Lock"], ["nightcheck.html#d-804", "Lock"]);
    // The room's own function draws the page and Find both: a thing found in a room is one that the page lists.
    const drawn = {};
    for (const r of Object.keys(rooms)) p.win.RoomView.read(r, rooms[r], LIST, { now: NOW }).groups.forEach(g => g.items.forEach(x => { if (x.d) (drawn[r] ||= new Set()).add(Number(x.d.id)); }));
    const inRooms = F.entries().map(e => /^room\.html\?room=([^#]+)#d-(\d+)$/.exec(e.href)).filter(Boolean);
    check("things are found in rooms at all", inRooms.length > 50, inRooms.length);
    checkEq("and each is one its room's page draws", inRooms.filter(m => !drawn[decodeURIComponent(m[1])].has(Number(m[2]))).map(m => m[0]), []);
    // More than one of a thing: the whole word, less what makes it so, and no word that only begins that way.
    for (const [typed, name] of [["kettle plugs", "Kitchen Kettle Plug"], ["landing access points", "Landing Access Point"]]) { await p.type(typed); checkEq("\u201c" + typed + "\u201d finds one", p.names(), [name]); }
    await p.type("kits kettle");
    check("a plural is of the whole word, not of its beginning", !p.names().includes("Kitchen Kettle Plug"), p.names());
    await p.type("rack temp");
    check("a thing that no page has a row for is said to be so", /\u201cRack Temperature\u201d is in Indigo, but it has no row of its own on a page here\./.test(p.said()), p.said());
    await p.type("rack");
    check("two are told as two", /\u201cRack Humidity\u201d and one more are in Indigo, but they have no rows/.test(p.said()), p.said());
    checkEq("with a way on to every page", p.rows().map(r => r.getAttribute("href")), ["menu.html"]);
    await p.type("zzz");
    check("and one that is not there at all", /Nothing here is called \u201czzz\u201d\./.test(p.said()));
    await p.type("<b>x</b>");
    check("what is typed is shown as typed, and is no markup", p.said().includes("\u201c<b>x</b>\u201d") && !p.one("#find-say").querySelector("b"));
}

console.log("\nthe parts of Settings and of This screen");
{
    const p = await open(), F = p.win.DashFind;
    await p.open();
    await p.type("text size");
    checkEq("Text size: This screen", [p.names()[0], p.rows()[0].getAttribute("href")], ["Text size", "menu.html#screen"]);
    await p.type("guests");
    checkEq("a part of Settings: at that part", p.rows().map(r => r.getAttribute("href")), ["settings.html#guests"]);
    const menu = read("menu.html");
    checkEq("every row of This screen that is named is on the page", F.SCREEN.map(r => r.name).filter(n => !menu.includes(n) && !read("dashboards-ui.js").includes(n)), []);
    const form = path.join(PAGES, "settings-form.js");
    if (fs.existsSync(form)) {
        const list = [...fs.readFileSync(form, "utf8").match(/const PARTS = \[([\s\S]*?)\n\s*\];/)[1].matchAll(/key: "([^"]+)", name: "([^"]+)"/g)].map(m => [m[1], m[2]]);
        checkEq("the parts are those of Settings, by the names they have there", F.PARTS.map(x => [x.hash, x.name]), list);
    } else check("the parts of Settings each have an address and a name", F.PARTS.length === 16 && F.PARTS.every(x => /^[a-z-]+$/.test(x.hash) && x.name));
}

console.log("\nthe box, with a keyboard");
{
    const p = await open(), more = p.one(".dn-more");
    await p.open(more);
    checkEq("it opens with the cursor in it", [p.one("#dash-find").open, p.doc.activeElement.id], [true, "find-text"]);
    check("a label that is seen, and a Close with its word", p.one("#dash-find label").textContent === "Find a page, a room or a thing" && p.one("#dash-find .d-btn").textContent === "Close");
    check("empty, it says what to do and gives the pages near this one", /Type part of a name\./.test(p.said()) && p.rows().length >= 8);
    checkEq("and nothing is marked, so Enter alone goes nowhere", [p.marked(), (await p.key("#find-text", "Enter"), p.went)], ["", ""]);
    await p.type("kitchen");
    checkEq("the first answer is marked as you type", p.marked(), "Kitchen");
    const down = async n => { for (let i = 0; i < n; i++) await p.key("#find-text", "ArrowDown"); return p.marked(); };
    const names = p.names();
    checkEq("down goes to the next", await down(1), names[1]);
    checkEq("the box says which it is, for a screen reader", p.one("#find-text").getAttribute("aria-activedescendant"), p.rows()[1].id);
    checkEq("round from the last to the first", await down(names.length - 1), names[0]);
    await p.key("#find-text", "ArrowUp");
    checkEq("and back round", p.marked(), names[names.length - 1]);
    await p.type("cooking");
    await p.key("#find-text", "Enter");
    checkEq("Enter goes to the marked one, and the box is gone", [p.went, p.has("#dash-find")], ["scenes.html#a-9501", false]);

    const q = await open(), from = q.one(".dn-more");
    from.rect = { left: 0, top: 0, right: 9, bottom: 9, width: 9, height: 9 };
    await q.open(from);
    await q.type("kit");
    const e = await q.key("#find-text", "Escape");
    checkEq("Escape shuts it at once, and the button that opened it has the keyboard again", [q.has("#dash-find"), q.doc.activeElement === from, e.defaultPrevented], [false, true, true]);
    await q.open(from);
    checkEq("opened again it is empty", q.one("#find-text").value, "");
    await q.press(q.all("#dash-find .d-btn").find(b => b.textContent === "Close"));
    check("Close shuts it", !q.has("#dash-find"));
    await q.open(from);
    q.doc.fire(q.one("#dash-find"), "pointerdown"); q.doc.fire(q.one("#dash-find"), "click");
    check("so does a press beside it", !q.has("#dash-find"));
    await q.open(from);
    q.doc.fire(q.one("#find-text"), "pointerdown"); q.doc.fire(q.one("#dash-find"), "click");
    check("but not a word marked with the mouse that ends beside it", q.has("#dash-find"));
    await q.type("kit");
    checkEq("a screen reader hears nothing while the typing goes on", q.one("#dash-find [role=\"status\"]").textContent, "");
    await q.pass(600);
    check("and how many when it stops", /^\d+ found$/.test(q.one("#dash-find [role=\"status\"]").textContent), q.one("#dash-find [role=\"status\"]").textContent);
}

console.log("\nit asks when it is opened, only reads, and keeps nothing");
{
    const p = await open({ name: "menu.html" });
    const before = p.asked.length, kept = {};
    checkEq("nothing is asked for it before", p.asked.filter(a => /rooms\.json|scenes/.test(a[0])).length, 0);
    const set = p.win.localStorage.setItem; p.win.localStorage.setItem = (k, v) => { kept[k] = v; set(k, v); };
    await p.open();
    await p.type("kitchen kettle");
    await p.key("#find-text", "Enter");
    await p.open();
    checkEq("the rooms and the scenes, once each, and what Night check counts, for a lock in no room", p.asked.slice(before).map(a => a[0]).sort(), ["nightCheck", "rooms.json", "scenes"]);
    const none = await open({ list: LIST.filter(d => d.id !== 804) });
    await none.open();
    checkEq("which a house without such a lock is not asked", none.asked.map(a => a[0]).sort(), ["rooms.json", "scenes"]);
    checkEq("the device list once, and nothing else of the house", p.reads.map(r => r[0]).filter(r => r === "getDevices").length, 1);
    checkEq("no command", p.commands, []);
    checkEq("what was typed is not kept", Object.values(kept).concat(Object.keys(kept)).filter(v => /kettle/i.test(v)), []);
    check("nor sent", !JSON.stringify(p.asked).includes("kettle"));
    p.one("#dash-find").close();
    await p.pass(11 * 60000);
    await p.open();
    checkEq("ten minutes on it asks again", p.asked.slice(before).filter(a => a[0] === "rooms.json").length, 2);
    const src = read("dashboards-find.js").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    check("there is no word for a command in it", !/DashAction\.|turnOn|turnOff|toggle\(|executeAction|runScene|\.command\(|setBrightness/.test(src));
}

console.log("\nwhen the house does not answer");
{
    const down = new Error("Network error: Failed to fetch");
    let p = await open({ says: { devices: down } });
    await p.open();
    await p.type("money");
    check("pages and settings are there all the same, and it says that that is all", p.rows()[0].getAttribute("href") === "money.html" && /The house did not answer, so only pages and settings are listed\./.test(p.said()), p.said());
    await p.type("fridge");
    check("a thing's name then gets no answer that it cannot stand by", /No page or setting is called \u201cfridge\u201d\./.test(p.said()) && !/Nothing here/.test(p.said()) && /only pages and settings are listed/.test(p.said()), p.said());
    delete p.says.devices;
    await p.press(p.button("Try again"));
    await p.type("kettle");
    check("Try again asks again", p.names()[0] === "Kitchen Kettle Plug" && !/did not answer/.test(p.said()), p.said());

    p = await open({ gate: "down" });
    const asked = p.asked.length;
    await p.open();
    checkEq("a plugin that has stopped is asked nothing", [p.asked.length - asked, p.reads.filter(r => r[0] === "getDevices").length], [0, 0]);
    check("and it is said", /so only pages and settings are listed\./.test(p.said()), p.said());

    p = await open({ says: { "rooms.json": 500 } });
    await p.open(); await p.type("shed pump");
    check("without the room list the rest is there, and that is said", p.names()[0] === "Shed Pump" && /The rooms could not be read, so some things are not listed\./.test(p.said()), p.said());
    p = await open({ says: { "rooms.json": 404 } });
    await p.open(); await p.type("shed pump");
    check("a house that has set up no rooms is no fault", p.names()[0] === "Shed Pump" && !/could not/.test(p.said()));
    p = await open({ says: { scenes: 500 } });
    await p.open(); await p.type("kettle");
    check("nor the scenes: said, and the rest is there", /The scenes could not be read, so they are not listed\./.test(p.said()) && p.names().length === 1);

    // While it is still asking.
    p = await open();
    let answer; p.house.getDevices = () => new Promise(r => { answer = () => r(Object.assign(structuredClone(LIST), { readAt: NOW })); });
    await p.open(); await p.type("kitchen");
    check("while it waits it says so, and does not say that nothing is called that", /Looking through the things in the house\./.test(p.said()) && !/Nothing here is called/.test(p.said()));
    answer(); await p.pass(10);
    check("and the answers come in under what was typed", p.names()[0] === "Kitchen" && !/Looking/.test(p.said()));
}

console.log("\na guest, and a browser with no key");
{
    let p = await open({ config: { guestToken: "made-up" }, says: { scenes: new Error("a guest must not ask") } });
    await p.open();
    checkEq("a guest is not given scenes, and they are not asked for", [p.asked.some(a => a[0] === "scenes"), p.win.DashFind.entries().some(e => e.group === "scenes")], [false, false]);
    checkEq("nor Settings, only This screen", [...new Set(p.win.DashFind.entries().filter(e => e.group === "settings").map(e => e.href))], ["menu.html#screen"]);
    const hidden = ["settings.html", "alerts.html", "scenes.html"].filter(h => p.win.DashNav.sections().some(s => s.pages.some(g => g.href === h)));
    checkEq("no page that a guest is not offered", p.win.DashFind.entries().filter(e => !hidden.length && /^(settings|alerts|scenes)\.html/.test(e.href)), []);
    await p.type("rack temperature");
    check("and is not told that there is more", /Nothing here is called/.test(p.said()) && !/in Indigo/.test(p.said()));

    p = await open({ config: { apiKey: "", guestToken: "" } });
    const asked = p.asked.length;
    await p.open(); await p.type("kitchen");
    checkEq("with no key the house is not asked", p.asked.length - asked, 0);
    checkEq("and pages are what there is", [...new Set(p.win.DashFind.entries().map(e => e.group))], ["pages"]);
    await p.type("fridge");
    check("so it speaks for the pages alone", /No page is called \u201cfridge\u201d\./.test(p.said()), p.said());
}

console.log("\nits files");
{
    const p = await open();
    checkEq("the files that work out the rows, in the order the pages load them", [...p.win.DashFind.FILES], HOUSE);
    checkEq("each is there", HOUSE.filter(f => !fs.existsSync(path.join(PAGES, f))), []);
    // On a page without them their names meet the page's own: two of one name at the top level and neither file would run.
    const tops = f => [...read(f).matchAll(/^(?:const|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
    const own = new Set(HOUSE.flatMap(tops)), clash = [];
    for (const f of fs.readdirSync(PAGES).filter(x => x.endsWith(".html"))) {
        const html = read(f);
        if (!html.includes("dash-nav")) continue;
        const has = HOUSE.filter(h => html.includes(`src="${h}"`));
        const missing = HOUSE.filter(h => !has.includes(h)).flatMap(tops);
        for (const s of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g))
            for (const m of s[1].matchAll(/^ {0,4}(?:const|let|class|var|function|async function)\s+([A-Za-z_$][\w$]*)/gm)) if (missing.includes(m[1])) clash.push(f + " " + m[1]);
    }
    checkEq("no page has a name of its own that one of them needs", clash, []);
    check("and there are names to compare", own.has("IndigoAPI"));
}

console.log("\nin the frame");
{
    const D = { HTMLDialogElement: class { showModal() {} }, clearTimeout() {} };
    const f = o => { const p = frame(o); return p; };
    // The stand-in window gets its dialog before the frame is built through `win`.
    const p = f({ win: D });
    const find = p.one(".dn-find");
    check("a button with its word, after the house\u2019s name", find.tagName === "BUTTON" && /^Find/.test(find.textContent) && p.nav.children[1] === find && find.getAttribute("aria-haspopup") === "dialog");
    check("the first row of More says what it finds", p.one("#dash-more").children[0].textContent === "Find a page, a room or a thing");
    const opened = []; p.win.DashFind = { open: x => opened.push(x) };
    p.press(find);
    checkEq("a press opens it, and says who asked", [opened.length, opened[0] === find], [1, true]);
    const more = p.one(".dn-more");
    p.press(more); p.press(p.one("#dash-more .dn-seek"));
    checkEq("from More, that shuts, and More has the keyboard back", [p.one("#dash-more").hidden, opened[1] === more], [true, true]);
    const key = (k, o = {}) => { const n = opened.length; let took = false; p.doc.listeners.keydown.forEach(h => h({ key: k, preventDefault() { took = true; }, ...o })); return [opened.length - n, took]; };
    checkEq("the / key", key("/"), [1, true]);
    checkEq("with Shift, as on a German keyboard", key("/", { shiftKey: true }), [1, true]);
    checkEq("Control and K, Command and K on a Mac", [key("k", { ctrlKey: true }), key("k", { metaKey: true }), key("k")], [[1, true], [0, false], [0, false]]);
    const mac = f({ win: { ...D, navigator: { platform: "MacIntel" } } }), seen = []; mac.win.DashFind = { open: x => seen.push(x) };
    mac.doc.listeners.keydown.forEach(h => { h({ key: "k", metaKey: true, preventDefault() {} }); h({ key: "k", ctrlKey: true, preventDefault() {} }); });
    checkEq("on a Mac Control and K stays the end of a line", seen.length, 1);
    for (const [tag, type, want] of [["INPUT", "text", 0], ["TEXTAREA", "", 0], ["SELECT", "", 0], ["INPUT", "checkbox", 1], ["BUTTON", "", 1]]) {
        p.doc.activeElement = { tagName: tag, type };
        checkEq(`/ while ${tag.toLowerCase()} ${type} has the keyboard: ${want ? "opens" : "is a letter"}`, key("/")[0], want);
    }
    p.doc.activeElement = { tagName: "DIV", isContentEditable: true };
    checkEq("nor in words that can be edited", key("/")[0], 0);
    p.doc.activeElement = null;
    const night = p.doc.createElement("div"); night.id = "dash-night"; p.body.appendChild(night);
    checkEq("nor over the night clock", key("/")[0], 0);
    p.body.removeChild(night);
    const sheet = p.doc.createElement("dialog"); sheet.setAttribute("open", ""); p.body.appendChild(sheet);
    checkEq("nor over another box", key("/")[0], 0);

    // The file is fetched when it is first wanted.
    const q = f({ win: D }), b = q.one(".dn-find");
    q.press(b);
    const s = q.body.children.filter(n => n.tagName === "SCRIPT");
    checkEq("the file is asked for at the first press, once", [s.length, s[0].src, (q.press(b), q.body.children.filter(n => n.tagName === "SCRIPT").length)], [1, "dashboards-find.js", 1]);
    check("and a page is not loaded again for want of it", s[0].hasAttribute("onerror"));
    let got = 0; q.win.DashFind = { open: () => got++ };
    s[0].listeners.load.forEach(h => h());
    checkEq("it opens when it has come", got, 1);
    const r = f({ win: D }); r.press(r.one(".dn-find"));
    r.body.children.find(n => n.tagName === "SCRIPT").listeners.error.forEach(h => h());
    checkEq("when it cannot be had the button is a link to Every page", [r.one(".dn-find").tagName, r.one(".dn-find").href], ["A", "menu.html"]);
    const old = f({});
    checkEq("and in a browser too old for it", [old.one(".dn-find").tagName, old.one(".dn-find").href], ["A", "menu.html"]);
    check("Every page has it in its head", /data-dn-find/.test(read("menu.html")));
    check("but not beside the one in the list or the rail, from 700 px up", /@media \(min-width: 700px\) \{ body:has\(\.dash-nav \.dn-find\) \[data-dn-find\] \{ display: none; \}/.test(read("dashboards-chrome.css")));
    check("Home has no button of its own for it: its layout is settled", !/data-dn-find|dn-seek/.test(read("index.html")));
}

console.log("\nfrom every answer to the row it leads to");
{
    const lock = (id, name, state) => ({ ...LIST.find(d => d.id === 804), id, name, onState: state === "locked", states: { lockState: state } });
    const quiet = d => ({ ...d, states: { ...d.states, availability: "offline" }, lastChanged: stamp(NOW - 5 * HOUR) });
    const plug = (id, name, on, w) => relay(id, name, on, w == null ? {} : { curEnergyLevel: w });
    // In no room, and one at least for each group that What's on draws, some of them long enough to be folded.
    const ALONE = [plug(820, "Attic Router Plug", true, 9), plug(821, "Attic Freezer Plug", false, 0), plug(822, "Attic Hub Plug", true, 4), plug(823, "Attic Pump Plug", true, 3), plug(824, "Attic Clock Plug", true, 2),
        lamp(830, "Attic Lamp", 40), relay(831, "Porch Lantern Light", true), quiet(relay(832, "Attic Tool Plug", false)), plug(833, "Attic Heater Plug", true, 900), plug(834, "Attic Charger Plug", true, 0),
        ...Array.from({ length: 16 }, (_, i) => relay(840 + i, "Barn Socket " + (i + 1), false)), ...Array.from({ length: 16 }, (_, i) => lamp(860 + i, "Barn Lamp " + (i + 1), 50)),
        lock(805 + 5, "Side Gate Lock", "jammed"), lock(811, "Shed Lock", "unlocked"), lock(812, "Coal Hole Lock", "locked"),
        { id: 813, name: "Yard Garage Door", class: "indigo.Device", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "closed" } }];
    const HERE = [...LIST, ...ALONE], byId = Object.fromEntries(HERE.map(d => [d.id, d]));
    // Three to a row, one that opens a door and one that shuts it, one alone, and those of no folder.
    const RUNS = { ok: true, hidden: 0, folders: [...SCENES.folders.slice(0, 1), { name: "Garage", folder: true, scenes: [{ id: 9001, name: "Garage Open", about: "" }, { id: 9002, name: "Garage Close", about: "" }] },
        { name: "Sun Room", folder: true, scenes: [{ id: 9511, name: "Fan Off", about: "" }, { id: 9512, name: "Fan 33%", about: "" }, { id: 9513, name: "Fan On", about: "" }] }, ...SCENES.folders.slice(1)] };
    // The Coal Hole's lock is not among those that Night check counts here.
    const NIGHT = { ok: true, rev: "1", setup: { openings: [], locks: [804, 810, 811], garages: [813] } };
    const config = { ...CONFIG, mustStayOn: [820, 821, 822, 823, 824], recordings: false };
    const says = { scenes: RUNS, nightCheck: NIGHT }, answer = what => ({ "rooms.json": { rooms }, evoHomeStatus: { ok: false }, ...says }[what] ?? 404);
    const entriesOf = async more => { const p = await open({ list: HERE, says, config: { ...config, ...more } }); await p.open(); p.lost = async t => { await p.type(t); return p.said(); }; return p; };
    const p = await entriesOf({}), all = p.win.DashFind.entries();

    // One page for each address before the "#", and then each row of it in turn, as when the address changes under a page.
    const kinds = {}, lost = [], WIDE = { width: 390, media: q => /max-width: (699|1099)px/.test(q) };
    const label = r => { const n = r.querySelector(".d-b, .d-name"); return n ? n.words : r.words; };
    async function walkRows(file, list, before) {
        const at = list[0].href, search = (/\?[^#]*/.exec(at) || [""])[0], hash = h => (/#.*/.exec(h) || [""])[0];
        const page = await openPage(file, { search, hash: hash(at), at: NOW, config, answer, ...WIDE });
        await page.readings(HERE);
        await page.pass(5000);
        await page.readings(HERE);
        if (before) await before(page);
        for (const [i, e] of list.entries()) {
            if (i) { page.win.location.hash = hash(e.href); page.win.listeners.hashchange.forEach(f => f({})); }
            await page.changed();
            const rung = page.all(".d-arrived"), id = hash(e.href).slice(1).replace(/^d-/, "");
            const row = rung[0], bad = why => lost.push(e.name + " (" + e.href + "): " + why);
            if (rung.length !== 1) { bad(rung.length + " rows ringed"); continue; }
            if (page.doc.activeElement !== row) bad("the keyboard is not at it");
            if (/^(BUTTON|A|INPUT)$/.test(row.tagName)) bad("the ring is on a control: Enter there would work it");
            for (let up = row; up; up = up.parentElement) if (up.hidden || (up.tagName === "DETAILS" && !up.open)) bad("it is in a part that is not shown");
            const is = id.startsWith("a-") ? row.querySelectorAll("button").some(b => [b.dataset.id, b.dataset.action].includes(id.slice(2)))
                : e.words.join(" ").includes(words(label(row)).toLowerCase().split(" ")[0].replace(/\W/g, ""));
            if (!is) bad("the row there is " + row.words);
            await page.pass(1);
        }
        checkEq(file + " sends nothing on the way", page.commands, []);
        return page;
    }
    const of = (list, rx) => list.filter(e => rx.test(e.href));
    async function rowsAt(list, name) {
        const pages = {};
        list.forEach(e => (pages[e.href.replace(/#.*/, "")] ||= []).push(e));
        const was = lost.length;
        for (const [address, its] of Object.entries(pages)) await walkRows(address.replace(/\?.*/, ""), its);
        checkEq(name + ": " + list.length + ", each brought to its own row", lost.slice(was), []);
        kinds[name] = list.length;
    }
    await rowsAt(of(all, /^room\.html\?room=[^#]+#d-\d+$/), "things in a room");
    await rowsAt(of(all, /^active\.html#d-\d+$/), "things in no room");
    await rowsAt(of(all, /^scenes\.html#a-\d+$/), "scenes");
    await rowsAt(of(all, /^nightcheck\.html#d-\d+$/), "locks in no room");
    checkEq("a lock that Night check was told not to count has no row there, and is not led to", [all.some(e => e.name === "Coal Hole Lock"), /Coal Hole Lock.*has no row of its own/.test(await p.lost("coal hole"))], [false, true]);
    check("each group of What\u2019s on had one", ["Attic Router Plug", "Attic Freezer Plug", "Attic Lamp", "Porch Lantern Light", "Attic Tool Plug", "Attic Heater Plug", "Attic Charger Plug", "Barn Socket 16", "Barn Lamp 16"]
        .every(n => all.some(e => e.name === n && /^active/.test(e.href))));
    const plain_ = (await entriesOf({ heatingControls: false })).win.DashFind.entries();
    await rowsAt(of(plain_, /^room\.html.*#d-(110|111|210|211|502)$/), "radiators where nothing sets their times");

    // The pages that take the thing in the address itself.
    {
        const list = of(all, /^heating\.html\?zone=\d+$/), bad = [];
        for (const e of list) {
            const id = Number(e.href.split("=")[1]), q = await openPage("heating.html", { search: "?zone=" + id, at: NOW, config, answer, ...WIDE });
            await q.readings(HERE);
            if (q.all(`#z-now [data-d~="${id}"]`).length !== 1 || !q.has(`#z-others [aria-current][href="${e.href}"]`)) bad.push(e.name + ": " + q.text("#ans-title"));
        }
        checkEq("radiators: " + list.length + ", each on its own page", bad, []);
        kinds.radiators = list.length;
    }
    {
        const list = of(all, /^wifi-ap\.html\?id=\d+$/), bad = [];
        for (const e of list) {
            const q = await openSystem("wifi-ap.html", { search: "?" + e.href.split("?")[1], api: { getDevices: async () => HERE, observeAll: draw => draw(HERE) }, at: NOW });
            if (!words(q.el("ans-title")).includes("Landing Access Point")) bad.push(words(q.el("ans-title")));
        }
        checkEq("access points", bad, []);
        kinds["access points"] = list.length;
    }
    {
        const list = of(all, /^cameras\.html\?camera=/), src = read("cameras.html");
        const pick = (0, eval)("(" + /function initialCamera\([\s\S]*?\n {4}\}/.exec(src)[0] + ")");
        checkEq("cameras: the one in the address is the one shown large", list.map(e => pick("?" + e.href.split("?")[1], ["192.0.2.9", ...CAMERAS.hosts])), list.map(e => decodeURIComponent(e.href.split("=")[1])));
        kinds.cameras = list.length;
    }
    {
        const list = of(all, /^settings\.html#/), bad = [];
        for (const e of list) {
            const q = await settings(undefined, { hash: "#" + e.href.split("#")[1] }), open_ = q.all("#parts section").filter(s => !s.hidden).map(s => s.id);
            const its = q.el(e.href.split("#")[1]);
            if (open_.join() !== e.href.split("#")[1] || !words(its).includes(e.name.replace(/\?$/, ""))) bad.push(e.name + ": " + open_.join());
        }
        checkEq("settings: " + list.length + ", each with its own part open, called what Find calls it", bad, []);
        kinds.settings = list.length;
    }
    {
        const list = of(all, /^menu\.html#screen$/).filter(e => e.group === "settings"), q = await openSystem("menu.html", { hash: "#screen", cameras: CAMERAS, extra: { RTCPeerConnection: class {}, DASHBOARDS_BUILD: "1.2.3" } });
        const rows = q.all("#this-screen .d-row").filter(r => !r.hidden).map(r => words(r));
        checkEq("This screen: each row of it is there", list.filter(e => !rows.some(r => r.toLowerCase().startsWith(e.name.toLowerCase().replace(/\?$/, "")))).map(e => e.name), []);
        check("and it is what the address opens", !q.el("screen-view").hidden && q.el("grid").hidden);
        kinds["This screen"] = list.length;
    }
    {
        const list = all.filter(e => e.group === "rooms"), bad = [];
        for (const e of list) {
            const q = await openPage("room.html", { search: "?" + e.href.split("?")[1], at: NOW, config, answer });
            await q.readings(HERE);
            if (q.text("#over") !== e.name || q.text("#rooms [aria-current]") !== e.name) bad.push(e.name + ": " + q.text("#over"));
        }
        checkEq("rooms: " + list.length + ", each opens as itself", bad, []);
        kinds.rooms = list.length;
    }
    const pages = all.filter(e => e.group === "pages");
    checkEq("pages: each is one the frame knows as itself", pages.filter(e => { const [path_, q = ""] = e.href.split(/(?=\?)/); return p.win.DashNav.current("/" + path_, q, "").href !== e.href; }).map(e => e.href), []);
    kinds.pages = pages.length;
    checkEq("no kind of address was left out", all.length, Object.entries(kinds).filter(([k]) => !/times$/.test(k)).reduce((n, [, v]) => n + v, 0));
    checkEq("and there was one of each at least", Object.entries(kinds).filter(([, v]) => !v).map(([k]) => k), []);
}

done();
