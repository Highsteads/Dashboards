// Filename:    test_settings_fav_passthrough.mjs
// Description: The Settings page carries favourites it cannot draw.
//
//              The fault this locks shut: the editor built each row from a
//              chooser of devices, scenes and door tiles. A room (v2.89.0) is
//              in none of those lists, so its row fell back to the blank
//              first line and was dropped. Opening Settings and pressing Save
//              deleted all three room shortcuts, with nothing in the log. A
//              group (v2.93.0) would have gone the same way, and so would
//              anything a newer Home understands and this page does not.
//              A form must carry what it cannot draw.
//              Since 3.115.0 it drives the page itself.
// Author:      CliveS & Claude Opus 5; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_settings_fav_passthrough.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL, clone, words } from "./lib/settings-house.mjs";

const ROOM = { type: "room", room: "Living Room" }, GROUP = { type: "group", label: "Living Room", devices: [{ id: 101, onLevel: 100 }, { id: 102, openLoop: true }] };
const FUTURE = { type: "weather", station: 42, thing: { nested: true } }, PAGE = { type: "page", page: "menu.html", label: "All of it" };
const house = favourites => settings(Object.assign(clone(FULL), { favourites: clone(favourites) }));
/* The label of row n typed over, then Save: the favourites as they were sent. */
async function label(favourites, n, to) {
    const p = await house(favourites), li = await p.openRow(p.rows("favourites")[n]);
    await p.type(li.querySelector(".fav-label"), to);
    await p.save();
    return p.last().favourites;
}
const all = [ROOM, { type: "device", id: 101 }, GROUP, FUTURE, PAGE];
{
    const p = await house(all);
    checkEq("each is named in words", p.rows("favourites").map(r => words(r.querySelector("summary"))), ["Living Room Room", "Lamp Switches it", "Living Room Group of 2 devices", "A favourite of a kind this page does not know This version cannot use it, and the next Save leaves it out", "All of it Page"]);
    for (const li of p.rows("favourites")) await p.openRow(li);
    checkEq("one the page cannot draw has no chooser, which would be read in its place, but has its label", p.rows("favourites").map(r => [!!r.querySelector(".fav-pick"), !!r.querySelector(".fav-label")]), [[false, true], [true, true], [false, true], [false, true], [false, true]]);
    await p.press(p.rows("favourites")[0].querySelector(".s-down"));
    await p.save();
    checkEq("moved, every kind goes back whole and in its new place", p.last().favourites, [all[1], ROOM, GROUP, FUTURE, PAGE]);
}
checkEq("a room's label can be changed", (await label(all, 0, "Lounge"))[0], { ...ROOM, label: "Lounge" });
checkEq("and cleared, which takes it out and stores no empty one", (await label(all, 4, ""))[4], { type: "page", page: "menu.html" });
checkEq("a group keeps its devices, and a kind nobody knows everything it has", [(await label(all, 2, "Lamps"))[2], (await label(all, 3, "Rain"))[3]], [{ ...GROUP, label: "Lamps" }, { ...FUTURE, label: "Rain" }]);
{
    const p = await house([ROOM]);
    await p.press("#favourites .s-add"); await p.press("#favourites .s-add");
    await p.type(p.rows("favourites")[2].querySelector(".fav-pick"), "device:102");
    await p.save();
    checkEq("a row nobody filled in is left out", p.last().favourites, [ROOM, { type: "device", id: 102 }]);
    check("and is not called a change by itself", !(await (async () => { const q = await house([ROOM]); await q.press("#favourites .s-add"); return q.win.SettingsForm.changed().length; })()));
}
done("favourites the page cannot draw");
