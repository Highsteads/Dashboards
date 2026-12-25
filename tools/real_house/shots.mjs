// Filename:    tools/real_house/shots.mjs
// Description: The guide's pictures of the real house: which page each one is of,
//              how wide, and what is pressed first.
//                width, height, scale   the screen; most: how far down at most
//                last, under            the picture ends under this, by so much
//                phone, dark, look      the device and its look
//                photo                  it has a camera in it: keep every colour
//                act, then              pressed before and after it is sized
//              Nothing that is pressed here is a command: those are refused.
//              Trips is not here: a real one says where the house is and when
//              nobody was in it, so that one picture is of tools/guide_house.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

// Heating and Nights, whose words stand closest together: the width of both. 1440 gives them more room.
const CLOSE = { width: 1280 };
const PHONE = { width: 390, height: 844, exact: 844, scale: 2, phone: true };

export const SHOTS = {
    // the first pages
    index: { page: "index.html", photo: true, scale: 1.5 },
    "index-phone": { page: "index.html", photo: true, ...PHONE },
    "index-dark": { page: "index.html", photo: true, scale: 1.5, dark: true },
    "index-glass": { page: "index.html", photo: true, dark: true, look: "glass", ...PHONE },
    nightcheck: { page: "nightcheck.html" },
    find: { page: "index.html", photo: true, scale: 1.5, height: 720, exact: 720, act: () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true })), then: () => { const i = document.querySelector("dialog input, input[type=search]"); i.value = "kitchen"; i.dispatchEvent(new Event("input", { bubbles: true })); } },
    // rooms
    rooms: { page: "menu.html?g=rooms" },
    "living-room": { page: "room.html?room=Living%20Room" },
    "room-phone": { page: "room.html?room=Kitchen", ...PHONE },
    garage: { page: "room.html?room=Garage", photo: true, scale: 1.5 },
    heating: { page: "heating.html", ...CLOSE },
    active: { page: "active.html", most: 860 },
    floorplan: { page: "floorplan.html" },
    scenes: { page: "scenes.html" },
    ecowitt: { page: "ecowitt.html" },
    levoit: { page: "levoit.html" },
    // cameras
    cameras: { page: "cameras.html", photo: true, scale: 1.5 },
    recordings: { page: "recordings.html" },
    // history
    timeline: { page: "timeline.html" },
    nights: { page: "timeline.html?view=nights", ...CLOSE },
    chart: { page: "timeline.html?view=chart&device=1376100918&state=temperature" },
    diary: { page: "timeline.html?view=diary" },
    // energy
    energy: { page: "energy.html" },
    plan: { page: "plan.html" },
    battery: { page: "battery.html" },
    solar: { page: "solar.html" },
    "energy-history": { page: "energy-history.html" },
    charger: { page: "charger.html" },
    flow: { page: "flow.html", exact: 1000, scale: 1.5 },
    // money
    money: { page: "money.html" },
    bill: { page: "bill.html" },
    sessions: { page: "sessions.html" },
    plugs: { page: "plugs.html" },
    "meter-detail": { page: "meter.html?id=737616804" },
    // the system
    "system-health": { page: "system-health.html", exact: 1030 },
    wifi: { page: "wifi.html" },
    "wifi-ap-detail": { page: "wifi-ap.html?id=772855261" },
    alerts: { page: "alerts.html" },
    automation: { page: "automation.html", exact: 1326 },   // no lower: what runs while the house is empty is not for show
    settings: { page: "settings.html", height: 1900, last: "#parts-list", under: 60 },
    menu: { page: "menu.html", most: 1500 },
    screen: { page: "menu.html#screen" },
};
