// Filename:    test_settings_save_keeps.mjs
// Description: A Settings Save must not change what it was not asked to
//              change (3.73.4, review 26-11-2026). Relatives of the door
//              fault fixed in 3.73.3:
//                - a pulse door stored without pulseMs / openWhenContactOnState
//                  had both written from the form's defaults (2000 ms, "on
//                  means open"), which are the opposite of the room page's
//                  (1500 ms, off means open): any Save inverted the tile;
//                - a door favourite whose action group or lock had gone from
//                  Indigo was deleted by any Save;
//                - a scene favourite whose action group had gone was saved
//                  with the picker's "(not found ...)" text as its label;
//                - text typed in the box with all the settings was thrown away;
//                - adding settings for a room that already had some added a
//                  blank panel, and Save then wiped that room's lists.
//              Since 3.115.0 it drives the page itself: what is touched is
//              typed in the page, and what is checked is what Save sent.
//              That an untouched part goes back whole is in
//              test_settings_same_bytes.mjs.
// Author:      CliveS & Claude Fable 5.2; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_settings_save_keeps.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { relay, sensor } from "./lib/controls.mjs";
import { settings, FULL, GONE, clone } from "./lib/settings-house.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const doors = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin", "doors_mixin.py"), "utf8");

console.log("a pulse door keeps what it was stored with");
const BARE = { label: "Side Gate", relayIds: [102], statusContactId: 108 };
/* The page on one door in the Hall, with the row open. Gives back the door that Save sends. */
async function door(stored, edit) {
    const p = await settings(Object.assign(clone(FULL), { roomExtras: { Hall: { doors: [stored] } } }));
    const li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    await edit(p, li);
    await p.save();
    return ((p.last() || { roomExtras: { Hall: {} } }).roomExtras.Hall.doors || [])[0];
}
const field = (li, c) => li.querySelector("." + c);
{
    // The plugin has timed the pulse since 3.110.0, and a door's row reads the sensor.
    const p = await settings(Object.assign(clone(FULL), { roomExtras: { Hall: { doors: [BARE] } } }));
    const li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    check("the form shows the plugin's own pulse default, in seconds", field(li, "d-pulse").value === "1.5" && /^    PULSE_MS\s*=\s*1500\b/m.test(doors));
    checkEq("and ticks 'open when its sensor is on' only where it was stored so", field(li, "d-openon").checked, false);
}
const says = async (stored, on) => (await openRoom({ doors: [{ label: "Side Gate", relayIds: [11], statusContactId: 33, pulseRelay: 11, ...stored }] }, [relay(11, "Side Gate Opener", false), sensor(33, "Side Gate Sensor", on)])).one("#g-openings .d-state").words;
checkEq("as a room's page reads it", [await says({}, true), await says({}, false), await says({ openWhenContactOnState: true }, true), await says({ openWhenContactOnState: true }, false)],
        ["Shut", "Open", "Open", "Shut"]);
checkEq("a door whose label is changed has nothing else written into it", await door(BARE, (p, li) => p.type(field(li, "d-label"), "Side Gate 2")), { ...BARE, label: "Side Gate 2" });
checkEq("a key this page has never heard of survives", (await door({ ...BARE, zz: [1] }, (p, li) => p.type(field(li, "d-label"), "X"))).zz, [1]);
checkEq("ticking the box is saved", (await door(BARE, (p, li) => p.type(field(li, "d-openon"), true))).openWhenContactOnState, true);
checkEq("a changed pulse is saved, in thousandths as it always was", (await door(BARE, (p, li) => p.type(field(li, "d-pulse"), "0.9"))).pulseMs, 900);
const BOTH = { ...BARE, pulseMs: 2000, openWhenContactOnState: true };
checkEq("a door stored with both keeps both", await door(BOTH, (p, li) => p.type(field(li, "d-label"), "X")), { ...BOTH, label: "X" });
checkEq("unticking a stored true is saved as false", (await door(BOTH, (p, li) => p.type(field(li, "d-openon"), false))).openWhenContactOnState, false);
checkEq("clearing the sensor removes it", "statusContactId" in await door(BARE, (p, li) => p.press(li.querySelector(".d-contact [data-i]"))), false);

