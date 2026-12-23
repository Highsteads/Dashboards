// Filename:    test_floorplan_view.mjs
// Description: Node contract test for FloorPlanView (floorplan-view.js), the
//              Floor plan page (3.81.0). It loads the real DashTile and
//              DashAction, so a room is read exactly as the room pages read
//              it. The plan and devices are made up.
// Author:      CliveS & Claude Opus 5.5
// Date:        14-12-2026
// Version:     1.2 (22-12-2026: words at the theme's sizes, inside the real walls, least needed first)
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
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "floorplan-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
}
const V = ctx.window.FloorPlanView;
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
const S = (room, over, opts) => V.summarise(ROOMS[room], devices(over), opts);

// ── one room, read as the room pages read it ─────────────────────────────
let k = S("Kitchen");
check(k.lightsOn === 1 && k.open.length === 0 && !k.moving && k.temp === 19.5 && !k.heating && k.unread === 0,
      "kitchen: one light on, nothing open, 19.5 degrees: " + JSON.stringify(k));
check(V.words(k) === "1 light on and 19.5°", "in words: " + V.words(k));
check(V.words(S("Garage")) === "all quiet", "a quiet room says so");
check(V.words(S("Hall", { 6: { onState: false }, 9: { enabled: false } })) === "all quiet, 18.0°", "quiet with a temperature: " + V.words(S("Hall", { 9: { enabled: false } })));
k = S("Kitchen", { 3: { onState: true }, 4: { onState: true }, 5: { states: { temperatureInput1: 18, setpointHeat: 21, "valve-position": 40 } } });
check(V.words(k) === "1 light on, a window open, movement, 18.0° and heating", "everything at once: " + V.words(k));
check(S("Kitchen", { 1: { onState: "True" } }).lightsOn === 1, "a plugin's \"True\" string is on, by DashAction's one rule");
// a device that cannot be read is never off or shut, and the room says so
for (const [what, over] of [["in error", { errorState: "timeout" }], ["no reading", { onState: null }]]) {
    const r = S("Kitchen", { 1: Object.assign({ onState: true }, over), 3: Object.assign({ onState: true }, over) });
    check(r.lightsOn === 0 && r.open.length === 0 && r.unread === 2, "a light and window " + what + " are not reading, not off: " + JSON.stringify(r));
    check(/2 devices not reading/.test(V.words(r)) && !/all quiet/.test(V.words(r)), "and the words never say all quiet: " + V.words(r));
}
// a device switched off in Indigo was turned off on purpose: left out, never on, never "not reading"
const offK = S("Kitchen", { 1: { onState: true, enabled: false }, 3: { onState: true, enabled: false }, 4: { onState: true, enabled: false } });
check(offK.lightsOn === 0 && offK.open.length === 0 && !offK.moving && offK.unread === 0, "devices switched off are left out: " + JSON.stringify(offK));
check(S("Hall", { 20: { enabled: false, states: { doorState: "open" } } }).open.length === 0 && S("Hall", { 20: { enabled: false } }).unread === 0,
      "a door device switched off is left out");
check(S("Porch", { 40: { enabled: false, onState: true } }).unread === 0 && S("Porch", { 40: { enabled: false, onState: true } }).open.length === 0,
      "a relay door whose contact is switched off is left out");
check(V.words(S("Kitchen", { 1: { onState: false }, 3: { onState: null } })) === "a device not reading and 19.5°", "one device not reading");
// the lounge: fire, leak sensor, presence, the probe the Settings rule out
const l = S("Lounge");
check(l.lightsOn === 0 && !l.fire, "the open-loop fire is not a light that is on, whatever its last command");
check(S("Lounge", { 31: { states: { measuredState: "on" } } }).fire, "the fire is on when its plug was measured on");
check(V.words(S("Lounge", { 31: { states: { measuredState: "on" } } })).startsWith("the fire on"), "and says so");
check(S("Lounge", { 33: { onState: true } }).wet === 1 && !S("Lounge", { 33: { onState: true } }).moving,
      "a wet leak sensor is water found, never movement");
check(V.words(S("Lounge", { 33: { onState: true } })).startsWith("water found"), "water found leads the words");
check(S("Lounge", { 32: { onState: true } }).moving, "presence is movement");
// a presence sensor sees somebody who sits still: the room is occupied, and one for movement says movement (3.110.1)
check(/^occupied( |,|$)/.test(V.words(S("Lounge", { 32: { onState: true } }))) && S("Lounge", { 32: { onState: true } }).present, "with its own word: " + V.words(S("Lounge", { 32: { onState: true } })));
check(!S("Kitchen", { 4: { onState: true } }).present && /movement/.test(V.words(S("Kitchen", { 4: { onState: true } }))), "a motion sensor says movement");
{
    const both = (a, b) => V.words(V.summarise({ motion: [4, 32] }, devices({ 4: { onState: a }, 32: { onState: b } }), {}));
    check([both(true, true), both(false, true), both(true, false)].join("|") === "occupied|occupied|movement", "a room with both kinds: the one that is on, presence first: " + both(true, true));
}
check(!S("Lounge").moving && !S("Lounge").present, "and nobody there is neither");
check(S("Lounge", { 32: { errorState: "lost" } }).unread === 1, "a motion sensor that cannot be read is counted as not reading");
check(!S("Lounge", { 31: { errorState: "x", states: { measuredState: "on" } } }).fire && !S("Lounge", { 31: { enabled: false, states: { measuredState: "on" } } }).fire, "a fire that cannot be read is never counted on");
check(V.words(S("Lounge", { 31: { name: "Patio Heater", states: { measuredState: "on" } } })).startsWith("Patio Heater on"),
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
    const s = V.summarise(drive, { 95: dev(95, { name: "Front Door Person", deviceTypeId: "dahuaDetection", onState: true }) }, {});
    check(s.moving && s.open.length === 0 && V.words(s) === "movement", "a person at the front door reads movement, not a door open: " + V.words(s));
}
check(l.temp === null && l.parts.length === 2 && l.parts[0].temp === 20 && l.parts[1].temp === 8,
      "two radiators are never averaged: each is kept by itself: " + JSON.stringify(l.parts));
