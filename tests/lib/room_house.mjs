// Filename:    tests/lib/room_house.mjs
// Description: A made-up house for the tests of a room's page (room.html and
//              room-view.js): a room with about everything a room can hold, one
//              where two things do not answer, and small ones with one thing or
//              none in them. Every name, id and figure is invented. openRoom
//              opens the page at a room of a test's own.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { NOW, MIN, HOUR, stamp, relay, sensor, dimmer, lamp, colourLamp, radiator } from "./controls.mjs";
import { openPage } from "./page.mjs";

const heard = ms => new Date(NOW - ms).toISOString();
// A sensor that says when it was heard from, as Zigbee ones do.
const says = (id, name, onState, states = {}, more = {}) =>
    sensor(id, name, onState, { lastSeen: heard(6 * MIN), battery: 100, ...states }, { deviceTypeId: "z2mOccupancySensor", lastChanged: stamp(NOW - 40 * MIN), ...more });
const air = (id, name, t, h, more = {}) => says(id, name, false, { temperature: t, humidity: h, tempAndHumiditySampling: true, ...more });
const contact = (id, name, open, states = {}, more = {}) =>
    says(id, name, open, states, { deviceTypeId: "z2mContactSensor", ...more });
const plug = (id, name, on, watts, more = {}) => relay(id, name, on, watts == null ? {} : { curEnergyLevel: watts }, more);
const silent = d => ({ ...d, states: { ...d.states, availability: "offline" }, lastChanged: stamp(NOW - 5 * HOUR) });

export const devices = [
    // the kitchen
    dimmer(101, "Kitchen Ceiling Lights", true, {}, { brightness: 60 }), colourLamp(102, "Kitchen Island Lamp", 80),
    relay(103, "Kitchen Under Cupboard Lights Plug", true), colourLamp(104, "Kitchen Window Lamp", 0), relay(105, "Kitchen Larder Light", false),
    silent(lamp(106, "Kitchen Table Lamp", 0)), dimmer(107, "Kitchen Extractor Fan", true, {}, { brightness: 100 }),
    radiator(110, "Kitchen Window Radiator", 19.4, 19, { heatDemand: 40, hvacHeaterIsOn: true }), radiator(111, "Kitchen Door Radiator", 18.8, 19, { trvBattery: 15 }),
    contact(120, "Kitchen Left Window Contact Sensor", true), contact(121, "Kitchen Right Window Contact Sensor", false), contact(122, "Kitchen Back Door Contact Sensor", false),
    contact(123, "Kitchen Patio Door Contact Sensor", false), contact(124, "Kitchen Freezer Door Contact Sensor", false), contact(125, "Kitchen Larder Door Contact Sensor", true),
    contact(126, "Kitchen Cellar Door Contact Sensor", false, { battery: 12 }), contact(127, "Kitchen Skylight Contact Sensor", false),
    relay(130, "Kitchen Philips TV Plug", true, { curEnergyLevel: 48 }), relay(131, "Kitchen Bose Speaker Plug", false),
    plug(140, "Kitchen Dishwasher Plug", true, 1850),
    relay(141, "Kitchen Dishwasher Monitor", true, { cycleState: "running", lastCycleMinutes: 62, lastCyclePeakWatts: 2010.4, lastCycleEnergyKwh: 0.9, lastCycleCostGbp: 0.22 }),
    relay(142, "Kitchen Fridge Monitor", true, { health: "workingHarder", status: "Working harder than usual", runState: "running", healthText: "The fridge ran 58% of the time over the last day, against its usual 34%." }),
    silent(plug(143, "Kitchen Tumble Dryer Plug", true, 0)),
    plug(150, "Kitchen Kettle Plug", true, 0), plug(151, "Kitchen Toaster Plug", true, 0.4), plug(152, "Kitchen Router Plug", false, 0), plug(153, "Kitchen Radio Plug", false, 0),
    silent(plug(154, "Kitchen Slow Cooker Plug", false, 0)), plug(155, "Kitchen Shelf Lamp Plug", true, 7), plug(156, "Kitchen Old Heater Plug", false, 0, { enabled: false }),
    relay(157, "Kitchen Floor Heating Switch", true),
    air(160, "Kitchen Island Presence Sensor", 19.1, 54), air(161, "Kitchen Cooker Presence Sensor", 19.5, 56), says(162, "Kitchen Doorway Motion Sensor", true),
    says(163, "Kitchen Under Sink Leak Sensor", false), says(164, "Kitchen Dishwasher Leak Sensor", false, { battery: 9 }), says(165, "Kitchen Table Presence Sensor", false),
    says(166, "Kitchen Person", false), says(167, "Kitchen Counter Motion Sensor", false),
    relay(170, "Kitchen Air Purifier", true, { deviceOnline: true, mode: "auto", fanLevel: 2, pm25: 4, airQuality: 1, filterLife: 81, lastUpdate: stamp(NOW - 2 * MIN) }),
    // the living room: a lamp and a radiator that do not answer
    colourLamp(201, "Living Room Corner Lamp", 0, { errorState: "unreachable", lastChanged: stamp(NOW - 3 * HOUR) }), relay(202, "Living Room Stars Plug", false), relay(203, "Living Room Cabinet Lights", false),
    dimmer(204, "Living Room Ceiling Light", false, {}, { brightness: 0 }),
    relay(205, "Living Room Fire On/Off", false, { measuredState: "off", feedbackStatus: "Off (measured)", measuredWatts: 0, lastCommand: "fire_off", lastSentAt: stamp(NOW - 14 * HOUR) }),
    radiator(210, "Living Room Wall Radiator", 17.5, 16, { trvBattery: 20, trvStatus: "silent", temperatureSeenEpoch: (NOW - 7 * HOUR) / 1000 }), radiator(211, "Living Room Window Radiator", 17.6, 16),
    contact(220, "Living Room Front Window Contact Sensor", false, { battery: 67, lastSeen: heard(36 * MIN) }), contact(221, "Living Room Side Window Contact Sensor", false, { lastSeen: heard(31 * MIN) }),
    relay(230, "Living Room Philips TV Plug", false, { curEnergyLevel: 0 }), relay(231, "Living Room Bose Soundbar Plug", false), relay(232, "Living Room Bose Left Speaker Plug", false),
    relay(233, "Living Room Bose Right Speaker Plug", false), relay(234, "Living Room Bose Subwoofer Plug", false),
    plug(240, "Living Room Recliner Plug", true, 0.4), plug(241, "Living Room Foot Warmer Plug", false, 0), plug(242, "Living Room Set Top Box Plug", true, 8),
    air(250, "Living Room Sofa Presence Sensor", 16.3, 57), air(251, "Living Room Shelf Presence Sensor", 18.5, 50), air(252, "Living Room Door Presence Sensor", 17.6, 56),
    // the garage: a door with a state of its own, and one that is a plain relay with a sensor on it
    { id: 301, name: "Garage Door", class: "indigo.Device", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: "open", direction: "" } },
    relay(302, "Garage Side Door Opener", false), contact(303, "Garage Side Door Contact Sensor", false),
    relay(304, "Garage Ceiling Lights", false), relay(305, "Garage Bench Lights", false),
    sensor(306, "Garage Car Battery Monitor", null, { voltage: 12.61, "voltage.ui": "12.61 V", lastSeen: heard(9 * MIN) }, { supportsOnState: false }),
    // small rooms
    says(401, "Bedroom 1 Presence Sensor", false),
    contact(501, "Dining Room Window Contact Sensor", true), radiator(502, "Dining Room Wall Radiator", 12.4, 18), dimmer(503, "Dining Room Table Light", false, {}, { brightness: 0 }),
    says(601, "En Suite Leak Sensor", true), relay(602, "En Suite Light", true),
    plug(701, "Hall Router Plug", true, 9), plug(702, "Hall Shaver Plug", false, 0),
    { id: 703, name: "Hall Front Door Lock", class: "indigo.RelayDevice", deviceTypeId: "zwLockType", enabled: true, errorState: "", onState: false, states: { lockState: "unlocked" }, lastChanged: stamp(NOW - 20 * MIN) },
];

