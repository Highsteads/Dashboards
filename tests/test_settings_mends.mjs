// Filename:    test_settings_mends.mjs
// Description: The Settings page as people really use it (3.115.0): a device's
//              name typed letter by letter, a number left half typed, a part
//              taken out of the text, a Save with a PIN whose answer is lost,
//              text the form cannot show, a way to another part by its whole
//              address, where the keyboard is after a Save, and the words of
//              the list, each true of what the part holds.
//              Made-up devices and values throughout.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0
//
// Run: node tests/test_settings_mends.mjs   (exit 0 = pass)
import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { GONE, settings, FULL, clone, asCame, text, settle, failed, words } from "./lib/settings-house.mjs";

const PAGES = new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/", import.meta.url), read = f => fs.readFileSync(new URL(f, PAGES), "utf8");
const chips = at => at.querySelectorAll(".s-chips li").map(li => li.querySelector("span").textContent);
/* Keys, one at a time: the browser says "input" at each, and "change" only when the box is left. */
async function keys(at, more) { at.focus(); for (const c of more) { at.value += c; await at.fire("input"); } await settle(); }
const closes = p => { let asks = false; for (const f of p.win.listeners.beforeunload) f({ preventDefault() { asks = true; } }); return asks; };

console.log("a device's name, typed letter by letter");
{
    // "Boiler plug two" begins with the whole name of another device, as "Hall Lamp Plug" does of "Hall Lamp".
    const devices = [[101, "Lamp"], [104, "Boiler plug"], [107, "Front lock"], [102, "Gate relay"], [120, "Boiler plug two"], [12, "Old meter"], [121, "Kettle"]].map(([id, name]) => ({ id, name, folder: "Hall" }));
    const p = await settings(FULL, { hash: "#pin", reply: { devices } }), at = p.el("sec-pin-ids"), box = at.querySelector(".s-find"), bad = at.querySelector(".d-bad"), red = [];
    box.focus();
    for (const c of "Boiler plug two") { box.value += c; await box.fire("input"); red.push(!bad.hidden); }
    checkEq("nothing goes into the list as it is typed, the box keeps every letter, and nothing is called wrong", [chips(at), box.value, red.includes(true)], [["Front lock", "Gate relay"], "Boiler plug two", false]);
    check("half a name is a change: Save is there, and leaving asks", !p.el("save-bar").hidden && closes(p));
    await box.fire("keydown", { key: "Enter", preventDefault() {} });
    checkEq("Enter adds the one that was typed", [chips(at), box.value], [["Front lock", "Gate relay", "Boiler plug two"], ""]);
    await keys(box, "121");
    checkEq("nor does a number take the device whose number it begins with", [chips(at).length, box.value], [3, "121"]);
    await box.fire("change");
    checkEq("leaving the box adds it", chips(at).at(-1), "Kettle");
    await keys(box, "Nob"); await box.fire("change");
    checkEq("a name nobody has is said when the box is left", [bad.hidden, bad.textContent, box.getAttribute("aria-invalid")], [false, "No device is called \u201cNob\u201d.", "true"]);
    await keys(box, "o");
    checkEq("and not while it is being put right", [bad.hidden, box.hasAttribute("aria-invalid")], [true, false]);
    await p.save();
    checkEq("Save still refuses a name that is not one", [p.saves().length, p.bar()], [0, "Not saved. No device is called \u201cNobo\u201d."]);
}
{
    // A box for one device: the stored one is not swapped for another on the way.
    const devices = [[108, "Gate sensor"], [102, "Gate"], [103, "Gate sensor new"], [101, "Lamp"]].map(([id, name]) => ({ id, name, folder: "Hall" }));
    const p = await settings(FULL, { hash: "#rooms", reply: { devices } }), li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    const at = li.querySelector(".d-contact"), box = at.querySelector(".s-find");
    await keys(box, "Gate sens");
    checkEq("a door's sensor stays while a name is typed", [chips(at), box.value], [["Gate sensor"], "Gate sens"]);
    await keys(box, "or new"); await box.fire("change"); await p.save();
    checkEq("and is the new one when it is whole", p.last().roomExtras.Hall.doors[0].statusContactId, 103);
}