check(S("Lounge", {}, { notRoomTemp: ["35"] }).temp === 20, "a thermostat ticked as not measuring the room is left out");
// radiators that cannot be believed
const h = S("Hall", {}, { room: "Hall" });
check(h.temp === null && h.parts.map(p => p.temp).join() === "18,19", "the Hall's two radiators each by itself: " + JSON.stringify(h.parts));
check(V.words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" }))
      === "all quiet, bedroom radiator 18.0° and kitchen radiator 19.0°", "and in words, named by place: "
      + V.words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" })));
check(S("Hall", { 8: { enabled: false } }).temp === 19, "a disabled radiator is left out");
// review 16-12-2026 (39): of two valves, one that cannot be read is shown as not
// reading beside the other, never dropped so the other stands for the room
const silentPart = (r) => r.temp === null && r.parts && r.parts.length === 2 && r.parts[0].temp === null && r.parts[0].notReading && r.parts[1].temp === 19;
check(silentPart(S("Hall", { 8: { errorState: "lost" } })), "a radiator in error is not reading, the other is not the room's figure");
check(silentPart(S("Hall", { 8: { states: { gatewayStatus: "offline" } } })), "a radiator behind an offline gateway is not reading");
check(silentPart(S("Hall", { 8: { states: { temperatureSeenEpoch: 1000 } } })), "a radiator not heard for hours is not reading");
check(!S("Hall", { 8: { states: { temperatureSeenEpoch: 1000, "valve-position": 50 } } }).heating, "and so is its call for heat");
check(silentPart(S("Hall", { 8: { states: { temperatureInput1: 0, temperatureSeenEpoch: 0 } } })), "a zone that has never reported is not 0 degrees");
check(V.words(S("Hall", { 6: { onState: false }, 8: { name: "Hall Bedroom Radiator", errorState: "lost" }, 9: { name: "Hall Kitchen Radiator" } }, { room: "Hall" }))
      === "all quiet, bedroom radiator not reading and kitchen radiator 19.0°", "and the words name the one not reading");
{
    // one valve, in error, and nothing else measuring: no temperature, and not all quiet
    const one = V.summarise({ radiators: [5] }, devices({ 5: { errorState: "timeout" } }), {});
    check(one.temp === null && one.unread === 1 && V.words(one) === "a device not reading", "a room whose only valve is in error says so: " + V.words(one));
    // an air sensor in error, with a fresh valve giving the figure, still counts as not reading
    const two = V.summarise({ sensors: [60], radiators: [5] }, Object.assign(devices(), { 60: dev(60, { errorState: "timeout", states: { temperature: 20, humidity: 50 } }) }), {});
    check(two.temp === 19.5 && two.unread === 1, "a sensor that cannot be read is counted, the valve gives the figure: " + JSON.stringify(two));
    const plan = { width: 400, height: 300, rooms: [{ room: "Hall", label: "Hall", points: [[0, 0], [400, 0], [400, 300], [0, 300]], readings: [{ id: 8, at: [50, 250] }] }] };
    const st = S("Hall", { 8: { errorState: "lost" } });
    check(/fp-spot[^>]*>not reading</.test(V.svg(plan, { Hall: st }, { scale: 1 })), "a placed valve that cannot be read says not reading at its spot");
}
check(S("Garage", {}).temp === null && !S("Garage", {}).heating, "no radiator, no temperature or heating");
// doors the GarageDoor plugin reports
check(S("Hall").open.length === 0, "a closed garage door is shut");
for (const st of ["open", "opening", "moving", "stuck"]) {
    check(S("Hall", { 20: { states: { doorState: st } } }).open[0] === "Garage Door", "a garage door that is " + st + " is open");
}
check(S("Hall", { 20: { errorState: "x" } }).unread === 1 && S("Hall", { 20: { states: { doorState: "" } } }).unread === 1,
      "a garage door that cannot be read is not reading, not shut");
check(V.words(S("Hall", { 6: { onState: false }, 9: { enabled: false }, 20: { states: { doorState: "open" } } })) === "a door open and 18.0\u00b0", "a door open in words: " + V.words(S("Hall", { 6: { onState: false }, 9: { enabled: false }, 20: { states: { doorState: "open" } } })));
check(V.words(S("Hall", { 7: { onState: true } })).startsWith("a door open"), "a contact named door is a door");
// an older relay-pulse door, read from its contact
check(S("Porch").open.length === 0 && S("Porch").unread === 0, "a relay door whose contact is shut is shut");
check(S("Porch", { 40: { onState: true } }).open[0] === "Side door", "a relay door whose contact reads open is open");
check(S("Porch", { 40: { onState: null } }).unread === 1, "a relay door whose contact cannot be read is not reading");
const inverted = { doors: [{ statusContactId: 40, label: "Side", openWhenContactOnState: false }] };
check(V.summarise(inverted, devices({ 40: { onState: false } })).open.length === 1 &&
      V.summarise(inverted, devices({ 40: { onState: true } })).open.length === 0,
      "a relay door whose contact is off when open follows openWhenContactOnState");
check(V.openWords(["Bay Window", "Side Window", "Back Door"]) === "2 windows and a door open", "windows and doors counted apart");

// ── the picture ──────────────────────────────────────────────────────────
const states = { Kitchen: S("Kitchen", { 3: { onState: true }, 4: { onState: true } }), Hall: S("Hall", { 7: { onState: null } }) };
const svg = V.svg(PLAN, states, { scale: 2 });
check(/viewBox="0 0 400 300"/.test(svg), "drawn at the plan's own size");
check((svg.match(/class="fp-room[^"]*"/g) || []).length === 4, "every outline drawn, the hall's two included");
check(/class="fp-room lit open" points="0,0 200,0 200,150 0,150"/.test(svg), "the kitchen is lit and outlined as open");
check(/class="fp-room unread" points="200,0/.test(svg), "a room with a device not reading is marked");
check(/href="room.html\?room=Kitchen"/.test(svg) && /href="room.html\?room=Hall"/.test(svg), "each room opens its page");
check(/data-fp="plan:0"/.test(svg) && /data-fp="plan:2"/.test(svg), "each outline has its own focus key, the hall's two apart");
check((svg.match(/>Hall</g) || []).length === 1, "the hall is named once, not on its second outline");
check(/<text class="fp-name" x="300" /.test(svg), "a room's own label point is used");
check(/class="fp-fixture"/.test(svg) && />Cupboard</.test(svg), "fixtures are drawn and named");
check(/aria-label="Kitchen: 1 light on, a window open, movement and 19.5°"/.test(svg), "each room is described for a screen reader");
check(/aria-label="Attic: not read yet"/.test(svg), "a room with no state is drawn plain");
check(!/ lit|open"|fp-move/.test(V.svg(PLAN, null)), "before the first poll nothing is coloured");
// the movement dot falls inside its own room, for every room of a real-shaped plan
function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}
const HOUSE = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "floor_plan_shapes.json"), "utf8"));
for (const scale of [1, 0.36, 0.28, 0.2]) {
    const all = {};
    HOUSE.rooms.forEach(r => { all[r.room] = { lightsOn: 0, open: [], wet: 0, moving: true, fire: false, unread: 0, temp: 20.5, heating: false }; });
    const out = V.svg(HOUSE, all, { scale });
    const links = out.split('<a class="fp-link"').slice(1);
    let bad = [];
    links.forEach((chunk, i) => {
        const m = chunk.match(/<circle class="fp-move" cx="([^"]+)" cy="([^"]+)"/);
        if (m && !inside([Number(m[1]), Number(m[2])], HOUSE.rooms[i].points)) bad.push(HOUSE.rooms[i].room);
    });
    check(!bad.length, "at scale " + scale + " every movement dot is inside its own room: " + bad.join(", "));
    // a name is either drawn inside its room's width or left out
    const spill = [];
    links.forEach((chunk, i) => {
        const t = chunk.match(/<text class="fp-name" x="([^"]+)" y="[^"]+" font-size="([^"]+)">([^<]*)</);
        if (!t) return;
        const b = V.bbox(HOUSE.rooms[i].points), half = t[3].length * Number(t[2]) * 0.58 / 2;
        if (Number(t[1]) - half < b.x - 1 || Number(t[1]) + half > b.x + b.w + 1) spill.push(HOUSE.rooms[i].room);
    });
    check(!spill.length, "at scale " + scale + " no name runs over its room's walls: " + spill.join(", "));
    // and never on the room's name
    const onName = [];
    links.forEach((chunk, i) => {
        const m = chunk.match(/<circle class="fp-move" cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/);
        const t = chunk.match(/<text class="fp-name" x="([^"]+)" y="([^"]+)" font-size="([^"]+)">([^<]*)</);
        if (!m || !t) return;
        const [cx, cy, r] = [Number(m[1]), Number(m[2]), Number(m[3])], [tx, ty, fs] = [Number(t[1]), Number(t[2]), Number(t[3])];
        const half = t[4].length * fs * 0.58 / 2;
        if (cx + r > tx - half && cx - r < tx + half && cy + r > ty - fs * 0.8 && cy - r < ty + fs * 0.2) onName.push(HOUSE.rooms[i].room);
    });
    check(!onName.length, "at scale " + scale + " no movement dot covers a room's name: " + onName.join(", "));
    const named = [...out.matchAll(/class="fp-name"[^>]*font-size="([^"]+)"/g)].map(m => Number(m[1]) * scale);
    const subs = [...out.matchAll(/class="fp-(?:temp|mark|size)[^"]*"[^>]*font-size="([^"]+)"/g)].map(m => Number(m[1]) * scale);
    // the theme's own sizes on the screen, never under its smallest
    const theme = (px) => [12, 13, 15, 17].some(t => px >= t && px < t + 0.11 * scale);
    check(named.concat(subs).length && named.concat(subs).every(theme), "at scale " + scale + " every word is one of the theme's sizes: " +
          named.concat(subs).map(n => n.toFixed(2)).join(","));
}