export const rooms = {
    "Kitchen": {
        lights: [101, 102, 103, 104, 105, 106, 107], motion: [160, 161, 162, 163, 164, 165, 166, 167], radiators: [110, 111], windows: [120, 121, 122, 123, 124, 125, 126, 127],
        sensors: [], switches: [157], tv: [130, 131], plugs: [150, 151, 152, 153, 154, 155, 156],
        appliances: [{ label: "Dishwasher", monitorId: 140, cycleId: 141 }, { label: "Fridge", cycleId: 142 }, { label: "Tumble Dryer", monitorId: 143 }],
        cameras: [{ host: "192.0.2.11", name: "Kitchen" }, { host: "192.0.2.12", name: "Back Door" }], extras: [170] },
    "Living Room": {
        lights: [201, 202, 203, 204, 205], motion: [250, 251, 252], radiators: [210, 211], windows: [220, 221], sensors: [], switches: [], tv: [230, 231, 232, 233, 234],
        plugs: [240, 241, 242], openLoop: [205], cameras: [], extras: [] },
    "Garage": {
        lights: [304, 305], motion: [], radiators: [], windows: [303], sensors: [306], switches: [], plugs: [], extras: [], cameras: [{ host: "192.0.2.13", name: "Inside" }],
        doors: [{ label: "Garage Door", deviceId: 301, openAction: 9001, closeAction: 9002 },
                { label: "Side Door", relayIds: [302], pulseRelay: 302, pulseMs: 1500, statusContactId: 303, openWhenContactOnState: true }] },
    "Bedroom 1": { lights: [], motion: [401], radiators: [], windows: [], sensors: [], switches: [], cameras: [], extras: [] },
    "Dining Room": { lights: [503], motion: [], radiators: [502], windows: [501], sensors: [], switches: [], cameras: [], extras: [] },
    "En Suite": { lights: [602], motion: [601], radiators: [], windows: [], sensors: [], switches: [], cameras: [], extras: [] },
    "Hall": { lights: [], motion: [], radiators: [], windows: [], sensors: [], switches: [703], plugs: [701, 702], cameras: [], extras: [] },
    "Utility Room": { lights: [], motion: [], radiators: [], windows: [], sensors: [], switches: [], cameras: [], extras: [999] },
};
// Which stay on whatever a button for several says, by config.js.
export const config = { heatingControls: true, mustStayOn: [152] };
// Night check counts these: not the larder's door, nor the cellar's.
export const setup = { openings: [120, 121, 122, 123, 127, 220, 221, 303, 501], locks: [703], garages: [301] };

/* A room of a test's own on its page: openRoom({ lights: [1] }, [the devices]).
   replies: what the plugin and rooms.json answer, by name; the rest is openPage's. */
export async function openRoom(def, list, { name = "Hall", replies = {}, ...o } = {}) {
    const has = { "rooms.json": { rooms: { [name]: def } }, evoHomeStatus: { ok: false }, ...replies };
    const p = await openPage("room.html", { search: "?room=" + encodeURIComponent(name), at: NOW, ...o,
        answer: (what, body, page) => { const r = has[what]; return r === undefined ? 503 : typeof r === "function" ? r(body, page) : r; } });
    p.replies = has;
    await p.readings(list);
    return p;
}
