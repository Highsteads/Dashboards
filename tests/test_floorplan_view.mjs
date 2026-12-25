// Filename:    test_floorplan_view.mjs
// Description: Node contract test for FloorPlanView (floorplan-view.js), the
//              Floor plan page (3.81.0). It loads the real DashTile and
//              DashAction, so a room is read exactly as the room pages read
//              it. The plan and devices are made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0 (3.114.0: the picture is drawn from the tiles' own entries: names or
//              numbers, bands in both units, red where it counts, the key)
//              1.2 (22-12-2026: words at the theme's sizes, inside the real walls, least needed first)
//              1.1 (14-12-2026, after review: doors, fire, leak sensors, not reading, dot placement, sizes)
//
// Run: node tests/test_floorplan_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "energy-calc.js", "nightcheck-view.js", "floorplan-view.js", "plan-view.js", "home-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
}
const V = ctx.window.FloorPlanView, H = ctx.window.HomeView;
// A room's words are its tile's (HomeView.rooms), which the picture draws too.
const entry = (room, def, byId, opts) => H.rooms(Object.values(byId), { rooms: { [room]: def } }, Object.assign({ nowMs: Date.now() }, opts))[0];
const sum = (def, byId, opts) => Object.assign(V.summarise(def, byId, opts), { entry: entry((opts && opts.room) || "Hall", def || {}, byId, opts) });
const words = s => s.entry.say + (s.entry.tempText ? ", " + s.entry.tempText : "");

check(!!(V && ctx.window.DashTile && ctx.window.DashAction), "the page's readers load together");

const PLAN = { width: 400, height: 300,
    rooms: [{ room: "Kitchen", label: "Kitchen", points: [[0, 0], [200, 0], [200, 150], [0, 150]] },
            { room: "Hall", label: "Hall", at: [300, 60], points: [[200, 0], [400, 0], [400, 300], [300, 300], [300, 100], [200, 100]] },
            { room: "Hall", label: "", points: [[0, 150], [100, 150], [100, 300], [0, 300]] },
            { room: "Attic", label: "Attic", points: [[100, 150], [300, 150], [300, 300], [100, 300]] }],
    shapes: [{ label: "Cupboard", points: [[150, 100], [200, 100], [200, 150], [150, 150]] }] };
const ROOMS = {
    Kitchen: { lights: [1, 2], windows: [3], motion: [4], radiators: [5] },
    Hall: { lights: [6], windows: [7], radiators: [8, 9], mainLight: [6],
            doors: [{ deviceId: 20, label: "Garage Door", openAction: 1, closeAction: 2 }] },
    Lounge: { lights: [30, 31], openLoop: [31], motion: [32, 33], radiators: [34, 35] },
    Garage: { lights: [10], windows: [] },
    Porch: { doors: [{ statusContactId: 40, relayIds: [41], label: "Side", openWhenContactOnState: true }] },
    "Server Room": { extras: [11], plugs: [12] }
};
const now = Date.now();
const fresh = Math.floor(now / 1000);
const dev = (id, o) => Object.assign({ id, name: "Dev " + id, enabled: true, errorState: "", states: {}, onState: false,
                                        lastChanged: new Date(now).toISOString() }, o);
const rad = (id, t, o) => dev(id, Object.assign({ states: { temperatureInput1: t, setpointHeat: 20, temperatureSeenEpoch: fresh },
                                                  setpointHeat: 20 }, o));
function devices(over) {
    const list = [dev(1, { onState: true }), dev(2, {}), dev(3, { name: "Kitchen Window" }), dev(4, { name: "Kitchen Motion" }), rad(5, 19.46),
                  dev(6, {}), dev(7, { name: "Front Door" }), rad(8, 18), rad(9, 19), dev(10, {}),
                  dev(20, { name: "Garage Door", states: { doorState: "closed" } }),
                  dev(30, {}), dev(31, { name: "Fire", onState: true, states: { measuredState: "off" } }),
                  dev(32, { name: "Lounge Presence" }), dev(33, { name: "Lounge Water Leak" }),
                  rad(34, 20), rad(35, 8, { name: "Floor probe" }), dev(40, { name: "Side Contact" })];
    for (const [id, o0] of Object.entries(over || {})) {
        const d = list.find(x => x.id === Number(id));
        const o = o0.states ? Object.assign({}, o0, { states: Object.assign({}, d.states, o0.states) }) : o0;
        Object.assign(d, o);
    }
    return Object.fromEntries(list.map(d => [d.id, d]));
}
const S = (room, over, opts) => sum(ROOMS[room], devices(over), opts);

// ── one room, read as the room pages read it ─────────────────────────────
let k = S("Kitchen");
check(k.lightsOn === 1 && k.open.length === 0 && !k.moving && k.temp === 19.5 && !k.heating && k.unread === 0,
      "kitchen: one light on, nothing open, 19.5 degrees: " + JSON.stringify(k));
check(words(k) === "1 light on, 19.5°", "in words: " + words(k));
check(words(S("Garage")) === "All off", "a quiet room says so");
check(words(S("Hall", { 6: { onState: false }, 9: { enabled: false } })) === "Quiet, 18.0°", "quiet with a temperature: " + words(S("Hall", { 9: { enabled: false } })));
k = S("Kitchen", { 3: { onState: true }, 4: { onState: true }, 5: { states: { temperatureInput1: 18, setpointHeat: 21, "valve-position": 40 } } });
check(words(k) === "Window open, 1 light on, 18.0°" && k.moving && k.heating, "everything at once, the first two in words: " + words(k));
check(S("Kitchen", { 1: { onState: "True" } }).lightsOn === 1, "a plugin's \"True\" string is on, by DashAction's one rule");
// a device that cannot be read is never off or shut, and the room says so
for (const [what, over] of [["in error", { errorState: "timeout" }], ["no reading", { onState: null }]]) {
    const r = S("Kitchen", { 1: Object.assign({ onState: true }, over), 3: Object.assign({ onState: true }, over) });
    check(r.lightsOn === 0 && r.open.length === 0 && r.unread === 2, "a light and window " + what + " are not reading, not off: " + JSON.stringify(r));
    check(/2 devices not answering/.test(words(r)) && !/quiet|all off/i.test(words(r)), "and the words never say all quiet: " + words(r));
}
// a device switched off in Indigo was turned off on purpose: left out, never on, never "not reading"
const offK = S("Kitchen", { 1: { onState: true, enabled: false }, 3: { onState: true, enabled: false }, 4: { onState: true, enabled: false } });
check(offK.lightsOn === 0 && offK.open.length === 0 && !offK.moving && offK.unread === 0, "devices switched off are left out: " + JSON.stringify(offK));
check(S("Hall", { 20: { enabled: false, states: { doorState: "open" } } }).open.length === 0 && S("Hall", { 20: { enabled: false } }).unread === 0,
      "a door device switched off is left out");
check(S("Porch", { 40: { enabled: false, onState: true } }).unread === 0 && S("Porch", { 40: { enabled: false, onState: true } }).open.length === 0,
      "a relay door whose contact is switched off is left out");
check(words(S("Kitchen", { 1: { onState: false }, 3: { onState: null } })) === "A device is not answering, 19.5°", "one device not reading");
// the lounge: fire, leak sensor, presence, the probe the Settings rule out
const l = S("Lounge");
check(l.lightsOn === 0 && !l.fire, "the open-loop fire is not a light that is on, whatever its last command");
check(S("Lounge", { 31: { states: { measuredState: "on" } } }).fire, "the fire is on when its plug was measured on");
check(words(S("Lounge", { 31: { states: { measuredState: "on" } } })).startsWith("Fire on"), "and says so");
check(S("Lounge", { 33: { onState: true } }).wet === 1 && !S("Lounge", { 33: { onState: true } }).moving,
      "a wet leak sensor is water found, never movement");