// Every line of every room, whatever it says, stands inside that room's walls
// and clear of the movement dot (F-138). The box of a line is its letters'
// height and the width it was fitted by.
{
    const say = (o) => Object.assign({ lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, o);
    const KINDS = { quiet: say({ temp: 18.8, humidity: 55, heating: true }), lit: say({ temp: 20.5, lightsOn: 3, moving: true, open: ["Left Window"] }),
                    hall: say({ lightsOn: 1, parts: [{ id: 1, name: "A", temp: 18.5, heating: true }, { id: 2, name: "B", temp: 15.2 }] }),
                    leak: say({ temp: 19.9, humidity: 49, wet: 1, open: ["Bathroom Door"], moving: true }) };
    for (const [kind, st] of Object.entries(KINDS)) {
        for (const scale of [1, 0.6, 0.447, 0.36, 0.28]) {
            const plan = JSON.parse(JSON.stringify(HOUSE)), all = {};
            plan.rooms.forEach(r => { r.size = "4.4m x 3.4m"; all[r.room] = st; });
            const out = [], links = V.svg(plan, all, { scale }).split('<a class="fp-link"').slice(1);
            let lines = 0;
            links.forEach((chunk, i) => {
                const pts = plan.rooms[i].points, m = chunk.match(/<circle class="fp-move" cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/);
                for (const t of chunk.matchAll(/<text class="([^"]+)" x="([^"]+)" y="([^"]+)" font-size="([^"]+)">(.*?)<\/text>/g)) {
                    const x = Number(t[2]), y = Number(t[3]), fs = Number(t[4]), half = t[5].replace(/<[^>]+>/g, "").length * (fs - 0.1) * 0.58 / 2;
                    lines++;
                    for (const px of [x - half, x, x + half]) for (const py of [y - fs * 0.75, y - fs * 0.3, y + fs * 0.2]) {
                        if (!inside([px, py], pts)) { out.push(plan.rooms[i].room + " " + t[1]); break; }
                    }
                    if (m && Math.abs(Number(m[2]) - y + fs * 0.3) < fs * 0.5 && Math.abs(Number(m[1]) - x) < half + Number(m[3])) out.push(plan.rooms[i].room + " dot on " + t[1]);
                }
            });
            check(lines > 4 && !out.length, kind + " at scale " + scale + ": every line is inside its walls (" + lines + " lines): " + [...new Set(out)].join(", "));
        }
    }
}
// Somebody walking in costs a room nothing it was saying: the dot stands before
// the first line, or where there is no room for it there, in a clear place.
{
    const say = (o) => Object.assign({ lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, o);
    const texts = (chunk) => [...chunk.matchAll(/<text class="([^"]+)" x="([^"]+)" y="([^"]+)" font-size="([^"]+)">(.*?)<\/text>/g)]
        .map(m => ({ x: Number(m[2]), y: Number(m[3]), size: Number(m[4]), t: m[5].replace(/<[^>]+>/g, "") }));
    const wide = (n) => n.t.length * (n.size - 0.1) * 0.58 / 2;
    const dotOf = (chunk) => { const m = chunk.match(/<circle class="fp-move" cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/); return m && { x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) }; };
    const onWords = (d, list) => list.filter(n => Math.abs(d.x - n.x) < wide(n) + d.r && d.y + d.r > n.y - n.size * 0.75 && d.y - d.r < n.y + n.size * 0.2).map(n => n.t);
    const both = (plan, st, scale, extra) => [false, true].map(moving => {
        const all = {};
        plan.rooms.forEach(r => { all[r.room] = say(Object.assign({}, st, { moving })); });
        return V.svg(plan, all, Object.assign({ scale }, extra)).split('<a class="fp-link"').slice(1);
    });
    let moved = 0;
    for (const [kind, st] of Object.entries({ plain: { temp: 18.6 }, damp: { temp: 18.6, humidity: 55 }, lit: { temp: 18.6, humidity: 55, lightsOn: 1 } })) {
        for (const scale of [1, 0.586, 0.447, 0.41, 0.355]) {
            const plan = JSON.parse(JSON.stringify(HOUSE));
            plan.rooms.forEach(r => { r.size = "4.4m x 3.4m"; });
            const [still, busy] = both(plan, st, scale), lost = [], hit = [];
            busy.forEach((chunk, i) => {
                const a = texts(still[i]), b = texts(chunk), d = dotOf(chunk);
                if (!a.length) return;
                if (a.map(n => n.t + n.size).join() !== b.map(n => n.t + n.size).join()) lost.push(plan.rooms[i].room + ": " + a.map(n => n.t).join(" / ") + " -> " + b.map(n => n.t).join(" / "));
                if (!d) { lost.push(plan.rooms[i].room + " has no dot"); return; }
                if (onWords(d, b).length || !inside([d.x - d.r, d.y], plan.rooms[i].points) || !inside([d.x + d.r, d.y], plan.rooms[i].points)) hit.push(plan.rooms[i].room);
                if (b.length && (Math.abs(d.y - b[0].y + b[0].size * 0.35) > 1 || d.x > b[0].x)) moved++;
            });
            check(!lost.length && !hit.length, kind + " at scale " + scale + ": movement costs no room a word or a size: " + lost.concat(hit.map(h => h + " dot in the way")).join(", "));
        }
    }
    check(moved > 0, "somewhere in that house the dot had to stand elsewhere (" + moved + " times)");
    const one = (w, h, more) => Object.assign({ width: 400, height: 300, rooms: [{ room: "Kitchen", points: [[0, 0], [w, 0], [w, h], [0, h]] }] }, more);
    const seen = (plan, st) => both(plan, st, 1).map(l => texts(l[0]).map(n => n.t).join(" / ") + (dotOf(l[0]) ? " *" : ""));
    check(JSON.stringify(seen(one(70, 60), { temp: 18.6 })) === JSON.stringify(["Kitchen / 18.6\u00b0", "Kitchen / 18.6\u00b0 *"]), "a name with no room for the dot beside it stays: " + seen(one(70, 60), { temp: 18.6 }));
    check(JSON.stringify(seen(one(46, 24), { temp: 18.6 })) === JSON.stringify(["18.6\u00b0", " *"]), "only a room with no clear place at all gives its words up for the dot: " + seen(one(46, 24), { temp: 18.6 }));
    check(JSON.stringify(seen(one(8, 8), { temp: 18.6 })) === JSON.stringify(["", ""]), "a room too small for the smallest dot has none: " + seen(one(8, 8), { temp: 18.6 }));
    const roomy = both(one(88, 60, { width: 800, height: 600 }), { temp: 18.6 }, 1).map(l => texts(l[0]).map(n => n.size).join());
    check(roomy[0] === "17,15" && roomy[1] === roomy[0], "nor are its words made smaller for the dot: " + roomy.join(" then "));
    // a reading at its own place on the plan is a word too
    const placed = { room: "Kitchen", points: [[0, 0], [90, 0], [90, 60], [0, 60]], label: "", readings: [{ id: 8, at: [45, 34] }] };
    const own = V.svg({ width: 400, height: 300, rooms: [placed] }, { Kitchen: say({ moving: true, parts: [{ id: 8, name: "A", temp: 18.5 }] }) }, { scale: 1 });
    check(dotOf(own) !== null, "a room with no name still shows movement");
    const named = V.svg({ width: 400, height: 300, rooms: [Object.assign({}, placed, { label: "Hall", at: [20, 14], points: [[0, 0], [40, 0], [40, 60], [0, 60]], readings: [{ id: 8, at: [20, 32] }] })] },
                        { Kitchen: say({ moving: true, parts: [{ id: 8, name: "A", temp: 18.5 }] }) }, { scale: 1 });
    check(texts(named).length === 2 && !onWords(dotOf(named), texts(named)).length, "the dot keeps clear of a reading at its own place: " + JSON.stringify([dotOf(named), texts(named)]));
    // words that had to move over for the dot do not come to stand on a drawn line
    const ridge = one(200, 120, { lines: [{ from: [77, 0], to: [77, 120] }] });
    ridge.rooms[0].at = [38, 60];
    const [, over] = both(ridge, { temp: 18.6, lightsOn: 1 }, 1), right = Math.max(...texts(over[0]).map(n => n.x + wide(n)));
    check(dotOf(over[0]) && right < 77, "the words stay off a line the plan draws, such as a roof ridge: they end at " + right.toFixed(0));
}
// What a room leaves out when it is small: its size first, then the humidity,
// what is on, the word heating, its name, and the temperature last of these;
// water found is never left out for any of them.
{
    const words = (w, h, st, label, extra) => {
        const plan = Object.assign({ width: 400, height: 300, rooms: [Object.assign({ room: "Kitchen", label: label || "Kitchen", size: "4.4m x 3.4m",
                       points: [[0, 0], [w, 0], [w, h], [0, h]] }, extra)] });
        return [...V.svg(plan, { Kitchen: Object.assign({ lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, st) }, { scale: 1 })
                 .matchAll(/<text class="fp-(\w+)[^"]*"[^>]*>(.*?)<\/text>/g)].map(m => m[2].replace(/<[^>]+>/g, "")).join(" / ");
    };
    const full = { temp: 18.6, humidity: 57, heating: true, lightsOn: 1 };
    const seen = [[200, 100], [160, 54], [112, 54], [100, 38], [70, 38], [70, 24], [46, 24], [30, 24]].map(([w, h]) => words(w, h, full));
    check(JSON.stringify(seen) === JSON.stringify(["Kitchen / 4.4m x 3.4m / 18.6° · 57% heating / 1 light on", "Kitchen / 18.6° · 57% heating / 1 light on",
          "Kitchen / 18.6° heating / 1 light on", "Kitchen / 18.6° heating", "Kitchen / 18.6°", "18.6°", "18.6°", ""]),
          "a smaller and smaller room gives up its least needed words first: " + JSON.stringify(seen));
    check(words(110, 60, { lightsOn: 3, fire: "Fire" }) === "Kitchen / 3 lights on / the fire on", "what is on takes two lines where one is too wide: " +
          words(110, 60, { lightsOn: 3, fire: "Fire" }));
    check(words(90, 38, { temp: 18.6, humidity: 57, wet: 1, open: ["Window"] }) === "18.6° · 57% / water found", "a leak is said before the name of the room: " +
          words(90, 38, { temp: 18.6, humidity: 57, wet: 1, open: ["Window"] }));
    check(words(200, 60, { temp: null }) === "Kitchen / 4.4m x 3.4m", "a room that measures nothing keeps its name and size: " + words(200, 60, {}));
    // a reading with no room at its own place on the plan is said under the name
    const parts = { parts: [{ id: 8, name: "Bedroom", temp: 18.5 }, { id: 9, name: "Kitchen", temp: 18.2 }] };
    const hall = (w) => words(0, 0, parts, "Hall", { points: [[0, 0], [w, 0], [w, 200], [100, 200], [100, 60], [0, 60]], readings: [{ id: 8, at: [w - 14, 180] }, { id: 9, at: [w - 14, 120] }] });
    check(hall(140) === "Hall / 4.4m x 3.4m / 18.5° / 18.2°", "placed readings stand at their places: " + hall(140));
    check(hall(128) === "Hall / 4.4m x 3.4m / 18.5° · 18.2°", "with no room there they join the line under the name: " + hall(128));
    // the page's own measure of a word is used where it gives one
    const plan = { width: 400, height: 300, rooms: [{ room: "Conservatory", points: [[0, 0], [70, 0], [70, 40], [0, 40]] }] };
    check(!/fp-name/.test(V.svg(plan, null, { scale: 1 })) && /fp-name[^>]*>Conservatory</.test(V.svg(plan, null, { scale: 1, measure: (t, px) => t.length * px * 0.4 })),
          "a name is fitted by the page's measure of it");
}
const evil = JSON.parse(JSON.stringify(PLAN));
evil.rooms[0].room = '"><script>x()</script>'; evil.rooms[0].label = "<b>K</b>"; evil.shapes[0].label = "<i>c</i>";
const e = V.svg(evil, {});
check(!/<script>x|<b>K|<i>c/.test(e) && /room=%22%3E%3Cscript/.test(e), "names from the settings are escaped and the link encoded");

// a room's size sits under its name, and gives way before the live lines
const sized = JSON.parse(JSON.stringify(PLAN));
sized.rooms[0].size = "4.4m x 3.4m";
const sv = V.svg(sized, states, { scale: 2 });
const kitchen = sv.split('data-fp="plan:0"')[1].split("</a>")[0];
const order = [...kitchen.matchAll(/<text class="([^"]+)"/g)].map(m => m[1]);
check(/>4\.4m x 3\.4m</.test(kitchen) && order.indexOf("fp-size") === 1, "the size is drawn straight under the name: " + order.join(","));
check(order.indexOf("fp-temp") > order.indexOf("fp-size"), "the temperature comes after the size");
check(/>4\.4m x 3\.4m</.test(V.svg(sized, null, { scale: 2 })), "the size is shown before the first poll");
const tight = JSON.parse(JSON.stringify(sized));
tight.rooms[0].points = [[0, 0], [200, 0], [200, 36], [0, 36]];
const tk = V.svg(tight, states, { scale: 2 }).split('data-fp="plan:0"')[1].split("</a>")[0];
check(/fp-temp/.test(tk) && !/fp-size/.test(tk), "in a short room the temperature is kept before the size: " + tk.replace(/<[^>]+>/g, " "));
const evilSize = JSON.parse(JSON.stringify(sized)); evilSize.rooms[0].size = "<b>x</b>";
check(!/<b>x/.test(V.svg(evilSize, states, { scale: 2 })) && /&lt;b&gt;x&lt;\/b&gt;/.test(V.svg(evilSize, states, { scale: 2 })), "the size is escaped, not dropped");
// a small room with someone moving: the size gives way before the temperature and marks
const small = { width: 400, height: 300, rooms: [{ room: "Kitchen", size: "4.4m x 3.4m", points: [[0, 0], [84, 0], [84, 54], [0, 54]] }], shapes: [] };
const busyK = { Kitchen: { lightsOn: 1, open: [], wet: 0, moving: true, fire: false, unread: 0, temp: 19.5, heating: false } };
const sm = V.svg(small, busyK, { scale: 1 });
check(/fp-temp/.test(sm) && /fp-mark/.test(sm) && /fp-move/.test(sm) && !/fp-size/.test(sm),
      "with movement in a small room the size gives way first: " + sm.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));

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
  const fl = V.summarise(def, by([sensor(), fp(51, 18, "low", 60), fp(52, 25, false, 40), dev(53, { name: "Leak" }), radv]), {});
  check(fl.temp === 20 && fl.heating === true, "the floor plan shows the same temperature as the room page: " + fl.temp);
}

// radiator readings placed on the plan, each at its own spot
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Hall", label: "Hall", points: [[0, 0], [400, 0], [400, 300], [0, 300]],
                 readings: [{ id: 8, at: [50, 250] }] }] };
  const st = { Hall: { lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false,
                       parts: [{ id: 8, name: "Bedroom", temp: 16.3, heating: false }, { id: 9, name: "Kitchen", temp: 17.7, heating: true }] } };
  const out = V.svg(plan, st, { scale: 1 });
  check(/class="fp-temp fp-spot" x="50" y="25\d[^"]*"[^>]*>16\.3°</.test(out), "a placed reading is drawn at its spot: " + (out.match(/fp-spot[^<]*/) || [""])[0]);
  check(/class="fp-temp heat"[^>]*>17\.7° heating</.test(out), "the one not placed goes under the name, with heating");
  check(!/>16\.3° · 17\.7°/.test(out), "a placed reading is not repeated under the name");
}