console.log("\na number that is half typed");
for (const [part, box, before, said] of [["money", ".sav-systemCost", "12000", "The number under \u201cWhat it all cost, in pounds with any VAT\u201d is half typed. Put it right, or empty the box."],
                                         ["money", ".sav-installDate", "2026-03-12", "The date under \u201cThe day it started working\u201d is half typed. Put it right, or empty the box."],
                                         ["sensors", "#silent-hours", "30", "The number under \u201cHours before a window or door sensor counts as not heard from\u201d is half typed. Put it right, or empty the box."]]) {
    // A browser gives "" for "12e", and says so only in validity.badInput.
    const p = await settings(FULL), at = p.one(`#${part} ${box}`);
    checkEq(`${box}: what is stored is in it`, at.value, before);
    at.validity = { badInput: true };
    await p.type(at, "");
    checkEq("the part counts as changed", p.win.SettingsForm.changed(), [part]);
    await p.save();
    checkEq("Save goes to it, says so and sends nothing", [p.saves().length, p.bar(), p.doc.activeElement === at, at.getAttribute("aria-invalid")], [0, "Not saved. " + said, true, "true"]);
    at.validity = { badInput: false };
    await p.type(at, ""); await p.save();
    checkEq("a box that was emptied is saved as blank", p.saves().length, 1);
}
{
    const p = await settings(Object.assign(clone(FULL), { savings: {} })), at = p.one("#money .sav-systemCost");
    at.validity = { badInput: true };
    await p.type(at, "");
    checkEq("in a box that was blank it is a change as well, or it would go without a word", [p.win.SettingsForm.changed(), p.el("save-bar").hidden], [["money"], false]);
    const q = await settings(FULL), row = await q.openRow(q.rows("favourites")[1]), low = row.querySelector(".fav-warnbelow");
    low.validity = { badInput: true };
    await q.type(low, ""); await q.save();
    checkEq("a favourite's limit", [q.saves().length, q.bar()], [0, "Not saved. The number under \u201cAmber below\u201d is half typed. Put it right, or empty the box."]);
    await q.type(row.querySelector(".fav-reading"), ""); await q.save();
    checkEq("one that is put away with its reading is not asked about", q.saves().length, 1);
}

console.log("\na part taken out of the text");
{
    const without = async keys_ => {
        const p = await settings(FULL, { hash: "#experts" }), j = JSON.parse(p.el("raw-json").value);
        keys_.forEach(k => { delete j[k]; });
        p.el("raw-json").value = JSON.stringify(j); await p.press("#raw-apply");
        return p;
    };
    for (const [key, none, part] of [["runsAbove", {}, "runs-above"], ["homePicture", "", "picture"]]) {
        const p = await without([key]);
        checkEq(`${key}: the list says that it is changed, and nothing is sent until Save`, [p.win.SettingsForm.changed(), p.saves().length], [[part], 0]);
        await p.save();
        checkEq("it goes as empty, for the plugin keeps what it is not sent", p.last()[key], none);
        checkEq("and nothing else is touched", text(Object.assign(clone(p.last()), { [key]: FULL[key] })), text(asCame(FULL)));
    }
    // An old copy of the settings, from before there was such a list, must not give a freezer's plug its switch back.
    const p = await without(["mustStayOn"]);
    checkEq("what must stay on is kept, and that is said", [p.win.SettingsForm.changed(), p.bar()], [[], "It is in the form. Press Save to keep it. The text said nothing of what must stay on, so that is kept as it was."]);
    await p.type("#site-name-in", "Another"); await p.save();
    checkEq("and stays on after a Save", p.last().mustStayOn, FULL.mustStayOn);
    const e = await settings(FULL, { hash: "#experts" }), j0 = JSON.parse(e.el("raw-json").value);
    j0.mustStayOn = {}; e.el("raw-json").value = JSON.stringify(j0); await e.press("#raw-apply");
    checkEq("emptied on purpose, the list says so", e.win.SettingsForm.changed(), ["stay-on"]);
    await e.save();
    checkEq("and it goes as empty", e.last().mustStayOn, {});
    const bare = clone(FULL); delete bare.mustStayOn; delete bare.runsAbove; delete bare.homePicture;
    const q = await settings(bare); await q.type("#site-name-in", "Another"); await q.save();
    checkEq("a house that has none is not sent any", ["mustStayOn", "runsAbove", "homePicture"].filter(k => k in q.last()), []);
    const r = await without(["mustStayOn"]);
    await r.type(r.all(".so-item").find(b => b.dataset.id === "105"), true); await r.save();
    checkEq("one ticked after it was taken out joins the others", r.last().mustStayOn, Object.assign({}, FULL.mustStayOn, { 105: true }));
}