check(words(S("Lounge", { 33: { onState: true } })).startsWith("Water found"), "water found leads the words");
check(S("Lounge", { 32: { onState: true } }).moving, "presence is movement");
// a presence sensor sees somebody who sits still: the room is occupied, and one for movement says movement (3.110.1)
check(/^Occupied(,|$)/.test(words(S("Lounge", { 32: { onState: true } }))) && S("Lounge", { 32: { onState: true } }).present, "with its own word: " + words(S("Lounge", { 32: { onState: true } })));
check(!S("Kitchen", { 4: { onState: true } }).present && /movement/i.test(words(S("Kitchen", { 4: { onState: true } }))), "a motion sensor says movement");
{
    const both = (a, b) => words(sum({ motion: [4, 32] }, devices({ 4: { onState: a }, 32: { onState: b } }), {}));
    check([both(true, true), both(false, true), both(true, false)].join("|") === "Occupied|Occupied|Movement", "a room with both kinds: the one that is on, presence first: " + both(true, true));
}
check(!S("Lounge").moving && !S("Lounge").present, "and nobody there is neither");
check(S("Lounge", { 32: { errorState: "lost" } }).unread === 1, "a motion sensor that cannot be read is counted as not reading");
check(!S("Lounge", { 31: { errorState: "x", states: { measuredState: "on" } } }).fire && !S("Lounge", { 31: { enabled: false, states: { measuredState: "on" } } }).fire, "a fire that cannot be read is never counted on");
check(words(S("Lounge", { 31: { name: "Patio Heater", states: { measuredState: "on" } } })).startsWith("Patio Heater on"),
      "an open-loop device that is not a fire is named, not called the fire");
check(V.sensorKind({ name: "Back Door", deviceTypeId: "z2mSensor", states: { contact: true } }) === "open" && V.sensorKind({ name: "x", deviceTypeId: "z2mContactSensor" }) === "open",
      "a contact in the motion list is an opening, as the room page words it");
// review 16-12-2026 (8): a motion or camera sensor named door is movement, never an open door
check(V.sensorKind({ name: "Front Door Motion", deviceTypeId: "z2mOccupancySensor", states: { contact: false } }) === "move",
      "an occupancy sensor named ... Door Motion is movement");
check(V.sensorKind({ name: "Front Door Person", deviceTypeId: "dahuaDetection" }) === "move", "a camera's person detection named door is movement");
check(V.sensorKind({ name: "Front Door Motion", deviceTypeId: "z2mSensor", states: { occupancy: true } }) === "move",
      "a plain z2mSensor named door with no contact state is movement");
{
    const drive = { motion: [95] };
    const s = sum(drive, { 95: dev(95, { name: "Front Door Person", deviceTypeId: "dahuaDetection", onState: true }) }, {});
    check(s.moving && s.open.length === 0 && words(s) === "Movement", "a person at the front door reads movement, not a door open: " + words(s));
}
check(l.temp === null && l.parts.length === 2 && l.parts[0].temp === 20 && l.parts[1].temp === 8,
      "two radiators are never averaged: each is kept by itself: " + JSON.stringify(l.parts));
check(S("Lounge", {}, { notRoomTemp: ["35"] }).temp === 20, "a thermostat ticked as not measuring the room is left out");
// radiators that cannot be believed
const h = S("Hall", {}, { room: "Hall" });
check(h.temp === null && h.parts.map(p => p.temp).join() === "18,19", "the Hall's two radiators each by itself: " + JSON.stringify(h.parts));
check(words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" }))
      === "18.0° and 19.0° at radiators", "and in the words of the tile: "
      + words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" })));
check(S("Hall", { 8: { enabled: false } }).temp === 19, "a disabled radiator is left out");
// review 16-12-2026 (39): of two valves, one that cannot be read is shown as not
// reading beside the other, never dropped so the other stands for the room
const silentPart = (r) => r.temp === null && r.parts && r.parts.length === 2 && r.parts[0].temp === null && r.parts[0].notReading && r.parts[1].temp === 19;
check(silentPart(S("Hall", { 8: { errorState: "lost" } })), "a radiator in error is not reading, the other is not the room's figure");
check(silentPart(S("Hall", { 8: { states: { gatewayStatus: "offline" } } })), "a radiator behind an offline gateway is not reading");
check(silentPart(S("Hall", { 8: { states: { temperatureSeenEpoch: 1000 } } })), "a radiator not heard for hours is not reading");
check(!S("Hall", { 8: { states: { temperatureSeenEpoch: 1000, "valve-position": 50 } } }).heating, "and so is its call for heat");
check(silentPart(S("Hall", { 8: { states: { temperatureInput1: 0, temperatureSeenEpoch: 0 } } })), "a zone that has never reported is not 0 degrees");
check(words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator", errorState: "lost" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" }))
      === "Not reading and 19.0° at radiators", "and the words say so of the one not reading: " + words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator", errorState: "lost" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" })));
{
    // one valve, in error, and nothing else measuring: no temperature, and not all quiet
    const one = sum({ radiators: [5] }, devices({ 5: { errorState: "timeout" } }), {});
    check(one.temp === null && one.unread === 1 && words(one) === "A device is not answering", "a room whose only valve is in error says so: " + words(one));
    // an air sensor in error, with a fresh valve giving the figure, still counts as not reading
    const two = sum({ sensors: [60], radiators: [5] }, Object.assign(devices(), { 60: dev(60, { errorState: "timeout", states: { temperature: 20, humidity: 50 } }) }), {});
    check(two.temp === 19.5 && two.unread === 1, "a sensor that cannot be read is counted, the valve gives the figure: " + JSON.stringify(two));
}
check(S("Garage", {}).temp === null && !S("Garage", {}).heating, "no radiator, no temperature or heating");
// doors the GarageDoor plugin reports
check(S("Hall").open.length === 0, "a closed garage door is shut");
for (const st of ["open", "opening", "moving", "stuck"]) {
    check(S("Hall", { 20: { states: { doorState: st } } }).open[0] === "Garage Door", "a garage door that is " + st + " is open");
}
check(S("Hall", { 20: { errorState: "x" } }).unread === 1 && S("Hall", { 20: { states: { doorState: "" } } }).unread === 1,
      "a garage door that cannot be read is not reading, not shut");
check(words(S("Hall", { 6: { onState: false }, 9: { enabled: false }, 20: { states: { doorState: "open" } } })) === "Door open, 18.0\u00b0", "a door open in words: " + words(S("Hall", { 6: { onState: false }, 9: { enabled: false }, 20: { states: { doorState: "open" } } })));
check(words(S("Hall", { 7: { onState: true } })).startsWith("Door open"), "a contact named door is a door");
// an older relay-pulse door, read from its contact
check(S("Porch").open.length === 0 && S("Porch").unread === 0, "a relay door whose contact is shut is shut");
check(S("Porch", { 40: { onState: true } }).open[0] === "Side door", "a relay door whose contact reads open is open");
check(S("Porch", { 40: { onState: null } }).unread === 1, "a relay door whose contact cannot be read is not reading");
const inverted = { doors: [{ statusContactId: 40, label: "Side", openWhenContactOnState: false }] };
check(sum(inverted, devices({ 40: { onState: false } })).open.length === 1 &&
      sum(inverted, devices({ 40: { onState: true } })).open.length === 0,
      "a relay door whose contact is off when open follows openWhenContactOnState");
check(V.openWords(["Bay Window", "Side Window", "Back Door"]) === "2 windows and a door open", "windows and doors counted apart");