// temperatures in four bands of colour (3.86.0), DashTile.zone.tempClass
{
  check(V.tempBand(15.9) === "t-cold" && V.tempBand(16) === "" && V.tempBand(20.9) === "" && V.tempBand(21) === "t-warm"
        && V.tempBand(23.9) === "t-warm" && V.tempBand(24) === "t-hot" && V.tempBand(null) === "", "the four bands, by the shared rule for them");
  const plan = { width: 400, height: 300, rooms: [{ room: "Hall", label: "Hall", points: [[0, 0], [400, 0], [400, 300], [0, 300]],
                 readings: [{ id: 8, at: [50, 250] }] }, { room: "Den", label: "Den", points: [[0, 0], [100, 0], [100, 100], [0, 100]] }] };
  const q = (o) => Object.assign({ lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, o);
  const out = V.svg(plan, { Hall: q({ parts: [{ id: 8, name: "Bedroom", temp: 15.2 }, { id: 9, name: "Kitchen", temp: 22 }, { id: 10, name: "Back", temp: 18 }] }),
                            Den: q({ temp: 24.5 }) }, { scale: 1 });
  check(/class="fp-temp fp-spot t-cold"[^>]*>15\.2°/.test(out), "a placed reading under 16 is blue");
  check(/<tspan class="t-warm">22\.0°<\/tspan> · 18\.0°/.test(out), "on a shared line each number has its own band, a plain one none");
  check(/class="fp-temp t-hot"[^>]*>24\.5°/.test(out), "a room at 24 or over is red");
}

// humidity beside the temperature (3.87.0)
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Den", label: "Den", points: [[0, 0], [300, 0], [300, 200], [0, 200]] },
                                                   { room: "Slot", label: "Slot", points: [[300, 0], [400, 0], [400, 200], [300, 200]] }] };
  const q = (o) => Object.assign({ lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, o);
  const out = V.svg(plan, { Den: q({ temp: 15.2, humidity: 61 }), Slot: q({ temp: 18, humidity: 55 }) }, { scale: 0.42 });
  check(/<tspan class="t-cold">15\.2°<\/tspan><tspan class="fp-hum"> · 61%<\/tspan>/.test(out), "humidity beside the temperature, the number in its band");
  check(V.words(q({ temp: 18, humidity: 55 })) === "all quiet, 18.0° and 55% humidity", "and in words: " + V.words(q({ temp: 18, humidity: 55 })));
  const narrow = { width: 913, height: 1000, rooms: [{ room: "Slot", label: "WC", points: [[0, 0], [100, 0], [100, 200], [0, 200]] }] };
  const n = V.svg(narrow, { Slot: q({ temp: 18, humidity: 55 }) }, { scale: 0.42 });
  const drawn = (n.match(/<text[^]*?<\/text>/g) || []).join("");
  check(/>18\.0°</.test(drawn) && !/55%/.test(drawn), "a room too narrow for both keeps the temperature: " + drawn.replace(/<[^>]+>/g, " ").trim());
  const rt = V.summarise({ sensors: [60] }, { 60: dev(60, { states: { temperature: 19.6, humidity: 88 } }) }, {});
  check(rt.humidity === 88, "summarise carries the room's humidity: " + rt.humidity);
}