console.log("\na Save with a PIN, whose answer is lost");
{
    const stale = Object.assign(failed("changed", 409), { body: { stale: true } });
    const lost = async (box, value, after) => {
        const p = await settings(FULL, { save: () => { throw stale; } });
        await p.type("#site-name-in", "Mine"); await p.type(box, value);
        p.kept.rev = "19.0"; p.kept.config.siteName = "Mine"; Object.assign(p.kept.config, after);
        await p.save();
        return p;
    };
    const p = await lost("#sec-pin", "made-up-7391", {});
    checkEq("nobody else is blamed, and the page says what it cannot tell", [p.bar(), p.buttons(), p.title()], ["The settings are in. This page cannot tell whether the PIN is: type it once more if you are not sure.", [], "Everything here is saved."]);
    check("the PIN is not left in its box", p.el("sec-pin").value === "");
    checkEq("a PIN that was removed, and is gone, is saved", (await lost("#sec-pin-clear", true, { controlPinSet: false })).bar(), "Saved. The pages use it now.");
    for (const [what, box, value, after] of [["a PIN that is still there", "#sec-pin-clear", true, {}], ["a house with none", "#sec-pin", "made-up-7391", { controlPinSet: false }], ["somebody else's change", "#sec-pin", "made-up-7391", { siteName: "Theirs" }]])
        checkEq(`${what}: changed elsewhere, as before`, (await lost(box, value, after)).bar(), "The settings were changed elsewhere since this page was opened. Yours are still here.");
}

console.log("\ntext that the form cannot show");
{
    const p = await settings(FULL, { hash: "#experts" });
    await p.type("#site-name-in", "Half typed"); await p.type("#sec-pin", "made-up-7391"); await p.press("#favourites .s-add");
    const first = p.el("parts").children[0], asIs = p.el("raw-json").value, rows = p.rows("favourites").length;
    for (const [what, change, said] of [["nothing among the cameras", c => { c.cameras[1] = null; }, "Every entry in \u201ccameras\u201d must start with { and end with }. Look for one that says null."],
                                        ["nothing among the rooms", c => { c.roomFolders = ["Hall", null]; }, "Every name in \u201croomFolders\u201d must be in quotation marks. Look for one that says null."],
                                        ["a number among the rooms", c => { c.roomFolders = [5, "Hall"]; }, "Every name in \u201croomFolders\u201d must be in quotation marks. Look for one that says 5."]]) {
        const c = JSON.parse(asIs); change(c);
        const mine = p.el("raw-json").value = JSON.stringify(c);
        await p.press("#raw-apply");
        checkEq(`${what}: said in plain words`, [p.el("raw-no").hidden, p.el("raw-no").textContent], [false, said]);
        checkEq("the text is still there, and so is all that was typed", [p.el("raw-json").value === mine, p.el("site-name-in").value, p.el("sec-pin").value, p.rows("favourites").length, p.el("parts").children[0] === first], [true, "Half typed", "made-up-7391", rows, true]);
        check("and the page knows of it", closes(p) && p.win.SettingsForm.changed().includes("experts") && p.win.SettingsForm.changed().includes("name"));
    }
    // Whatever else the form may trip over: it is tried first where nobody sees it.
    const F = p.win.SettingsForm, icons = p.win.DashIcons.svg;
    p.el("raw-json").value = asIs;
    p.win.DashIcons.svg = () => { p.win.DashIcons.svg = icons; throw new Error("made up"); };
    await p.press("#raw-apply");
    checkEq("a fault of any kind changes nothing", [p.el("raw-no").textContent, p.el("site-name-in").value, p.el("sec-pin").value, p.el("parts").children[0] === first, F.el("name").id], ["The form cannot show those settings: made up.", "Half typed", "made-up-7391", true, "name"]);
    await p.press(p.rows("favourites")[rows - 1].querySelector(".s-del")); await p.save();
    checkEq("Save sends what was typed", [p.last().siteName, p.last().controlPin], ["Half typed", "made-up-7391"]);
    p.el("raw-json").value = JSON.stringify(Object.assign(JSON.parse(asIs), { siteName: "From the text" })); await p.press("#raw-apply"); await p.type("#home-picture", "none"); await p.save();
    checkEq("and the form still works after it", [p.last().siteName, p.last().homePicture, p.all("#parts > section").length], ["From the text", "none", 16]);
}

