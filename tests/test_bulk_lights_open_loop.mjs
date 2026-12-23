// Filename:    test_bulk_lights_open_loop.mjs
// Description: Contract test for the one button for a room's lights when the
//              room contains a device whose state cannot be READ back: a fire
//              behind a one-way radio relay, whose onOffState is only what was
//              last transmitted.
//
//              THE RULE: a vote in the COMMAND, never in the DECISION.
//              1. An unreadable device does not decide what the button does.
//                 Left in, the fire's permanently-"off" belief once meant the
//                 button never offered "off" while the fire was lit from its
//                 handset, so the one press that would have put it out was
//                 never there.
//              2. It IS still commanded. "All off" sends off to EVERY id,
//                 the unreadable one and the ones believed off among them. An
//                 off to something already off costs nothing, and it is the
//                 only way to be sure of a device that cannot be read.
//              3. The words and the action use the SAME rule. If they part, the
//                 button says one thing and does another.
//              3.110.0: the button puts the lights out when ANY is on (F-112);
//              until then it took all of them. The page is run whole, so the
//              test presses the button that is drawn.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_bulk_lights_open_loop.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { relay } from "./lib/controls.mjs";

const LAMP_A = 11, LAMP_B = 12, FIRE = 13, MAIN = 99;
const NAMES = { [LAMP_A]: "Hall Table Lamp", [LAMP_B]: "Hall Stairs Light", [FIRE]: "Hall Fire On/Off", [MAIN]: "Hall Main Light" };

/** The room with these on/off states: what its button says, and what a press sends. */
async function press(states, openLoop = [FIRE], mainLight = []) {
    const ids = Object.keys(states).map(Number);
    const p = await openRoom({ lights: ids, openLoop, mainLight }, ids.map(id => relay(id, NAMES[id], states[id])));
    if (!p.has("#head-act .d-btn")) return { words: "", sent: [] };
    const words = p.text("#head-act .d-btn");
    await p.press("#head-act .d-btn");
    await p.pass(5000);
    return { words, sent: p.commands.filter(c => /^turn/.test(c[0])).map(c => [c[0] === "turnOn" ? "on" : "off", c[1]]) };
}

const ids = r => r.sent.map(x => x[1]).sort((a, b) => a - b);
const dir = r => [...new Set(r.sent.map(x => x[0]))].join();

console.log("The lights button with an unreadable device");

// The case that prompted this: lamps on, fire believed off but actually lit.
let r = await press({ [LAMP_A]: true, [LAMP_B]: true, [FIRE]: false });
check("lamps on, fire believed off: it still offers off (the fire does not veto it)", dir(r) === "off", r.words);
checkEq("and the off reaches every one, the fire and any believed off", ids(r), [LAMP_A, LAMP_B, FIRE]);
checkEq("its words say that the fire is one of them", r.words, "All lamps and fire off");

// Everything off: it turns them on, all of them.
r = await press({ [LAMP_A]: false, [LAMP_B]: false, [FIRE]: false });
checkEq("everything off: on, to every device including the fire", [r.words, dir(r), ids(r)], ["All on", "on", [LAMP_A, LAMP_B, FIRE]]);

// One lamp left on is what somebody leaving the room wants out (F-112).
r = await press({ [LAMP_A]: true, [LAMP_B]: false, [FIRE]: false });
checkEq("one lamp of two is on: off, to all of them", [dir(r), ids(r)], ["off", [LAMP_A, LAMP_B, FIRE]]);

// The fire's own belief must never flip the decision on its own.
const both = await Promise.all([
    press({ [LAMP_A]: false, [LAMP_B]: false, [FIRE]: false }),
    press({ [LAMP_A]: false, [LAMP_B]: false, [FIRE]: true }),
]);
checkEq("the fire's belief does not change the direction either way", [dir(both[0]), dir(both[1])], ["on", "on"]);
// Proves the mechanism: with nothing marked unreadable, it does.
r = await press({ [LAMP_A]: false, [LAMP_B]: false, [FIRE]: true }, []);
check("with nothing marked unreadable a fire that says on does decide", dir(r) === "off");

// ---------------------------------------------------------------------------
// mainLight: a light the button must LEAVE ALONE (v3.4.0)
//
// The room's main light. You want the lamps off in one press without also
// killing the ceiling light. It has its row and its own switch; it is only out
// of the group. This once existed as a MAIN_LIGHT_ID pinned to -1 in both the
// words and the command, so it read as done and had never excluded anything.
// ---------------------------------------------------------------------------
console.log("\nThe lights button with a main light held out");

r = await press({ [LAMP_A]: true, [LAMP_B]: true, [MAIN]: true }, [], [MAIN]);
checkEq("the main light is never commanded, while the rest get their off", [dir(r), ids(r)], ["off", [LAMP_A, LAMP_B]]);
// It must not get a vote either: a ceiling light left on is no reason to offer
// off to lamps that are already out.
r = await press({ [LAMP_A]: false, [LAMP_B]: false, [MAIN]: true }, [], [MAIN]);
checkEq("a main light that is on does not make the room read as lit", [dir(r), ids(r)], ["on", [LAMP_A, LAMP_B]]);
r = await press({ [LAMP_A]: true, [LAMP_B]: true, [MAIN]: false }, [], [MAIN]);
check("nor one that is off as dark", dir(r) === "off");

// The distinction from openLoop, which is the easy thing to get wrong: an
// unreadable device is out of the DECISION but still COMMANDED. A main light is
// out of BOTH.
r = await press({ [LAMP_A]: true, [LAMP_B]: true, [FIRE]: false }, [FIRE], []);
check("an openLoop device is still commanded (it is only out of the vote)", ids(r).includes(FIRE));
r = await press({ [LAMP_A]: true, [LAMP_B]: true, [FIRE]: false }, [FIRE], [FIRE]);
check("but marked mainLight as well, it is left alone entirely", ids(r).length === 2 && !ids(r).includes(FIRE));
// Proves the mechanism and not the default: with nothing held out it IS commanded.
r = await press({ [LAMP_A]: true, [LAMP_B]: true, [MAIN]: true }, [], []);
check("with nothing held out the main light is commanded", ids(r).includes(MAIN));

// A room of nothing but unreadable devices must not claim that they are on.
r = await press({ [FIRE]: true, [LAMP_A]: true }, [FIRE, LAMP_A]);
check("a room with only unreadable devices offers on, never a false off", dir(r) === "on", r.words);

// The page reads the room's mainLight; the PLUGIN has to write that same key
// into rooms.json or the whole chain is dead again, silently. Both ends, one name.
const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin", "plugin.py");
const py = fs.readFileSync(PLUGIN, "utf8");
check("the plugin writes mainLight into rooms.json",
      /room_data\["mainLight"\]\s*=/.test(py) && /cfg\.get\("mainLight"\)/.test(py));
check("and does not take it out of lights (it must still have its row)",
      !/mainLight[\s\S]{0,400}?room_data\[k\] = \[i for i in room_data\[k\]/.test(py));

done();