// windows and doors drawn where they are (3.88.0)
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Den", label: "Den", points: [[0, 0], [400, 0], [400, 300], [0, 300]] }],
                 openings: [{ id: 70, from: [0, 50], to: [0, 120] }, { id: 71, from: [100, 0], to: [180, 0] },
                            { id: 72, from: [400, 50], to: [400, 90] }, { id: 73, from: [200, 300], to: [260, 300] }, { id: 74, from: [1, 1], to: [2, 2] }] };
  const q = { Den: { lightsOn: 0, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false } };
  const byId = { 70: dev(70, { name: "Left Window", onState: true }), 71: dev(71, { name: "Outside Door", onState: false }),
                 72: dev(72, { name: "Side Door", onState: true, errorState: "timeout" }), 73: dev(73, { name: "Old Door", onState: true, enabled: false }) };
  const out = V.svg(plan, q, { scale: 1, byId });
  check(/<g class="fp-opening open"><title>Left Window: open<\/title><line class="fp-gap" x1="0" y1="50" x2="0" y2="120"/.test(out), "an open window leaves a gap in its wall");
  // Hinged at (0,50), 70 long, swung 20 degrees outwards (x < 0, outside the room).
  const leaf = out.match(/<line class="fp-leaf" x1="0" y1="50" x2="([-\d.]+)" y2="([-\d.]+)"/);
  check(leaf && Math.abs(Number(leaf[1]) - (-70 * Math.sin(Math.PI / 9))) < 0.2 && Math.abs(Number(leaf[2]) - (50 + 70 * Math.cos(Math.PI / 9))) < 0.2,
        "its leaf swings 20 degrees outwards from the hinge: " + (leaf && leaf.slice(1)));
  check(/<g class="fp-opening shut"><title>Outside Door: shut<\/title><line class="fp-glass"/.test(out) && !/Outside Door: shut[^]*?fp-leaf[^]*?<\/g>[^]*?Side Door/.test(out),
        "a shut door is a thin line with its ends marked, no leaf or gap");
  check(/<g class="fp-opening unread"><title>Side Door: not reading/.test(out), "a sensor in error is never drawn open or shut");
  check(!/Old Door/.test(out), "a sensor switched off is not drawn");
  // review 16-12-2026 (43): one whose device is gone is drawn not reading and named, never left out
  check((out.match(/class="fp-opening/g) || []).length === 4 && /<g class="fp-opening unread"><title>Device 74 \(device 74 is not in Indigo\): not reading/.test(out),
        "an opening whose device is not in Indigo is drawn not reading");
  const pp = V.placedProblems(plan, byId, q);
  check(JSON.stringify(pp.missing) === "[74]" && JSON.stringify(pp.unread) === JSON.stringify(["Side Door"]),
        "and the plan names it, with the one not reading: " + JSON.stringify(pp));
  check(!/fp-opening/.test(V.svg(plan, q, { scale: 1 })), "with no devices yet, nothing is drawn");
  const sl = V.svg({ width: 400, height: 300, rooms: plan.rooms, openings: [{ id: 70, kind: "sliding", from: [0, 50], to: [0, 120] }] }, q, { scale: 1, byId });
  check(/fp-gap/.test(sl) && !/fp-leaf/.test(sl), "an open sliding door is a gap alone");
  const fl = V.svg({ width: 400, height: 300, rooms: plan.rooms, openings: [{ id: 70, hinge: "to", flip: true, from: [0, 50], to: [0, 120] }] }, q, { scale: 1, byId });
  const lf = fl.match(/<line class="fp-leaf" x1="0" y1="120" x2="([-\d.]+)"/);
  check(lf && Number(lf[1]) > 0, "hinge to and flip: the leaf swings from the other end, into the room: " + (lf && lf[1]));
  const two = { width: 400, height: 300, rooms: [{ room: "A", points: [[0, 0], [200, 0], [200, 300], [0, 300]] }, { room: "B", points: [[200, 0], [400, 0], [400, 300], [200, 300]] }],
                openings: [{ id: 70, from: [200, 50], to: [200, 120] }] };
  const qa = (o) => Object.assign({ lightsOn: 0, open: [], openIds: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false }, o);
  const t2 = V.svg(two, { A: qa({ open: ["Left Window"], openIds: [70] }), B: qa({ open: ["Left Window", "Back Door"], openIds: [70, 99] }) }, { scale: 1, byId });
  const rooms = t2.match(/<polygon class="fp-room[^"]*"/g) || [];
  check(rooms.length === 2 && !/ open/.test(rooms[0]) && / open/.test(rooms[1]), "a placed opening does not redden the room; one not placed still does: " + rooms.join(" | "));
}

// a garage door on the plan, read by its doorState (3.90.0)
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Garage", points: [[0, 0], [300, 0], [300, 300], [0, 300]] }, { room: "Hall", points: [[300, 0], [400, 0], [400, 300], [300, 300]] }],
                 openings: [{ id: 80, kind: "overhead", from: [0, 50], to: [0, 150] }] };
  const gd = (st, extra) => Object.assign(dev(80, { name: "Garage Door", states: { doorState: st } }), extra || {});
  const draw = (d) => V.svg(plan, {}, { scale: 1, byId: { 80: d } });
  check(/fp-opening shut/.test(draw(gd("closed"))), "a closed garage door is drawn shut");
  check(/fp-opening open/.test(draw(gd("open"))) && /fp-gap/.test(draw(gd("open"))) && !/fp-leaf/.test(draw(gd("open"))), "an open overhead door is a gap alone");
  check(/fp-opening open/.test(draw(gd("opening"))), "opening counts as open");
  check(/fp-opening unread/.test(draw(gd("unknown"))), "an unknown door state is not reading");
  check(/fp-opening unread/.test(draw(gd("open", { errorState: "timeout" }))), "a door device in error is not reading");
  // The Hall lists the same door: drawn on the garage wall, it does not redden the Hall outline.
  const byId = { 80: gd("open") };
  const sum = V.summarise({ doors: [{ deviceId: 80, label: "Garage Door" }] }, byId, {});
  check(sum.open.length === 1 && sum.openIds[0] === 80, "an open door the room lists gives its id: " + JSON.stringify(sum.openIds));
  const out = V.svg(plan, { Hall: sum }, { scale: 1, byId });
  check(!/<polygon class="fp-room[^"]* open"/.test(out), "so a drawn garage door leaves the Hall outline alone");
}

