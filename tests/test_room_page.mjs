// Filename:    test_room_page.mjs
// Description: A room's page over the made-up house (lib/room_house.mjs), run
//              whole in a stand-in page: what is drawn of every room, however
//              its things stand; the columns; the long lists; the buttons for
//              several things; a door that is a plain relay; the list of rooms
//              when it changes; the list a tab kept; the cameras; and the two
//              sheets. What the words are is tested in test_room_view.mjs, and
//              how a page behaves while it waits in test_rooms_pages.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_room_page.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage } from "./lib/page.mjs";
import { NOW, HOUR, MIN, stamp } from "./lib/controls.mjs";
import { config, devices, rooms, setup } from "./lib/room_house.mjs";

const ids = Object.fromEntries(devices.map(d => [d.id, d]));
// The house, with something else about some of its things: { 101: { onState: false } }, states joined in.
const house = (more = {}) => devices.map(d => (more[d.id] ? { ...d, ...more[d.id], states: { ...d.states, ...(more[d.id].states || {}) } } : d));
const STILLS = { imagePattern: "stills-x/{host}.jpg", thumbPattern: "stills-x/{host}-small.jpg" };
const NIGHT = { ok: true, rev: 1, setup };
const MAC = q => /min-width/.test(q), TABLET = q => q === "(min-width: 700px)";

