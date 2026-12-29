// Filename:    tools/guide_house/shots.mjs
// Description: The guide's pictures: which page each one is of, how wide, and
//              what is pressed first. All are of the made-up house at 2:30pm
//              on a spring afternoon, but those marked `evening`, at 8:30pm.
//                width, height, scale   the screen; most: how far down at most
//                last, under            the picture ends under this, by so much
//                phone, dark, look      the device and its look
//                act, then              pressed before and after it is sized
//              Nothing that is pressed here is a command: those are refused.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

// Heating and Nights, whose words stand closest together: the width of both. 1440 gives them more room.
const CLOSE = { width: 1280 };
const PHONE = { width: 390, height: 844, exact: 844, scale: 2, phone: true };

export const SHOTS = {
    // the first pages
    index: { page: "index.html", wait: 7000 },
    "index-phone": { page: "index.html", wait: 7000, ...PHONE },
    "index-dark": { page: "index.html", wait: 7000, evening: true, dark: true },
    "index-glass": { page: "index.html", wait: 7000, evening: true, dark: true, look: "glass", ...PHONE },
    nightcheck: { page: "nightcheck.html", evening: true },
    find: { page: "index.html", wait: 6000, height: 720, exact: 720, act: () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true })), then: () => { const i = document.querySelector("dialog input, input[type=search]"); i.value = "kitchen"; i.dispatchEvent(new Event("input", { bubbles: true })); } },
    // rooms
    rooms: { page: "menu.html?g=rooms" },
    "living-room": { page: "room.html?room=Living%20Room", evening: true },
    "room-phone": { page: "room.html?room=Kitchen", ...PHONE },
    garage: { page: "room.html?room=Garage" },
    heating: { page: "heating.html", ...CLOSE },
    active: { page: "active.html", most: 860 },
    floorplan: { page: "floorplan.html" },
    scenes: { page: "scenes.html" },
    ecowitt: { page: "ecowitt.html" },
    levoit: { page: "levoit.html" },
    // cameras
    cameras: { page: "cameras.html", wait: 6000 },
    recordings: { page: "recordings.html" },
    // history
    timeline: { page: "timeline.html" },
    nights: { page: "timeline.html?view=nights", ...CLOSE },
    chart: { page: "timeline.html?view=chart&device=201&state=temperature", wait: 5000 },
    diary: { page: "timeline.html?view=diary" },
    trips: { page: "trips.html" },
    // energy
    energy: { page: "energy.html" },
    plan: { page: "plan.html" },
    battery: { page: "battery.html" },
    solar: { page: "solar.html" },
    "energy-history": { page: "energy-history.html" },
    charger: { page: "charger.html" },
    flow: { page: "flow.html", wait: 4000, exact: 1000, scale: 1.5 },
    // money
    money: { page: "money.html" },
    bill: { page: "bill.html" },
    sessions: { page: "sessions.html" },
    plugs: { page: "plugs.html" },
    "meter-detail": { page: "meter.html?id=506" },
    // the system
    "system-health": { page: "system-health.html" },
    wifi: { page: "wifi.html" },
    "wifi-ap-detail": { page: "wifi-ap.html?id=732" },
    alerts: { page: "alerts.html" },
    automation: { page: "automation.html" },
    eventlog: { page: "eventlog.html" },
    devices: { page: "devices.html", most: 1700 },
    settings: { page: "settings.html", height: 1900, last: "#parts-list", under: 60 },
    menu: { page: "menu.html", most: 1500 },
    screen: { page: "menu.html#screen" },
};