// a door with no sensor, and a plain dashed line (3.91.0)
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Garage", points: [[0, 0], [300, 0], [300, 300], [0, 300]] }],
                 openings: [{ label: "Left garage door", kind: "overhead", from: [20, 300], to: [120, 300] }],
                 lines: [{ from: [150, 0], to: [150, 300] }] };
  const out = V.svg(plan, {}, { scale: 1, byId: {} });
  check(/fp-opening shut/.test(out) && /<title>Left garage door<\/title>/.test(out), "a door with no sensor is drawn shut and named");
  check(/<line class="fp-line" x1="150" y1="0" x2="150" y2="300"/.test(out), "a plain line is drawn");
  check(!/fp-opening/.test(V.svg(plan, {}, { scale: 1 })), "openings still need the device list");
}

// single lamps and sensors placed on the plan (3.92.0)
{
  const plan = { width: 400, height: 300, rooms: [{ room: "Garage", points: [[0, 0], [300, 0], [300, 300], [0, 300]] }],
                 marks: [{ id: 90, at: [150, 310 - 20] }, { id: 91, at: [60, 290], kind: "motion" }] };
  const lamp = (on) => dev(90, { name: "Garage Light", onState: on, brightness: on ? 100 : 0 });
  const pir = (on, extra) => Object.assign(dev(91, { name: "Drive Left Motion", onState: on }), extra || {});
  const draw = (a, b) => V.svg(plan, {}, { scale: 1, byId: { 90: a, 91: b } });
  check(/fp-dev light on"/.test(draw(lamp(true), pir(false))), "a lamp that is on is filled");
  check(/fp-dev light"/.test(draw(lamp(false), pir(false))), "a lamp that is off is a ring");
  check(/fp-dev motion on"/.test(draw(lamp(false), pir(true))) && /Drive Left Motion: movement/.test(draw(lamp(false), pir(true))), "a sensor seeing movement is filled and says so");
  const there = on => Object.assign(pir(on), { name: "Hall Presence" });
  check(/Hall Presence: somebody there/.test(draw(lamp(false), there(true))) && /Hall Presence: nobody seen/.test(draw(lamp(false), there(false))) && /Hall Presence: not reading/.test(draw(lamp(false), there(null))), "and one that senses presence says who is there, not movement");
  check(/fp-dev motion unread"/.test(draw(lamp(false), pir(true, { errorState: "timeout" }))), "a sensor in error is not reading");
  check(!/fp-dev/.test(draw(lamp(true), pir(true, { enabled: false })).replace(/fp-dev light on/, "")), "a disabled device is not drawn");
  check(!/class="fp-mark/.test(draw(lamp(true), pir(true))), "placed devices never take the room text class");
}

// other switches: named when on, never counted as lights
{
  const def = { lights: [], switches: [70] };
  const on  = { 70: { id: 70, name: "En Suite Floor Heating Switch", onState: true, states: { onOffState: true } } };
  const s = V.summarise(def, on, { room: "En Suite" });
  check(s.lightsOn === 0, "a switch that is on is not a light");
  check(s.switchesOn.length === 1 && s.switchesOn[0] === "floor heating", "a switch is named in words: " + JSON.stringify(s.switchesOn));
  check(V.words(s) === "floor heating on", "the room reads floor heating on: " + V.words(s));
  const off = { 70: { id: 70, name: "En Suite Floor Heating Switch", onState: false, states: { onOffState: false } } };
  check(V.words(V.summarise(def, off, { room: "En Suite" })) === "all quiet", "a switch that is off is quiet");
}

// a fan that a room lists among its lights (3.110.0): named when it runs, never counted as a light
{
  const def = { lights: [71, 72] }, fan = (on, light) => ({ 71: { id: 71, name: "Sun Room Fan", onState: on, states: {} }, 72: { id: 72, name: "Sun Room Fan Light", onState: light, states: {} } });
  const s = V.summarise(def, fan(true, false), { room: "Sun Room" });
  check(s.lightsOn === 0 && V.words(s) === "fan on", "a fan that runs is not a light: " + V.words(s));
  check(V.words(V.summarise(def, fan(true, true), { room: "Sun Room" })) === "1 light on and fan on", "a fan's own light is one");
  check(V.words(V.summarise(def, fan(false, false), { room: "Sun Room" })) === "all quiet", "a fan that stands still is quiet");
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
    const st = { Porch: V.summarise(def, byId, {}) };
    const out = V.svg(plan, st, { scale: 1, byId });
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
  check(V.summarise({ sensors: [60], radiators: [61] }, by([sens(old), valve]), {}).unread === 1, "and the silent sensor counts as not reading");
  // (40) the bridge's seed 0.0 and 0% is no reading
  a = V.airSources({ sensors: [60], radiators: [61] }, by([dev(60, { states: { temperature: 0, humidity: 0 } }), valve]), {});
  check(a.rt && a.rt.temp === 18.4 && a.rt.from === "radiator" && a.skipped === 1, "a new sensor's seed 0 degrees and 0% is not a reading: " + JSON.stringify(a));
  check(V.airSources({ sensors: [60] }, by([dev(60, { states: { temperature: 0, humidity: 41 } })])).rt.temp === 0, "0 degrees with a real humidity is a reading");
  // (41) a relay lamp with no brightness placed on the plan is a light, a sensor is a sensor
  check(V.markKind({ "class": "indigo.RelayDevice" }) === "light" && V.markKind({ "class": "indigo.DimmerDevice" }) === "light"
        && V.markKind({ "class": "indigo.SensorDevice" }) === "motion", "a relay or dimmer is a light, a sensor a sensor");
  const mk = V.svg({ width: 400, height: 300, rooms: plan.rooms, marks: [{ id: 62, at: [50, 50] }, { id: 63, at: [80, 80] }] }, {},
                   { scale: 1, byId: by([dev(62, { name: "Outside Light", "class": "indigo.RelayDevice", onState: true })]) });
  check(/fp-dev light on"[^>]*><title>Outside Light: on</.test(mk), "a relay outside light is drawn as a light that is on");
  check(/fp-dev motion unread"[^>]*><title>Device 63 \(not in Indigo\): not reading</.test(mk), "a mark whose device is gone is drawn not reading and named");
  // (42) a fire in the room's Fire section is reported
  check(V.words(V.summarise({ fire: [64] }, by([dev(64, { name: "Fire", onState: false, states: { measuredState: "on" } })]), {})) === "the fire on",
        "a fire in the Fire section measured on says so");
  check(V.summarise({ fire: [64] }, by([dev(64, { name: "Fire", onState: true })]), {}).fire, "a fire with no measured plug, on, is on");
  check(V.summarise({ fire: [64] }, by([dev(64, { name: "Fire", onState: true, errorState: "x" })]), {}).unread === 1, "a fire that cannot be read is not reading");
  // (88) a room with only a temperature sensor is listed
  const rows2 = V.list(null, { Loft: { sensors: [60] }, Shed: { fire: [64] } }, {});
  check(rows2.map(r => r.room).join() === "Loft,Shed", "a room with only a sensor, or only a fire, has a row: " + rows2.map(r => r.room).join());
}

// a fixture with room for its name keeps it on a phone
const porch = { width: 913, height: 1000, rooms: [{ room: "Kitchen", points: [[0, 0], [400, 0], [400, 300], [0, 300]] }],
                shapes: [{ label: "Porch", points: [[752, 322], [852, 322], [852, 455], [752, 455]] }] };
const pk = V.svg(porch, {}, { scale: 0.42 });
const pm = pk.match(/class="fp-fixlab"[^>]*font-size="([^"]+)">Porch</);
check(pm && Number(pm[1]) * 0.42 >= 12, "a porch name is drawn at a readable size on a phone: " + (pm ? (pm[1] * 0.42).toFixed(1) + "px" : "missing"));
const tiny = { width: 913, height: 1000, rooms: porch.rooms, shapes: [{ label: "Wardrobe", points: [[0, 900], [40, 900], [40, 930], [0, 930]] }] };
check(!/>Wardrobe</.test(V.svg(tiny, {}, { scale: 0.42 })), "a fixture too small for its name at a readable size shows none");

// ── the list ─────────────────────────────────────────────────────────────
const rows = V.list(PLAN, ROOMS, states);
check(JSON.stringify(rows.map(r => r.room + ":" + r.where)) === JSON.stringify(["Kitchen:plan", "Hall:plan", "Garage:elsewhere", "Lounge:elsewhere", "Porch:elsewhere"]),
      "plan rooms in plan order, the hall once, the unknown plan room left out, then the others; a folder with nothing to read skipped: " +
      rows.map(r => r.room).join(","));
check(rows[0].busy && !rows[1].busy, "a room with something on is marked");
check(rows[2].text === "not read yet", "a room with no state yet says so");
check(JSON.stringify(V.unknownRooms(PLAN, ROOMS)) === JSON.stringify(["Attic"]), "a plan room with no folder is named");
const none = V.list(null, ROOMS, {});
check(none.length === 5 && none.every(r => r.where === "elsewhere"), "with no plan, every readable room is listed");

// ── geometry ─────────────────────────────────────────────────────────────
const c = V.centre([[0, 0], [10, 0], [10, 10], [0, 10]]);
check(c[0] === 5 && c[1] === 5, "the middle of a square");
const flat = V.centre([[0, 0], [10, 0], [20, 0]]);
check(flat[0] === 10 && flat[1] === 0, "a shape with no area falls back to its box's middle");


// keyboard focus comes back by each link's own key, not its address
const page = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages", "floorplan.html"), "utf8");
check(/getAttribute\("data-fp"\) === focused/.test(page) && !/getAttribute\("href"\) === focused/.test(page),
      "focus is restored by data-fp, which an outline and its list row do not share");
// review 16-12-2026 (44, 45, 90): the page around the picture
check(/\.fp-opening\.unread \.fp-glass\{stroke:var\(--warn\)/.test(page) && /<i class="opening-unread"><\/i>A window or door not reading/.test(page),
      "a window or door not reading is drawn in the warning colour, with a key");
check(!/\.fp-opening\{pointer-events:none\}/.test(page), "an opening's name can show on hover");
check(/\$\{hasMarks \? `<span class="key"><i class="mark">/.test(page), "the lamp-or-sensor key shows only when the plan places one");
check(/<h2>The plan could not be shown<\/h2>/.test(page), "a plan that could not be read is not headed No plan drawn yet");
check(/for \(;;\) \{\s*try \{ await loadRooms\(\); break; \}/.test(page) && /setTimeout\(res, FIRST_RETRY_MS\)/.test(page),
      "a first load that fails is tried again, not left on the error card");

// the new look (22-12-2026): the whole colour scale is named (F-180), the room
// list is read once at the start (F-139), and the plan takes half of a wide window
check(/Blue<\/b> under 16°, plain 16° to 21°, <b class="t-warm">amber<\/b> 21° to 24°, <b class="t-hot">red<\/b> 24° and over/.test(page), "every part of the temperature scale has its words");
check(/DashUI\.poll\([^\n]*ROOMS_EVERY_MS, \{ immediate: false \}\)/.test(page), "the one-minute repeat waits its minute: start() has just read the same two answers");
check(/scale: planScale\(\), measure,/.test(page), "the picture is given its real scale and the page's measure of a word");
{
    // A phone on its side is 340 px high: held to 78% of that, small rooms had no
    // space for their temperature (F-138). The words are measured for the size drawn.
    const drawn = Number((/\.fp\{[^}]*max-height:max\(78vh,(\d+)px\)\}/.exec(page) || [])[1]);
    const scale = (high, wide) => vm.runInNewContext(page.match(/function planScale\(\) \{[\s\S]*?\n\}/)[0] + "; planScale()",
        { document: { getElementById: () => ({ clientWidth: wide }) }, window: { innerHeight: high, matchMedia: () => ({ matches: false }) }, PLAN: { width: 1000, height: 1000 } });
    check(drawn >= 500 && Math.abs(scale(340, 844) - drawn / 1000) < 1e-9, "a phone on its side gets a plan of a useful height, and words measured for it", drawn + " " + scale(340, 844));
    check(Math.abs(scale(1000, 844) - 0.78) < 1e-9 && Math.abs(scale(340, 442) - 0.4) < 1e-9, "a tall window still keeps it to 78%, a narrow one to its width");
}
check(V.words({ lightsOn: 1, open: [], wet: 0, moving: false, fire: false, unread: 0, temp: null, heating: false,
                parts: [{ id: 1, name: "Bedroom", temp: 18, heating: false }, { id: 2, name: "Kitchen", temp: 19, heating: false }] })
      === "1 light on, bedroom radiator 18.0° and kitchen radiator 19.0°", "one and in a sentence");

// one rounding for a temperature, on a radiator's card and on the plan (21-12 review)
const UI = ctx.window.DashUI;
const deg = (v, p) => UI.deg ? UI.deg(v, p) : "no DashUI.deg";
check(deg(17.45) === "17.5" && deg(18.45) === "18.5" && deg(-0.45) === "-0.5" && deg(1.005, 2) === "1.01",
      "halves go away from nought: " + deg(17.45));
check(deg(-0.4, 0) === "0" && deg(-0.04) === "0.0" && deg(-1.2, 0) === "-1", "never -0: " + deg(-0.4, 0));
check(deg(null) === null && deg("") === null && deg(undefined) === null && deg("n/a") === null, "no reading is no text, never 0");
const cardHtml = ctx.window.DashTile.radiator(rad(5, 17.45), {});
check(/class="d-big">17\.5°</.test(cardHtml), "the radiator's card says 17.5: " + cardHtml);
k = V.words(S("Kitchen", { 5: { states: { temperatureInput1: 17.45 } } }));
check(k === "1 light on and 17.5°", "and so does the floor plan: " + k);

done();
