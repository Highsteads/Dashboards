// Filename:    test_settings_same_bytes.mjs
// Description: A Save on the Settings page sends back what came, but for what
//              somebody touched (3.115.0). Made-up settings of four kinds are
//              opened: an empty house, one with every setting there is, one
//              whose things have gone from Indigo, and one with keys that no
//              page knows, at every depth. Every part, row and fold is opened,
//              one thing is changed, Save is pressed, and the settings sent
//              must be those that came with that one thing changed.
//
//              Before this the page rebuilt every part from its boxes: a room
//              whose folder Indigo did not list, a scene stored by its name,
//              the order of the cameras on Home, and any key of a camera or an
//              appliance that no box shows were lost by a Save about something
//              else.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_settings_same_bytes.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL, EMPTY, GONE, ODD, asCame, text, clone } from "./lib/settings-house.mjs";

const KINDS = { "an empty house": EMPTY, "every setting there is": FULL, "things gone from Indigo": GONE, "keys no page knows": ODD };

/* Equal, and where they are not, the first key that differs. */
function sameAs(what, sent, want) {
    if (sent && text(sent) === text(want)) return check(what, true);
    const keys = sent ? [...new Set(Object.keys(sent).concat(Object.keys(want)))].filter(k => text({ v: sent[k] }) !== text({ v: want[k] })) : ["nothing was sent"];
    check(what, false, keys.map(k => `${k}: sent ${sent && JSON.stringify(sent[k])}, wanted ${JSON.stringify(want[k])}`).join("\n    ").slice(0, 900));
}

console.log("nothing touched, every part and row opened");
for (const [kind, cfg] of Object.entries(KINDS)) {
    const p = await settings(cfg);
    await p.openAll();
    checkEq(`${kind}: opening it all changes nothing, and there is nothing to save`, [p.win.SettingsForm.changed(), p.el("save-bar").hidden], [[], true]);
    await p.save();
    sameAs(`${kind}: what would be sent is what came`, p.last(), asCame(cfg));
}

console.log("\none thing touched in a part, and nothing else in it or beside it changes");
const row = (p, key, n) => p.openRow(p.rows(key)[n]);
const EDITS = [
    ["the name of the house", p => p.type("#site-name-in", "Another"), c => { c.siteName = "Another"; }],
    ["a favourite's label", async p => p.type((await row(p, "favourites", 0)).querySelector(".fav-label"), "First"), c => { c.favourites[0].label = "First"; }],
    ["a favourite added", async p => { await p.press("#favourites .s-add"); await p.type(p.rows("favourites").at(-1).querySelector(".fav-pick"), "device:102"); }, c => { c.favourites.push({ type: "device", id: 102 }); }],
    ["a favourite moved up", async p => p.press((await row(p, "favourites", 1)).querySelector(".s-up")), c => { c.favourites.splice(0, 0, c.favourites.splice(1, 1)[0]); }],
    ["a favourite taken away", async p => p.press((await row(p, "favourites", 0)).querySelector(".s-del")), c => { c.favourites.shift(); }],
    ["a link added", async p => { await p.press("#links .s-add"); const li = p.rows("links").at(-1); await p.type(li.querySelector(".link-title"), "New"); await p.type(li.querySelector(".link-url"), "https://example.com/"); }, c => { c.customLinks.push({ title: "New", url: "https://example.com/" }); }],
    ["a camera added", async p => { await p.press("#cameras .s-add"); const li = p.rows("cameras").at(-1); await p.type(li.querySelector(".c-name"), "Yard"); await p.type(li.querySelector(".c-host"), "192.0.2.30"); }, c => { c.cameras.push({ host: "192.0.2.30", name: "Yard", vendor: "dahua" }); }],
    ["a scene left off", p => p.type(p.all("#scenes .s-item").find(b => b.dataset.id === "206"), true), c => { c.hiddenScenes.push("206"); }],
    ["a folder made a room", p => p.type(p.all("#room-folders input").find(b => b.value === "Garage"), true), c => { c.roomFolders = (c.roomFolders || ["Hall", "Kitchen", "Loft"]).concat("Garage"); }],
    ["a plug that must stay on", p => p.type(p.all(".so-item").find(b => b.dataset.id === "105"), true), c => { c.mustStayOn = Object.assign(c.mustStayOn || {}, { 105: true }); }],
    ["what counts as running", async p => { await p.press("#runs-add"); const r = p.all(".runs-row").at(-1); await p.type(r.querySelector(".runs-id"), "105"); await p.type(r.querySelector(".runs-watts"), "40"); }, c => { c.runsAbove = Object.assign(c.runsAbove || {}, { 105: 40 }); }],
    ["a meter fed by another", async p => { await p.press("#fedby-add"); const r = p.all(".fedby-row").at(-1); await p.type(r.querySelector(".fedby-child"), "110"); await p.type(r.querySelector(".fedby-parent"), "104"); }, c => { c.meterFedBy = Object.assign(c.meterFedBy || {}, { 110: 104 }); }],
    ["the hours a sensor may be silent", p => p.type("#silent-hours", "12"), c => { c.contactSilent = Object.assign(c.contactSilent || {}, { hours: 12 }); }],
    ["a thermostat left out", p => p.type(p.all(".nr-item").find(b => b.dataset.id === "301"), true), c => { c.notRoomTemp = (c.notRoomTemp || []).concat(301); }],
    ["what the system cost", p => p.type(".sav-systemCost", "15000"), c => { c.savings = Object.assign(c.savings || {}, { systemCost: "15000" }); }],
    ["the names of the devices", p => p.type("#device-names", "One\n Two \n\n"), c => { c.deviceNames = ["One", "Two"]; }],
    ["a device that asks for the PIN", p => p.type("#pin .s-find", "gate sensor"), c => { c.pinRequired.push(108); }],
    ["the picture on Home", p => p.type("#home-picture", "none"), c => { c.homePicture = "none"; }],
];
for (const [kind, cfg] of Object.entries(KINDS)) for (const [what, edit, want] of EDITS) {
    if (cfg === EMPTY && /moved|taken away|label/.test(what)) continue;
    const p = await settings(cfg), c = asCame(cfg);
    await p.openAll();
    await edit(p);
    want(c);
    await p.save();
    sameAs(`${kind}: ${what}`, p.last(), c);
}