console.log("\nto another part, by its whole address");
{
    let says = true;
    const p = await settings(FULL, { hash: "#name", says: () => says });
    const tap = async href => { let kept = false; const a = Object.assign(p.doc.createElement("a"), { href }); p.body.appendChild(a); await a.fire("click", { preventDefault() { kept = true; } }); return !kept; };
    const here = p.win.location.pathname.split("/").pop();
    checkEq("the page is where Find thinks it is", here, "settings.html");
    await p.type("#site-name-in", "Another");
    check("as Find writes it: nothing is lost, so nothing is asked", await tap("settings.html#pin") && await tap(p.win.location.pathname + "#rooms") && !p.asked.length, p.asked.join());
    check("and the browser still asks about a reload", closes(p));
    says = false;
    check("another page, one with a part of its own, and this page loaded again are asked about", !await tap("menu.html#screen") && !await tap("settings.html") && !await tap("settings.html?x=1#pin") && p.asked.length === 3);
}

console.log("\nthe keyboard after a Save");
{
    // A browser takes the keyboard from a button as it is hidden, and gives it to nothing: the stand-in is made to do the same.
    const p = await settings(FULL, { hash: "#name" }), btn = p.el("save-btn");
    let hidden = btn.hidden;
    Object.defineProperty(btn, "hidden", { configurable: true, get: () => hidden, set(v) { hidden = !!v; if (hidden) btn.attrs.hidden = ""; else delete btn.attrs.hidden; if (v && p.doc.activeElement === btn) p.doc.activeElement = p.body; } });
    await p.type("#site-name-in", "Another"); await p.save();
    checkEq("it is on the part's title, not on nothing", [p.bar(), p.doc.activeElement && p.doc.activeElement.id], ["Saved. The pages use it now.", "t-name"]);
    await p.type("#site-name-in", "And another");
    checkEq("typing is never interrupted", p.doc.activeElement.id, "site-name-in");
}