// ── the picture ──────────────────────────────────────────────────────────
// It is drawn from the entries of the rooms' tiles. told() is such an entry
// made by hand, where a test is about places and sizes and not about devices.
const T = ctx.window.DashTile;
const told = (o) => {
    const states = (o.states || []).map(x => (typeof x === "string" ? { text: x, low: x.charAt(0).toLowerCase() + x.slice(1), tone: "on" } : x));
    return { tempText: o.temp == null ? "" : o.temp + "°", marked: !!o.marked, states, say: states.map((x, i) => (i ? x.low : x.text)).join(", ") || "Quiet",
             drawn: Object.assign({ lit: false, wet: false, moving: false, humidity: null, open: [], seen: {}, mute: [], band: "", parts: null, partsText: "" }, o.drawn) };
};
const draw = (plan, rooms, opts) => V.svg(plan, rooms, Object.assign({ scale: 1, wide: true }, opts)).html;
const chunks = (html) => html.split('<g role="listitem">').slice(1);
const texts = (chunk) => [...chunk.matchAll(/<text class="([^"]+)"[^>]*? x="([^"]+)" y="([^"]+)" font-size="([^"]+)">(.*?)<\/text>/g)]
    .map(m => ({ k: m[1], x: Number(m[2]), y: Number(m[3]), size: Number(m[4]), t: m[5].replace(/<[^>]+>/g, "") }));
const reads = (chunk) => texts(chunk).map(n => n.t).join(" / ");
const half = (n) => n.t.length * (n.size - 0.1) * 0.58 / 2;
const dotOf = (chunk) => { const m = chunk.match(/<circle class="fp-move" cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/); return m && { x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) }; };
const square = (w, h, more, room) => Object.assign({ width: 400, height: 300, rooms: [Object.assign({ room: "Kitchen", points: [[0, 0], [w, 0], [w, h], [0, h]] }, room)] }, more);
function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}