console.log("\na door favourite keeps an action group or lock Indigo no longer lists");
{
    const p = await settings(GONE), li = await p.openRow(p.rows("favourites")[2]);
    const at = c => { const s = li.querySelector(".fav-" + c), o = s.selectedOptions[0]; return [s.value, o.textContent]; };
    checkEq("the scenes keep the number, chosen, and say what is wrong", [at("open"), at("close"), at("lock")], [["904", "Scene 904, not in Indigo now"], ["905", "Scene 905, not in Indigo now"], ["906", "Device 906, not in Indigo now"]]);
    await p.type(li.querySelector(".fav-label"), "Old door");
    await p.save();
    checkEq("and its label can be changed with nothing lost", p.last().favourites[2], { type: "door", id: 903, openAction: 904, closeAction: 905, lockId: 906, label: "Old door" });
    const ok = await settings(FULL), good = await ok.openRow(ok.rows("favourites")[3]);
    check("scenes and a lock that are there add no such line", !/not in Indigo now/.test(good.textContent));
}

console.log("\na scene favourite whose action group has gone is not renamed to the warning");
{
    const p = await settings(GONE), li = await p.openRow(p.rows("favourites")[1]);
    checkEq("it stays chosen, and says so", [li.querySelector(".fav-pick").value, li.querySelector(".fav-pick").selectedOptions[0].dataset.missing], ["scene:902", "1"]);
    await p.type(li.querySelector(".fav-label"), "Film"); await p.type(li.querySelector(".fav-label"), " ");
    await p.press(li.querySelector(".s-up"));
    await p.save();
    checkEq("moved, it goes back as it was, with no label made up", p.last().favourites[0], { type: "scene", id: 902 });
    const q = await settings(FULL);
    await q.press("#favourites .s-add");
    await q.type(q.rows("favourites").at(-1).querySelector(".fav-pick"), "scene:204");
    await q.save();
    checkEq("a scene that exists takes its own name", q.last().favourites.at(-1), { type: "scene", id: 204, label: "Film" });
}

console.log("\nthe text of all the settings");
{
    const p = await settings(FULL), raw = p.el("raw-json");
    await p.at("#experts");
    checkEq("untouched, it is what the form holds", [JSON.parse(raw.value).siteName, p.win.SettingsForm.textWaits()], ["The Mill", false]);
    await p.type("#site-name-in", "Another"); await p.at("#name"); await p.at("#experts");
    checkEq("and it follows the form", JSON.parse(raw.value).siteName, "Another");
    raw.value += " "; await raw.fire("input");
    await p.save();
    checkEq("Save refuses while it holds changes that are not in the form", [p.saves().length, /^Not saved\. The text under All the settings as text has changes that are not in the form\./.test(p.bar())], [0, true]);
    await p.press("#raw-from");
    await p.save();
    checkEq("Fill from the form drops them, and Save goes", [p.saves().length, p.last().siteName], [1, "Another"]);
}

console.log("\na room cannot be given two sets of settings");
{
    const p = await settings(FULL);
    const add = async name => { p.win.prompt = () => name; await p.press("#rooms .s-add"); return p.rows("rooms").length; };
    const before = p.rows("rooms").length;
    checkEq("its own name, or in another case with spaces, opens the one there is", [await add("Hall"), await add(" HALL ")], [before, before]);
    check("and it is open", p.rows("rooms").find(r => r.dataset.room === "Hall").querySelector("details").open);
    checkEq("nothing typed, and nothing is added", [await add("  "), await add(null)], [before, before]);
    checkEq("a new room is added", await add("Cellar"), before + 1);
    checkEq("and is no change until something is put in it", p.win.SettingsForm.changed(), []);
}

done("a Save changes only what it was asked to");