async function open(name, { replies = {}, more, ...o } = {}) {
    const has = { "rooms.json": { rooms, sig: "one" }, cameraStills: STILLS, evoHomeStatus: { ok: false }, nightCheck: NIGHT, ...replies };
    const p = await openPage("room.html", { search: "?room=" + encodeURIComponent(name), at: NOW, media: MAC, width: 1440, ...o, config: { ...config, ...(o.config || {}) },
        answer: (what, body, page) => { const r = has[what]; return r === undefined ? 503 : typeof r === "function" ? r(body, page) : r; } });
    p.has_ = has;
    await p.readings(house(more));
    return p;
}
async function part(title, fn) {
    console.log("\n" + title);
    try { await fn(); } catch (e) { check("the part ran", false, e && (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}
const row = (p, id) => p.one(`[data-dsh-act-key="device:${id}"]`), sw = (p, id) => p.one(`.d-sw[data-id="${id}"]`);
const words = (p, id) => row(p, id).querySelector(".d-txt").words, title = p => p.text("#ans-title"), line = p => p.text("#ans-line");
const sent = p => p.commands.splice(0).filter(c => c[0] !== "gateAny");
const asks = (p, what) => p.asked.filter(a => a[0] === what).length;

await part("Every room, however its things stand", async () => {
    // One look at each room, then twenty at each with its things changed about.
    let seed = 20261223;
    const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const shake = d => {
        const o = [{}, { errorState: "unreachable" }, { onState: true }, { onState: false }, { onState: null }, { enabled: false }, { states: { availability: "offline" } },
                   { states: { battery: 7 } }, { states: { lastSeen: new Date(NOW - 80 * HOUR).toISOString() } }][rnd(9)];
        return { ...d, ...o, states: { ...d.states, ...(o.states || {}) } };
    };
    const bad = [];
    let looks = 0, red = 0;
    for (const name of Object.keys(rooms)) {
        const p = await open(name);
        for (let i = 0; i < 21; i++) {
            const list = i ? devices.map(shake) : devices;
            await p.readings(list);
            const r = p.run("_room"), said = title(p) + " " + line(p) + " " + p.text("#groups") + " " + p.text("#across"), at = `${name} ${i}: `;
            looks++;
            if (/undefined|NaN|null|\[object|Closed/.test(said)) bad.push(at + said.match(/.{0,30}(undefined|NaN|null|\[object|Closed).{0,30}/)[0]);
            const keys = p.all("#groups [data-dsh-act-key], #across [data-dsh-act-key]").map(e => e.getAttribute("data-dsh-act-key")).filter(k => !/^bulk/.test(k));
            if (new Set(keys).size !== keys.length) bad.push(at + "twice: " + keys.filter((k, n) => keys.indexOf(k) !== n));
            // Every thing has its row, and only what the view calls a fault is red or amber.
            const drawn = r.groups.reduce((n, g) => n + (g.key === "cameras" ? 0 : g.items.length), 0), faults = r.groups.reduce((n, g) => n + g.items.filter(x => x.fault).length, 0);
            const rows = p.all("#groups .d-row, #groups .d-lamp, #groups .d-rad").filter(e => !(e.classList.contains("d-row") && e.parentNode.classList.contains("d-lamp"))).length;
            if (rows !== drawn) bad.push(at + `${drawn} things, ${rows} rows`);
            const shown = p.all("#groups .d-fault, #groups .d-later").length + p.all("#groups .d-rad > .d-h > .d-bad").length + p.all("#groups .d-rad").filter(e => !e.querySelector(".d-h > .d-bad") && /Last measured|has gone silent/.test(e.words)).length;
            red += faults;
            if (shown !== faults) bad.push(at + `${faults} faults, ${shown} red or amber`);
            if (p.all("#groups h2, #across h2").length !== r.groups.length) bad.push(at + "a heading too many or too few");
            if (p.all("h1").length !== 1 || !title(p) || !/[.?]$/.test(title(p))) bad.push(at + "title " + title(p));
        }
    }
    checkEq(`${looks} looks, ${red} faults in them: each thing once, red or amber where it should be, and every word a word`, bad.slice(0, 6), []);
});

await part("The head, the row of rooms and what stands where", async () => {
    const p = await open("Living Room");
    checkEq("the small line, the answer and the line under it", [p.text("#over"), title(p)], ["Living Room", "17.5° in here. Two things are not answering."]);
    checkEq("the row holds the rooms that have something in them, the living room first", p.all("#rooms a").map(a => a.words), ["Living Room", "Bedroom 1", "Dining Room", "En Suite", "Garage", "Hall", "Kitchen"]);
    checkEq("and marks the one that is open", p.all("#rooms [aria-current=\"page\"]").map(a => a.words), ["Living Room"]);
    checkIs("the window's title says which room", p.doc.title, "Living Room · Dashboards");
    checkEq("the groups, in their order", p.all("#groups h2").map(h => h.words), ["Lights", "Fire", "Heating", "Windows", "TV and sound", "Plugs", "Sensors"]);
    checkEq("in three columns on a Mac", [p.all("#groups > .d-stack").length, p.one("#groups").getAttribute("data-n")], [3, "3"]);
    const lamp = row(p, 202);
    p.media = TABLET;
    p.doc.fire(p.doc.body, "resize");
    checkEq("two when the window is a tablet's", p.all("#groups > .d-stack").length, 2);
    p.media = () => false;
    p.doc.fire(p.doc.body, "resize");
    checkEq("one on a phone, the order as it was", [p.all("#groups > .d-stack").length, p.all("#groups h2").map(h => h.words).join()], [1, "Lights,Fire,Heating,Windows,TV and sound,Plugs,Sensors"]);
    check("and the rows are the same ones, only moved", row(p, 202) === lamp);
    const kept = p.win.sessionStorage.getItem("dash_rooms_row");
    checkEq("the row is kept for the next room, so that it stands there at once", JSON.parse(kept).length, 7);
    const few = await open("Bedroom 1");
    checkEq("a room with one thing in it: one column", [few.all("#groups > .d-stack").length, few.one("#groups").getAttribute("data-n"), few.has("#head-act .d-btn")], [1, "1", false]);
    const none = await open("Utility Room");
    checkIs("a room with nothing more to say has no empty line under its answer", few.one("#ans-line").hidden, true);
    checkEq("a room with nothing the house still has, in the row while it is open", [title(none), none.text("#groups"), none.text("#rooms [aria-current]")], ["There is nothing to show in this room yet.", "", "Utility Room"]);
});

await part("The cameras", async () => {
    const p = await open("Kitchen");
    checkEq("two stand across the page, under the columns", [p.all("#across #g-cameras a").length, p.has("#groups #g-cameras")], [2, false]);
    p.media = () => false;
    p.doc.fire(p.doc.body, "resize");
    checkEq("on a phone in their place in the one column", [p.has("#across #g-cameras"), p.all("#groups h2").map(h => h.words).join()], [false, "Lights and fan,Heating,Windows and doors,TV and sound,Appliances,Plugs and switches,Sensors,Cameras,Air"]);
    const one = await open("Garage");
    checkEq("one stands in a column", [one.all("#groups #g-cameras a").length, one.text("#across"), one.text("#g-cameras h2")], [1, "", "Camera"]);
    checkIs("each is a link to the Cameras page with it chosen", one.one("#g-cameras a").getAttribute("href"), "cameras.html?focus=192.0.2.13");
    // The picture says when it is from, once it is old and a new one has had time to come.
    const img = one.one("#g-cameras img"), says = () => one.text("#g-cameras .d-last");
    img._stillMod = new Date(NOW - 3 * HOUR).toUTCString();
    img.naturalWidth = 640;
    checkIs("a picture that has just been asked for has no time under it", says(), "");
    await one.pass(12000);
    one.run("stills(false)");
    checkIs("one that stays old says when it is from", says(), "Picture from 9am");
    img._stillMod = new Date(NOW).toUTCString();
    one.run("stills(false)");
    checkIs("and a new one says nothing", says(), "");
});

await part("The cameras' pictures", async () => {
    const got = p => p.asked.map(a => a[0]).filter(a => /^stills-x/.test(a)).map(a => a.replace(/\?.*$/, ""));
    const p = await open("Garage", { replies: { "stills-x/192.0.2.13-small.jpg": 404 } });
    await p.pass(100);
    checkEq("a server without the small picture: the full one is asked for", got(p), ["stills-x/192.0.2.13-small.jpg", "stills-x/192.0.2.13.jpg"]);
    await p.pass(65000);
    const seen = got(p).slice(2);
    check("then only that one, again and again", seen.length > 0 && seen.every(a => a === "stills-x/192.0.2.13.jpg"), JSON.stringify(seen));
    const now = got(p).length;
    await p.readings(house());
    await p.readings(house());
    checkIs("the room drawn again asks for none: they have a rhythm of their own", got(p).length, now);
    p.doc.hidden = true;
    const was = got(p).length;
    await p.pass(300000);
    checkIs("a page nobody looks at asks for none", got(p).length, was);
    p.doc.hidden = false;
    await p.pass(65000);
    check("and goes on when it is looked at", got(p).length > was);
    // Two seconds apart at home. An address that looks like home and gives no sign of how far it is counts as further off.
    const minute = async (stamp, wait) => {
        const q = await open("Garage", { replies: { "changed.stamp": stamp } });
        q.win.location.hostname = "10.0.0.10";
        q.run("_stillsAsked = 0; bootStills();");
        await q.pass(wait);
        const n = got(q).length;
        await q.pass(60000);
        return got(q).length - n;
    };
    checkEq("as often as the link allows", [await minute({}, 1000), await minute(() => new Promise(() => {}), 9000)], [30, 20]);
    const none = await open("Garage", { replies: { "stills-x/192.0.2.13-small.jpg": 503 } }), frame = () => none.one("#g-cameras .home-cam-frame").classList.contains("cam-nopic");
    await none.pass(1000);
    const first = frame();
    none.win.DashUI.refreshStill = async () => true;
    await none.pass(16000);
    checkEq("a camera without a picture says so, until one comes", [first, frame()], [true, false]);
});

await part("Which windows and doors count is Night check's choice", async () => {
    const shut = { 120: { onState: false } }, red = p => row(p, 125).classList.contains("d-fault");
    let choice = 503;
    const p = await open("Kitchen", { more: shut, replies: { nightCheck: () => choice } });
    checkEq("with no answer every one counts, and the larder door is red", [red(p), title(p)], [true, "The larder door is open and it is 19.3° in here."]);
    choice = NIGHT;
    await p.pass(15000);
    await p.readings(house(shut));
    checkEq("it is asked for again, and the larder door may stand open", [red(p), /larder/.test(title(p)), /the larder door open/.test(line(p))], [false, false, true]);
    // No answer at all, in a browser that has kept the choice from another page.
    choice = 503;
    const q = await open("Kitchen", { more: shut, replies: { nightCheck: () => choice } });
    q.win.localStorage.setItem("dash_night_choice", JSON.stringify({ setup }));
    await q.pass(15000);
    await q.readings(house(shut));
    checkIs("the choice this browser kept will do meanwhile", red(q), false);
});

await part("A long list", async () => {
    const p = await open("Kitchen"), fold = () => p.one('details[data-fold="sensors"]'), word = () => fold().querySelector("summary span").words;
    checkEq("the quiet ones are folded under one line", [fold().open, word(), p.text("#g-sensors .r-more p")], [false, "Show them", "Movement at one of the other seven: doorway motion."]);
    check("the one that wants a new battery stands outside it", !row(p, 164).closest("details") && !!row(p, 163).closest("details"));
    checkIs("somebody who listens hears what is folded", fold().querySelector(".sr-only").words, ": seven sensors");
    const turn = on => { if (on) fold().setAttribute("open", ""); else fold().removeAttribute("open"); p.doc.fire(fold(), "toggle"); };
    turn(true);
    checkIs("open, its word is the other one", word(), "Hide them");
    await p.pass(16000);
    await p.readings(house({ 162: { onState: false } }));
    checkEq("and it stays open when the list is drawn again", [fold().open, word(), p.text("#g-sensors .r-more p")], [true, "Hide them", "Nobody seen by the other seven."]);
    turn(false);
    await p.pass(16000);
    await p.readings(house());
    checkEq("shut, it stays shut", [fold().open, word()], [false, "Show them"]);
});

await part("The buttons for several things", async () => {
    let p = await open("Living Room", { more: { 201: { errorState: "", onState: true, brightness: 40 } } });
    checkEq("a lamp is on and the fire is not: the button puts them out, and says the fire is one of them", p.text("#head-act .d-btn"), "All lamps and fire off");
    await p.press("#head-act .d-btn");
    await p.pass(5000);
    checkEq("the fire with the lamps", sent(p).map(c => c.join(" ")).sort(), ["turnOff 201", "turnOff 202", "turnOff 203", "turnOff 204", "turnOff 205"]);
    p = await open("Living Room", { more: { 201: { errorState: "" } } });
    checkIs("nothing is on (F-112)", p.text("#head-act .d-btn"), "All on");
    await p.press("#head-act .d-btn");
    await p.pass(5000);
    checkEq("all of them come on, the fire too", sent(p).map(c => c.join(" ")).sort(), ["turnOn 201", "turnOn 202", "turnOn 203", "turnOn 204", "turnOn 205"]);
    // The sets take the command and do not do it (F-017).
    p = await open("Living Room", { more: { 230: { onState: true }, 231: { onState: true } } });
    Object.assign(p.house, { getDevice: async id => ({ ...ids[id], onState: id === 230 || id === 231 }) });
    const tv = () => p.one("#g-tv header .d-btn"), note = () => p.one("#g-tv .d-bulk").words.replace(tv().words, "").trim();
    checkIs("TV and sound have a button of their own", tv().words, "All off");
    await p.press(tv());
    await p.pass(9000);
    check("sets that ignore it are counted by reading them back", /of 5 went off/.test(note()), note());
    // The house refuses every command: the group gives the reason that one lamp gives.
    p = await open("Living Room", { more: { 201: { errorState: "" } } });
    const no = async () => { throw new Error("Network error: Failed to fetch"); };
    Object.assign(p.house, { turnOn: no, turnOff: no });
    await p.press("#head-act .d-btn");
    await p.pass(9000);
    const group = p.one("#head-act .d-bulk").words.replace(p.text("#head-act .d-btn"), "").trim();
    await p.press(sw(p, 202));
    await p.pass(9000);
    checkEq("refused, a group says why, as one lamp does", [group, row(p, 202).querySelector(".d-note").words], ["Failed: no answer from the house", "Failed: no answer from the house"]);
    p = await open("Kitchen");
    checkEq("what must stay on has no switch, and a lock has none", [p.has('.d-sw[data-id="152"]'), (await open("Hall")).has('.d-sw[data-id="703"]')], [false, false]);
});

await part("A lamp that is slow", async () => {
    const p = await open("Living Room"), note = () => { const n = row(p, 202).querySelector(".d-note"); return n ? n.words : ""; };
    p.house.getDevice = async id => ids[id];
    await p.press(sw(p, 202));
    await p.pass(5000);
    await p.readings(house());
    checkIs("the house took the press and nothing came of it: the row says so", note(), "No confirmation, check it");
    await p.readings(house({ 202: { onState: true } }));
    checkEq("the lamp comes on after all: that is taken back", [note(), sw(p, 202).getAttribute("aria-checked")], ["", "true"]);
    const q = await open("Living Room", { more: { 201: { errorState: "" } } });
    q.house.getDevice = async id => ({ ...ids[id], onState: true });
    await q.press(sw(q, 202));
    await q.pass(500);
    checkIs("one that is quick: the button for all of them knows it before the next reading", q.text("#head-act .d-btn"), "All lamps and fire off");
});

await part("A door that is a plain relay", async () => {
    // rooms.json as the plugin writes it: the opener's relay, how long to hold it, and a sensor on the door. There is none in the recorded house.
    let pulse = [], state = "opening";
    const p = await open("Garage", { replies: { pulseRelay: body => { pulse.push(body); return { ok: true, id: "p1" }; }, pulseState: () => ({ ok: true, state }) } });
    const door = () => p.one('[data-dsh-act-key="door:relay:302"]');
    checkEq("shut by its sensor", [door().querySelector(".d-b").words, door().querySelector(".d-state").words], ["Side Door", "Shut"]);
    p.commands.length = 0;
    await p.press(door().querySelector(".d-btn"));
    await p.pass(1200);
    checkEq("a press is one request to the plugin, which times the relay itself (F-116) and looks up whose door it is", pulse.map(b => [b.deviceId, b.room]), [[302, "Garage"]]);
    check("and no relay is switched from the page, which might be closed before it switches it back", !p.commands.some(c => /^turn/.test(c[0])), JSON.stringify(p.commands));
    check("the control PIN is asked for that relay, and for the sensor that tells how the door stands", p.commands.some(c => c[0] === "gateAny" && String(c[1]) === "302,303"), JSON.stringify(p.commands));
});

await part("The list of rooms changes while the page is open (F-014)", async () => {
    const p = await open("Hall");
    checkEq("a lock and two plugs", p.all("#groups [data-dsh-act-key]").length, 3);
    p.win.DashGate.rooms = () => "one";
    const before = asks(p, "rooms.json");
    await p.readings(house());
    await p.pass(3000);
    checkIs("the stamp names the list it has: nothing is read again", asks(p, "rooms.json"), before);
    const joined = { ...rooms, Hall: { ...rooms.Hall, motion: [401] } };
    p.has_["rooms.json"] = { rooms: joined, sig: "two" };
    p.win.DashGate.rooms = () => "two";
    await p.readings(house());
    checkEq("a sensor has joined the room: read once, and it is there", [asks(p, "rooms.json"), p.has('[data-dsh-act-key="device:401"]')], [before + 1, true]);
    await p.readings(house());
    checkIs("and not again", asks(p, "rooms.json"), before + 1);
    // The plugin has written a third list, and the file that comes is still the second.
    p.win.DashGate.rooms = () => "three";
    await p.readings(house());
    await p.pass(30000);
    await p.readings(house());
    checkIs("one that does not come yet is not asked for at every beat", asks(p, "rooms.json"), before + 2);
    await p.pass(31000);
    await p.readings(house());
    checkIs("but once a minute", asks(p, "rooms.json"), before + 3);
    // The room has a new name.
    const { Hall, ...others } = rooms;
    p.has_["rooms.json"] = { rooms: { ...others, Landing: Hall }, sig: "four" };
    p.win.DashGate.rooms = () => "four";
    await p.readings(house());
    checkEq("a room that has gone says so, and draws no switch", [title(p), p.has(".d-sw"), p.all("#rooms a").some(a => a.words === "Landing")], ["There is no room called Hall.", false, true]);
    p.has_["rooms.json"] = { rooms, sig: "five" };
    p.win.DashGate.rooms = () => "five";
    await p.readings(house());
    check("and one that comes back is drawn", p.has('.d-sw[data-id="702"]') && !/no room/.test(title(p)));
    const old = await open("Hall");
    old.win.DashGate.rooms = () => "";
    const was = asks(old, "rooms.json");
    await old.readings(house());
    checkIs("an older plugin with no stamp: the list is left as it is", asks(old, "rooms.json"), was);
});

await part("The list this tab kept from the page before", async () => {
    const kept = () => Object.assign(house().map(d => (/Contact|Lock|^Garage Door$/.test(d.name) ? { ...d, checking: true, onState: null, sensorValue: null, displayStateValRaw: null, displayStateValUi: null, states: Object.fromEntries(Object.keys(d.states).map(k => [k, null])) } : d)), { kept: true, readAt: NOW - 20 * MIN });
    const p = await openPage("room.html", { search: "?room=Garage", at: NOW, media: MAC, width: 1440, config, answer: what => ({ "rooms.json": { rooms }, cameraStills: STILLS, evoHomeStatus: { ok: false }, nightCheck: NIGHT }[what] || 503) });
    p._draw(kept());
    await p.pass(100);
    checkIs("no verdict on doors that the house has not answered for", title(p), "Checking the doors and windows.");
    const doors = p.one("#g-openings");
    check("each says Checking, none is red and none has a button", /Checking/.test(doors.words) && !/Shut|Open|locked/.test(doors.words) && !doors.querySelector(".d-fault") && !doors.querySelector(".d-btn"), doors.words);
    checkEq("the lamps are drawn meanwhile", words(p, 304), "Ceiling Lights Off");
    await p.noAnswer(Object.assign(new Error("Network error: Failed to fetch"), { fromCache: true }));
    check("a look that gets no answer leaves it", /Checking/.test(title(p)));
    await p.pass(19000);
    checkEq("after a quarter of a minute the page speaks of the past", [title(p), line(p)], ["Cannot tell: the readings have stopped.", "What is below was read at 11:40am."]);
    await p.readings(house());
    checkIs("the house's own answer takes its place", title(p), "The garage door is open.");
});

await part("A device's sheet", async () => {
    const p = await open("Living Room"), pairs = s => Object.fromEntries(p.all(s + " .d-kv").map(k => k.querySelectorAll("span").map(x => x.words)));
    const i = p.one('.d-i[data-details-id="250"]');
    i.focus();
    await p.press(i);
    checkEq("plain readings first", [p.text("#details-title"), pairs("#details-now")], ["Sofa Presence", { Now: "Nobody seen", Temperature: "16.3°", Humidity: "57%", Battery: "100%", "Last heard from": "6 minutes ago", "Last changed": "40 minutes ago" }]);
    check("then what it is", "Name in Indigo" in pairs("#details-about"));
    check("every reading is there, folded", !p.one("#details-all").open && Object.keys(pairs("#details-readings")).length > 4);
    check("the full record is asked for only when it is opened", !p.reads.some(r => r[0] === "getDevice"));
    p.house.getDevice = async id => ({ ...ids[id], ownerProps: { colour: "blue" } });
    p.one("#details-record").setAttribute("open", "");
    p.doc.fire(p.one("#details-record"), "toggle");
    await p.pass(50);
    check("and then read from the house, its settings with it", p.reads.some(r => r[0] === "getDevice" && r[1] === 250) && /ownerProps/.test(p.text("#details-raw")), p.text("#details-raw").slice(0, 80));
    await p.readings(house({ 250: { states: { temperature: 16.9 } } }));
    checkIs("an open sheet goes on with the readings", pairs("#details-now").Temperature, "16.9°");
    await p.press(p.one("#details").querySelector("button"));
    check("shut, the keyboard is back at the i", p.doc.activeElement === p.one('.d-i[data-details-id="250"]'));
    await p.press('.d-i[data-details-id="211"]');
    checkEq("another opens with its folds shut again", [p.text("#details-title"), p.one("#details-record").open, p.text("#details-raw")], ["Window Radiator", false, ""]);
    const valve = pairs("#details-now");
    check("what a radiator's valve is set to is called that, for its card says what the room is meant to be at (F-127)", /^\d+°$/.test(valve["Valve set to"]) && !("Set to" in valve), JSON.stringify(valve));
});

await part("A press beside a sheet", async () => {
    // It stands at 40 to 350 across and 100 to 700 down. A press that no part of it takes is the dialog's own, wherever it falls.
    const p = await open("Kitchen");
    for (const [what, id, title, show] of [["a device's", "#details", "#details-title", () => p.run("openDeviceDetails(102)")], ["a colour's", "#colour", "#colour-title", () => p.run("openColorPicker(102)")]]) {
        const sheet = p.one(id), at = (type, el, x, y) => p.doc.fire(el, type, { clientX: x, clientY: y });
        const press = async (x, y, el = sheet) => { at("pointerdown", el, x, y); at("click", el, x, y); await p.pass(10); return sheet.open; };
        sheet.getBoundingClientRect = () => ({ left: 40, top: 100, right: 350, bottom: 700, width: 310, height: 600 });
        show();
        checkEq("on " + what + " own edge, in a gap between its parts, or on a part, it stays", [await press(46, 300), await press(200, 104), await press(0, 0, p.one(title))], [true, true, true]);
        for (const [where, x, y] of [["over", 200, 40], ["under", 200, 760], ["left of", 10, 300], ["right of", 380, 300]]) {
            checkIs(where + " " + what + " it shuts", await press(x, y), false);
            show();
        }
        // Words marked with the mouse: pressed on them, let go outside. The browser calls that a press on the dialog.
        at("pointerdown", p.one(title), 200, 130);
        at("click", sheet, 420, 300);
        check("one that began in " + what + " and is let go beside it leaves it open", sheet.open);
        at("pointerdown", sheet, 420, 300);
        at("click", sheet, 200, 104);
        check("and so does one that began beside it and is let go in it", sheet.open);
        checkIs("and the next one beside it shuts it", await press(420, 300), false);
        show();
        sheet.close();
    }
});

await part("A lamp's colour", async () => {
    const p = await open("Kitchen");
    await p.press(row(p, 102).parentNode.querySelectorAll("button").find(b => /More colours/.test(b.words)));
    checkEq("named by its lamp, and at the colour it has", [p.text("#colour-title"), p.one("#white-panel").hidden, p.one("#colour-panel").hidden], ["Island Lamp", false, true]);
    await p.press("#colour-any");
    await p.set("#rgb-picker", "#ff8000");
    p.commands.length = 0;
    await p.press(p.button("Apply"));
    checkEq("a colour is sent as its three levels, in one request", p.commands.filter(c => c[0] === "applyColour"), [["applyColour", 102, { redLevel: 100, greenLevel: 50, blueLevel: 0 }]]);
    check("and the sheet is shut", !p.one("#colour").open);
    for (const [what, more, want] of [["one without colours", { supportsRGB: false }, [false, true]], ["one without white", { supportsWhiteTemperature: false, states: { colorMode: "xy" } }, [true, false]]]) {
        const q = await open("Kitchen", { more: { 102: more } });
        q.run("openColorPicker(102)");
        checkEq(what + " offers only what it has", [q.one("#colour-white").hidden, q.one("#colour-any").hidden, q.one("#white-panel").hidden], [...want, want[0]]);
    }
});

await part("The radiators, and what else a row is told by its room", async () => {
    const p = await open("Kitchen"), more = q => q.one("#g-heating .d-more"), rad = (q, id) => row(q, id).words;
    checkEq("the way to the timetable", [more(p).words, more(p).getAttribute("href")], ["Timetable", "heating.html"]);
    checkIs("a house whose heating has none: to all the radiators", more(await open("Kitchen", { config: { heatingControls: false } })).words, "All radiators");
    check("a radiator says how warm the room is, by the room's own sensors", /19\.3° In the room/.test(rad(p, 110)), rad(p, 110));
    check("and how long a change by hand is kept", /For an hour/.test(rad(p, 110)), rad(p, 110));
    const two = await open("Kitchen", { replies: { evoHomeStatus: { ok: true, handHoldMinutes: 120 } } });
    await two.pass(16000);
    await two.readings(house());
    check("which the heating controller says", /For 2 hours/.test(rad(two, 110)), rad(two, 110));
    const floor = await open("Kitchen", { config: { notRoomTemp: [111] } });
    check("one that does not measure the room says so", /Not counted in the room figures/.test(rad(floor, 111)) && !/Not counted/.test(rad(floor, 110)), rad(floor, 111));
    check("a plug that is off with its machine is as it should be", /Normal when the machine is off/.test(words(p, 154)) && !row(p, 154).classList.contains("d-fault"), words(p, 154));
});

await part("Names and addresses are text, whatever is in them", async () => {
    const bad = '<img src=x onerror="alert(1)">';
    const p = await open(bad);
    checkEq("a room that is not there, by a made-up address", [title(p), p.has("#ans-title img"), p.has("#over img")], ["There is no room called " + bad + ".", false, false]);
    const q = await open("Hall", { replies: { "rooms.json": { rooms: { Hall: { ...rooms.Hall, cameras: [{ host: "192.0.2.9", name: bad }] }, [bad]: rooms.Hall } } } });
    checkEq("a room and a camera of that name", [q.has("#rooms img"), q.all("#g-cameras img").length, q.one("#g-cameras a").getAttribute("aria-label")], [false, 1, "Open " + bad + " on the Cameras page"]);
    checkIs("a house that has no rooms yet", title(await open("Hall", { replies: { "rooms.json": { rooms: {} } } })), "No rooms are set up yet.");
});

await part("A page that is opened, left, and looked at again", async () => {
    // The row of rooms stands at once, from the page before, though the list of rooms has not come.
    const p = await openPage("room.html", { search: "?room=Hall", at: NOW, config, answer: () => 503 });
    p.win.sessionStorage.setItem("dash_rooms_row", JSON.stringify(["Living Room", "Hall"]));
    p.run("start()");
    checkEq("the rooms of the page before", p.all("#rooms a").map(a => a.words), ["Living Room", "Hall"]);
    const q = await open("Hall");
    q.doc.hidden = true;
    q.clock.sleep(10 * MIN);
    q.doc.hidden = false;
    q.doc.fire(q.doc.body, "visibilitychange");
    await q.pass(6000);
    check("one looked at again has a moment to ask before it speaks of the past", !/readings have stopped/.test(title(q)), title(q));
    await q.pass(16000);
    checkIs("and no longer", title(q), "Cannot tell: the readings have stopped.");
    // The house refuses this browser's key.
    let refuse = null, forgot = 0;
    const r = await openPage("room.html", { search: "?room=Hall", at: NOW, config, answer: () => 503 });
    r.win.IndigoAPI = class { static isConfigured() { return true; } static clearConfig() { forgot++; } onAuthFailure(f) { refuse = f; } };
    r.run("start()");
    const no = Object.assign(new Error("HTTP 401"), { status: 401 }), seen = [];
    for (let i = 0; i < 3; i++) { refuse(no); seen.push(forgot); await r.pass(3000); }
    checkEq("once and twice is no reason to forget the key, three times is", [seen, r.went], [[0, 0, 1], "index.html"]);
});

await part("From a sensor's sheet to its history (3.114.0)", async () => {
    const sheet = async (p, id) => { p.run(`openDeviceDetails(${id})`); return [p.one("#details-past").hidden, p.one("#details-past a").getAttribute("href")]; };
    const found = devices.filter(d => !/Thermostat/.test(d.class || "") && d.states && d.states.temperature != null && d.states.humidity != null)[0];
    const name = Object.keys(rooms).find(r => JSON.stringify(rooms[r]).includes(String(found.id))), p = await open(name);
    checkEq("what sends a temperature leads to its chart, which picks the reading itself", await sheet(p, found.id), [false, "timeline.html?view=chart&device=" + found.id]);
    const lamp = devices.find(d => /Dimmer/.test(d.class || ""));
    checkIs("a lamp's sheet has no such link", (await sheet(p, lamp.id))[0], true);
    checkIs("nor has a radiator's: its history is on Heating", (await sheet(p, 110))[0], true);
    const g = await open(name, { config: { guestToken: "test" } });
    checkEq("a guest is not offered it", await sheet(g, found.id), [true, ""]);
});

await part("A guest, and the keyboard", async () => {
    const g = await open("Utility Room", { config: { guestToken: "test" } });
    checkEq("a guest is told of no page he cannot open", [g.has("#ans-line a"), line(g), asks(g, "nightCheck")], [false, "", 0]);
    const p = await open("Living Room");
    sw(p, 203).focus();
    await p.readings(house({ 202: { onState: true } }));
    check("the keyboard is on the same switch when the group is drawn again", p.doc.activeElement === sw(p, 203));
    p.media = () => false;
    p.doc.fire(p.doc.body, "resize");
    check("and when the groups move to other columns", p.doc.activeElement === sw(p, 203));
});

done("room page");
