// Filename:    test_settings_door_passthrough.mjs
// Description: The Settings page carries a room's door that it cannot edit
//              (3.73.3).
//
//              The fault this locks shut: a door that follows a door device is
//              stored as {label, deviceId, openAction, closeAction}. The form
//              knew only pulse doors and rebuilt every door from those boxes,
//              so any Save, one made to change a favourite, say, rewrote it as
//              a pulse door with no relays, and the room read "Not set up".
//              A form must carry what it cannot draw.
//
//              3.115.0: it drives the page itself. Its label can now be
//              cleared, as every other label can: until then an emptied box
//              brought the old label back without a word.
// Author:      CliveS & Claude Fable 5.2; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_settings_door_passthrough.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL, clone, words } from "./lib/settings-house.mjs";

const STATE = { label: "Garage Door", deviceId: 103, openAction: 203, closeAction: 202 };
async function edit(doors, change) {
    const p = await settings(Object.assign(clone(FULL), { roomExtras: { Hall: { doors: clone(doors) } } }));
    const li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    await change(p, li);
    await p.save();
    return p.last() && p.last().roomExtras.Hall && p.last().roomExtras.Hall.doors;
}
const label = (n, to) => (p, li) => p.type(li.querySelectorAll(".d-label")[n], to);

console.log("a door that follows a door device survives a Save");
checkEq("beside a door that is changed, it is saved as it was stored", (await edit([STATE, { label: "Gate", relayIds: [102] }], label(1, "Side gate")))[0], STATE);
checkEq("only its label follows the form", await edit([STATE], label(0, "  Big Door ")), [{ ...STATE, label: "Big Door" }]);
checkEq("a cleared label is cleared, and the door is still there", await edit([STATE], label(0, "")), [{ deviceId: 103, openAction: 203, closeAction: 202 }]);
checkEq("a key this page has never heard of survives too", (await edit([{ ...STATE, somethingNewer: [1, 2] }], label(0, "X")))[0], { ...STATE, label: "X", somethingNewer: [1, 2] });
await edit([STATE], async (p, li) => {
    const b = li.querySelector(".doors > .s-set");
    checkEq("it says what it follows, and has no relay to fill in", [/Follows Big door\. Opens with Open up and closes with Close up\./.test(words(b)), !!b.querySelector(".d-relays")], [true, false]);
});

console.log("\na pulse door is built from the form");
const fresh = change => edit([], async (p, li) => { await p.press(li.querySelectorAll(".s-more")[0]); await change(p, li.querySelector(".doors > .s-set")); });
const relays = (p, b, names) => p.type(b.querySelector(".d-relays .s-find"), names);
// 1.5 seconds and "off means open" are what a room assumes when a door stores
// neither, so a new door at those values stores neither (3.73.4).
checkEq("every box is read, and a room's own defaults are not written", await fresh(async (p, b) => { await p.type(b.querySelector(".d-label"), "Side Gate"); await relays(p, b, "Gate relay, Lamp"); await p.type(b.querySelector(".d-contact .s-find"), "Gate sensor"); }),
        [{ label: "Side Gate", relayIds: [102, 101], statusContactId: 108 }]);
checkEq("a blank pulse is left to the room's own", await fresh(async (p, b) => { await p.type(b.querySelector(".d-label"), "Side Gate"); await relays(p, b, "102"); await p.type(b.querySelector(".d-pulse"), ""); }), [{ label: "Side Gate", relayIds: [102] }]);
{
    const p = await settings(Object.assign(clone(FULL), { roomExtras: { Hall: { tv: [110] } } }));
    const li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    await p.press(li.querySelectorAll(".s-more")[0]);
    await p.type("#site-name-in", "X");
    await p.save();
    checkEq("a door nobody filled in is left out", p.last().roomExtras.Hall, { tv: [110] });
}
{
    const p = await settings(FULL), li = await p.openRow(p.rows("rooms").find(r => r.dataset.room === "Hall"));
    await p.press(li.querySelectorAll(".s-more")[0]);
    const b = li.querySelectorAll(".doors > .s-set").at(-1);
    await p.type(b.querySelector(".d-openon"), true);
    await p.save();
    check("one half filled in is refused in words, and nothing goes", !p.saves().length && p.bar() === "Not saved. A door has no label and no relay. Fill it in, or remove it.", p.bar());
}
done("a room's doors");