console.log("\nin a room");
const ROOM = [
    ["a plug added", (p, li) => p.type(li.querySelector(".f-plugs .s-find"), "Lamp"), r => { r.plugs = r.plugs.concat(101); }],
    ["the last TV taken out", (p, li) => p.press(li.querySelector(".f-tv [data-i]")), r => { delete r.tv; }],
    ["a light put first", (p, li) => p.type(li.querySelector(".f-sort-lights .s-find"), "Boiler plug"), r => { r.sortOrder.lights = r.sortOrder.lights.concat(104); }],
    ["a window no longer always there", (p, li) => p.press(li.querySelector(".f-inc-windows [data-i]")), r => { delete r.include.windows; }],
    ["a door's label", (p, li) => p.type(li.querySelectorAll(".d-label")[0], "Side gate"), r => { r.doors[0].label = "Side gate"; }],
    ["how long a relay stays on", (p, li) => p.type(li.querySelector(".d-pulse"), "2.5"), r => { r.doors[0].pulseMs = 2500; }],
    ["a door that follows a device, its label", (p, li) => p.type(li.querySelectorAll(".d-label")[1], "Big one"), r => { r.doors[1].label = "Big one"; }],
    ["an appliance's label", (p, li) => p.type(li.querySelector(".a-label"), "Tea"), r => { r.appliances[0].label = "Tea"; }],
    ["an appliance added", async (p, li) => { await p.press(li.querySelectorAll(".s-more")[1]); const b = li.querySelectorAll(".apps > .s-set").at(-1); await p.type(b.querySelector(".a-label"), "Boiler"); await p.type(b.querySelector(".a-monitor .s-find"), "boiler plug"); }, r => { r.appliances.push({ label: "Boiler", monitorId: 104 }); }],
];
for (const cfg of [FULL, ODD]) for (const [what, edit, want] of ROOM) {
    const p = await settings(cfg), c = asCame(cfg);
    await p.openAll();
    await edit(p, p.rows("rooms").find(li => li.dataset.room === "Hall"));
    want(c.roomExtras.Hall);
    await p.save();
    sameAs(`${cfg === ODD ? "with keys no page knows: " : ""}${what}`, p.last(), c);
}

console.log("\nput back as it was, it is not a change");
for (const [what, there, back] of [["words typed", p => p.type("#site-name-in", "X"), p => p.type("#site-name-in", FULL.siteName)],
    ["a tick", p => p.type(p.all("#scenes .s-item")[0], !p.all("#scenes .s-item")[0].checked), p => p.type(p.all("#scenes .s-item")[0], !p.all("#scenes .s-item")[0].checked)],
    ["a row moved", async p => p.press((await row(p, "favourites", 0)).querySelector(".s-down")), async p => p.press(p.rows("favourites")[1].querySelector(".s-up"))],
    ["a new row left empty", p => p.press("#favourites .s-add"), async () => {}],
    ["a new camera left empty", p => p.press("#cameras .s-add"), async () => {}],
    ["a new link left empty", p => p.press("#links .s-add"), async () => {}],
    ["a new meter left empty", p => p.press("#fedby-add"), async () => {}],
    ["a new thing that runs left empty", p => p.press("#runs-add"), async () => {}],
    ["a new door left empty", async p => { await row(p, "rooms", 0); await p.press("#rooms .s-more"); }, async () => {}]]) {
    const p = await settings(FULL);
    await there(p); await back(p);
    checkEq(what, p.win.SettingsForm.changed(), []);
    await p.save();
    sameAs(`${what}: what would be sent is what came`, p.last(), asCame(FULL));
}

done("the settings come back as they went");
