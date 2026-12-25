// Filename:    tests/lib/settings-house.mjs
// Description: Made-up houses for the Settings page, and the page open on one:
//              an empty house, one with every setting the guide's
//              Configuration page names, one whose devices, scenes and folders
//              have gone from Indigo, and one with keys that no page knows, at
//              every depth. With what a person does there: open a part or a
//              row, type, tick, press Save, and what the Save sent.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
import { open, settle, failed, words } from "./syspage.mjs";
export { settle, failed, words };

export const clone = v => JSON.parse(JSON.stringify(v));
const DEVICES = [[101, "Lamp", "Hall"], [102, "Gate relay", "Hall"], [103, "Big door", "Garage"], [104, "Boiler plug", "Kitchen"], [105, "Kettle", "Kitchen"], [106, "Cycle watcher", "Kitchen"],
    [107, "Front lock", "Hall"], [108, "Gate sensor", "Hall"], [109, "Freezer", "Garage"], [110, "Television", "Loft"], [111, "Twin", "Loft"], [112, "Twin", "Hall"]].map(([id, name, folder]) => ({ id, name, folder }));
const SCENES = [[201, "All off", "Hall"], [202, "Close up", "Garage"], [203, "Open up", "Garage"], [204, "Film", "Loft"], [205, "Film", "Hall"], [206, "Morning", "General"]].map(([id, name, folder]) => ({ id, name, folder }));
const REPLY = { ok: true, source: "store", rev: "17.5", guestToken: "made-up", devices: DEVICES, actionGroups: SCENES, folders: ["Garage", "Hall", "Kitchen", "Loft"], roomFoldersEffective: ["Hall", "Kitchen", "Loft"],
    thermostats: [{ id: 301, name: "Hall radiator" }, { id: 302, name: "Floor probe" }], meterDevices: [{ id: 104, name: "Boiler plug" }, { id: 105, name: "Kettle" }, { id: 110, name: "Television" }],
    stayOnDevices: [{ id: 109, name: "Freezer", itself: true }, { id: 104, name: "Boiler plug", itself: false }, { id: 105, name: "Kettle", itself: false }], cameraLoginHosts: ["192.0.2.21", "192.0.2.22", "192.0.2.23"], cameraOwnLoginHosts: [],
    cameraMakes: [{ id: "dahua", label: "Dahua", main: "rtsp://{host}:554/m", sub: "rtsp://{host}:554/s" }, { id: "hikvision", label: "Hikvision", main: "rtsp://{host}:554/M", sub: "rtsp://{host}:554/S" }] };

export const FULL = {
    cameras: [{ host: "192.0.2.21", name: "Porch", vendor: "dahua", stream: "sub2", room: "Hall" }, { host: "192.0.2.22", name: "Drive", vendor: "hikvision", stream: "main", room: ["Garage", "Hall"] }, { host: "192.0.2.23", name: "Shed", vendor: "other", rtsp: "rtsp://192.0.2.23:554/one" }],
    mainCameras: ["192.0.2.22", "192.0.2.21"], swapOutHost: "192.0.2.21", homePicture: "192.0.2.22",
    roomExtras: { Hall: { doors: [{ label: "Gate", relayIds: [102], pulseMs: 900, statusContactId: 108, openWhenContactOnState: true }, { label: "Garage", deviceId: 103, openAction: 203, closeAction: 202 }],
            appliances: [{ label: "Kettle", monitorId: 105, cycleId: 106 }], tv: [110], plugs: [104, 105], switches: [101], hideDeviceIds: [108], mainLight: 101, fire: [102], openLoop: [102],
            include: { lights: [101], windows: [108], sensors: [106], motion: [108], radiators: [104], extras: [105] }, sortOrder: { lights: [101, 102], windows: [108] } }, Loft: { tv: [110] }, Kitchen: {} },
    hiddenScenes: ["201", "folder:Garage"], controlPin: "", pinRequired: [107, 102],
    favourites: [{ type: "device", id: 101 }, { type: "device", id: 104, state: "voltage", warnBelow: 210, badBelow: 200, label: "Mains" }, { type: "scene", id: 201, label: "All off" }, { type: "door", id: 103, openAction: 203, closeAction: 202, lockId: 107, state: "doorState", label: "Garage" },
        { type: "room", room: "Hall" }, { type: "group", label: "Lounge", devices: [{ id: 101, onLevel: 100 }, { id: 102, openLoop: true }] }, { type: "page", page: "menu.html" }],
    customLinks: [{ title: "Router", url: "http://192.0.2.1/", desc: "The router", icon: "wifi" }, { title: "Graphs", url: "/graphs/" }],
    roomFolders: ["Kitchen", "Hall", "Loft"], siteName: "The Mill", savings: { systemCost: 12000, installDate: "2026-03-12", quoteAnnualSaving: 900, quoteAnnualKwh: 4000, quotePaybackYears: 7.5, exportLimitKw: 4 },
    vehicles: [{ id: 104, label: "Car 12V" }], notRoomTemp: [302], deviceNames: ["Sam's phone", "Kitchen tablet"], contactSilent: { hours: 30, byDevice: { 108: 4 } },
    floorPlan: { width: 10, height: 8, rooms: [{ name: "Hall", points: [[0, 0], [1, 0], [1, 1]] }], shapes: [] }, nightCheck: { off: [108] }, meterFedBy: { 105: 104 }, mustStayOn: { 104: true, 109: false }, runsAbove: { 104: 20, 110: 30 },
    arrayKwp: 14, actionWatch: { 201: { device: 101, state: "onOffState" } }, stillsIdleMinutes: 5, livePoolSize: 6, guestVariables: ["Weather"], controlPinSet: true };