{
    const st = { Kitchen: S("Kitchen", { 3: { onState: true }, 4: { onState: true } }).entry, Hall: S("Hall", { 7: { onState: null } }, { room: "Hall" }).entry };
    const svg = draw(PLAN, st, { scale: 2 });
    check(/viewBox="0 0 400 300"/.test(svg), "drawn at the plan's own size");
    check((svg.match(/class="fp-room[^"]*"/g) || []).length === 4, "every outline drawn, the hall's two included");
    check(/class="fp-room lit open" points="0,0 200,0 200,150 0,150"/.test(svg), "the kitchen is lit and outlined as open");
    check(/class="fp-room unread" points="200,0/.test(svg), "a room with a device not reading is marked");
    check(/class="fp-room[^"]* wet/.test(draw(PLAN, { Kitchen: told({ states: ["Water found"], drawn: { wet: true } }) })) && !/ wet/.test(svg), "a room where water was found is, and no other");
    check(/href="room.html\?room=Kitchen"/.test(svg) && /href="room.html\?room=Hall"/.test(svg), "each room opens its page");
    check(/data-fp="plan:0"/.test(svg) && /data-fp="plan:2"/.test(svg), "each outline has its own focus key, the hall's two apart");
    check((svg.match(/>Hall</g) || []).length === 1, "the hall is named once, not on its second outline");
    check(/<text class="fp-name" aria-hidden="true" x="300" /.test(svg), "a room's own label point is used");
    check(/class="fp-fixture"/.test(svg) && />Cupboard</.test(svg), "fixtures are drawn and named");
    check(/aria-label="Kitchen\. 19\.5°\. Window open, 1 light on\."/.test(svg), "each room is said as its tile is: " + (svg.match(/aria-label="Kitchen[^"]*"/) || [""])[0]);
    check(/aria-label="Attic\."/.test(svg), "a room with no reading has its name alone");
    check((svg.match(/<text /g) || []).length === (svg.match(/<text [^>]*aria-hidden="true"/g) || []).length, "no word of the picture is said twice");
    check(/<g role="list" aria-label="Rooms">/.test(svg) && (svg.match(/<g role="listitem"><a class="fp-link"/g) || []).length === 4, "the picture is a list of links");
    check(!/ lit|open"|fp-move|fp-temp/.test(draw(PLAN, null)) && />Kitchen</.test(draw(PLAN, null)), "before the first reading there are names, and nothing else");
    const known = draw(PLAN, st, { known: { Kitchen: {}, Hall: {} } });
    check(!/room=Attic/.test(known) && />Attic</.test(known), "an outline whose room does not exist is drawn, and is no link");
    const cold = entry("Den", { radiators: [5] }, { 5: rad(5, 17.4, { states: { temperatureInput1: 17.4, temperatureSeenEpoch: fresh, setpointHeat: 18, "valve-position": 10 } }) }, { nowMs: now });
    const den = draw(square(200, 100, {}, { room: "Den" }), { Den: cold });
    check(/aria-label="Den\. 17\.4°, read at the radiator, not in the room\. /.test(den), "whose figure is a radiator's is told to a screen reader");
}
const evil = JSON.parse(JSON.stringify(PLAN));
evil.rooms[0].room = '"><script>x()</script>'; evil.rooms[0].label = "<b>K</b>"; evil.rooms[1].size = "<b>x</b>"; evil.shapes[0].label = "<i>c</i>";
const e = draw(evil, {}, { scale: 2 });
check(!/<script>x|<b>K|<b>x|<i>c/.test(e) && /room=%22%3E%3Cscript/.test(e) && /&lt;b&gt;x&lt;\/b&gt;/.test(e), "names and sizes from the settings are escaped and the link encoded");

// A whole house on a phone, a tablet and a wide window, whatever goes on in it:
// each room shows its name, or a number that the page explains; every line
// stands inside the room's walls, clear of the others and of the dot (F-138).
const HOUSE = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "floor_plan_shapes.json"), "utf8"));
const bad = (text) => ({ text, low: text.toLowerCase(), tone: "bad" });
const KINDS = { quiet: told({ temp: "18.8", drawn: { humidity: 55 } }), busy: told({ temp: "20.5", states: [bad("Window open"), "3 lights on"], drawn: { lit: true, moving: true, open: [9], humidity: 61 } }),
                hall: told({ states: ["1 light on"], drawn: { lit: true, partsText: "", parts: [{ id: 1, text: "18.5°", grey: true, band: "" }, { id: 2, text: "15.2°", grey: true, band: "" }] } }),
                leak: told({ temp: "19.9", states: [bad("Water found"), bad("Door open")], drawn: { wet: true, moving: true, humidity: 49 } }), nothing: told({ drawn: { moving: true } }) };
for (const px of [280, 350, 560, 900]) {
    const scale = px / HOUSE.width, wrong = [], sizes = [];
    let drawnNumbers = 0;
    for (const [kind, st] of Object.entries(KINDS)) {
        const plan = JSON.parse(JSON.stringify(HOUSE)), all = {};
        plan.rooms.forEach(r => { r.size = "4.4m x 3.4m"; all[r.room] = st; });
        const got = V.svg(plan, all, { scale, wide: px > 600 }), say = (i, w) => wrong.push(kind + " " + plan.rooms[i].room + " " + w);
        chunks(got.html).forEach((chunk, i) => {
            const pts = plan.rooms[i].points, list = texts(chunk), d = dotOf(chunk), name = plan.rooms[i].label == null ? plan.rooms[i].room : plan.rooms[i].label;
            const title = list.find(n => /fp-name/.test(n.k));
            if (name && !title) say(i, "has no name and no number");
            if (title && title.t !== name && !got.numbers.some(n => String(n.n) === title.t && n.name === name)) say(i, "has a number that is not explained");
            if (title && title.t !== name) drawnNumbers++;
            list.forEach((n, j) => {
                sizes.push(n.size * scale);
                for (const x of [n.x - half(n), n.x, n.x + half(n)]) for (const y of [n.y - n.size * 0.75, n.y - n.size * 0.3, n.y + n.size * 0.2]) if (!inside([x, y], pts)) { say(i, n.t + " crosses a wall"); return; }
                list.slice(j + 1).forEach(o => { if (Math.abs(o.x - n.x) < half(n) + half(o) && Math.abs(o.y - n.y) < Math.max(n.size, o.size) * 0.85) say(i, n.t + " on " + o.t); });
                if (d && Math.abs(d.x - n.x) < half(n) + d.r && d.y + d.r > n.y - n.size * 0.75 && d.y - d.r < n.y + n.size * 0.2) say(i, "dot on " + n.t);
            });
            if (d && !(inside([d.x - d.r, d.y], pts) && inside([d.x + d.r, d.y], pts))) say(i, "dot outside");
        });
        if (got.numbers.map(n => n.n).join() !== got.numbers.map((n, i) => i + 1).join()) wrong.push(kind + " numbers " + got.numbers.map(n => n.n));
    }
    check(!wrong.length, px + " px wide: every room has its name or a number, and no word is on another or on a wall: " + [...new Set(wrong)].slice(0, 8).join(", "));
    check(sizes.length > 60 && sizes.every(s => [12, 13, 15, 17].some(t => s >= t - 1e-6 && s < t + 0.11 * Math.max(scale, 1))), px + " px wide: every word is one of the theme's sizes, none under 12: " + Math.min(...sizes).toFixed(2));
    if (px === 280) check(drawnNumbers > 0, "and on a small phone some rooms are too small for a name: " + drawnNumbers);
    if (px === 900) check(!drawnNumbers, "but none in a wide window: " + drawnNumbers);
}

// Somebody walking in costs a room nothing it was saying: the dot stands before
// the first line, or where there is no room for it there, in a clear place.
{
    const both = (plan, o, scale) => [false, true].map(moving => {
        const all = {};
        plan.rooms.forEach(r => { all[r.room] = told(Object.assign({}, o, { drawn: Object.assign({}, o.drawn, { moving }) })); });
        return chunks(draw(plan, all, { scale }));
    });
    let moved = 0;
    for (const [kind, o] of Object.entries({ plain: { temp: "18.6" }, damp: { temp: "18.6", drawn: { humidity: 55 } }, lit: { temp: "18.6", states: ["1 light on"], drawn: { humidity: 55, lit: true } } })) {
        for (const scale of [1, 0.586, 0.447, 0.41, 0.355]) {
            const plan = JSON.parse(JSON.stringify(HOUSE));
            plan.rooms.forEach(r => { r.size = "4.4m x 3.4m"; });
            const [still, busy] = both(plan, o, scale), lost = [];
            busy.forEach((chunk, i) => {
                const a = texts(still[i]), b = texts(chunk), d = dotOf(chunk);
                if (!a.length) return;
                if (a.map(n => n.t + n.size).join() !== b.map(n => n.t + n.size).join()) lost.push(plan.rooms[i].room + ": " + reads(still[i]) + " -> " + reads(chunk));
                if (!d) { lost.push(plan.rooms[i].room + " has no dot"); return; }
                if (Math.abs(d.y - b[0].y + b[0].size * 0.35) > 1 || d.x > b[0].x) moved++;
            });
            check(!lost.length, kind + " at scale " + scale + ": movement costs no room a word or a size: " + lost.join(", "));
        }
    }
    check(moved > 0, "somewhere in that house the dot had to stand elsewhere (" + moved + " times)");
    const seen = (plan, o) => both(plan, o, 1).map(l => reads(l[0]) + (dotOf(l[0]) ? " *" : "")).join(" then ");
    check(seen(square(70, 60), { temp: "18.6" }) === "Kitchen / 18.6° then Kitchen / 18.6° *", "a name with no room for the dot beside it stays: " + seen(square(70, 60), { temp: "18.6" }));
    check(seen(square(8, 8), { temp: "18.6" }) === " then ", "a room too small for a number and for the smallest dot has neither: " + seen(square(8, 8), { temp: "18.6" }));
    const roomy = both(square(88, 60, { width: 800, height: 600 }), { temp: "18.6" }, 1).map(l => texts(l[0]).map(n => n.size).join());
    check(roomy[0] === "17,15" && roomy[1] === roomy[0], "nor are its words made smaller for the dot: " + roomy.join(" then "));
    // words that had to move over for the dot do not come to stand on a drawn line
    const ridge = square(200, 120, { lines: [{ from: [77, 0], to: [77, 120] }] }, { at: [38, 60] });
    const [, over] = both(ridge, { temp: "18.6", states: ["1 light on"] }, 1), right = Math.max(...texts(over[0]).map(n => n.x + half(n)));
    check(dotOf(over[0]) && right < 77, "the words stay off a line the plan draws, such as a roof ridge: they end at " + right.toFixed(0));
}

// What a room leaves out when it is small: its size first, then the humidity,
// the second thing said, the first, the figure, and its name last of all, for
// which a number then stands.
{
    const says = (w, h, o, room, opts) => { const g = V.svg(square(w, h, {}, Object.assign({ size: "4.4m x 3.4m" }, room)), { Kitchen: told(o) }, Object.assign({ scale: 1, wide: true }, opts)); return reads(g.html) + (g.numbers.length ? " [" + g.numbers.map(n => n.n + " " + n.name) + "]" : ""); };
    const full = { temp: "18.6", states: ["1 light on", "Heating"], drawn: { humidity: 57, lit: true } };
    const seen = [[200, 100], [160, 54], [112, 54], [100, 54], [70, 38], [70, 24], [46, 24], [30, 24], [10, 10]].map(([w, h]) => says(w, h, full));
    checkRow(seen, ["Kitchen / 4.4m x 3.4m / 18.6° · 57% / 1 light on, heating", "Kitchen / 18.6° · 57% / 1 light on, heating", "Kitchen / 18.6° · 57% / 1 light on",
                    "Kitchen / 18.6° · 57% / 1 light on", "Kitchen / 18.6°", "Kitchen", "1 [1 Kitchen]", "1 [1 Kitchen]", ""], "a smaller and smaller room gives up its least needed words first");
    check(says(110, 60, { states: ["3 lights on", "Fire on"] }) === "Kitchen / 3 lights on / fire on", "what is said takes two lines where one is too wide: " + says(110, 60, { states: ["3 lights on", "Fire on"] }));
    check(says(200, 100, full, {}, { wide: false }) === "Kitchen / 18.6° / 1 light on, heating", "on a phone there is no size and no humidity: " + says(200, 100, full, {}, { wide: false }));
    check(says(200, 60, {}) === "Kitchen / 4.4m x 3.4m", "a quiet room does not say so, for its colour does: " + says(200, 60, {}));
    check(says(200, 100, { temp: "18.6", states: [{ text: "Quiet", low: "quiet", tone: "" }] }, { size: "" }) === "Kitchen / 18.6°", "and with a figure neither: " + says(200, 100, { temp: "18.6", states: [{ text: "Quiet", low: "quiet", tone: "" }] }, { size: "" }));
    // the numbers go in the plan's own order
    const row = { width: 400, height: 300, rooms: ["Conservatory", "Hall", "En Suite"].map((room, i) => ({ room, points: [[i * 45, 0], [i * 45 + 40, 0], [i * 45 + 40, 60], [i * 45, 60]] })) };
    const g = V.svg(row, null, { scale: 1 });
    check(JSON.stringify(g.numbers.map(n => [n.n, n.name])) === '[[1,"Conservatory"],[2,"En Suite"]]' && chunks(g.html).map(reads).join() === "1,Hall,2", "rooms with no space for a name are numbered in the plan's order: " + JSON.stringify(g.numbers));
    // readings at their own places, or under the name when one has no room there
    const parts = { drawn: { partsText: "18.5° and 18.2° at radiators", parts: [{ id: 8, text: "18.5°", grey: true, band: "" }, { id: 9, text: "18.2°", grey: true, band: "" }] }, states: [{ text: "18.5° and 18.2° at radiators", low: "18.5° and 18.2° at radiators", tone: "" }] };
    const hall = (w) => says(0, 0, parts, { label: "Hall", points: [[0, 0], [w, 0], [w, 200], [100, 200], [100, 60], [0, 60]], readings: [{ id: 8, at: [w - 14, 180] }, { id: 9, at: [w - 14, 120] }] });
    check(hall(140) === "Hall / 4.4m x 3.4m / 18.5° / 18.2°", "placed readings stand at their places, and are not said again: " + hall(140));
    check(!/ \/ 18\.5° \/ 18\.2°/.test(hall(128)), "with no room there they are not squeezed in: " + hall(128));
    // the page's own measure of a word is used where it gives one
    const plan = { width: 400, height: 300, rooms: [{ room: "Conservatory", points: [[0, 0], [70, 0], [70, 40], [0, 40]] }] };
    check(V.svg(plan, null, { scale: 1 }).numbers.length === 1 && V.svg(plan, null, { scale: 1, measure: (t, px) => t.length * px * 0.4 }).numbers.length === 0, "a name is fitted by the page's measure of it");
}
function checkRow(got, want, what) { check(JSON.stringify(got) === JSON.stringify(want), what + ": " + JSON.stringify(got)); }

// a fixture with room for its name keeps it, on a wide window
{
    const house = (...shapes) => ({ width: 913, height: 1000, rooms: [{ room: "Kitchen", points: [[0, 0], [400, 0], [400, 300], [0, 300]] }], shapes });
    const porch = { label: "Porch", points: [[752, 322], [852, 322], [852, 455], [752, 455]] }, tiny = { label: "Wardrobe", points: [[0, 900], [40, 900], [40, 930], [0, 930]] };
    const labels = (plan, wide) => (draw(plan, {}, { scale: 0.8, wide }).match(/class="fp-fixlab"[^>]*>[^<]*/g) || []).length;
    check(labels(house(porch), true) === 1 && labels(house(porch), false) === 0, "the names of cupboards come from 700 px");
    check(/>Porch</.test(draw(house(porch, tiny), {}, { scale: 0.8, wide: true })) && labels(house(porch, tiny), true) === 1, "one too small for its name does not take the others' away");
}

// The colours of the figures are DashTile.temp.band's, of the figure as shown.
{
    const at = (t, st) => entry("Den", { sensors: [60] }, { 60: dev(60, { states: Object.assign({ temperature: t, humidity: 50 }, st) }) }, { nowMs: now });
    const cls = (r) => (draw(square(300, 200, {}, { room: "Den" }), { Den: r }).match(/<tspan class="(fp-temp[^"]*)"/) || [])[1];
    checkRow([15.94, 15.96, 18, 20.94, 20.96, 23.96].map(t => cls(at(t))), ["fp-temp t-cold", "fp-temp", "fp-temp", "fp-temp", "fp-temp t-warm", "fp-temp t-hot"], "cold, plain, warm and hot, by the figure as it is shown");
    const F = { "temperature.ui": "68.0 °F" };
    check(T.temp.unit(dev(60, { states: Object.assign({ temperature: 68 }, F) })) === "F", "a Fahrenheit sensor is known for one");
    checkRow([68, 77, 59].map(t => cls(at(t, F))), ["fp-temp", "fp-temp t-hot", "fp-temp t-cold"], "in a Fahrenheit house 68 is plain, 77 red and 59 blue");
    // One unit for the whole house: one thermostat says which, and the plain sensors of the other rooms go by it (and so does the key).
    const bands = (defs, list, unit) => {
        const cfg = ctx.window.INDIGO_CONFIG, all = Object.fromEntries(Object.keys(defs).map(n => [n, defs[n]]));
        ctx.window.INDIGO_CONFIG = Object.assign({}, cfg, unit && { temperatureUnit: unit });
        try {
            const rs = Object.fromEntries(ctx.window.HomeView.rooms(list, { rooms: all }, { nowMs: now }).map(r => [r.name, r]));
            const parts = ((rs.Hall || {}).drawn || {}).parts;
            return Object.keys(defs).map(n => rs[n].drawn.band || "plain").concat(parts ? parts.map(p => p.band || "grey") : [], V.key({ rooms: Object.keys(defs).map(room => ({ room })) }, all, rs, {}).scale.slice(0, 9));
        } finally { ctx.window.INDIGO_CONFIG = cfg; }
    };
    const warm = (id, t, st) => dev(id, { name: "Air " + id, states: Object.assign({ temperature: t, humidity: 50 }, st) });
    const five = { Den: { sensors: [60] }, Loft: { sensors: [61] }, Porch: { sensors: [62] }, Snug: { sensors: [63] }, Study: { sensors: [64] } };
    const american = [warm(60, 59.4), warm(61, 62.6), warm(62, 71.2), warm(63, 76), warm(64, 66, F)];
    checkRow(bands(five, american), ["cold", "plain", "warm", "hot", "plain", "Below 61\u00b0"], "a Fahrenheit house where one device says so");
    checkRow(bands(five, american.map(d => (d.id === 64 ? warm(64, 66) : d))), ["cold", "plain", "warm", "hot", "plain", "Below 61\u00b0"], "and one where none does: no room is at 60 degrees Celsius");
    checkRow(bands(five, [warm(60, 12), warm(61, 18), warm(62, 22), warm(63, 25), warm(64, 52)]), ["cold", "plain", "warm", "hot", "hot", "Below 16\u00b0"], "a cupboard with a hot tank does not make a Celsius house Fahrenheit");
    checkRow(bands(five, [warm(60, 41, F), warm(61, 43, F), warm(62, 40, F), warm(63, 44), warm(64, 39)]), ["cold", "cold", "cold", "cold", "cold", "Below 61\u00b0"], "nor does a hard frost make a Fahrenheit house that says so Celsius");
    checkRow(bands(five, [warm(60, 12), warm(61, 18), warm(62, 22), warm(63, 25), warm(64, 19)], "F").slice(-1).concat(bands(five, american, "C").slice(0, 1)), ["Below 61\u00b0", "hot"], "the setting goes before what they seem to be");
    checkRow(bands({ Den: { sensors: [60] }, Loft: { sensors: [61] }, Hall: { radiators: [5, 6] } }, [warm(60, 68), warm(61, 70), rad(5, 60, { states: { temperatureInput1: 60, temperatureSeenEpoch: fresh, setpointHeat: 64, "valve-position": 10 } }), rad(6, 59)]),
        ["plain", "warm", "plain", "grey", "cold", "Below 61\u00b0"], "and two at their own places go by it too");
    // a valve reads low, beside the pipe: its figure is grey, and never blue for cold
    const valve = entry("Den", { radiators: [5] }, { 5: rad(5, 14.1, { states: { temperatureInput1: 14.1, temperatureSeenEpoch: fresh, setpointHeat: 18, "valve-position": 10 } }) }, { nowMs: now });
    const wall = entry("Den", { radiators: [5] }, { 5: rad(5, 14.1) }, { nowMs: now });
    const one = (r) => (draw(square(300, 200, {}, { room: "Den" }), { Den: r }).match(/<text class="(fp-temp[^"]*)"/) || [])[1];
    checkRow([one(valve), one(wall)], ["fp-temp fp-grey", "fp-temp t-cold"], "a radiator's figure is grey, a thermostat's has its colour");
    // and so where two stand at their own places
    const two = entry("Hall", { radiators: [5, 6] }, { 5: rad(5, 14.1, { states: { temperatureInput1: 14.1, temperatureSeenEpoch: fresh, setpointHeat: 18, "valve-position": 10 } }), 6: rad(6, 15) }, { nowMs: now });
    const plan = square(400, 300, {}, { room: "Hall", readings: [{ id: 5, at: [50, 250] }, { id: 6, at: [350, 250] }] });
    checkRow((draw(plan, { Hall: two }).match(/class="fp-temp fp-spot[^"]*"/g) || []), ['class="fp-temp fp-spot fp-grey"', 'class="fp-temp fp-spot t-cold"'], "a placed reading likewise");
    const lost = S("Hall", { 8: { errorState: "lost" } }, { room: "Hall" }).entry;
    const pl = square(400, 300, {}, { room: "Hall", readings: [{ id: 8, at: [80, 250] }, { id: 9, at: [350, 250] }] });
    check(/fp-spot[^>]*>not reading</.test(draw(pl, { Hall: lost })), "a placed valve that cannot be read says not reading at its spot");
}

// A room smaller than a finger has a clear square to press, off its neighbours.
{
    const pair = { width: 300, height: 300, rooms: [{ room: "Loo", points: [[100, 100], [120, 100], [120, 120], [100, 120]] }, { room: "Hall", points: [[120, 60], [220, 60], [220, 160], [120, 160]] }] };
    const r = (draw(pair, null).match(/<rect class="fp-finger" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/) || []).slice(1).map(Number);
    check(r.length === 4 && r[2] >= 44 && r[3] >= 44 && r[0] + r[2] <= 120.5, "a small room is widened to 44 px, away from the next one: " + r);
    check((draw(pair, null).match(/fp-finger/g) || []).length === 1, "a room that is large enough is not");
}

// windows and doors drawn where they are (3.88.0); red where they count (3.114.0)
{
    const den = [{ room: "Den", label: "Den", points: [[0, 0], [400, 0], [400, 300], [0, 300]] }];
    const plan = { width: 400, height: 300, rooms: den,
                   openings: [{ id: 70, from: [0, 50], to: [0, 120] }, { id: 71, from: [100, 0], to: [180, 0] },
                              { id: 72, from: [400, 50], to: [400, 90] }, { id: 73, from: [200, 300], to: [260, 300] }, { id: 74, from: [1, 1], to: [2, 2] }] };
    const byId = { 70: dev(70, { name: "Left Window", onState: true }), 71: dev(71, { name: "Outside Door", onState: false }),
                   72: dev(72, { name: "Side Door", onState: true, errorState: "timeout" }), 73: dev(73, { name: "Old Door", onState: true, enabled: false }) };
    const out = draw(plan, { Den: told({}) }, { byId });
    check(/<g class="fp-opening open counts" role="img" aria-label="Left Window: open"><title>Left Window: open<\/title><line class="fp-gap" x1="0" y1="50" x2="0" y2="120"/.test(out), "an open window leaves a gap in its wall, and says its name");
    // Hinged at (0,50), 70 long, swung 20 degrees outwards (x < 0, outside the room).
    const leaf = out.match(/<line class="fp-leaf" x1="0" y1="50" x2="([-\d.]+)" y2="([-\d.]+)"/);
    check(leaf && Math.abs(Number(leaf[1]) - (-70 * Math.sin(Math.PI / 9))) < 0.2 && Math.abs(Number(leaf[2]) - (50 + 70 * Math.cos(Math.PI / 9))) < 0.2,
          "its leaf swings 20 degrees outwards from the hinge: " + (leaf && leaf.slice(1)));
    check(/<g class="fp-opening shut"[^>]*><title>Outside Door: shut<\/title><line class="fp-glass"/.test(out), "a shut door is a thin line with its ends marked");
    check(/<g class="fp-opening unread"[^>]*><title>Side Door: not answering/.test(out), "a sensor in error is never drawn open or shut");
    check(!/Old Door/.test(out), "a sensor switched off is not drawn");
    check((out.match(/class="fp-opening/g) || []).length === 4 && /<g class="fp-opening unread"[^>]*><title>Device 74 \(device 74 is not in Indigo\): not answering/.test(out),
          "an opening whose device is not in Indigo is drawn not reading");
    const pp = V.problems(plan, { Den: {} }, {}, byId, now);
    check(JSON.stringify([pp.missing, pp.unread.map(u => u.name), pp.unknown]) === '[[74],["Side Door"],[]]', "and the page names it, with the one not reading: " + JSON.stringify(pp));
    check(!/fp-opening/.test(draw(plan, null)), "with no devices yet, nothing is drawn");
    const old = draw(plan, { Den: told({}) }, { byId, old: true });
    check(/fp-opening unsure" role="img" aria-label="Left Window: it was open"/.test(old) && /Outside Door: it was shut/.test(old) && !/fp-opening (open|shut)/.test(old), "once the readings have stopped, no door is drawn as if anybody knew");
    const only = (o) => draw({ width: 400, height: 300, rooms: den, openings: [o] }, { Den: told({}) }, { byId });
    check(/fp-gap/.test(only({ id: 70, kind: "sliding", from: [0, 50], to: [0, 120] })) && !/fp-leaf/.test(only({ id: 70, kind: "sliding", from: [0, 50], to: [0, 120] })), "an open sliding door is a gap alone");
    const lf = only({ id: 70, hinge: "to", flip: true, from: [0, 50], to: [0, 120] }).match(/<line class="fp-leaf" x1="0" y1="120" x2="([-\d.]+)"/);
    check(lf && Number(lf[1]) > 0, "hinge to and flip: the leaf swings from the other end, into the room: " + (lf && lf[1]));
    // An inside door may stand open: it is drawn so, and in no alarm. A window that counts is red.
    const rooms = { Den: { windows: [70] } }, only70 = { width: 400, height: 300, rooms: den, openings: [plan.openings[0]] };
    const look = (setup, p) => { const l = H.rooms([byId[70]], { rooms }, { nowMs: now, setup }); return draw(p || only70, { Den: l[0] }, { byId, outside: l.outside }); };
    const inner = look({ openings: [], locks: [], garages: [] }), outer = look({ openings: [70], locks: [], garages: [] });
    check(/fp-opening open"/.test(inner) && /fp-opening open counts"/.test(outer), "an inside door that stands open is drawn open in plain colour, one that counts in red");
    check(!/fp-room[^"]* open"/.test(inner + outer), "drawn on its wall, it does not also redden the room");
    const bare = Object.assign({}, only70, { openings: [] });
    check(!/fp-room[^"]* open"/.test(look({ openings: [], locks: [], garages: [] }, bare)) && /fp-room[^"]* open"/.test(look({ openings: [70], locks: [], garages: [] }, bare)), "with no place on the plan, the room is outlined in red for one that counts only");
    check(/fp-opening open"/.test(draw(only70, { Den: told({}) }, { byId, outside: new Set([1]) })), "and so for one that no room lists");
}

// a garage door on the plan, read by its doorState (3.90.0)
{
    const plan = { width: 400, height: 300, rooms: [{ room: "Garage", points: [[0, 0], [300, 0], [300, 300], [0, 300]] }, { room: "Hall", points: [[300, 0], [400, 0], [400, 300], [300, 300]] }],
                   openings: [{ id: 80, kind: "overhead", from: [0, 50], to: [0, 150] }] };
    const gd = (st, extra) => Object.assign(dev(80, { name: "Garage Door", states: { doorState: st } }), extra || {});
    const door = (d) => draw(plan, {}, { byId: { 80: d } });
    check(/fp-opening shut/.test(door(gd("closed"))), "a closed garage door is drawn shut");
    check(/fp-opening open/.test(door(gd("open"))) && /fp-gap/.test(door(gd("open"))) && !/fp-leaf/.test(door(gd("open"))), "an open overhead door is a gap alone");
    check(/fp-opening open/.test(door(gd("opening"))), "opening counts as open");
    check(/fp-opening unread/.test(door(gd("unknown"))), "an unknown door state is not reading");
    check(/fp-opening unread/.test(door(gd("open", { errorState: "timeout" }))), "a door device in error is not reading");
    const byId = { 80: gd("open") }, hall = entry("Hall", { doors: [{ deviceId: 80, label: "Garage Door" }] }, byId, { nowMs: now });
    check(!/<polygon class="fp-room[^"]* open"/.test(draw(plan, { Hall: hall }, { byId })), "a garage door drawn on its wall leaves the Hall outline alone, though the Hall lists it");
}

// a door with no sensor, and a plain dashed line (3.91.0)
{
    const plan = square(300, 300, { openings: [{ label: "Left garage door", kind: "overhead", from: [20, 300], to: [120, 300] }], lines: [{ from: [150, 0], to: [150, 300] }] });
    const out = draw(plan, {}, { byId: {} });
    check(/fp-opening shut/.test(out) && /<title>Left garage door<\/title>/.test(out), "a door with no sensor is drawn shut and named");
    check(/fp-opening shut/.test(draw(plan, {}, { byId: {}, old: true })), "and never as one that was read");
    check(/<line class="fp-line" x1="150" y1="0" x2="150" y2="300"/.test(out), "a plain line is drawn");
}

// single lamps and sensors placed on the plan (3.92.0)
{
    const plan = square(300, 300, { marks: [{ id: 90, at: [150, 290] }, { id: 91, at: [60, 290], kind: "motion" }] });
    const lamp = (on) => dev(90, { name: "Garage Light", onState: on, brightness: on ? 100 : 0 });
    const pir = (on, extra) => Object.assign(dev(91, { name: "Drive Left Motion", onState: on }), extra || {});
    const dots = (a, b) => draw(plan, {}, { byId: { 90: a, 91: b } });
    check(/fp-dev light on"/.test(dots(lamp(true), pir(false))) && /fp-dev light"/.test(dots(lamp(false), pir(false))), "a lamp that is on is filled, one that is off is a ring");
    check(/fp-dev motion on"/.test(dots(lamp(false), pir(true))) && /Drive Left Motion: movement/.test(dots(lamp(false), pir(true))), "a sensor seeing movement is filled and says so");
    const there = on => Object.assign(pir(on), { name: "Hall Presence" });
    check(/Hall Presence: somebody there/.test(dots(lamp(false), there(true))) && /Hall Presence: nobody seen/.test(dots(lamp(false), there(false))) && /Hall Presence: not answering/.test(dots(lamp(false), there(null))), "and one that senses presence says who is there, not movement");
    check(/fp-dev motion unread"/.test(dots(lamp(false), pir(true, { errorState: "timeout" }))), "a sensor in error is not reading");
    check(!/fp-dev/.test(dots(lamp(true), pir(true, { enabled: false })).replace(/fp-dev light on/, "")), "a disabled device is not drawn");
    const none = V.problems(plan, { Kitchen: {} }, {}, { 90: lamp(true) }, now);
    check(none.missing.join() === "91" && !none.unread.length, "and one that is no longer in Indigo is named: " + JSON.stringify(none));
}

// what the page says beneath: each thing once, with its room
{
    const r = S("Hall", { 7: { errorState: "lost" } }, { room: "Hall" }).entry, plan = { rooms: [{ room: "Hall" }, { room: "Attic" }], openings: [{ id: 7 }] };
    const p = V.problems(plan, { Hall: {} }, { Hall: r }, devices({ 7: { errorState: "lost" } }), now);
    check(JSON.stringify(p) === '{"unread":[{"name":"Front Door","room":"Hall"}],"missing":[],"unknown":["Attic"]}', "a door on the wall and in its room is said once, with the room: " + JSON.stringify(p));
}

// what the colours mean: nothing that this plan cannot show
{
    const marks = (plan, all, rooms, byId) => V.key(plan, all, rooms || {}, byId || {}).marks.map(m => m.mark).join();
    const hall = { rooms: [{ room: "Hall" }] };
    check(marks(hall, { Hall: { lights: [1] }, Loft: { motion: [2], windows: [3] } }) === "lit,unread", "a hall with a light and no more: " + marks(hall, { Hall: { lights: [1] }, Loft: { motion: [2] } }));
    check(marks(Object.assign({ openings: [{}], marks: [{}] }, hall), { Hall: { motion: [4], fire: [2] } }, {}, { 4: dev(4, { name: "Hall Motion" }) }) === "lit,open,opening,opening-unread,move,mark,unread", "one with doors, a sensor and lamps in their places");
    check(marks(hall, { Hall: { sensors: [4] } }, {}, { 4: dev(4, { name: "Hall Water Leak" }) }) === "wet,unread" && !marks(hall, { Hall: {} }), "water only where something can find it, and an empty room has none");
    const said = V.key(Object.assign({ openings: [{}] }, hall), { Hall: { motion: [4] } }, {}, { 4: dev(4, { name: "Hall Motion" }) }).marks.filter(m => /unread/.test(m.mark)).map(m => m.say).join("|");
    check(said === "A window or door whose sensor is not answering|Something in the room is not answering", "a window does not read, its sensor does not answer: " + said);
    const F = (t, unit) => entry("Hall", { sensors: [60] }, { 60: dev(60, { states: { temperature: t, humidity: 50, "temperature.ui": t + " °" + unit } }) }, { nowMs: now });
    const scale = (r) => V.key(hall, { Hall: { sensors: [60] } }, { Hall: r }, {}).scale;
    check(scale(F(19, "C")) === "Below 16° is blue, 21° or more amber, 24° or more red.", "the scale has no degree in two colours: " + scale(F(19, "C")));
    check(scale(F(68, "F")) === "Below 61° is blue, 70° or more amber, 75° or more red.", "and is in the unit of the house: " + scale(F(68, "F")));
    const valve = entry("Hall", { radiators: [5] }, { 5: rad(5, 17, { states: { temperatureInput1: 17, temperatureSeenEpoch: fresh, setpointHeat: 18, "valve-position": 10 } }) }, { nowMs: now });
    check(scale(valve) === "Grey is read at a radiator, not in the room.", "a house of radiators alone has no scale, and is told what grey is: " + scale(valve));
    check(scale(told({})) === "", "a house with no figure has neither");
}

// the room's temperature: a sensor, else sampling presence sensors, else the radiator
{
  const by = (list) => Object.fromEntries(list.map(d => [d.id, d]));
  const def = { sensors: [50], motion: [51, 52, 53], radiators: [54] };
  const sensor = (o) => dev(50, Object.assign({ name: "Room T&H", states: { temperature: 20.04, humidity: 95 } }, o));
  const fp = (id, t, samp, h) => dev(id, { name: "Presence " + id, states: { temperature: t, humidity: h, tempAndHumiditySampling: samp } });
  const radv = rad(54, 21.6, { states: { temperatureInput1: 21.6, setpointHeat: 22, temperatureSeenEpoch: fresh, "valve-position": 60 } });
  let rt = V.airSources(def, by([sensor(), fp(51, 18, "low", 60), fp(52, 25, false, 40), dev(53, { name: "Leak", states: { temperature: 0, deviceTemperature: 22 } }), radv])).rt;
  check(rt && rt.from === "sensor" && rt.temp === 20 && rt.humidity === 95, "a temperature sensor wins: " + JSON.stringify(rt));
  check(rt.heating === true, "the radiator's call for heat is kept whichever source gave the temperature");
  rt = V.airSources(def, by([sensor({ errorState: "timeout" }), fp(51, 18, "low", 60), fp(52, 25, false, 40), fp(53, 17, "custom", 50), radv])).rt;
  check(rt && rt.from === "presence" && rt.temp === 17.5 && rt.humidity === 55 && rt.count === 2,
        "with the sensor in error, the sampling presence sensors average and the one not sampling is left out: " + JSON.stringify(rt));
  rt = V.airSources(def, by([sensor({ enabled: false }), fp(51, 18, "off", 60), fp(52, 25, "False", 40), dev(53, { name: "Leak", states: { temperature: 0 } }), radv])).rt;
  check(rt && rt.from === "radiator" && rt.temp === 21.6 && rt.humidity === null, "with no air reading, the radiator valve: " + JSON.stringify(rt));
  check(/radiator valve/.test(V.roomTempSource(rt)) && /low/.test(V.roomTempSource(rt)), "and the page says it came from the valve: " + V.roomTempSource(rt));
  check(V.airSources({ motion: [53] }, by([dev(53, { states: { temperature: 0 } })])).rt === null, "a room where nothing measures the air has no temperature");
  check(V.roomTempSource({ from: "presence", count: 1 }) === "from the presence sensor", "one presence sensor in words");
  check(V.roomTempSource({ from: "presence", count: 2 }) === "the average of two presence sensors", "two in words");
  check(V.roomTempSource({ from: "radiator", count: 2 }) === "from two radiator valves, each shown by itself, which often read a degree or so low", "plural valves, plural verb");
  const fl = sum(def, by([sensor(), fp(51, 18, "low", 60), fp(52, 25, false, 40), dev(53, { name: "Leak" }), radv]), {});
  check(fl.temp === 20 && fl.heating === true, "the floor plan shows the same temperature as the room page: " + fl.temp);
}

// other switches: named when on, never counted as lights
{
  const def = { lights: [], switches: [70] };
  const on  = { 70: { id: 70, name: "En Suite Floor Heating Switch", onState: true, states: { onOffState: true } } };
  const s = sum(def, on, { room: "En Suite" });
  check(s.lightsOn === 0, "a switch that is on is not a light");
  check(s.switchesOn.length === 1 && s.switchesOn[0] === "floor heating", "a switch is named in words: " + JSON.stringify(s.switchesOn));
  check(words(s) === "Floor heating on", "the room reads floor heating on: " + words(s));
  const off = { 70: { id: 70, name: "En Suite Floor Heating Switch", onState: false, states: { onOffState: false } } };
  check(words(sum(def, off, { room: "En Suite" })) === "All off", "a switch that is off is quiet");
}

// a fan that a room lists among its lights (3.110.0): named when it runs, never counted as a light
{
  const def = { lights: [71, 72] }, fan = (on, light) => ({ 71: { id: 71, name: "Sun Room Fan", onState: on, states: {} }, 72: { id: 72, name: "Sun Room Fan Light", onState: light, states: {} } });
  const s = sum(def, fan(true, false), { room: "Sun Room" });
  check(s.lightsOn === 0 && words(s) === "Fan on", "a fan that runs is not a light: " + words(s));
  check(words(sum(def, fan(true, true), { room: "Sun Room" })) === "1 light on, fan on", "a fan's own light is one");
  check(words(sum(def, fan(false, false), { room: "Sun Room" })) === "All off", "a fan that stands still is quiet");
}

// review 16-12-2026: findings 9, 37, 40, 41, 42, 88
{
  const by = (list) => Object.fromEntries(list.map(d => [d.id, d]));
  // (9) a relay door whose contact is OFF when open, placed on the wall, is drawn open as the words say
  const plan = { width: 400, height: 300, rooms: [{ room: "Porch", points: [[0, 0], [300, 0], [300, 300], [0, 300]] }],
                 openings: [{ id: 40, from: [0, 50], to: [0, 150] }] };
  const def = { doors: [{ statusContactId: 40, label: "Side", openWhenContactOnState: false }] };
  for (const [on, want] of [[false, "open"], [true, "shut"]]) {
    const byId = by([dev(40, { name: "Side Contact", onState: on })]);
    const st = { Porch: entry("Porch", def, byId) };
    const out = draw(plan, st, { byId });
    check(new RegExp('fp-opening ' + want).test(out), "a relay door, contact " + (on ? "on" : "off") + ", is drawn " + want + " as the room reads it");
    check(!/<polygon class="fp-room[^"]* open"/.test(out), "and, drawn on its wall, does not also redden the room");
  }
  // (37) an air sensor silent for over 3 hours is not the room now: the fresh valve gives the figure
  const nowMs = Date.now();
  const old = new Date(nowMs - 4 * 3600 * 1000), recent = new Date(nowMs - 10 * 60 * 1000);
  const local = (d) => d.toISOString();
  const sens = (seen) => dev(60, { name: "Den T&H", states: { temperature: 25.2, humidity: 70, lastSeen: local(seen) } });
  const valve = rad(61, 18.4, { name: "Study Radiator" });
  let a = V.airSources({ sensors: [60], radiators: [61] }, by([sens(old), valve]), {});
  check(a.rt && a.rt.from === "radiator" && a.rt.temp === 18.4 && a.skipped === 1 && a.rt.staleSensors === 1,
        "a sensor 4 hours silent is left out and the valve gives the figure: " + JSON.stringify(a));
  a = V.airSources({ sensors: [60], radiators: [61] }, by([sens(recent), valve]), {});
  check(a.rt && a.rt.from === "sensor" && a.rt.temp === 25.2 && a.skipped === 0, "a sensor heard 10 minutes ago is used: " + JSON.stringify(a));
  check(sum({ sensors: [60], radiators: [61] }, by([sens(old), valve]), {}).unread === 1, "and the silent sensor counts as not reading");
  // (40) the bridge's seed 0.0 and 0% is no reading
  a = V.airSources({ sensors: [60], radiators: [61] }, by([dev(60, { states: { temperature: 0, humidity: 0 } }), valve]), {});
  check(a.rt && a.rt.temp === 18.4 && a.rt.from === "radiator" && a.skipped === 1, "a new sensor's seed 0 degrees and 0% is not a reading: " + JSON.stringify(a));
  check(V.airSources({ sensors: [60] }, by([dev(60, { states: { temperature: 0, humidity: 41 } })])).rt.temp === 0, "0 degrees with a real humidity is a reading");
  // (41) a relay lamp with no brightness placed on the plan is a light, a sensor is a sensor
  check(V.markKind({ "class": "indigo.RelayDevice" }) === "light" && V.markKind({ "class": "indigo.DimmerDevice" }) === "light"
        && V.markKind({ "class": "indigo.SensorDevice" }) === "motion", "a relay or dimmer is a light, a sensor a sensor");
  const mk = draw({ width: 400, height: 300, rooms: plan.rooms, marks: [{ id: 62, at: [50, 50] }, { id: 63, at: [80, 80] }] }, {},
                   { scale: 1, byId: by([dev(62, { name: "Outside Light", "class": "indigo.RelayDevice", onState: true })]) });
  check(/fp-dev light on"[^>]*><title>Outside Light: on</.test(mk), "a relay outside light is drawn as a light that is on");
  check(/fp-dev motion unread"[^>]*><title>Device 63 \(not in Indigo\): not answering</.test(mk), "a mark whose device is gone is drawn not reading and named");
  // (42) a fire in the room's Fire section is reported
  check(words(sum({ fire: [64] }, by([dev(64, { name: "Fire", onState: false, states: { measuredState: "on" } })]), {})) === "Fire on",
        "a fire in the Fire section measured on says so");
  check(sum({ fire: [64] }, by([dev(64, { name: "Fire", onState: true })]), {}).fire, "a fire with no measured plug, on, is on");
  check(sum({ fire: [64] }, by([dev(64, { name: "Fire", onState: true, errorState: "x" })]), {}).unread === 1, "a fire that cannot be read is not reading");
  // (88) a room with only a temperature sensor is listed
  const rows2 = H.rooms(Object.values(by([dev(60, { states: { temperature: 19 } }), dev(64, { name: "Fire" })])), { rooms: { Loft: { sensors: [60] }, Shed: { fire: [64] } } }, { nowMs });
  check(rows2.map(r => r.name).join() === "Loft,Shed", "a room with only a sensor, or only a fire, has a tile: " + rows2.map(r => r.name).join());
}

// ── geometry ─────────────────────────────────────────────────────────────
const c = V.centre([[0, 0], [10, 0], [10, 10], [0, 10]]);
check(c[0] === 5 && c[1] === 5, "the middle of a square");
const flat = V.centre([[0, 0], [10, 0], [20, 0]]);
check(flat[0] === 10 && flat[1] === 0, "a shape with no area falls back to its box's middle");


// one rounding for a temperature, on a radiator's card and on the plan (21-12 review)
const UI = ctx.window.DashUI;
const deg = (v, p) => UI.deg ? UI.deg(v, p) : "no DashUI.deg";
check(deg(17.45) === "17.5" && deg(18.45) === "18.5" && deg(-0.45) === "-0.5" && deg(1.005, 2) === "1.01",
      "halves go away from nought: " + deg(17.45));
check(deg(-0.4, 0) === "0" && deg(-0.04) === "0.0" && deg(-1.2, 0) === "-1", "never -0: " + deg(-0.4, 0));
check(deg(null) === null && deg("") === null && deg(undefined) === null && deg("n/a") === null, "no reading is no text, never 0");
const cardHtml = ctx.window.DashTile.radiator(rad(5, 17.45), {});
check(/class="d-big">17\.5°</.test(cardHtml), "the radiator's card says 17.5: " + cardHtml);
k = words(S("Kitchen", { 5: { states: { temperatureInput1: 17.45 } } }));
check(k === "1 light on, 17.5°", "and so does the floor plan: " + k);

done();