console.log("\nwords that are true of what is there");
{
    const c = clone(FULL);
    c.roomExtras = { Hall: { tv: [101] }, Loft: { tv: [], include: { motion: [] } }, Kitchen: { include: { motion: [108] } }, Porch: {} };
    c.roomFolders = ["Hall", "Kitchen", "Loft"];
    const p = await settings(c), says = Object.fromEntries(p.rows("rooms").map(r => [r.dataset.room, words(r.querySelector(".s-says"))]));
    checkEq("a room says what it holds, and where a thing is that has no box", says, { Hall: "1 device list", Kitchen: "Set under All the settings as text", Loft: "Nothing set", Porch: "Nothing set" });
    checkEq("the list counts the rooms that say something", p.holds("rooms"), "3 rooms, 2 with settings of their own");
    const at = async (hours, not) => (await settings(Object.assign(clone(FULL), { contactSilent: hours === null ? {} : { hours }, notRoomTemp: not }))).holds("sensors");
    checkEq("Heating and sensors", [await at(13, [302]), await at(null, []), await at(1, [301, 302]), await at(0, [302]), await at(0, [])],
            ["1 thermostat left out, a sensor is silent after 13 hours", "A sensor is silent after 25 hours", "2 thermostats left out, a sensor is silent after 1 hour", "1 thermostat left out, silent sensors not checked", "Silent sensors not checked"]);
    checkEq("Guests and the text", [p.holds("guests"), p.holds("experts")], ["How to let a guest in", "To read, copy or change by hand"]);
}
{
    const p = await settings(Object.assign(clone(FULL), { favourites: [{ type: "weather", station: 4 }, { type: "room", room: "Hall" }] })), [odd, room] = p.rows("favourites");
    checkEq("a favourite that this version cannot use is said to go", [words(odd.querySelector(".s-says")), words(room.querySelector(".s-says"))], ["This version cannot use it, and the next Save leaves it out", "Room"]);
    check("in its row as well", /^A kind that this version cannot use, and the next Save leaves it out: weather$/.test(words((await p.openRow(odd)).querySelector(".s-body p"))), words(odd.querySelector(".s-body p")));
    check("and what else a Save leaves out is under How this works, by the text", words(p.part("experts")).includes("A detail that this version does not know inside a camera, a favourite, a link, the costs or the hours of silence is left out by the next Save."));
}
for (const n of [1, 2]) {
    const cams = clone(FULL).cameras.map(c => c.host), p = await settings(FULL, { reply: { cameraLoginHosts: cams.slice(n) } });
    checkEq(`${n} waiting for approval: what to press, and that the plugin is to be restarted`, words(p.el("ans-line")).replace(/ See the cameras\s*\.?$/, ""),
            n === 1 ? "The camera login is not sent to it yet. If you added it, open Plugins, Dashboards, Configure on the Indigo Mac, press Save, then restart the plugin." : "The camera login is not sent to them yet. If you added them, open Plugins, Dashboards, Configure on the Indigo Mac, press Save, then restart the plugin.");
}