export const EMPTY = { cameras: [], mainCameras: [], swapOutHost: "", roomExtras: {}, hiddenScenes: [], controlPin: "", pinRequired: [], favourites: [], customLinks: [], controlPinSet: false };

/* The same settings, in a house that has lost most of what they name. */
export const GONE = Object.assign(clone(FULL), { hiddenScenes: ["999", "Film", "folder:Attic", "A scene that has gone", "201"], roomFolders: ["Attic", "Hall", "Kitchen"], notRoomTemp: [302, 309],
    pinRequired: [777, 107], meterFedBy: { 701: 702, 105: 104 }, mustStayOn: { 703: true, 704: false }, runsAbove: { 705: 12 },
    favourites: [{ type: "device", id: 901, state: "charge", warnBelow: 20 }, { type: "scene", id: 902 }, { type: "door", id: 903, openAction: 904, closeAction: 905, lockId: 906 }, { type: "page", page: "gone.html" }] });
GONE.roomExtras.Attic = { tv: [801], doors: [{ label: "Hatch", relayIds: [802], statusContactId: 803 }], appliances: [{ label: "Fan", monitorId: 804 }] };
/* And with keys no page has heard of, at every depth. */
export const ODD = clone(FULL);
ODD.later = { kept: [1, { deep: true }] };
ODD.cameras[0].tilt = { up: 3 }; ODD.cameras[1].note = "north";
ODD.roomExtras.Hall.later = [1]; ODD.roomExtras.Hall.doors[0].later = "x"; ODD.roomExtras.Hall.doors[1].later = "y"; ODD.roomExtras.Hall.appliances[0].later = { a: 1 }; ODD.roomExtras.Hall.include.later = [104]; ODD.roomExtras.Hall.sortOrder.later = [104];
ODD.favourites[0].later = 1; ODD.favourites[1].later = 2; ODD.favourites[2].later = 3; ODD.favourites[3].later = 4; ODD.favourites.push({ type: "weather", station: 42, thing: { nested: true } });
ODD.customLinks[0].later = 5; ODD.savings.later = "z"; ODD.contactSilent.later = 6;

/* What came, as a Save should send it: without the one key that is worked out on the way. */
export const asCame = cfg => { const c = clone(cfg); delete c.controlPinSet; return c; };
const sort = v => (Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v);
export const text = v => JSON.stringify(sort(v));

export async function settings(cfg = FULL, { reply = {}, save = { ok: true, refreshed: true }, change = r => r, ...more } = {}) {
    const kept = { config: clone(cfg), rev: "17.5" };
    const p = await open("settings.html", Object.assign({ config: { baseURL: "http://192.0.2.10:8176" }, files: { 101: { states: { onOffState: true } }, 104: { states: { voltage: 230, "voltage.ui": "230 V", watts: 6 } } },
        answers: { getDashboardsConfig: () => Object.assign(change(clone(REPLY)), kept, reply), saveDashboardsConfig: q => (typeof save === "function" ? save(q, kept) : save) } }, more));
    await settle();
    const has = sel => { const n = p.one(sel); if (!n) throw new Error("not on the page: " + sel); return n; };
    return Object.assign(p, {
        kept, has,
        part: key => p.el(key),
        rows: key => p.all(`#${key} li.s-row`),
        saves: () => p.sent.filter(m => m[0] === "saveDashboardsConfig").map(m => m[1]),
        last() { const s = this.saves(); return s.length ? s[s.length - 1].config : null; },
        async openRow(li) { if (!li.querySelector("details").open) await li.querySelector("summary").click(); await settle(); return li; },
        async openAll() { for (let i = 0; i < 3; i++) for (const d of p.all("#parts details")) if (!d.open) await d.querySelector("summary").click(); await settle(); },
        async type(n, v) { const at = typeof n === "string" ? has(n) : n; at.focus(); if (typeof v === "boolean") at.checked = v; else at.value = v; await at.fire("input"); await at.fire("change"); await settle(); },
        async press(n) { const at = typeof n === "string" ? has(n) : n; at.focus(); await at.click(); await settle(); },
        async save() { p.el("save-btn").focus(); await p.el("save-btn").click(); await settle(); return this.last(); },
        async at(hash) { p.win.location.hash = hash; for (const f of p.win.listeners.hashchange || []) f({}); await settle(); },
        bar: () => (p.el("save-bar").hidden ? "" : ["save-msg", "save-no"].map(i => p.el(i)).filter(n => !n.hidden).map(n => n.textContent).filter(Boolean).join(" / ")),
        buttons: () => (p.el("save-bar").hidden ? [] : p.all("#save-bar button").filter(b => !b.hidden).map(b => b.textContent)),
        title: () => words(p.el("ans-title")),
        holds: key => { const a = p.all("#parts-list a").find(x => x.dataset.key === key); return a ? words(a.querySelectorAll(".d-s")[0]) : null; },
    });
}
