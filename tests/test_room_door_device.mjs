// Filename:    test_room_door_device.mjs
// Description: Contract test for a door with a state of its own on a room's
//              page (v2.86.0), used where the door's entry in rooms.json has a
//              `deviceId` and not a relay with a sensor on the door.
//
//              THE RULES THAT MATTER MOST
//              1. The button picks the action group for the state SHOWING:
//                 shut -> openAction, open -> closeAction, stuck ->
//                 closeAction (securing the house is the useful recovery).
//                 Firing the wrong one opens a door somebody meant to close,
//                 and nothing else in the page would catch that.
//              2. Moving is not pressed: pulsing an opener mid-travel stops or
//                 reverses it. A door that cannot be read has no button, and
//                 never reads as a confident "Shut".
//              3. A state with no action group set up for it has no button, and
//                 is not left looking live.
//
//              3.110.0: the row is the shared one (DashTile.door), and the page
//              is run whole: what is pressed here is what a person presses.
//              A door that is a plain relay is in test_room_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_room_door_device.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";

const OPENS = 71, CLOSES = 72, DOOR = { label: "Garage Door", deviceId: 31, openAction: OPENS, closeAction: CLOSES };
const devs = doorState => (doorState === undefined ? [] : [{ id: 31, name: "Hall Garage Door", class: "indigo.Device", enabled: true, errorState: "", states: { doorState } }]);
const row = p => p.one("#g-openings .d-row"), button = p => row(p).querySelector(".d-btn"), says = p => row(p).querySelector(".d-state").words;

/** The door in this state: what its row says, its button, and what a press sends. */
async function door(state, cfg = DOOR) {
    const p = await openRoom({ doors: [cfg] }, devs(state)), b = button(p);
    const out = { says: says(p), red: row(p).classList.contains("d-fault"), offers: b ? b.words : "", dead: !b || b.disabled, title: p.text("#ans-title"), sent: [] };
    if (b) await p.press(b);
    await p.pass(1000);
    out.sent = p.commands.filter(c => c[0] !== "gateAny");
    return out;
}

console.log("a door with a state of its own");

const shut = await door("closed");
checkEq("shut says Shut, and offers to open", [shut.says, shut.offers, shut.red, shut.dead], ["Shut", "Open", false, false]);
checkEq("and fires the OPEN action group", shut.sent, [["executeActionGroup", OPENS]]);

const open = await door("open");
checkEq("open says Open, in red, and offers to close", [open.says, open.offers, open.red], ["Open", "Close", true]);
checkEq("and fires the CLOSE action group", open.sent, [["executeActionGroup", CLOSES]]);
checkEq("and it is the first thing the page says", open.title, "The garage door is open.");

const stuck = await door("stuck");
checkEq("stuck says so, in red, and fires the CLOSE action group: securing the house is the recovery", [stuck.says, stuck.red, stuck.sent], ["Stuck part way. Check it.", true, [["executeActionGroup", CLOSES]]]);

const moving = await door("moving");
checkEq("moving is not pressed: a pulse mid-travel reverses it", [moving.dead, moving.red, moving.sent], [true, false, []]);

const unknown = await door("banana");
checkEq("an unrecognised state says there is no reading, never Shut, and has no button", [unknown.says, unknown.offers, unknown.red], ["No reading", "", true]);
checkEq("and the page cannot tell", unknown.title, "Cannot tell if the garage door is shut.");

const absent = await door(undefined);
check("a device missing from the list never reads as Shut, and has no button", absent.says === "Not in Indigo" && absent.offers === "" && absent.red, absent.says);

const half = await door("closed", { label: "Garage Door", deviceId: 31, closeAction: CLOSES });
checkEq("shut, with nothing set up that opens it: no button, not one left looking live", [half.says, half.offers], ["Shut", ""]);

// Which way it goes, from where it last stood.
const p = await openRoom({ doors: [DOOR] }, devs("closed"));
const next = async state => { await p.pass(16000); await p.readings(devs(state)); return [says(p), p.text("#ans-title")]; };
checkEq("moving after it was shut is opening, in its row and in the answer", await next("moving"), ["Opening", "The garage door is opening."]);
await next("open");
checkEq("and after it was open, closing", await next("moving"), ["Closing", "The garage door is closing."]);

done();