console.log("\nthe list on a Mac");
{
    const wide = { matchMedia: q => ({ matches: /min-width:1100px/.test(q), addEventListener() {}, addListener() {} }), innerHeight: 900 };
    const p = await settings(FULL, { extra: wide, before: win => {
        // Rows of 60 px in a box of 600, which stands 170 px down the page.
        win.document.getElementById("parts-list").scrollTop = 0;
        const proto = Object.getPrototypeOf(win.document.body);
        if (!proto.measured) { const was = proto.getBoundingClientRect; proto.measured = true; proto.getBoundingClientRect = function () {
            const list = this.doc && this.doc.getElementById && this.doc.getElementById("parts-list"), r = (top, height) => ({ top, bottom: top + height, height, left: 0, right: 300, width: 300 });
            if (this === list) return r(170, 600);
            if (this.dataset && this.dataset.key && list) return r(170 + 60 * list.querySelectorAll("a[data-key]").indexOf(this) - (list.scrollTop || 0), 60);
            return was ? was.call(this) : r(0, 0); }; }
    } });
    const list = p.el("parts-list"), seen = key => { const r = p.all("#parts-list a").find(a => a.dataset.key === key).getBoundingClientRect(); return r.top >= 170 && r.bottom <= 770; };
    check("the first part is in sight, and the list has not moved", seen("favourites") && !list.scrollTop, String(list.scrollTop));
    await p.at("#experts");
    check("the last part, opened by its address, is brought into sight", seen("experts"), String(list.scrollTop));
    list.scrollTop = 0;
    await p.type("#site-name-in", "Another");
    checkEq("the list stays where the reader has moved it, whatever is typed", list.scrollTop, 0);
    await p.at("#pin");
    check("until another part is chosen", seen("pin"));
    const css = read("settings.html");
    check("it is no taller than what is left of the window under the title, at every text size", /#parts-list\{position:sticky;top:16px;max-height:calc\(100vh - 13rem\);overflow-y:auto\}/.test(css));
    check("with forced colours the chosen part has an edge of its own", /@media \(forced-colors:active\)\{\.d-row\[aria-current\]\{outline:2px solid Highlight;outline-offset:-2px\}\}/.test(read("dashboards-blocks.css")) && p.one("#parts-list [aria-current]").classList.contains("d-row"));
}

console.log("\nthe address of a link");
{
    // A change made by the page bubbles as in a browser, and the page reads every row again at each one.
    const p = await settings(), li = await p.openRow(p.rows("links")[0]), url = li.querySelector(".link-url"), bad = () => [li.querySelector(".link-bad"), li.querySelector(".link-http")].map(n => !n.hidden);
    let heard = 0;
    p.el("parts").addEventListener("change", () => { heard += 1; });
    const letter = async v => { url.value = v; await url.fire("input"); await settle(); };
    const quiet = [];
    for (const v of ["", "h", "ht", "htt", "http", "http:", "http:/", "http://", "http://r", "HTTPS:/", "https://r", "/", "/public"]) { await letter(v); quiet.push(bad().concat(url.hasAttribute("aria-invalid")).includes(true)); }
    checkEq("while it can still come right it says nothing", quiet.filter(Boolean), []);
    // Said as the box is left, the page grew under the finger, and the press that left it was lost.
    await letter("r");
    checkEq("the letter that puts it wrong says so at once, and offers to put it right", [bad(), url.getAttribute("aria-invalid")], [[true, true], "true"]);
    await letter("http://router.local");
    checkEq("typed in front, it goes at once", [bad(), url.hasAttribute("aria-invalid")], [[false, false], false]);
    await letter("router.local");
    checkEq("and no letter is a change of its own", heard, 0);
    await url.fire("change"); await settle();
    checkEq("leaving the box is one change, and moves nothing", [heard, bad(), url.getAttribute("aria-invalid")], [1, [true, true], "true"]);
    await p.save();
    checkEq("a Save refuses it in words", [p.saves().length, p.bar()], [0, "Not saved. The link Router: the address needs http:// at the front."]);
    await p.press(li.querySelector(".link-http"));
    checkEq("the button puts it there", [url.value, bad()], ["http://router.local", [false, false]]);
    checkEq("and it is saved", (await p.save()).customLinks[0].url, "http://router.local");
    // One that was stored so says it as soon as its row is open: a Save may refuse it before its box was ever left.
    const q = await settings(Object.assign(clone(FULL), { customLinks: [{ title: "Old", url: "router.local" }] })), old = await q.openRow(q.rows("links")[0]);
    checkEq("a stored one that is wrong says so when its row is opened", [old.querySelector(".link-bad").hidden, old.querySelector(".link-http").hidden, q.title()], [false, false, "Everything here is saved."]);
}

console.log("\nnames are words, never markup");
{
    // Every name that a person gives, in Indigo or on this page, with a picture in it that would run something.
    const BAD = `"'><img src=x onerror=1>&amp;`, NAMED = new Set(["name", "label", "title", "desc", "folder", "siteName", "room", "url"]), LISTS = new Set(["folders", "roomFoldersEffective", "roomFolders", "deviceNames", "hiddenScenes", "guestVariables"]);
    const hurt = (v, k) => typeof v === "string" ? (NAMED.has(k) && !/^\d+$/.test(v) ? v + BAD : v) : Array.isArray(v) ? v.map(x => hurt(x, LISTS.has(k) || NAMED.has(k) ? "name" : k)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [k === "roomExtras" ? a + BAD : a, hurt(b, a)])) : v;
    for (const [what, cfg] of [["a full house", FULL], ["a house that has lost what they name", GONE]]) {
        const p = await settings(hurt(clone(cfg)), { change: hurt, reply: { cameraLoginHosts: [] } });
        await p.openAll();
        const said = p.body.textContent, shown = n => said.includes(n + BAD) || p.all("input").some(i => i.value === n + BAD);
        checkEq(what + ": no name makes a picture", p.all("*").filter(n => n.tagName === "IMG" || n.hasAttribute("onerror")).length, 0);
        checkEq("and each is shown as it was given", ["Lamp", "All off", "Hall", "Hall radiator", "Freezer", "Kettle", "Porch", "Router", "The Mill", "Sam's phone"].filter(n => !shown(n)), []);
    }
}

done("the Settings page's mends");
